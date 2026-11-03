import './globals.css'
import '../branding/theme.css'
import theme, { themeVars } from '@/lib/branding'
export const metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: { default: `${theme.name} — ${theme.tagline}`, template: `%s | ${theme.name}` },
  description: theme.description,
  openGraph: { title: theme.name, description: theme.description, type: 'website' },
  icons: { icon: '/brand-logo.svg' }
}
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href={theme.fonts.googleUrl} />
        <style dangerouslySetInnerHTML={{ __html: themeVars() }} />
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  )
}
