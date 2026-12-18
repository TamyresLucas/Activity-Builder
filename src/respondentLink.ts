/**
 * The respondent link: how an activity built in Activity Builder reaches the Respondent Experience while the two apps are separate repos with no shared backend (Tamy, 2026-12-14).
 *
 * KEEP IN SYNC: this file is identical in both repos (Activity Builder `src/respondentLink.ts`, Respondent Experience `src/respondentLink.ts`). Change both together, and bump `LINK_VERSION` when an
 * older link could no longer be read. It goes away when the apps are consolidated.
 *
 * The activity is reduced to what respondents and the AI moderator need (no quality notes, chat history or translations), compressed (deflate) and put in the link's hash, `#a=<base64url>`,
 * so it never reaches a server log.
 */

import { taskInstructions } from './types'

export const LINK_VERSION = 1

/** A stimulus larger than this (a data URL, in characters) is left out of the link, caption kept: a link several megabytes long cannot be sent by email. */
export const MAX_STIMULUS_CHARS = 150_000

export type RespondentQuestionKind =
  | 'open-end'
  | 'select-one'
  | 'select-multiple'
  | 'rating'
  | 'screen-recording'
  | 'upload-video'
  | 'upload-photo'
  | 'upload-document'

export interface RespondentQuestion {
  id: string
  kind: RespondentQuestionKind
  text: string
  options: string[]
  rating: { max: number; lowLabel: string; highLabel: string }
  /** Most AI follow-up questions the moderator may ask. */
  followUps: number
  /** The researcher's briefing for the AI moderator (never shown to respondents). */
  aiContext: string
  /** The learning objective this question serves, as text. */
  objective?: string
  stimulus?: { kind: 'image' | 'video'; name: string; url?: string; caption?: string; youtube?: { id: string; start?: number } }
  randomizeChoices?: boolean
  /** Open-ended: on a phone the respondent may switch to the back camera (the builder's setting, only where the study records video and allows phones). */
  cameraFlip?: boolean
  /** Screen recording: the link respondents are given. */
  url?: string
  videoMinutes?: number
  /** Screen recording: the instructions under the task. */
  instructions?: string
}

export interface RespondentActivity {
  v: typeof LINK_VERSION
  id: string
  name: string
  method: 'ai-interview' | 'live-interview' | 'self-paced'
  goal: string
  objectives: string[]
  welcomeTitle: string
  welcome: string
  goodbyeTitle: string
  goodbye: string
  redirectUrl: string
  collectInterest: boolean
  /** Minutes the interview is expected to take, as Activity Builder estimates it: shown on the landing page instead of a question count. */
  estimatedMinutes?: number
  options: {
    randomizeOrder: boolean
    computer: boolean
    mobile: boolean
    requireConsent: boolean
    /** The consent form's file name; the file itself is not in the link. */
    consentFormName?: string
    /** The interview records the respondent on video (the study's Record video setting): the device check then needs the camera too. Read it with `recordsVideo`. */
    recordVideo?: boolean
  }
  questions: RespondentQuestion[]
}

/** Whether the interview records video (Tamy, 2026-12-18: on by default): a link made before it was always written has it only when on, and reads as on without it. */
export const recordsVideo = (options: Pick<RespondentActivity['options'], 'recordVideo'>): boolean => options.recordVideo ?? true

/** The parts of Activity Builder's `Activity` this file reads (structural, so the file has no import from either app). */
export interface BuilderActivityLike {
  id: string
  name: string
  method: RespondentActivity['method']
  goal: string
  learningObjectives?: { id: string; text: string }[]
  welcomeTitle: string
  welcome: string
  goodbyeTitle: string
  goodbye: string
  redirectUrl: string
  collectInterest: boolean
  /** Activity Builder's estimate (`estimateMinutes`), passed in by the caller. */
  estimatedMinutes?: number
  consentForm?: { name: string }
  options: { randomizeOrder: boolean; computer: boolean; mobile: boolean; requireConsent: boolean; recordVideo?: boolean }
  questions: {
    id: string
    kind: RespondentQuestionKind
    text: string
    options: string[]
    rating: { max: number; lowLabel: string; highLabel: string }
    followUps: number
    aiContext: string
    objectiveId?: string
    stimulus?: { kind: 'image' | 'video'; name: string; url?: string; caption?: string; youtube?: { id: string; start?: number } }
    randomizeChoices?: boolean
    cameraFlip?: boolean
    url?: string
    videoMinutes?: number
    instructions?: string
  }[]
}

