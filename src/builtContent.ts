import type { Activity } from './types'

/**
 * What the researcher can change in a study, as one string: the questions (wording, type, options, rating, follow-ups, guidance, stimulus), the brief, the messages and the settings.
 * Notes, reviews and other bookkeeping the app writes by itself are left out, so they never count as an edit.
 */
export const contentKey = (a: Activity): string =>
  JSON.stringify({
    q: a.questions.map((q) => [q.kind, q.text, q.options, q.rating, q.followUps, q.aiContext, q.stimulus?.url ?? q.stimulus?.name ?? null, q.minutes]),
    // A background context still tagged Inferred is the AI's (it may write it after the build, `writeBackground`): only the researcher's own counts.
    b: [a.name, a.goal, a.audienceDescription, a.learningObjectives?.map((o) => o.text), a.inferred?.includes('background') ? null : a.backgroundContext],
    m: [a.welcomeTitle, a.welcome, a.goodbyeTitle, a.goodbye, a.redirectUrl],
    o: a.options,
  })

/**
 * Review study is offered once the study is no longer exactly what the AI built from the New study chat (Tamy, 2026-12-04: "If AI built my study from the start from your brief or
 * idea, have the review button hidden until user has manually edited their study"): the build already reviewed and improved it, so a review right away finds nothing new.
 * A study made any other way (from scratch, a file, a template) has no `builtContent` and is always offered it.
 */
export const untouchedSinceBuild = (a: Activity): boolean => !!a.builtContent && contentKey(a) === a.builtContent
