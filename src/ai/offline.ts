import type { Activity, QuestionKind } from '../types'

/**
 * What the assistant can still do when no AI model can answer: a few plain-English commands, read by rules and applied through the same tools the AI uses.
 * It is far less flexible than the AI (English only, fixed phrasings), but it keeps the editing chat usable.
 */

export interface OfflineCall {
  name: string
  args: Record<string, unknown>
  /** What it did, in the assistant's words. */
  done: string
}

/** The phrasings that name a question type. */
const KINDS: { kind: QuestionKind; words: string }[] = [
  { kind: 'select-multiple', words: 'multiple[- ]choice|multi[- ]select|select[- ]multiple|select all that apply|checkbox(?:es)?|multi[- ]choice' },
  { kind: 'select-one', words: 'single[- ]choice|single[- ]select|select[- ]one|one[- ]choice|choice|multiple[- ]choice single' },
  { kind: 'ranking', words: 'ranking|rank(?:ed)?|rank[- ]order' },
  { kind: 'rating', words: 'rating(?: scale)?|scale|likert|stars?' },
  { kind: 'open-end', words: 'open[- ]ended|open[- ]end|open|free[- ]text|text' },
]
const kindPattern = KINDS.map((k) => `(?<${k.kind.replace('-', '_')}>${k.words})`).join('|')
const kindIn = (text: string): QuestionKind | undefined => {
  const m = text.match(new RegExp(`\\b(?:${kindPattern})\\b`, 'i'))
  return m?.groups ? KINDS.find((k) => m.groups![k.kind.replace('-', '_')] !== undefined)?.kind : undefined
}

const FIELDS: { words: string; field: 'name' | 'goal' | 'audience_description' | 'welcome' | 'goodbye'; label: string }[] = [
  { words: 'research goal|goal|objective', field: 'goal', label: 'research goal' },
  { words: 'target audience|audience', field: 'audience_description', label: 'target audience' },
  { words: 'welcome message|welcome', field: 'welcome', label: 'welcome message' },
  { words: 'goodbye message|goodbye|thank[- ]you message', field: 'goodbye', label: 'goodbye message' },
  { words: 'activity name|name|title', field: 'name', label: 'name' },
]

