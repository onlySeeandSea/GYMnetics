import { describe, expect, it } from 'vitest'
import { buildServiceWorker, versionOf } from '../serviceWorker'

describe('service worker builder', () => {
  const sw = buildServiceWorker(['assets/app-abc.js', 'index.html', './assets/app-abc.js', 'icons/icon-192.png'], 'v1')
  const precache = JSON.parse(sw.match(/const PRECACHE = (\[.*\])/)![1]) as string[]

  it('precaches the app shell once per file, relative to the app folder', () => {
    expect(precache).toEqual(['./', './assets/app-abc.js', './icons/icon-192.png', './index.html'])
  })
  it('never caches API calls or other sites, and waits for the user before updating', () => {
    expect(sw).toContain("url.pathname.includes('/api/')")
    expect(sw).toContain('url.origin !== self.location.origin')
    expect(sw).toContain("event.data === 'SKIP_WAITING'")
    expect(sw).not.toMatch(/install[^]*skipWaiting\(\)[^]*activate/)
  })
  it('versions caches by content', () => {
    expect(sw).toContain('const VERSION = "v1"')
    expect(versionOf(['a', 'b'])).toBe(versionOf(['a', 'b']))
    expect(versionOf(['a', 'b'])).not.toBe(versionOf(['a', 'c']))
  })
})
