import { useEffect, useMemo, useState } from 'react'
import { ImagePlus, Lock, Trash2 } from 'lucide-react'
import { downscale, photoStore, type Pose, type ProgressPhoto } from '@/services/photoStore'
import { Button, Card, CardBody, CardHeader, EmptyState, Field, Input, Select } from '@/components/ui'
import { shortDate, todayISO, uid } from '@/lib/utils'

const POSES: Pose[] = ['front', 'side', 'back']

function useObjectUrl(blob: Blob | undefined) {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  return url
}

function Photo({ p, onDelete }: { p: ProgressPhoto; onDelete?: () => void }) {
  const url = useObjectUrl(p.blob)
  return (
    <figure className="relative overflow-hidden rounded-lg border border-border">
      {url && <img src={url} alt={`${p.pose} photo from ${shortDate(p.date)}`} className="aspect-[3/4] w-full object-cover" />}
      <figcaption className="flex items-center justify-between gap-1 px-2 py-1.5 text-[11px] text-muted">
        <span className="truncate capitalize">{shortDate(p.date)} · {p.pose}</span>
        {onDelete && <button type="button" aria-label={`Delete ${p.pose} photo from ${shortDate(p.date)}`} onClick={onDelete} className="cursor-pointer hover:text-danger"><Trash2 className="size-3.5" /></button>}
      </figcaption>
    </figure>
  )
}

export function ProgressPhotos({ resize = downscale }: { resize?: (f: Blob) => Promise<Blob> }) {
  const [photos, setPhotos] = useState<ProgressPhoto[]>([])
  const [date, setDate] = useState(todayISO())
  const [pose, setPose] = useState<Pose>('front')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [compare, setCompare] = useState<{ pose: Pose; a: string; b: string } | null>(null)

  const reload = () => photoStore.list().then(setPhotos).catch((e: Error) => setError(e.message))
  useEffect(() => { void reload() }, [])

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    if (!file.type.startsWith('image/')) return setError('Choose an image file.')
    if (file.size > 25 * 1024 * 1024) return setError('That image is larger than 25 MB.')
    setBusy(true)
    try {
      const blob = await resize(file)
      await photoStore.add({ id: uid(), date, pose, note: '', blob, createdAt: new Date().toISOString() })
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the photo.')
    } finally {
      setBusy(false)
    }
  }
  const del = async (id: string) => { await photoStore.remove(id); await reload() }

  const dates = [...new Set(photos.map((p) => p.date))]
  const forPose = (d: string, ps: Pose) => photos.find((p) => p.date === d && p.pose === ps)
  const startCompare = () => setCompare({ pose: 'front', a: dates[dates.length - 1], b: dates[0] })

  return (
    <Card>
      <CardHeader title="Progress photos" subtitle="Same pose, same light, same time of day makes changes easier to see." />
      <CardBody className="space-y-4">
        <p className="flex items-center gap-1.5 text-xs text-muted"><Lock className="size-3.5" />Photos stay on this device. They are never uploaded or synced.</p>
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Date" htmlFor="ph-date"><Input id="ph-date" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Pose" htmlFor="ph-pose"><Select id="ph-pose" value={pose} onChange={(e) => setPose(e.target.value as Pose)}>{POSES.map((p) => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</Select></Field>
          <label className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-black ${busy ? 'opacity-60' : ''}`}>
            <ImagePlus className="size-4" />{busy ? 'Saving…' : 'Add photo'}
            <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Add progress photo" disabled={busy} onChange={onFile} />
          </label>
        </div>
        {error && <p className="text-xs text-danger" role="alert">{error}</p>}

        {photos.length === 0 ? <EmptyState icon={<ImagePlus />} title="No photos yet" body="Take a front, side and back photo today, then again every few weeks." /> : (
          <>
            {dates.length >= 2 && !compare && <Button size="sm" variant="outline" onClick={startCompare}>Compare two dates</Button>}
            {compare && (
              <div className="space-y-3 rounded-lg border border-border p-3">
                <div className="grid grid-cols-3 gap-2">
                  <Select aria-label="Compare pose" value={compare.pose} onChange={(e) => setCompare({ ...compare, pose: e.target.value as Pose })}>{POSES.map((p) => <option key={p} value={p}>{p}</option>)}</Select>
                  <Select aria-label="Before date" value={compare.a} onChange={(e) => setCompare({ ...compare, a: e.target.value })}>{dates.map((d) => <option key={d} value={d}>{shortDate(d)}</option>)}</Select>
                  <Select aria-label="After date" value={compare.b} onChange={(e) => setCompare({ ...compare, b: e.target.value })}>{dates.map((d) => <option key={d} value={d}>{shortDate(d)}</option>)}</Select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[compare.a, compare.b].map((d, i) => {
                    const p = forPose(d, compare.pose)
                    return p ? <Photo key={i} p={p} /> : <div key={i} className="flex aspect-[3/4] items-center justify-center rounded-lg border border-dashed border-border p-2 text-center text-xs text-muted">No {compare.pose} photo on {shortDate(d)}</div>
                  })}
                </div>
                <Button size="sm" variant="ghost" onClick={() => setCompare(null)}>Close comparison</Button>
              </div>
            )}
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {photos.map((p) => <Photo key={p.id} p={p} onDelete={() => void del(p.id)} />)}
            </div>
          </>
        )}
      </CardBody>
    </Card>
  )
}
