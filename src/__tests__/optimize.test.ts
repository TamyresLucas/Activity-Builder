import { describe, expect, it } from 'vitest'
import { blankQuestion, seedActivity } from '../data/seed'
import { evaluate } from '../quality/evaluate'
import { applyEdits, canApply, noteTypeOf, NOTE_TYPES, fixTypos, newQuestionIndex, notesFor, targetLabel, typoNotes } from '../quality/optimize'
import type { Mark } from '../proofread'
import { activityReducer } from '../state/activityReducer'
import type { Activity } from '../types'
import type { Finding, Report } from '../quality/types'

const study = (): Activity => ({
  ...seedActivity(),
  dismissed: undefined,
  questions: [
    { ...blankQuestion('open-end'), id: 'a', text: 'What do you like about the app?' },
    // A choice question with one option is a Must fix.
    { ...blankQuestion('select-one'), id: 'b', text: 'Which plan do you use?', options: ['Basic'] },
    { ...blankQuestion('open-end'), id: 'c', text: 'Do you like it and would you recommend it?' },
  ],
  suggestedChanges: [{ id: 's1', key: 'q:c:text', label: 'Question 3', original: 'Do you like it and would you recommend it?', improved: 'What do you like most about it?', reason: 'Asks one thing.', size: 'major' }],
})

describe('the Optimize tab', () => {
  it('lists the notes by what they are about in study order, not by severity, with the suggestions waiting', () => {
    const a = study()
    const list = notesFor(a, evaluate(a))
    // A Must fix does not jump the queue: question 2's blocker comes after question 1's notes and before question 3's.
    const at = (target: string) => list.all.findIndex((n) => n.target === target)
    const blocker = list.all.findIndex((n) => n.kind === 'finding' && n.finding.severity === 'blocking' && n.target === 'b')
    expect(blocker).toBeGreaterThan(-1)
    if (at('a') >= 0) expect(at('a')).toBeLessThan(blocker)
    expect(blocker).toBeLessThan(at('c'))
    const ranks = list.all.map((n) => ['consent', 'welcome', 'a', 'b', 'c', 'goodbye', 'goal', 'audience', 'objectives', 'background', 'interview'].indexOf(n.target)).filter((r) => r >= 0)
    expect(ranks).toEqual([...ranks].sort((x, y) => x - y))
    // The groups follow the study: question 1 before question 3, the study-level cards after the questions.
    const order = list.groups.map((g) => g.target)
    const qa = order.indexOf('a')
    const qc = order.indexOf('c')
    if (qa >= 0 && qc >= 0) expect(qa).toBeLessThan(qc)
    const goal = order.indexOf('goal')
    if (goal >= 0 && qc >= 0) expect(qc).toBeLessThan(goal)
    // The suggested improvement is listed under its question, with its before and after.
    const s = list.all.find((n) => n.kind === 'suggestion')
    expect(s).toMatchObject({ target: 'c', before: 'Do you like it and would you recommend it?', after: 'What do you like most about it?' })
    expect(list.groups.find((g) => g.target === 'c')?.label).toBe('Question 3')
    // Everything is listed once.
    expect(list.all.length).toBe(evaluate(a).findings.length + 1)
  })

  it('leaves out dismissed notes, and names the study-level targets', () => {
    const a = study()
    const first = evaluate(a).findings.find((f) => f.severity !== 'blocking')!
    const dismissed = activityReducer({ activity: a, past: [] }, { type: 'DISMISS_FINDING', key: first.key }).activity
    expect(notesFor(dismissed, evaluate(dismissed)).all.some((n) => n.id === first.key)).toBe(false)
    expect(targetLabel(a, 'welcome')).toBe('Welcome screen')
    expect(targetLabel(a, 'goal')).toBe('Research goal')
  })

  it('counts a note about the interview as a whole as Dismiss only', () => {
    const a = study()
    const list = notesFor(a, evaluate(a))
    for (const n of list.all) expect(canApply(n)).toBe(n.kind !== 'finding' || n.finding.target !== 'interview')
  })
})

describe('dismissing one suggestion', () => {
  it('drops only that one, and the list goes when none is left', () => {
    const a: Activity = { ...study(), suggestedChanges: [...study().suggestedChanges!, { id: 's2', key: 'goal', label: 'Research goal', original: 'x', improved: 'y', reason: 'r', size: 'minor' }] }
    const one = activityReducer({ activity: a, past: [] }, { type: 'DISMISS_SUGGESTIONS', ids: ['s1'] }).activity
    expect(one.suggestedChanges?.map((c) => c.id)).toEqual(['s2'])
    const none = activityReducer({ activity: one, past: [] }, { type: 'DISMISS_SUGGESTIONS', ids: ['s2'] }).activity
    expect(none.suggestedChanges).toBeUndefined()
    expect(activityReducer({ activity: a, past: [] }, { type: 'DISMISS_SUGGESTIONS' }).activity.suggestedChanges).toBeUndefined()
  })
})