const clean = (s: string) => s.trim().replace(/^["“'‘]+|["”'’]+$/g, '').replace(/[.]+$/, '').trim()
const sentence = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`
const list = (s: string) => clean(s).split(/\s*(?:,|;|\bor\b|\band\b|\|)\s*/i).map(clean).filter(Boolean)
const asQuestion = (s: string) => {
  const t = sentence(clean(s))
  return /[?]$/.test(t) ? t : `${t}?`
}

/** Question text for "add a question about price": a topic becomes a question about it, a full sentence is kept. */
function questionTextFrom(rest: string, lead: string): string {
  const text = clean(rest)
  if (/^(?:about|regarding|on|around)$/i.test(lead.trim())) return `What do you think about ${text}?`
  return asQuestion(text)
}

const numberFrom = (word: string, count: number): number | undefined => {
  if (/^\d+$/.test(word)) return Number(word)
  if (/^first$/i.test(word)) return 1
  if (/^last$/i.test(word)) return count
  return undefined
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const ORDINAL_WORDS = ['zeroth', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth']
const numberWord = '(' + NUMBER_WORDS.slice(1).join('|') + ')'
const ordinalWord = '(' + ORDINAL_WORDS.slice(1).join('|') + ')'

/** Numbers written as words become digits where a command names a question or a position: "question three", "the second question", "to position four". "first" and "last" stay as they are for "the last question". */
function withDigits(line: string): string {
  return line
    .replace(new RegExp(`\\bthe\\s+${ordinalWord}\\s+question\\b`, 'gi'), (_, w: string) => (w.toLowerCase() === 'first' ? 'the first question' : `question ${ORDINAL_WORDS.indexOf(w.toLowerCase())}`))
    .replace(new RegExp(`\\b(question|position|follow[- ]?ups?\\s+(?:of|for|on|in)\\s+question)\\s+${numberWord}\\b`, 'gi'), (_, lead: string, w: string) => `${lead} ${NUMBER_WORDS.indexOf(w.toLowerCase())}`)
    .replace(new RegExp(`\\bto\\s+${numberWord}$`, 'i'), (_, w: string) => `to ${NUMBER_WORDS.indexOf(w.toLowerCase())}`)
}

/** Reads one request ("add a rating question about delivery", "delete question 3") into the tool calls it stands for. */
function interpretLine(line: string, activity: Activity): OfflineCall[] {
  const text = line.trim().replace(/^(?:please|can you|could you|i want you to|i'd like you to|go ahead and)\s+/i, '').replace(/[.!]+$/, '')
  const count = activity.questions.length
  const exists = (n: number | undefined): n is number => n !== undefined && n >= 1 && n <= count
  const number = '(\\d+|first|last)'

  // Add a question: "add a rating question about delivery", "add a question: Why did you cancel?", "add a single choice question about price with options cheap, fair, expensive".
  const add = text.match(/^(?:add|create|include|insert|write)\s+(?:a|an|one|another|a new|new)?\s*(?:new\s+)?(.*?)\bquestion\b\s*(.*)$/i)
  if (add) {
    const kind = kindIn(add[1])
    let rest = add[2].trim()
    let options: string[] | undefined
    const withOptions = rest.match(/^(.*?)(?:\s*[:,-]?\s*(?:with\s+)?(?:the\s+)?options?\s*[:=]?\s*)(.+)$/i)
    if (withOptions && /options?/i.test(rest)) {
      rest = withOptions[1].trim()
      options = list(withOptions[2])
    }
    const lead = rest.match(/^(about|regarding|on|around|asking|that asks|to ask|asking about|:|-)\s*/i)
    const body = rest.replace(/^(about|regarding|on|around|asking about|asking|that asks|to ask|:|-)\s*/i, '')
    if (clean(body)) {
      const qText = questionTextFrom(body, lead?.[1] ?? '')
      const chosen: QuestionKind = kind ?? (options?.length ? 'select-one' : 'open-end')
      return [{ name: 'add_question', args: { kind: chosen, text: qText, ...(options?.length ? { options } : {}) }, done: `Added a question: “${qText}”.` }]
    }
    return []
  }

  const del = text.match(new RegExp(`^(?:delete|remove|drop|get rid of)\\s+(?:the\\s+)?question\\s+${number}$`, 'i')) ?? text.match(/^(?:delete|remove|drop|get rid of)\s+the\s+(first|last)\s+question$/i)
  if (del) {
    const n = numberFrom(del[1], count)
    return exists(n) ? [{ name: 'delete_question', args: { number: n }, done: `Deleted question ${n}.` }] : []
  }

  const move = text.match(new RegExp(`^move\\s+(?:the\\s+)?question\\s+${number}\\s+(?:to\\s+(?:position\\s+|be\\s+question\\s+)?${number}|(up|down)|to the (top|beginning|start|end|bottom))$`, 'i'))
  if (move) {
    const n = numberFrom(move[1], count)
    const to = move[2] ? numberFrom(move[2], count) : move[3]?.toLowerCase() === 'up' ? (n ?? 1) - 1 : move[3]?.toLowerCase() === 'down' ? (n ?? 1) + 1 : /top|beginning|start/i.test(move[4] ?? '') ? 1 : count
    return exists(n) && exists(to) && n !== to ? [{ name: 'move_question', args: { number: n, to }, done: `Moved question ${n} to position ${to}.` }] : []
  }

  const retype = text.match(new RegExp(`^(?:make|change|turn|convert|set)\\s+(?:the\\s+)?(?:type of\\s+)?question\\s+${number}\\s+(?:into|to be|to|as)?\\s*(?:an?\\s+)?(.+)$`, 'i'))
  if (retype && kindIn(retype[2]) && retype[2].trim().split(/\s+/).length <= 4) {
    const n = numberFrom(retype[1], count)
    const kind = kindIn(retype[2])!
    return exists(n) ? [{ name: 'change_question_type', args: { number: n, kind }, done: `Changed question ${n} to ${retype[2].replace(/^(?:an?\s+)/i, '').trim()}.` }] : []
  }

  const reword = text.match(new RegExp(`^(?:change|rename|reword|rephrase|update|edit|replace|set)\\s+(?:the\\s+)?(?:text|wording|title)?\\s*(?:of\\s+)?question\\s+${number}\\s*(?:text|wording)?\\s*(?:to|as|with|:)\\s+(.+)$`, 'i'))
  if (reword) {
    const n = numberFrom(reword[1], count)
    const qText = asQuestion(reword[2])
    return exists(n) ? [{ name: 'update_question', args: { number: n, text: qText }, done: `Changed question ${n} to “${qText}”.` }] : []
  }

  const setOptions = text.match(new RegExp(`^(?:set|change|update|replace)\\s+(?:the\\s+)?options\\s+(?:of|for|on|in)\\s+question\\s+${number}\\s+(?:to|as|with|:)\\s+(.+)$`, 'i'))
  if (setOptions) {
    const n = numberFrom(setOptions[1], count)
    const options = list(setOptions[2])
    return exists(n) && options.length >= 2 ? [{ name: 'update_question', args: { number: n, options }, done: `Set the options of question ${n} to ${options.join(', ')}.` }] : []
  }
  const addOptions = text.match(new RegExp(`^add\\s+(?:the\\s+)?options?\\s+(.+?)\\s+to\\s+question\\s+${number}$`, 'i'))
  if (addOptions) {
    const n = numberFrom(addOptions[2], count)
    const more = list(addOptions[1])
    const current = exists(n) ? activity.questions[n - 1].options.filter(Boolean) : []
    return exists(n) && more.length ? [{ name: 'update_question', args: { number: n, options: [...current, ...more] }, done: `Added ${more.join(', ')} to question ${n}.` }] : []
  }

  const followUps = text.match(new RegExp(`^(?:set|change|update)\\s+(?:the\\s+)?follow[- ]?ups?\\s+(?:of|for|on|in)\\s+question\\s+${number}\\s+to\\s+(\\d)$`, 'i')) ?? text.match(new RegExp(`^ask\\s+up\\s+to\\s+(\\d)\\s+follow[- ]?ups?\\s+(?:on|for|in)\\s+question\\s+${number}$`, 'i'))
  if (followUps) {
    const askedFirst = /^ask/i.test(text)
    const n = numberFrom(askedFirst ? followUps[2] : followUps[1], count)
    const value = Number(askedFirst ? followUps[1] : followUps[2])
    return exists(n) ? [{ name: 'update_question', args: { number: n, follow_ups: value }, done: `Set question ${n} to ask up to ${value} follow-ups.` }] : []
  }

  const summary = text.match(new RegExp(`^(?:change|set|update|rewrite|make|replace)\\s+(?:the\\s+)?(${FIELDS.map((f) => f.words).join('|')})\\s*(?:to|as|:|should be|is)\\s+(.+)$`, 'i'))
  if (summary) {
    const field = FIELDS.find((f) => new RegExp(`^(?:${f.words})$`, 'i').test(summary[1].trim()))
    const value = clean(summary[2])
    return field && value ? [{ name: 'update_summary', args: { [field.field]: value }, done: `Changed the ${field.label}.` }] : []
  }
  return []
}

/** The calls a request stands for (one request per line or sentence), or none when nothing in it is a command the rules know. */
export function interpretRequest(request: string, activity: Activity): OfflineCall[] {
  let working = activity
  const calls: OfflineCall[] = []
  for (const line of request.split(/\n|;|(?<=[.!?])\s+(?=[A-Z])/).map((l) => l.trim()).filter(Boolean)) {
    const found = interpretLine(withDigits(line), working)
    for (const c of found) {
      calls.push(c)
      // Later commands in the same request count from the numbering the earlier ones leave behind.
      if (c.name === 'add_question') working = { ...working, questions: [...working.questions, { ...(working.questions[0] ?? {}) } as Activity['questions'][number]] }
      if (c.name === 'delete_question') working = { ...working, questions: working.questions.filter((_, i) => i !== Number(c.args.number) - 1) }
    }
  }
  return calls
}

/** What the assistant says when the AI is out and the request isn't one of the commands it can read. */
export const OFFLINE_HELP =
  'I couldn’t make that change. Try one of these, for example: “add a rating question about delivery”, “add a single choice question about price with options cheap, fair, expensive”, “delete question 3”, “move question 2 to position 4”, “change question 1 to Why did you cancel?”, “make question 2 an open question”, “set the options of question 3 to red, green, blue”, “set the follow-ups of question 1 to 2”, or “change the audience to US adults”.'
