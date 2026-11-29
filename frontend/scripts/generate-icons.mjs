// Renders the GYMnetics mark into every PNG the PWA and the Android app need.
// Usage: node scripts/generate-icons.mjs   (uses the Playwright Chromium; CHROME_PATH overrides the browser)
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const BG = '#0a0b0d'
const GREEN = '#22c55e'
// The barbell mark from public/favicon.svg, drawn in a 64x64 box.
const GLYPH = `<path d="M14 32h6M44 32h6M20 24v16M44 24v16M24 28v8M40 28v8M24 32h16" stroke="${GREEN}" stroke-width="4" stroke-linecap="round" fill="none"/>`

/** shape: 'rounded' (favicon look), 'square' (full bleed), 'circle', 'none' (transparent). scale: glyph size vs. the 64 box. */
function svg({ shape, scale = 1, wordmark = false }) {
  const bg = shape === 'rounded' ? `<rect width="64" height="64" rx="14" fill="${BG}"/>`
    : shape === 'square' ? `<rect width="64" height="64" fill="${BG}"/>`
    : shape === 'circle' ? `<circle cx="32" cy="32" r="32" fill="${BG}"/>` : ''
  const text = wordmark ? `<text x="32" y="47" font-family="Arial, sans-serif" font-weight="700" font-size="5" fill="#e5e7eb" text-anchor="middle" letter-spacing="0.5">GYMnetics</text>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${bg}<g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${GLYPH}</g>${text}</svg>`
}

const jobs = [
  { out: 'public/icons/icon-192.png', w: 192, h: 192, svg: svg({ shape: 'rounded' }) },
  { out: 'public/icons/icon-512.png', w: 512, h: 512, svg: svg({ shape: 'rounded' }) },
  // Maskable: full-bleed background, mark inside the central 80 % safe zone.
  { out: 'public/icons/maskable-512.png', w: 512, h: 512, svg: svg({ shape: 'square', scale: 0.75 }) },
  { out: 'public/icons/apple-touch-icon.png', w: 180, h: 180, svg: svg({ shape: 'square', scale: 0.85 }) },
]

const androidRes = path.join(root, 'android/app/src/main/res')
if (fs.existsSync(androidRes)) {
  const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
  for (const [d, k] of Object.entries(densities)) {
    jobs.push({ out: `android/app/src/main/res/mipmap-${d}/ic_launcher.png`, w: 48 * k, h: 48 * k, svg: svg({ shape: 'rounded', scale: 0.9 }) })
    jobs.push({ out: `android/app/src/main/res/mipmap-${d}/ic_launcher_round.png`, w: 48 * k, h: 48 * k, svg: svg({ shape: 'circle', scale: 0.85 }) })
    // Adaptive icon foreground: 108 dp canvas, launcher masks to the central ~66 dp.
    jobs.push({ out: `android/app/src/main/res/mipmap-${d}/ic_launcher_foreground.png`, w: 108 * k, h: 108 * k, svg: svg({ shape: 'none', scale: 0.6 }) })
  }
  // Status-bar icon for reminders: white mark on transparent, 24 dp.
  for (const [d, k] of Object.entries(densities)) {
    jobs.push({ out: `android/app/src/main/res/drawable-${d}/ic_stat_gymnetics.png`, w: 24 * k, h: 24 * k, svg: svg({ shape: 'none', scale: 1.4 }).replaceAll(GREEN, '#ffffff') })
  }
  // Splash images: keep each existing file's size, mark centred on the dark background.
  for (const dir of fs.readdirSync(androidRes).filter((x) => x.startsWith('drawable'))) {
    const f = path.join(androidRes, dir, 'splash.png')
    if (!fs.existsSync(f)) continue
    const b = fs.readFileSync(f)
    const w = b.readUInt32BE(16), h = b.readUInt32BE(20)
    const side = Math.min(w, h) * 0.45
    jobs.push({ out: path.relative(root, f), w, h, html: `<div style="width:${w}px;height:${h}px;background:${BG};display:flex;align-items:center;justify-content:center"><div style="width:${side}px;height:${side}px">${svg({ shape: 'none', wordmark: true })}</div></div>` })
  }
}

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})
const page = await browser.newPage({ deviceScaleFactor: 1 })
for (const j of jobs) {
  await page.setViewportSize({ width: Math.round(j.w), height: Math.round(j.h) })
  const body = j.html ?? `<div style="width:${j.w}px;height:${j.h}px">${j.svg.replace('<svg ', `<svg width="${j.w}" height="${j.h}" `)}</div>`
  await page.setContent(`<html><body style="margin:0;background:transparent">${body}</body></html>`)
  const out = path.join(root, j.out)
  fs.mkdirSync(path.dirname(out), { recursive: true })
  await page.screenshot({ path: out, omitBackground: true, clip: { x: 0, y: 0, width: Math.round(j.w), height: Math.round(j.h) } })
}
await browser.close()
console.log(`wrote ${jobs.length} icons`)
