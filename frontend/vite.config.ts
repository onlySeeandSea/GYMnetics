/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import fs from 'node:fs'
import type { Plugin } from 'vite'
import { buildServiceWorker, versionOf } from './src/pwa/serviceWorker.ts'

/** Emits dist/sw.js with a precache list of every built file plus the public folder. */
function gymneticsServiceWorker(): Plugin {
  return {
    name: 'gymnetics-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const publicDir = path.resolve(import.meta.dirname, 'public')
      const publicFiles = (fs.readdirSync(publicDir, { recursive: true }) as string[])
        .filter((f) => fs.statSync(path.join(publicDir, f)).isFile())
        .map((f) => f.split(path.sep).join('/'))
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map'))
      const files = [...built, ...publicFiles, 'index.html']
      // Hashed bundle names change with the code; public files are hashed by content.
      const publicHashes = publicFiles.map((f) => `${f}:${versionOf([fs.readFileSync(path.join(publicDir, f)).toString('base64')])}`)
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: buildServiceWorker(files, versionOf([...built.sort(), ...publicHashes])) })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), gymneticsServiceWorker()],
  base: './',
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  server: { port: 5173, proxy: { '/api': 'http://localhost:8000' } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    exclude: ['e2e/**', 'node_modules/**'],
  },
})
