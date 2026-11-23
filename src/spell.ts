import type { Mark, ProofreadItem } from './proofread'

/**
 * Spell checking in the browser, with Hunspell dictionaries (nspell): no network, no quota, no AI. It stands in for the LanguageTool service when that one can't
 * answer (its free quota is small). It finds misspelled words only; LanguageTool also catches missing commas, and is better with names.
 */

interface Speller {
  correct(word: string): boolean
  suggest(word: string): string[]
}

const spellers = new Map<string, Promise<Speller | null>>()

/** The dictionary for a language ("en-US", "es-ES"), loaded the first time it is needed (about 0.6 to 0.9 MB, as its own chunk). */
function speller(language: string): Promise<Speller | null> {
  const code = language.toLowerCase().startsWith('es') ? 'es' : 'en'
  let loaded = spellers.get(code)
  if (!loaded) {
    loaded = (async () => {
      try {
        const { default: nspell } = await import('nspell')
        const [aff, dic] =
          code === 'es'
            ? await Promise.all([import('../node_modules/dictionary-es/index.aff?raw'), import('../node_modules/dictionary-es/index.dic?raw')])
            : await Promise.all([import('../node_modules/dictionary-en/index.aff?raw'), import('../node_modules/dictionary-en/index.dic?raw')])
        return nspell(aff.default, dic.default) as Speller
      } catch {
        return null
      }
    })()
    spellers.set(code, loaded)
  }
  return loaded
}

/** The words made by swapping two neighbouring letters ("teh" → "the"): the commonest slip, which Hunspell's own suggestions often miss. Only real words are kept. */
const swaps = (word: string, checker: Speller) => {
  const found: string[] = []
  for (let i = 0; i < word.length - 1; i++) {
    const swapped = `${word.slice(0, i)}${word[i + 1]}${word[i]}${word.slice(i + 2)}`
    if (swapped !== word && checker.correct(swapped) && !found.includes(swapped)) found.push(swapped)
  }
  return found
}

const WORD = /\p{L}[\p{L}'’-]*/gu

/** Words that are not for a spell checker: names, acronyms, placeholders, addresses, anything with digits. */
function skipped(text: string, start: number, end: number): boolean {
  const word = text.slice(start, end)
  if (word.length < 3 || /\d/.test(word)) return true
  // ACRONYMS and CamelCase names.
  if (word === word.toUpperCase() || /\p{Ll}\p{Lu}/u.test(word)) return true
  // A capitalised word inside a sentence is checked too (Megan's test, 2026-11-18: capitalised gibberish went unflagged). A name the study uses in two or more texts, or in its name,
  // is cleared afterwards by `withoutNames` in proofread.ts, so brands are not flagged.
  // [placeholders], {braces}, links and addresses.
  const open = text.lastIndexOf('[', start)
  if (open >= 0 && text.indexOf(']', start) >= end && !text.slice(open, start).includes(']')) return true
  const brace = text.lastIndexOf('{', start)
  if (brace >= 0 && text.indexOf('}', start) >= end && !text.slice(brace, start).includes('}')) return true
  const tokenStart = Math.max(text.lastIndexOf(' ', start - 1), text.lastIndexOf('\n', start - 1)) + 1
  const tokenEnd = text.slice(end).search(/\s/)
  return /[@/]|^https?:|^www\./i.test(text.slice(tokenStart, tokenEnd < 0 ? text.length : end + tokenEnd))
}

/** The misspelled words in each text, in the same shape LanguageTool's answer is read into. Empty for every text when the dictionary can't be loaded. */
export async function spellCheckTexts(items: ProofreadItem[], language: string): Promise<Record<string, Mark[]>> {
  const result: Record<string, Mark[]> = {}
  const checker = await speller(language)
  for (const item of items) {
    result[item.key] = []
    if (!checker) continue
    for (const match of item.text.matchAll(WORD)) {
      const start = match.index
      // Apostrophes and hyphens join parts of a word ("don't", "well-known"): trailing ones are not part of it.
      const word = match[0].replace(/['’-]+$/, '')
      if (!word || skipped(item.text, start, start + word.length) || checker.correct(word)) continue
      // A hyphenated word is right when each part is.
      if (word.includes('-') && word.split('-').every((part) => !part || checker.correct(part))) continue
      const suggestions = [...new Set([...swaps(word, checker), ...checker.suggest(word)])].filter((s) => !/^[a-z]/.test(word) || !/^[A-Z]/.test(s)).slice(0, 3)
      result[item.key].push({ start, end: start + word.length, message: 'Possible spelling mistake.', replacements: suggestions })
    }
  }
  return result
}
