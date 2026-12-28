FROM python:3.10-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_CONSTRAINT=/tmp/pip-constraints.txt \
    OPENVOICE_CHECKPOINTS=/app/checkpoints_v2 \
    VOICE_DATA_DIR=/var/lib/stimmly-voice/voices

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential git pkg-config ffmpeg libavformat-dev libavcodec-dev libavdevice-dev libavutil-dev libswscale-dev libswresample-dev libsndfile1 curl ca-certificates \
    libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

RUN echo 'Cython<3' > /tmp/pip-constraints.txt

WORKDIR /app
COPY voice-engine/requirements.txt /app/requirements.txt
RUN pip install --upgrade pip setuptools wheel \
    && pip install --index-url https://download.pytorch.org/whl/cpu torch==2.2.2 torchaudio==2.2.2 \
    && pip install -r /app/requirements.txt \
    && pip install "git+https://github.com/myshell-ai/OpenVoice.git@74a1d147b17a8c3092dd5430504bd83ef6c7eb23" \
    && pip install "git+https://github.com/myshell-ai/MeloTTS.git@209145371cff8fc3bd60d7be902ea69cbdb7965a" \
    && python -m unidic download

COPY voice-engine/app.py /app/app.py
EXPOSE 8000
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
