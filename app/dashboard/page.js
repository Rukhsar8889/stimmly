import { redirect } from 'next/navigation'
import { supabaseServer } from '@/lib/supabase-server'
import Studio from '@/components/Studio'
export const metadata = { title: 'Voice Studio' }
export default async function Dashboard() {
  const sb = await supabaseServer()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await sb.from('profiles').select('plan,credits,email').eq('id', user.id).single()
  return <Studio profile={profile || { plan: 'free', credits: 0, email: user.email }} />
}
