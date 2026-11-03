import { createServerClient } from '@supabase/ssr'
import { NextResponse } from 'next/server'
export async function middleware(req) {
  let res = NextResponse.next({ request: req })
  const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll(list) {
        list.forEach(({ name, value }) => req.cookies.set(name, value))
        res = NextResponse.next({ request: req })
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options))
      }
    }
  })
  const { data: { user } } = await sb.auth.getUser()
  const p = req.nextUrl.pathname
  if (!user && p.startsWith('/dashboard')) return NextResponse.redirect(new URL('/login', req.url))
  if (user && (p === '/login' || p === '/signup')) return NextResponse.redirect(new URL('/dashboard', req.url))
  return res
}
export const config = { matcher: ['/dashboard/:path*', '/login', '/signup'] }
