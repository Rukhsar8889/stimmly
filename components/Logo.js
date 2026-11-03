import Link from 'next/link'
import theme from '@/lib/branding'
export default function Logo() {
  return <Link href="/" aria-label={theme.name}><img src="/brand-logo.svg" alt={theme.name} height="32" className="h-8 w-auto" /></Link>
}
