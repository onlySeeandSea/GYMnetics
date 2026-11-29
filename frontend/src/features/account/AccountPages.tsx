import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useApp } from '@/store/useApp'
import { Logo } from '@/components/Logo'
import { PageHeader } from '@/components/ui'
import { InstallCard } from '@/pwa/PwaBanners'
import { AccountPanel } from './AccountPanel'
import { SecurityCard } from './SecurityCard'

/** Standalone sign-in for people who already have an account (reached from onboarding). */
export function SignInPage() {
  const nav = useNavigate()
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <div className="mb-8 flex items-center justify-between"><Logo /><Link to="/onboarding" className="flex items-center gap-1 text-xs text-muted"><ArrowLeft className="size-3.5" />Back</Link></div>
      <AccountPanel onSignedIn={() => nav(useApp.getState().profile ? '/' : '/onboarding')} />
    </div>
  )
}

export function AccountPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Account & sync" subtitle="Keep your data safe and in step across devices." />
      <AccountPanel />
      <SecurityCard />
      <InstallCard />
    </div>
  )
}
