import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase-server'
export async function GET(req) {
  const code = new URL(req.url).searchParams.get('code')
  if (code) await (await supabaseServer()).auth.exchangeCodeForSession(code)
  return NextResponse.redirect(new URL('/dashboard', req.url))
}
