'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Logo from './Logo'

export default function Sidebar() {
  const pathname = usePathname()

  // Primary navigation items
  const mainNav = [
    { name: 'Home', href: '/dashboard' },
    { name: 'Voices', href: '/dashboard/voices' },
    { name: 'Studio', href: '/dashboard/studio' },
    { name: 'Flows', href: '/dashboard/flows' },
    { name: 'Chat', href: '/dashboard/chat' },
    { name: 'Assets', href: '/dashboard/assets' },
  ]

  // Pinned tools section
  const pinnedNav = [
    { name: 'Text to Speech', href: '/dashboard/tts' },
    { name: 'Voice Creation', href: '/dashboard/clone' },
    { name: 'Sound Effects', href: '/dashboard/sfx' },
  ]

  const linkClass = (href) => `flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${
    pathname === href ? 'bg-line/50 text-ink font-bold' : 'text-muted hover:bg-line/30 hover:text-ink'
  }`

  return (
    <aside className="sticky top-0 flex h-screen w-64 flex-col border-r border-line bg-surface overflow-y-auto">
      <div className="p-5 border-b border-line">
        <Logo />
      </div>
      
      <nav className="flex-1 space-y-8 p-4 text-sm">
        <ul className="space-y-1">
          {mainNav.map(item => (
            <li key={item.name}>
              <Link href={item.href} className={linkClass(item.href)}>{item.name}</Link>
            </li>
          ))}
        </ul>

        <div>
          <h3 className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-muted">Pinned</h3>
          <ul className="space-y-1">
            {pinnedNav.map(item => (
              <li key={item.name}>
                <Link href={item.href} className={linkClass(item.href)}>{item.name}</Link>
              </li>
            ))}
          </ul>
        </div>
      </nav>
      
      {/* Optional: Add user profile or settings link at the bottom here */}
    </aside>
  )
}