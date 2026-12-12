import '@testing-library/jest-dom/vitest'
import { readFileSync } from 'node:fs'
import { vi } from 'vitest'

// Tests read the same files the browser fetches: public/data/*.json
vi.stubGlobal('fetch', async (url: string) => {
  const name = String(url).split('/data/')[1]
  try {
    const text = readFileSync(`public/data/${name}`, 'utf8')
    return { ok: true, status: 200, json: async () => JSON.parse(text) }
  } catch {
    return { ok: false, status: 404, json: async () => ({}) }
  }
})
