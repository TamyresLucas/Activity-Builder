import type { Activity } from './types'
import { MAX_STIMULUS_CHARS, respondentLink, toRespondentActivity } from './respondentLink'
import { estimateMinutes } from './methods'
import { imageForLink } from './lib'
import { loadVideo } from './videoStore'

/** Where the Respondent Experience runs (its own repo for now, Tamy 2026-12-14): `VITE_RESPONDENT_URL`, or its dev server locally. Unset in a production build means there is none yet. */
export const RESPONDENT_URL: string = import.meta.env.VITE_RESPONDENT_URL || (import.meta.env.DEV ? 'http://localhost:5174' : '')

/**
 * This study's link to the Respondent Experience. An image too big for the link goes in as a smaller copy that fits (Tamy,
 * 2026-12-18), so respondents see it; a GIF keeps its animation only at full size, so a big one is still left out, as are videos.
 */
export async function studyLink(activity: Activity): Promise<string> {
  const questions = await Promise.all(
    activity.questions.map(async (q) => {
      const url = q.stimulus?.url
      if (!q.stimulus || q.stimulus.kind !== 'image' || !url || url.length <= MAX_STIMULUS_CHARS || url.startsWith('data:image/gif')) return q
      const small = await imageForLink(url, MAX_STIMULUS_CHARS)
      return small ? { ...q, stimulus: { ...q.stimulus, url: small } } : q
    }),
  )
  return respondentLink(RESPONDENT_URL, toRespondentActivity({ ...activity, questions, estimatedMinutes: estimateMinutes(activity) }))
}

/**
 * Opens the study in the Respondent Experience's preview, with Desktop and Mobile views, in a new tab (Tamy, 2026-12-14: the top bar's Preview and the Launch tab's).
 * The tab is opened before the link is ready so the browser allows it. Does nothing when there is no Respondent Experience to open.
 */
export function openRespondentPreview(activity: Activity) {
  if (!RESPONDENT_URL) return
  const tab = window.open('', '_blank')
  if (tab) sendStimuliTo(tab, activity)
  void studyLink(activity).then((link) => {
    if (tab) tab.location.href = `${link}&preview=1`
  })
}

/**
 * Copies the study's respondent link (Tamy, 2026-12-21): the study link without the preview bar. The link is built after the click, so it goes to the clipboard as a
 * pending item where the browser allows it (Safari needs that), else written once ready. Rejects when there is no Respondent Experience or the copy fails.
 */
export async function copyRespondentLink(activity: Activity): Promise<void> {
  if (!RESPONDENT_URL) throw new Error('No Respondent Experience')
  const link = studyLink(activity)
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': link.then((l) => new Blob([l], { type: 'text/plain' })) })])
      return
    } catch {
      // Fall through to writeText (a browser without pending clipboard items).
    }
  }
  await navigator.clipboard.writeText(await link)
}

/**
 * The stimuli the link leaves out (Tamy, 2026-12-18: "the stimuli is not loading on preview"): images over the link's
 * limit, and videos, which only play from this tab (`blob:`). Each question's id maps to its image's data URL or its video file.
 */
export async function stimuliLeftOut(activity: Activity): Promise<Record<string, string | Blob>> {
  const out: Record<string, string | Blob> = {}
  for (const q of activity.questions) {
    const url = q.stimulus?.url
    // A video kept in this browser: its file, read from the store (another study than the open one has no object URL yet).
    if (q.stimulus?.local && (!url || url.startsWith('blob:'))) {
      const file = await loadVideo(q.stimulus.local)
      if (file) out[q.id] = file
      continue
    }
    if (!url) continue
    if (url.startsWith('blob:')) {
      const file = await fetch(url).then((r) => (r.ok ? r.blob() : null)).catch(() => null)
      if (file) out[q.id] = file
    } else if (url.length > MAX_STIMULUS_CHARS) out[q.id] = url
  }
  return out
}

/**
 * Answers the preview tab when it asks for its stimuli (the Respondent Experience's previewMedia.ts), every time it
 * asks (Restart reloads it), until the tab is closed.
 */
function sendStimuliTo(tab: Window, activity: Activity) {
  const origin = new URL(RESPONDENT_URL).origin
  const media = stimuliLeftOut(activity)
  const onMessage = (e: MessageEvent) => {
    if (e.source !== tab || e.origin !== origin || (e.data as { type?: string } | null)?.type !== 'respondent-experience:preview-ready') return
    void media.then((sent) => {
      if (Object.keys(sent).length) tab.postMessage({ type: 'activity-builder:preview-media', media: sent }, origin)
    })
  }
  window.addEventListener('message', onMessage)
  const watch = window.setInterval(() => {
    if (!tab.closed) return
    window.removeEventListener('message', onMessage)
    window.clearInterval(watch)
  }, 5000)
}
