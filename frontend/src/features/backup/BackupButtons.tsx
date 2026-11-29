import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { useApp } from '@/store/useApp'
import { BackupError, buildBackup, describeRestore, mergeBackup, parseBackup } from '@/services/backup'
import { runSync } from '@/services/syncRunner'
import { Button } from '@/components/ui'
import { cn } from '@/lib/utils'

/**
 * Download a backup file, or restore one (merged into this device; nothing is deleted).
 * `restoreOnly` is the compact form for onboarding on a new device.
 */
export function BackupButtons({ restoreOnly = false, onRestored }: { restoreOnly?: boolean; onRestored?: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const download = () => {
    const backup = buildBackup(useApp.getState())
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }))
    a.download = `gymnetics-backup-${backup.exportedAt.slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
  }

  const restore = async (file: File) => {
    setBusy(true)
    setMsg(null)
    try {
      const backup = parseBackup(await file.text())
      // Signed in: catch up with the account first, so a newer copy from another device isn't overwritten.
      if (useApp.getState().auth) await runSync()
      const { patch, summary } = mergeBackup(useApp.getState(), backup)
      useApp.getState().applySynced(patch)
      setMsg({ ok: true, text: describeRestore(summary) })
      onRestored?.()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof BackupError ? e.message : "Couldn't read that file." })
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const input = <input ref={fileRef} type="file" accept="application/json,.json" aria-label="Backup file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void restore(f) }} />
  const status = msg && <span role="status" className={cn('block basis-full text-xs', msg.ok ? 'text-accent' : 'text-danger')}>{msg.text}</span>
  if (restoreOnly) {
    return (
      <span>
        Have a backup file? <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="font-medium text-accent cursor-pointer">{busy ? 'Restoring…' : 'Restore from backup'}</button>
        {input}{status}
      </span>
    )
  }

  return (
    <>
      <Button variant="outline" onClick={download}><Download />Download backup</Button>
      <Button variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}><Upload />{busy ? 'Restoring…' : 'Restore from backup'}</Button>
      {input}{status}
      <p className="basis-full text-[11px] text-muted">The backup has everything you've logged, your profile and settings, but not progress photos. Restoring adds to what's on this device and keeps the newer copy of anything in both.</p>
    </>
  )
}
