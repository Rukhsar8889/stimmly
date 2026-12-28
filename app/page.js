import Link from 'next/link'
import Logo from '@/components/Logo'
import PricingTable from '@/components/PricingTable'
import theme from '@/lib/branding'
const bars = Array.from({ length: 48 }, (_, i) => 12 + Math.abs(Math.sin(i * 0.7) * Math.cos(i * 0.23)) * 88)
const features = [
  ['Consented voice cloning', 'Create a reusable voice profile from a sample you own or have permission to use.'],
  ['U.S. English speech', 'Generate speech with the English presets available in the self-hosted model.'],
  ['Credits that stay honest', 'You are billed per character generated, and failed requests never cost credits.'],
  ['Usage history', 'Your text, voice name, character count, and generation time are saved to your account. Audio is returned as a WAV download.']
]
export default function Home() {
  return (
    <>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Logo />
        <nav className="flex items-center gap-6 text-sm font-medium">
          <a href="#pricing">Pricing</a><Link href="/login">Log in</Link>
          <Link href="/signup" className="rounded bg-ink px-4 py-2 text-surface">Start free</Link>
        </nav>
      </header>
      <main>
        <section className="mx-auto max-w-6xl px-6 pb-20 pt-16">
          <h1 className="max-w-3xl text-5xl font-extrabold leading-[1.05] md:text-7xl">{theme.tagline}</h1>
          <p className="mt-6 max-w-xl text-lg text-muted">{theme.description}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className="rounded bg-primary px-6 py-3 font-bold text-primary-contrast">Try it with 1,000 free characters</Link>
            <a href="#pricing" className="rounded border border-line px-6 py-3 font-bold">See plans</a>
          </div>
          <svg role="img" aria-label="Audio waveform" viewBox="0 0 480 100" className="mt-14 h-28 w-full">
            {bars.map((h, i) => <rect key={i} x={i * 10} y={50 - h / 2} width="5" height={h} rx="2.5" fill={i % 9 === 0 ? 'var(--color-secondary)' : 'var(--color-primary)'} />)}
          </svg>
        </section>
        <section className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="text-3xl font-extrabold md:text-4xl">Built for people who publish audio every day</h2>
          <dl className="mt-10 divide-y divide-line border-y border-line">
            {features.map(([t, d]) => (
              <div key={t} className="grid gap-2 py-6 md:grid-cols-[1fr_2fr]"><dt className="font-heading text-xl font-bold">{t}</dt><dd className="text-muted">{d}</dd></div>
            ))}
          </dl>
        </section>
        <section id="pricing" className="mx-auto max-w-6xl scroll-mt-8 px-6 py-16">
          <h2 className="mb-10 text-3xl font-extrabold md:text-4xl">Pick a plan. Change it any time.</h2>
          <PricingTable />
        </section>
      </main>
      <footer className="mx-auto max-w-6xl px-6 py-10 text-sm text-muted">© {new Date().getFullYear()} {theme.name}</footer>
    </>
  )
}
