import hmac
import json
import os
import re
import shutil
import subprocess
import tempfile
from datetime import datetime, timezone
import threading
import uuid
from pathlib import Path

import torch
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import JSONResponse, Response
from melo.api import TTS
from openvoice import se_extractor
from openvoice.api import ToneColorConverter

APP_DIR = Path(__file__).resolve().parent
CHECKPOINTS = Path(os.getenv("OPENVOICE_CHECKPOINTS", APP_DIR / "checkpoints_v2"))
DATA_DIR = Path(os.getenv("VOICE_DATA_DIR", "/var/lib/stimmly-voice/voices"))
SERVICE_TOKEN = os.getenv("VOICE_ENGINE_TOKEN", "")
DEVICE_SETTING = os.getenv("VOICE_ENGINE_DEVICE", "auto")
MAX_TEXT_CHARS = int(os.getenv("VOICE_ENGINE_MAX_TEXT_CHARS", "5000"))
MAX_SAMPLE_BYTES = 10 * 1024 * 1024
SAFE_VOICE_ID = re.compile(r"^[A-Za-z0-9_-]{8,80}$")

app = FastAPI(title="Stimmly Open Voice Engine", version="0.1.0")
lock = threading.Lock()
tts_model = None
speaker_ids = {}
converter = None
source_embeddings = {}


def get_device():
    if DEVICE_SETTING != "auto":
        if DEVICE_SETTING.startswith("cuda") and not torch.cuda.is_available():
            raise RuntimeError("CUDA was selected, but no CUDA device is available.")
        return DEVICE_SETTING
    return "cuda:0" if torch.cuda.is_available() else "cpu"


def is_us_speaker(key):
    return key.upper().replace("_", "-").startswith("EN-US")


def require_token(authorization):
    if not SERVICE_TOKEN:
        raise HTTPException(status_code=503, detail="Voice engine service token is not configured.")
    supplied = (authorization or "").removeprefix("Bearer ").strip()
    if not supplied or not hmac.compare_digest(supplied, SERVICE_TOKEN):
        raise HTTPException(status_code=401, detail="Unauthorized.")


def voice_dir(voice_id):
    if not SAFE_VOICE_ID.fullmatch(voice_id):
        raise HTTPException(status_code=400, detail="Invalid voice ID.")
    return DATA_DIR / voice_id


def read_voice(voice_id):
    folder = voice_dir(voice_id)
    meta_path = folder / "voice.json"
    if not meta_path.is_file():
        raise HTTPException(status_code=404, detail="Voice not found.")
    return folder, json.loads(meta_path.read_text(encoding="utf-8"))


@app.on_event("startup")
def load_models():
    global tts_model, speaker_ids, converter, source_embeddings
    converter_dir = CHECKPOINTS / "converter"
    if not (converter_dir / "config.json").is_file() or not (converter_dir / "checkpoint.pth").is_file():
        raise RuntimeError("OpenVoice V2 converter checkpoints are missing. Follow voice-engine/README.md.")
    device = get_device()
    tts_model = TTS(language="EN", device=device)
    speaker_ids = tts_model.hps.data.spk2id
    converter = ToneColorConverter(str(converter_dir / "config.json"), device=device)
    converter.load_ckpt(str(converter_dir / "checkpoint.pth"))
    for key in speaker_ids:
        normalized = key.lower().replace("_", "-")
        path = CHECKPOINTS / "base_speakers" / "ses" / f"{normalized}.pth"
        if path.is_file():
            source_embeddings[key] = torch.load(path, map_location=device)
    if not source_embeddings:
        raise RuntimeError("OpenVoice V2 English base-speaker embeddings are missing.")
    DATA_DIR.mkdir(parents=True, exist_ok=True)


@app.get("/health")
def health():
    ready = tts_model is not None and converter is not None
    return JSONResponse({"status": "ready" if ready else "starting"}, status_code=200 if ready else 503)


@app.get("/v1/voices")
def list_voices(authorization: str | None = Header(default=None)):
    require_token(authorization)
    result = []
    for key in speaker_ids:
        if key in source_embeddings and is_us_speaker(key):
            result.append({
                "id": "preset_" + key.lower().replace("_", "-"),
                "name": key.replace("_", " ").title(),
                "cloned": False,
            })
    return {"voices": result}


