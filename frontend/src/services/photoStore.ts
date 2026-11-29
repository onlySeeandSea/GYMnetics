/**
 * Progress photos, stored only on this device in IndexedDB (too large for the synced app store, and private by
 * default). They are never uploaded. "Sign out and clear this device" and account deletion remove them.
 */

export type Pose = 'front' | 'side' | 'back'
export interface ProgressPhoto {
  id: string
  date: string // YYYY-MM-DD
  pose: Pose
  note: string
  blob: Blob
  createdAt: string
}

const DB = 'gymnetics-photos'
const STORE = 'photos'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('This browser can’t store photos (IndexedDB is unavailable).'))
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore(STORE, { keyPath: 'id' })
      store.createIndex('date', 'date')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Could not open photo storage.'))
  })
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode)
      const req = run(t.objectStore(STORE))
      t.oncomplete = () => resolve(req.result)
      t.onerror = () => reject(t.error ?? new Error('Photo storage failed.'))
      t.onabort = () => reject(t.error ?? new Error('Photo storage failed (the device may be out of space).'))
    })
  } finally {
    db.close()
  }
}

export const photoStore = {
  add: (p: ProgressPhoto) => tx('readwrite', (s) => s.put(p)).then(() => p),
  list: async (): Promise<ProgressPhoto[]> => {
    const all = await tx('readonly', (s) => s.getAll() as IDBRequest<ProgressPhoto[]>)
    return all.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  },
  remove: (id: string) => tx('readwrite', (s) => s.delete(id)).then(() => undefined),
  clear: () => tx('readwrite', (s) => s.clear()).then(() => undefined),
}

/** Shrink a camera photo to at most `maxSide` pixels and re-encode as JPEG (also strips EXIF location data). */
export async function downscale(file: Blob, maxSide = 1280): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * k)
  canvas.height = Math.round(bmp.height * k)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process the photo.'))), 'image/jpeg', 0.85))
}
