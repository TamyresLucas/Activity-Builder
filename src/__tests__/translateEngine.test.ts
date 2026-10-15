import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TranslateError, decodeEntities, splitText, translateTexts } from '../translate/engine'

const reply = (translatedText: string, extra: Record<string, unknown> = {}) => ({ ok: true, status: 200, json: async () => ({ responseData: { translatedText }, responseStatus: 200, ...extra }) }) as Response

describe('splitText', () => {
  it('keeps a short text whole and splits long text at sentence ends, joining back as it was', () => {
    expect(splitText('How satisfied are you?')).toEqual({ pieces: ['How satisfied are you?'], separators: [''] })
    const sentence = 'This is one sentence that is quite long. '
    const text = sentence.repeat(20).trim()
    const { pieces, separators } = splitText(text)
    expect(pieces.length).toBeGreaterThan(1)
    expect(pieces.every((p) => p.length <= 450)).toBe(true)
    expect(pieces.map((p, i) => p + separators[i]).join('').replace(/\s+/g, ' ').trim()).toBe(text)
  })

  it('keeps line breaks and breaks a sentence with no full stops at words', () => {
    expect(splitText('First line.\n\nSecond line.').separators.join('')).toContain('\n\n')
    const long = Array.from({ length: 200 }, () => 'word').join(' ')
    expect(splitText(long).pieces.every((p) => p.length <= 450)).toBe(true)
  })
})

describe('decodeEntities', () => {
  it('decodes the characters the service sends as entities', () => {
    expect(decodeEntities('&iquest;Qu&eacute;? &#39;hola&#39; &amp; &quot;adi&oacute;s&quot;')).toBe('&iquest;Qu&eacute;? \'hola\' & "adi&oacute;s"')
    expect(decodeEntities('It&#39;s &amp; that')).toBe("It's & that")
  })
})

describe('translateTexts', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    // A tiny in-memory localStorage: the tests run without a browser.
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() })
  })

  it('translates each text, joins pieces back, and sends nothing for a text that is already remembered', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => reply(`es:${new URL(String(url)).searchParams.get('q')}`))
    const out = await translateTexts(['Hello there', 'Which one?', ''], 'en-US', 'es-ES')
    expect(out.get('Hello there')).toBe('es:Hello there')
    expect(out.get('Which one?')).toBe('es:Which one?')
    expect(out.get('')).toBe('')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(String(fetchMock.mock.calls[0][0])).toContain('langpair=en%7Ces')
    await translateTexts(['Hello there', 'Which one?'], 'en-US', 'es-ES')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('reports a used-up quota when the fallback cannot answer, and keeps what was translated before it', async () => {
    let calls = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).startsWith('/api/chat')) return { ok: false, status: 503, json: async () => ({ error: 'not_configured' }) } as Response
      calls += 1
      const q = new URL(String(url)).searchParams.get('q')!
      return q === 'Second' ? reply('MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.', { quotaFinished: true }) : reply(`es:${q}`)
    })
    await expect(translateTexts(['First', 'Second'], 'en-US', 'es-ES')).rejects.toMatchObject({ code: 'quota' })
    expect(calls).toBe(2)
    // The first one is remembered: translating it again costs nothing.
    const before = calls
    expect((await translateTexts(['First'], 'en-US', 'es-ES')).get('First')).toBe('es:First')
    expect(calls).toBe(before)
  })

  it('sends what the free service could not translate to the AI fallback, and remembers it', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).startsWith('/api/chat')) {
        const sent = JSON.parse(JSON.parse(String(init!.body)).contents[0].parts[0].text) as string[]
        return { ok: true, status: 200, json: async () => ({ text: JSON.stringify(sent.map((t) => `ai:${t}`)) }) } as Response
      }
      const q = new URL(String(url)).searchParams.get('q')!
      return q === 'Second' ? reply('MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.', { quotaFinished: true }) : reply(`es:${q}`)
    })
    const out = await translateTexts(['First', 'Second', 'Third'], 'en-US', 'es-ES')
    expect(out.get('First')).toBe('es:First')
    expect(out.get('Second')).toBe('ai:Second')
    const chatCalls = fetchMock.mock.calls.filter((c) => String(c[0]).startsWith('/api/chat'))
    expect(chatCalls).toHaveLength(1)
    expect(JSON.parse(JSON.parse(String(chatCalls[0][1]!.body)).contents[0].parts[0].text)).toEqual(expect.arrayContaining(['Second']))
    expect(JSON.parse(String(chatCalls[0][1]!.body)).systemInstruction).toContain('from English into Spanish')
    // Remembered: the next time nothing is sent anywhere.
    const calls = fetchMock.mock.calls.length
    await translateTexts(['Second'], 'en-US', 'es-ES')
    expect(fetchMock.mock.calls.length).toBe(calls)
  })

  it('reports the quota only when the AI fallback cannot answer either', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => (String(url).startsWith('/api/chat') ? ({ ok: false, status: 429, json: async () => ({ error: 'rate_limited' }) } as Response) : reply('MYMEMORY WARNING', { quotaFinished: true })))
    await expect(translateTexts(['Hello'], 'en-US', 'es-ES')).rejects.toMatchObject({ code: 'quota' })
  })

  it('reports an unreachable service', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('network'))
    await expect(translateTexts(['Hello'], 'en-US', 'es-ES')).rejects.toBeInstanceOf(TranslateError)
  })
})