@app.post("/v1/voices/clone")
async def clone_voice(
    authorization: str | None = Header(default=None),
    user_id: str = Form(...),
    name: str = Form(...),
    consent: bool = Form(...),
    files: list[UploadFile] = File(...),
):
    require_token(authorization)
    if not consent:
        raise HTTPException(status_code=400, detail="Voice owner consent is required.")
    clean_name = name.strip()[:60]
    if not clean_name or not user_id or not files:
        raise HTTPException(status_code=400, detail="Name, account, and one audio sample are required.")
    if len(files) != 1:
        raise HTTPException(status_code=400, detail="Upload exactly one reference sample.")
    sample = files[0]
    extension = Path(sample.filename or "").suffix.lower()
    if extension not in {".wav", ".mp3", ".m4a", ".flac", ".ogg", ".webm"}:
        raise HTTPException(status_code=415, detail="Use a WAV, MP3, M4A, FLAC, OGG, or WebM sample.")
    payload = await sample.read(MAX_SAMPLE_BYTES + 1)
    if not payload or len(payload) > MAX_SAMPLE_BYTES:
        raise HTTPException(status_code=413, detail="Each audio sample must be under 10 MB.")

    voice_id = "clone" + uuid.uuid4().hex
    folder = voice_dir(voice_id)
    folder.mkdir(parents=True, exist_ok=False)
    ref_path = folder / ("reference" + extension)
    ref_path.write_bytes(payload)

    try:
        with tempfile.TemporaryDirectory(prefix="stimmly-voice-") as temp:
            source_path = ref_path
            if extension == ".webm":
                converted_path = Path(temp) / "reference.wav"
                result = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(ref_path), "-ac", "1", "-ar", "22050", str(converted_path)], capture_output=True, timeout=45)
                if result.returncode != 0 or not converted_path.is_file():
                    raise ValueError("Audio conversion failed.")
                source_path = converted_path
            with lock:
                embedding, _ = se_extractor.get_se(str(source_path), converter, vad=True)
            torch.save(embedding, folder / "embedding.pth")
        (folder / "voice.json").write_text(json.dumps({
            "voice_id": voice_id,
            "user_id": user_id,
            "name": clean_name,
            "reference": ref_path.name,
            "consent_confirmed_at": datetime.now(timezone.utc).isoformat(),
        }), encoding="utf-8")
        return {"voice": {"id": voice_id, "name": clean_name, "cloned": True}}
    except Exception:
        shutil.rmtree(folder, ignore_errors=True)
        raise HTTPException(status_code=422, detail="Could not process this sample. Try a clear recording with one speaker.")


@app.delete("/v1/voices/{voice_id}")
def delete_voice(voice_id: str, user_id: str, authorization: str | None = Header(default=None)):
    require_token(authorization)
    folder, meta = read_voice(voice_id)
    if meta.get("user_id") != user_id:
        raise HTTPException(status_code=404, detail="Voice not found.")
    shutil.rmtree(folder, ignore_errors=True)
    return {"deleted": True}


@app.post("/v1/tts")
def synthesize(payload: dict, authorization: str | None = Header(default=None)):
    require_token(authorization)
    text = payload.get("text")
    voice_id = payload.get("voice_id")
    user_id = payload.get("user_id")
    speed = payload.get("speed", 1.0)
    if not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT_CHARS:
        raise HTTPException(status_code=400, detail=f"Text must be 1–{MAX_TEXT_CHARS} characters.")
    if not isinstance(speed, (int, float)) or not 0.75 <= speed <= 1.25:
        raise HTTPException(status_code=400, detail="Speed must be between 0.75 and 1.25.")
    if not isinstance(voice_id, str) or not SAFE_VOICE_ID.fullmatch(voice_id):
        raise HTTPException(status_code=400, detail="Invalid voice ID.")

    cloned = voice_id.startswith("clone")
    if cloned:
        folder, meta = read_voice(voice_id)
        if meta.get("user_id") != user_id:
            raise HTTPException(status_code=404, detail="Voice not found.")
        speaker_key = next((key for key in speaker_ids if key in source_embeddings and key.upper().startswith("EN-US")), None)
        if not speaker_key:
            raise HTTPException(status_code=503, detail="No U.S. English base speaker is available.")
        target_embedding_path = folder / "embedding.pth"
        if not target_embedding_path.is_file():
            raise HTTPException(status_code=404, detail="Voice reference is missing.")
        target_embedding = torch.load(target_embedding_path, map_location=get_device())
    else:
        key = voice_id.removeprefix("preset_").replace("-", "_").upper()
        speaker_key = next((candidate for candidate in speaker_ids if candidate.upper().replace("-", "_") == key and candidate in source_embeddings), None)
        if not speaker_key:
            raise HTTPException(status_code=404, detail="Voice not found.")
        target_embedding = source_embeddings[speaker_key]

    with tempfile.TemporaryDirectory(prefix="stimmly-tts-") as temp:
        source_path = Path(temp) / "source.wav"
        output_path = Path(temp) / "output.wav"
        speaker_id = speaker_ids[speaker_key]
        try:
            with lock:
                tts_model.tts_to_file(text.strip(), speaker_id, str(source_path), speed=float(speed), quiet=True)
                if cloned:
                    converter.convert(
                        audio_src_path=str(source_path),
                        src_se=source_embeddings[speaker_key],
                        tgt_se=target_embedding,
                        output_path=str(output_path),
                    )
                else:
                    shutil.copyfile(source_path, output_path)
            audio = output_path.read_bytes()
        except Exception:
            raise HTTPException(status_code=502, detail="Speech generation failed.")
    return Response(content=audio, media_type="audio/wav", headers={"Cache-Control": "no-store"})
