import Logo from '@/components/Logo'
import AuthForm from '@/components/AuthForm'
export const metadata = { title: 'Sign up' }
export default function Page() { return <main className="px-6 py-8"><Logo /><AuthForm mode="signup" /></main> }
