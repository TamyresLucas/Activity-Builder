import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const load = async () => {
  vi.resetModules()
  return import('../theme')
}

describe('theme', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) })
    vi.stubGlobal('document', { documentElement: { dataset: {} } })
  })
  afterEach(() => vi.unstubAllGlobals())
  it('is light until one is picked', async () => {
    ;(await load()).applyTheme()
    expect(document.documentElement.dataset.theme).toBe('light')
  })
  it('switches the page at once and is there on the next visit', async () => {
    ;(await load()).setTheme('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    delete document.documentElement.dataset.theme
    ;(await load()).applyTheme()
    expect(document.documentElement.dataset.theme).toBe('dark')
  })
})
