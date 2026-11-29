import { Download, RefreshCw } from 'lucide-react'
import { Button, Card, CardBody, CardHeader } from '@/components/ui'
import { applyUpdate, isNativeApp, promptInstall, usePwa } from './register'

/** Shown when a new release has downloaded. The running session keeps its code until the user reloads. */
export function UpdateBanner() {
  const { updateReady } = usePwa()
  if (!updateReady) return null
  return (
    <div role="status" className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 flex items-center justify-between gap-3 rounded-xl border border-accent/40 bg-surface px-4 py-3 text-sm shadow-lg lg:bottom-6 lg:left-auto lg:right-6 lg:w-96">
      <span>A new version of GYMnetics is ready.</span>
      <Button size="sm" onClick={applyUpdate}><RefreshCw />Reload</Button>
    </div>
  )
}

/** Install-as-app card for browsers that offer it (Chrome, Edge, Android). */
export function InstallCard() {
  const { canInstall, installed } = usePwa()
  if (isNativeApp()) return null
  const standalone = typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches
  return (
    <Card>
      <CardHeader title="Install the app" subtitle="Opens in its own window and works offline. Your data stays on this device until you sync." />
      <CardBody className="text-sm">
        {standalone || installed ? <p className="text-accent">GYMnetics is installed on this device.</p>
          : canInstall ? <Button onClick={() => void promptInstall()}><Download />Install GYMnetics</Button>
          : <p className="text-xs text-muted">Use your browser’s menu: “Install app” or “Add to Home Screen” (on iPhone, Share → Add to Home Screen).</p>}
      </CardBody>
    </Card>
  )
}