describe('typos in the Optimize tab', () => {
  const typoStudy = (): Activity => ({ ...study(), questions: [{ ...blankQuestion('select-one'), id: 'a', text: 'Wich plan do you use today?', options: ['Basic', 'Premuim'] }], suggestedChanges: [] })
  // A stand-in for the proofreader: "Wich" in the question, "Premuim" in its second option.
  const marksFor = (key: string, text: string): Mark[] => {
    if (key === 'q:a') return [{ start: 0, end: 4, message: 'Possible spelling mistake found.', replacements: ['Which', 'Wish'] }]
    if (key === 'o:a:1') return [{ start: 0, end: 7, message: 'Possible spelling mistake found.', replacements: ['Premium'] }]
    return text ? [] : []
  }

  it('lists each underlined mistake with its best correction, under the question it is in', () => {
    const a = typoStudy()
    const typos = typoNotes(a, marksFor)
    expect(typos.map((t) => [t.target, t.title, t.before, t.after])).toEqual([
      ['a', 'Possible typo: “Wich”', 'Wich', 'Which'],
      ['a', 'Possible typo in option 2: “Premuim”', 'Premuim', 'Premium'],
    ])
    const list = notesFor(a, evaluate(a), typos)
    expect(list.groups.find((g) => g.target === 'a')?.notes.filter((n) => n.kind === 'typo')).toHaveLength(2)
    expect(typos.every(canApply)).toBe(true)
  })

  it('fixes several mistakes in one text from the end, so each lands where it was found', () => {
    const marks = [
      { mark: { start: 0, end: 4, message: '', replacements: [] }, after: 'Which' },
      { mark: { start: 10, end: 12, message: '', replacements: [] }, after: 'did' },
    ]
    expect(fixTypos('Wich plan do you use?', marks)).toBe('Which plan did you use?')
  })
})

describe('typos inside an AI rewording', () => {
  const a: Activity = { ...study(), questions: [{ ...blankQuestion('open-end'), id: 'a', text: 'Wich plan do you use today and why?' }], suggestedChanges: [] }
  const finding = (extra: Partial<Finding> = {}): Finding =>
    ({ rule: 'QLT-FOCUS', category: 'quality', impact: 'medium', severity: 'warning', target: 'a', summary: 'One job per question.', headline: 'Asks two things.', fix: 'text', key: 'k1', inline: { text: 'Wich plan do you use today and why?', replacement: 'Wich plan do you use today?', primary: true }, ...extra }) as Finding
  const report = (f: Finding): Report => ({ findings: [f], dismissed: [], byTarget: { a: [f] }, errors: 0 }) as unknown as Report
  const marksFor = (key: string): Mark[] => (key === 'q:a' ? [{ start: 0, end: 4, message: 'Possible spelling mistake found.', replacements: ['Which'] }] : [])

  it('shows the rewording with its typo already fixed, and lists no separate typo', () => {
    const list = notesFor(a, report(finding()), typoNotes(a, marksFor))
    expect(list.all).toHaveLength(1)
    const n = list.all[0]
    expect(n).toMatchObject({ kind: 'finding', before: 'Wich plan do you use today and why?', after: 'Which plan do you use today?', text: { key: 'q:a', start: 0, end: 35 } })
  })

  it('leaves the typo as its own note when the rewording runs its own fix, or covers other words', () => {
    const own = notesFor(a, report(finding({ inline: { text: 'Wich plan do you use today and why?', replacement: 'Which plan?', fixOnApply: true } })), typoNotes(a, marksFor))
    expect(own.all.map((n) => n.kind).sort()).toEqual(['finding', 'typo'])
    const elsewhere = notesFor(a, report(finding({ inline: { text: 'today and why?', replacement: 'today?' } })), typoNotes(a, marksFor))
    expect(elsewhere.all.map((n) => n.kind).sort()).toEqual(['finding', 'typo'])
  })

  it('writes the folded rewording where its words are, together with other edits', () => {
    const text = 'Wich plan do you use today and why?'
    expect(applyEdits(text, [{ start: 0, end: 35, text: 'Which plan do you use today?' }])).toBe('Which plan do you use today?')
    // An edit that overlaps one already made is skipped.
    expect(applyEdits('abcdef', [{ start: 0, end: 4, text: 'X' }, { start: 2, end: 3, text: 'Y' }])).toBe('abYdef')
  })
})