/** What respondents and the moderator need from a built activity. Session-only stimulus URLs (`blob:`) and very large ones are dropped. */
export function toRespondentActivity(a: BuilderActivityLike): RespondentActivity {
  const objectives = a.learningObjectives ?? []
  return {
    v: LINK_VERSION,
    id: a.id,
    name: a.name,
    method: a.method,
    goal: a.goal,
    objectives: objectives.map((o) => o.text),
    welcomeTitle: a.welcomeTitle,
    welcome: a.welcome,
    goodbyeTitle: a.goodbyeTitle,
    goodbye: a.goodbye,
    redirectUrl: a.redirectUrl,
    collectInterest: a.collectInterest,
    ...(a.estimatedMinutes ? { estimatedMinutes: a.estimatedMinutes } : {}),
    options: {
      randomizeOrder: a.options.randomizeOrder,
      computer: a.options.computer,
      mobile: a.options.mobile,
      requireConsent: a.options.requireConsent,
      ...(a.options.requireConsent && a.consentForm ? { consentFormName: a.consentForm.name } : {}),
      // Always written (Tamy, 2026-12-18): video is the default, so a link without it reads as video on (`recordsVideo`).
      recordVideo: !!a.options.recordVideo,
    },
    questions: a.questions.map((q) => {
      const objective = objectives.find((o) => o.id === q.objectiveId)?.text
      const keepUrl = q.stimulus?.url && !q.stimulus.url.startsWith('blob:') && q.stimulus.url.length <= MAX_STIMULUS_CHARS
      return {
        id: q.id,
        kind: q.kind,
        text: q.text,
        options: q.options,
        rating: q.rating,
        followUps: q.kind === 'screen-recording' ? 0 : q.followUps,
        aiContext: q.aiContext,
        ...(objective ? { objective } : {}),
        ...(q.stimulus ? { stimulus: { kind: q.stimulus.kind, name: q.stimulus.name, ...(keepUrl ? { url: q.stimulus.url } : {}), ...(q.stimulus.caption ? { caption: q.stimulus.caption } : {}), ...(q.stimulus.youtube ? { youtube: { id: q.stimulus.youtube.id, ...(q.stimulus.youtube.start ? { start: q.stimulus.youtube.start } : {}) } } : {}) } } : {}),
        ...(q.randomizeChoices ? { randomizeChoices: true } : {}),
        ...(q.cameraFlip && q.kind === 'open-end' && a.options.mobile && a.options.recordVideo ? { cameraFlip: true } : {}),
        ...(q.url ? { url: q.url } : {}),
        ...(q.videoMinutes ? { videoMinutes: q.videoMinutes } : {}),
        ...(q.kind === 'screen-recording' && taskInstructions(q).trim() ? { instructions: taskInstructions(q).trim() } : {}),
      }
    }),
  }
}

const toBase64Url = (bytes: Uint8Array) => {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const fromBase64Url = (text: string) => {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream)
  return new Uint8Array(await new Response(out).arrayBuffer())
}

/** The hash value (without `#a=`) for an activity. */
export async function encodeActivity(activity: RespondentActivity): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(activity))
  return toBase64Url(await pipe(json, new CompressionStream('deflate-raw')))
}

/** The full link to send respondents: `base` is the Respondent Experience's address. */
export async function respondentLink(base: string, activity: RespondentActivity, invitee?: Invitee): Promise<string> {
  const who = invitee?.name.trim() ? `&${new URLSearchParams({ name: invitee.name.trim(), ...(invitee.email?.trim() ? { email: invitee.email.trim() } : {}) })}` : ''
  return `${base.replace(/\/+$/, '')}/#a=${await encodeActivity(activity)}${who}`
}

/**
 * The respondent an email invitation was sent to (Tamy, 2026-12-18): when researchers distribute a study by email invitation, each invitation's link carries that
 * respondent's name and email, so the Welcome greets them by name and Your details is skipped. A general link (shared anywhere) has neither. Carried in the hash,
 * like the study, so it never reaches a server.
 */
export interface Invitee {
  name: string
  email?: string
}

/** The invited respondent in a location hash (`&name=...&email=...`), if the link names one. */
export function inviteeParam(hash: string): Invitee | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  const name = p.get('name')?.trim()
  if (!name) return null
  const email = p.get('email')?.trim()
  return { name, ...(email ? { email } : {}) }
}

const isString = (v: unknown): v is string => typeof v === 'string'

/** Reads a link's hash value back; null when it is damaged, cut short or from a newer version. */
export async function decodeActivity(encoded: string): Promise<RespondentActivity | null> {
  try {
    const json = new TextDecoder().decode(await pipe(fromBase64Url(encoded), new DecompressionStream('deflate-raw')))
    const a = JSON.parse(json) as RespondentActivity
    if (a?.v !== LINK_VERSION || !isString(a.id) || !Array.isArray(a.questions)) return null
    if (!a.questions.every((q) => q && isString(q.id) && isString(q.kind) && isString(q.text) && Array.isArray(q.options))) return null
    return a
  } catch {
    return null
  }
}

/** The encoded activity in a location hash (`#a=...`), if any. */
export const activityParam = (hash: string): string | null => new URLSearchParams(hash.replace(/^#/, '')).get('a')
