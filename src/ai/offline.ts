import type { Activity, QuestionKind } from '../types'
import { goodbyeMessage, welcomeMessage } from '../messages'

/**
 * What the assistant can still do when no AI model can answer: a few plain-English commands, read by rules and applied through the same tools the AI uses.
 * It is far less flexible than the AI (English only, fixed phrasings), but it keeps the editing chat usable.
 */

export interface OfflineCall {
  name: string
  args: Record<string, unknown>
  /** What it did, in the assistant's words. */
  done: string
  /** Nothing to run: the request names something that isn't there, and `done` says so. */
  skip?: boolean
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

/** What the summary commands can change, longest names first: "welcome title" is not the welcome paragraph. */
const FIELDS: { words: string; field: 'name' | 'goal' | 'audience_description' | 'welcome_title' | 'welcome' | 'goodbye_title' | 'goodbye'; label: string }[] = [
  { words: 'welcome (?:message |card )?(?:title|header|heading)', field: 'welcome_title', label: 'welcome title' },
  { words: 'goodbye (?:message |card )?(?:title|header|heading)|thank[- ]you (?:title|header|heading)', field: 'goodbye_title', label: 'goodbye title' },
  { words: 'welcome (?:message|paragraph|text|body|copy|description)|welcome', field: 'welcome', label: 'welcome message' },
  { words: 'goodbye (?:message|paragraph|text|body|copy)|goodbye|thank[- ]you message', field: 'goodbye', label: 'goodbye message' },
  { words: 'research goal|goal|objective', field: 'goal', label: 'research goal' },
  { words: 'target audience|audience profile|audience', field: 'audience_description', label: 'audience profile' },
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

/** What the commands in one request have done so far, so a later command counts from what the earlier ones left. */
interface State {
  /** The activity as it was when the request came (the messages are written from its goal, audience, method and length). */
  activity: Activity
  options: string[][]
  contexts: string[]
  welcome: string
  goodbye: string
}

const stateOf = (a: Activity): State => ({ activity: a, options: a.questions.map((q) => [...q.options]), contexts: a.questions.map((q) => q.aiContext), welcome: a.welcome ?? '', goodbye: a.goodbye ?? '' })

/** A choice named by its number ("2", "last") or by its words ("Other"), found among a question's choices. */
function findChoice(options: string[], ref: string): number {
  const r = clean(ref)
  if (/^\d+$/.test(r)) return Number(r) - 1
  if (/^first$/i.test(r)) return 0
  if (/^last$/i.test(r)) return options.length - 1
  const exact = options.findIndex((o) => o.trim().toLowerCase() === r.toLowerCase())
  if (exact >= 0) return exact
  const partial = options.flatMap((o, i) => (o.toLowerCase().includes(r.toLowerCase()) ? [i] : []))
  return partial.length === 1 ? partial[0] : -1
}

const movedTo = (position: string, count: number): number | undefined => {
  const p = position.toLowerCase()
  if (/^\d+$/.test(p)) return Number(p)
  return /top|beginning|start|first/.test(p) ? 1 : /end|bottom|last/.test(p) ? count : undefined
}

/** Reads one request ("add a rating question about delivery", "delete question 3") into the tool calls it stands for. */
function interpretLine(line: string, state: State): OfflineCall[] {
  const text = line.trim().replace(/^(?:please|can you|could you|i want you to|i'd like you to|go ahead and)\s+/i, '').replace(/[.!]+$/, '')
  const count = state.options.length
  const exists = (n: number | undefined): n is number => n !== undefined && n >= 1 && n <= count
  const number = '(\\d+|first|last)'

  // Add a question: "add a rating question about delivery", "add a question: Why did you cancel?", "add a single choice question about price with options cheap, fair, expensive".
  const add = text.match(/^(?:add|create|include|insert|write)\s+(?:a|an|one|another|a new|new)?\s*(?:new\s+)?(.*?)\bquestion\b\s*(.*)$/i)
  // "add the choice Cheap to question 2" is about a choice of a question, not a new question: only a question type may come before the word.
  const head = add?.[1].trim() ?? ''
  if (add && (!head || (kindIn(head) && head.split(/\s+/).length <= 4 && !/\bto\b/i.test(head)))) {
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

  const duplicate = text.match(new RegExp(`^(?:duplicate|copy|clone)\\s+(?:the\\s+)?question\\s+${number}$`, 'i')) ?? text.match(/^(?:duplicate|copy|clone)\s+the\s+(first|last)\s+question$/i)
  if (duplicate) {
    const n = numberFrom(duplicate[1], count)
    return exists(n) ? [{ name: 'duplicate_question', args: { number: n }, done: `Duplicated question ${n}: the copy is question ${n + 1}.` }] : []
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

  // The context for the AI moderator: "add context for AI to question 2: listen for price", "set the AI context of question 1 to …". "add" continues what is there; the others replace it.
  const context = text.match(new RegExp(`^(add|set|write|change|update)\\s+(?:the\\s+)?(?:ai\\s+)?context(?:\\s+for\\s+(?:the\\s+)?ai(?:\\s+moderator)?)?\\s+(?:for|of|on|to|in)\\s+question\\s+${number}\\s*(?:to|as|:|-|saying|with)?\\s*(.+)$`, 'i'))
  if (context) {
    const n = numberFrom(context[2], count)
    const value = clean(context[3])
    if (!exists(n) || !value) return []
    const current = state.contexts[n - 1]?.trim()
    const appending = /^add$/i.test(context[1]) && !!current
    const next = appending ? `${current.replace(/[.]*$/, '.')} ${sentence(value)}${/[.!?]$/.test(value) ? '' : '.'}` : `${sentence(value)}${/[.!?]$/.test(value) ? '' : '.'}`
    return [{ name: 'update_question', args: { number: n, ai_context: next }, done: `${appending ? 'Added to' : 'Set'} the context for AI on question ${n}.` }]
  }

  const reword = text.match(new RegExp(`^(?:change|rename|reword|rephrase|update|edit|replace|set)\\s+(?:the\\s+)?(?:text|wording|title)?\\s*(?:of\\s+)?question\\s+${number}\\s*(?:text|wording)?\\s*(?:to|as|with|:)\\s+(.+)$`, 'i'))
  if (reword) {
    const n = numberFrom(reword[1], count)
    const qText = asQuestion(reword[2])
    return exists(n) ? [{ name: 'update_question', args: { number: n, text: qText }, done: `Changed question ${n} to “${qText}”.` }] : []
  }

  const setOptions = text.match(new RegExp(`^(?:set|change|update|replace)\\s+(?:the\\s+)?(?:options|choices)\\s+(?:of|for|on|in)\\s+question\\s+${number}\\s+(?:to|as|with|:)\\s+(.+)$`, 'i'))
  if (setOptions) {
    const n = numberFrom(setOptions[1], count)
    const options = list(setOptions[2])
    return exists(n) && options.length >= 2 ? [{ name: 'update_question', args: { number: n, options }, done: `Set the choices of question ${n} to ${options.join(', ')}.` }] : []
  }

  // One choice with its exact words (they may hold commas): "add the choice “Other, please specify” to question 3", "add a choice Cheap to question 2 at position 1".
  const addChoice = text.match(new RegExp(`^add\\s+(?:a\\s+|an\\s+|the\\s+|one\\s+)?(?:new\\s+)?(?:choice|option|answer)\\b\\s*(?:called|named|saying|reading|with(?:\\s+the)?\\s+text|with)?\\s*[:\\-]?\\s*(.+?)\\s+to\\s+question\\s+${number}(?:\\s+(?:at|in)\\s+position\\s+(\\d+)|\\s+as\\s+the\\s+(first|last)\\s+(?:choice|option))?$`, 'i'))
  if (addChoice) {
    const n = numberFrom(addChoice[2], count)
    const value = clean(addChoice[1])
    if (!exists(n) || !value) return []
    const current = state.options[n - 1].filter(Boolean)
    if (current.some((o) => o.trim().toLowerCase() === value.toLowerCase())) return [{ name: '', args: {}, skip: true, done: `Question ${n} already has the choice “${value}”.` }]
    const at = addChoice[3] ? Math.max(0, Math.min(Number(addChoice[3]) - 1, current.length)) : /^first$/i.test(addChoice[4] ?? '') ? 0 : current.length
    const options = [...current.slice(0, at), value, ...current.slice(at)]
    return [{ name: 'update_question', args: { number: n, options }, done: `Added the choice “${value}” to question ${n}${at === 0 && current.length ? ' as the first choice' : ''}.` }]
  }
  // Several at once: "add the options cheap, fair and expensive to question 4".
  const addOptions = text.match(new RegExp(`^add\\s+(?:the\\s+)?(?:options|choices)\\s+(.+?)\\s+to\\s+question\\s+${number}$`, 'i'))
  if (addOptions) {
    const n = numberFrom(addOptions[2], count)
    const more = list(addOptions[1])
    const current = exists(n) ? state.options[n - 1].filter(Boolean) : []
    return exists(n) && more.length ? [{ name: 'update_question', args: { number: n, options: [...current, ...more] }, done: `Added ${more.join(', ')} to question ${n}.` }] : []
  }

  const removeChoice = text.match(new RegExp(`^(?:remove|delete|drop|take out|get rid of)\\s+(?:the\\s+)?(?:choice|option|answer)\\s+(.+?)\\s+(?:from|of|in)\\s+question\\s+${number}$`, 'i'))
  if (removeChoice) {
    const n = numberFrom(removeChoice[2], count)
    if (!exists(n)) return []
    const current = state.options[n - 1].filter(Boolean)
    const at = findChoice(current, removeChoice[1])
    if (at < 0 || at >= current.length) return [{ name: '', args: {}, skip: true, done: `I couldn’t find the choice “${clean(removeChoice[1])}” on question ${n}.` }]
    const options = current.filter((_, i) => i !== at)
    return [{ name: 'update_question', args: { number: n, options }, done: `Removed the choice “${current[at]}” from question ${n}.` }]
  }

  // Reorder a choice: "move choice 3 to position 1 in question 2", "move the choice Other to the end in question 4", "move choice Price up in question 1".
  const choiceFirst = text.match(new RegExp(`^move\\s+(?:the\\s+)?(?:choice|option|answer)\\s+(.+?)\\s+(?:in|of|on|from|for)\\s+question\\s+${number}\\s+(?:to\\s+(?:position\\s+)?(\\d+|the\\s+(?:top|beginning|start|end|bottom|first|last))|(up|down))$`, 'i'))
  const questionFirst = choiceFirst ? null : text.match(new RegExp(`^move\\s+(?:the\\s+)?(?:choice|option|answer)\\s+(.+?)\\s+(?:to\\s+(?:position\\s+)?(\\d+|the\\s+(?:top|beginning|start|end|bottom|first|last))|(up|down))\\s+(?:in|of|on|for)\\s+question\\s+${number}$`, 'i'))
  if (choiceFirst || questionFirst) {
    const [ref, questionNumber, position, direction] = choiceFirst ? [choiceFirst[1], choiceFirst[2], choiceFirst[3], choiceFirst[4]] : [questionFirst![1], questionFirst![4], questionFirst![2], questionFirst![3]]
    const n = numberFrom(questionNumber, count)
    if (!exists(n)) return []
    const current = state.options[n - 1].filter(Boolean)
    const from = findChoice(current, ref)
    if (from < 0 || from >= current.length) return [{ name: '', args: {}, skip: true, done: `I couldn’t find the choice “${clean(ref)}” on question ${n}.` }]
    const to = position ? movedTo(position, current.length) : direction?.toLowerCase() === 'up' ? from : from + 2
    if (to === undefined || to < 1 || to > current.length || to - 1 === from) return []
    const options = [...current]
    const [item] = options.splice(from, 1)
    options.splice(to - 1, 0, item)
    return [{ name: 'update_question', args: { number: n, options }, done: `Moved the choice “${item}” to position ${to} in question ${n}.` }]
  }

  const followUps = text.match(new RegExp(`^(?:set|change|update)\\s+(?:the\\s+)?follow[- ]?ups?\\s+(?:of|for|on|in)\\s+question\\s+${number}\\s+to\\s+(\\d)$`, 'i')) ?? text.match(new RegExp(`^ask\\s+up\\s+to\\s+(\\d)\\s+follow[- ]?ups?\\s+(?:on|for|in)\\s+question\\s+${number}$`, 'i'))
  if (followUps) {
    const askedFirst = /^ask/i.test(text)
    const n = numberFrom(askedFirst ? followUps[2] : followUps[1], count)
    const value = Number(askedFirst ? followUps[1] : followUps[2])
    return exists(n) ? [{ name: 'update_question', args: { number: n, follow_ups: value }, done: `Set question ${n} to ask up to ${value} follow-ups.` }] : []
  }

  // Randomization of the questions.
  const randomize =
    text.match(/^(?:turn|switch|set)\s+(on|off)\s+(?:the\s+)?(?:question\s+)?randomi[sz](?:ation|e)(?:\s+(?:of\s+)?(?:the\s+)?(?:questions?(?:\s+order)?|order))?$/i) ??
    text.match(/^(enable|disable)\s+(?:the\s+)?(?:question\s+)?randomi[sz]ation$/i) ??
    text.match(/^(randomi[sz]e)\s+(?:the\s+)?(?:order of\s+(?:the\s+)?)?questions$/i) ??
    text.match(/^(stop|don['’]t|do not)\s+randomi[sz](?:e|ing)\s+(?:the\s+)?questions$/i)
  if (randomize) {
    const on = /^(on|enable|randomi[sz]e)$/i.test(randomize[1])
    return [{ name: 'update_settings', args: { randomize_questions: on }, done: `Turned question randomization ${on ? 'on' : 'off'}.` }]
  }

  // Write the welcome or goodbye message from the template: "write the welcome message", "rewrite the goodbye message from the template".
  const template = text.match(/^(?:write|generate|create|draft|rewrite|redo|reset|fill in|use the template for)\s+(?:me\s+)?(?:a\s+|the\s+)?(welcome|goodbye)\s*(?:message|paragraph|text)?(?:\s+(?:from|using|with)\s+(?:the\s+)?template)?$/i)
  if (template) {
    const which = template[1].toLowerCase()
    const message = which === 'welcome' ? welcomeMessage(state.activity) : goodbyeMessage(state.activity)
    return [{ name: 'update_summary', args: { [`${which}_title`]: message.title, [which]: message.body }, done: `Wrote the ${which} message (title and paragraph) from the template, using your research goal, audience and method.` }]
  }

  // Add to the end of the welcome or goodbye message.
  const append = text.match(/^add\s+(.+?)\s+to\s+the\s+(welcome|goodbye)\s+(?:message|paragraph|text)$/i)
  if (append) {
    const field = append[2].toLowerCase() === 'welcome' ? 'welcome' : 'goodbye'
    const addition = sentence(clean(append[1]))
    const current = (field === 'welcome' ? state.welcome : state.goodbye).trim()
    return [{ name: 'update_summary', args: { [field]: current ? `${current}\n\n${addition}${/[.!?]$/.test(addition) ? '' : '.'}` : addition }, done: `Added to the ${field} message.` }]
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
  const state = stateOf(activity)
  const calls: OfflineCall[] = []
  for (const line of request.split(/\n|;|(?<=[.!?])\s+(?=[A-Z])/).map((l) => l.trim()).filter(Boolean)) {
    for (const c of interpretLine(withDigits(line), state)) {
      calls.push(c)
      if (c.skip) continue
      // Later commands in the same request count from what the earlier ones leave behind.
      const n = Number(c.args.number)
      if (c.name === 'add_question') {
        state.options.push((c.args.options as string[] | undefined) ?? [])
        state.contexts.push('')
      }
      if (c.name === 'delete_question') {
        state.options.splice(n - 1, 1)
        state.contexts.splice(n - 1, 1)
      }
      if (c.name === 'duplicate_question') {
        state.options.splice(n, 0, [...state.options[n - 1]])
        state.contexts.splice(n, 0, state.contexts[n - 1])
      }
      if (c.name === 'move_question') {
        const [o] = state.options.splice(n - 1, 1)
        const [x] = state.contexts.splice(n - 1, 1)
        state.options.splice(Number(c.args.to) - 1, 0, o)
        state.contexts.splice(Number(c.args.to) - 1, 0, x)
      }
      if (c.name === 'update_question' && Array.isArray(c.args.options)) state.options[n - 1] = c.args.options as string[]
      if (c.name === 'update_question' && typeof c.args.ai_context === 'string') state.contexts[n - 1] = c.args.ai_context
      if (c.name === 'update_summary' && typeof c.args.welcome === 'string') state.welcome = c.args.welcome
      if (c.name === 'update_summary' && typeof c.args.goodbye === 'string') state.goodbye = c.args.goodbye
    }
  }
  return calls
}

/** What the assistant says when the AI is out and the request isn't one of the commands it can read. */
export const OFFLINE_HELP =
  'I couldn’t make that change. Try one of these, for example: “add a rating question about delivery”, “duplicate question 2”, “delete question 3”, “move question 2 to position 4”, “change question 1 to Why did you cancel?”, “make question 2 an open question”, “add the choice Other to question 3”, “remove the choice Cheap from question 3”, “move choice 3 to position 1 in question 3”, “turn on randomization”, “add context for AI to question 1: listen for the main reason”, “change the welcome title to Hello”, or “change the audience to US adults”.'