describe('recommended new questions in Optimize', () => {
  const base: Activity = {
    ...study(),
    suggestedChanges: [],
    learningObjectives: [
      { id: 'o1', text: 'Understand why people subscribed.' },
      { id: 'o2', text: 'Learn what makes them stay.' },
      { id: 'o3', text: 'Find what would make them leave.' },
    ],
    questions: [
      { ...blankQuestion('open-end'), id: 'a', text: 'Why did you subscribe?', objectiveId: 'o1' },
      { ...blankQuestion('open-end'), id: 'b', text: 'What would make you leave?', objectiveId: 'o3' },
    ],
  }
  const gap = (extra: Partial<Finding> = {}): Finding =>
    ({ rule: 'QLT-OBJGAP', category: 'quality', impact: 'medium', severity: 'warning', target: 'objectives', summary: 'Missing topic.', headline: 'Nothing asks what makes them stay.', detail: 'Learning objective: Learn what makes them stay.', addQuestion: { text: 'What keeps you subscribed?' }, related: 'o2', fix: 'objectives', key: 'gap1', ...extra }) as Finding
  const reportOf = (fs: Finding[]): Report => ({ findings: fs, dismissed: [], byTarget: { objectives: fs }, errors: 0 }) as unknown as Report

  it('goes where the objectives put it: after the last question of an earlier objective, above the next one', () => {
    expect(newQuestionIndex(base, 'o2')).toBe(1)
    // The first objective with no question goes above the first question of a later one; the last goes after the others; with no questions linked it goes at the end.
    expect(newQuestionIndex({ ...base, questions: [base.questions[1]] }, 'o1')).toBe(0)
    expect(newQuestionIndex({ ...base, questions: [base.questions[0]] }, 'o3')).toBe(1)
    expect(newQuestionIndex({ ...base, questions: base.questions.map((q) => ({ ...q, objectiveId: undefined })) }, 'o2')).toBe(2)
  })

  it('lists the note on the objectives as a new question above the question now at its place, with its own label', () => {
    const list = notesFor(base, reportOf([gap()]))
    const n = list.all.find((x) => x.kind === 'newQuestion')
    expect(n).toMatchObject({ index: 1, text: 'What keeps you subscribed?', title: 'What keeps you subscribed?', scrollTo: 'b', anchor: 'question-a', target: 'new:gap1' })
    expect(targetLabel(base, n!.target)).toBe('New question')
    expect(list.all.some((x) => x.kind === 'finding')).toBe(false)
    // It sorts between question 1's and question 2's notes.
    const first = notesFor(base, reportOf([gap(), { ...gap(), rule: 'X', addQuestion: undefined, related: undefined, target: 'b', key: 'kb', summary: 'About b.' } as Finding, { ...gap(), rule: 'Y', addQuestion: undefined, related: undefined, target: 'a', key: 'ka', summary: 'About a.' } as Finding]))
    expect(first.all.map((x) => x.target)).toEqual(['a', 'new:gap1', 'b'])
  })

  it('lists a chat recommendation too, unless the note already holds it, the objective has a question, or it was added', () => {
    const rec = (id: string, objectiveId: string | undefined, added = false) => ({ messageId: 'm1', item: { id, text: `Q ${id}`, kind: 'open-end' as const, objectiveId, note: 'Not addressed yet.', added } })
    const none = notesFor(base, reportOf([]), [], [rec('rec-0', 'o2'), rec('rec-1', 'o1'), rec('rec-2', 'o2', true)])
    expect(none.all.map((n) => n.kind === 'newQuestion' && n.id)).toEqual(['rec:m1:rec-0'])
    const held = notesFor(base, reportOf([gap()]), [], [rec('rec-0', 'o2')])
    expect(held.all.filter((n) => n.kind === 'newQuestion')).toHaveLength(1)
  })
})

describe('the type filter', () => {
  it('gives every note one of the listed types', () => {
    const a = study()
    const list = notesFor(a, evaluate(a))
    expect(list.all.map(noteTypeOf).every((t) => NOTE_TYPES.includes(t))).toBe(true)
    expect(list.all.find((n) => n.kind === 'suggestion') && noteTypeOf(list.all.find((n) => n.kind === 'suggestion')!)).toBe('Suggested improvement')
    expect(list.all.filter((n) => n.kind === 'finding' && n.finding.severity === 'blocking').every((n) => noteTypeOf(n) === 'Must fix')).toBe(true)
  })
})
