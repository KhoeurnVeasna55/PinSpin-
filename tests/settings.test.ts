import { beforeEach, expect, test } from 'vitest'
import { loadSettings, saveSettings, toggleSite } from '../src/shared/settings'

let store: Record<string, unknown>
beforeEach(() => {
  store = {}
  ;(globalThis as any).chrome = {
    storage: {
      local: {
        get: async (keys: Record<string, unknown>) => ({ ...keys, ...store }),
        set: async (items: Record<string, unknown>) => { Object.assign(store, items) },
      },
    },
  }
})

test('empty storage gives defaults', async () => {
  expect(await loadSettings()).toEqual({ width: 480, height: 270, rotateKey: 'r', disabledSites: [], skipSeconds: 5, siteRules: {} })
})

test('saving one field keeps the others', async () => {
  await saveSettings({ width: 640 })
  expect(await loadSettings()).toEqual({ width: 640, height: 270, rotateKey: 'r', disabledSites: [], skipSeconds: 5, siteRules: {} })
})

test('toggleSite turns a site off and back on', () => {
  const off = toggleSite([], 'www.youtube.com', false)
  expect(off).toEqual(['www.youtube.com'])
  expect(toggleSite(off, 'www.youtube.com', false)).toEqual(['www.youtube.com'])
  expect(toggleSite(off, 'www.youtube.com', true)).toEqual([])
})
