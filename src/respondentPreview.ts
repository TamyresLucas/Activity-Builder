import type { Activity } from './types'
import { respondentLink, toRespondentActivity } from './respondentLink'
import { estimateMinutes } from './methods'

/** Where the Respondent Experience runs (its own repo for now, Tamy 2026-12-14): `VITE_RESPONDENT_URL`, or its dev server locally. Unset in a production build means there is none yet. */
export const RESPONDENT_URL: string = import.meta.env.VITE_RESPONDENT_URL || (import.meta.env.DEV ? 'http://localhost:5174' : '')

/** This study's link to the Respondent Experience. */
export const studyLink = (activity: Activity) => respondentLink(RESPONDENT_URL, toRespondentActivity({ ...activity, estimatedMinutes: estimateMinutes(activity) }))

/**
 * Opens the study in the Respondent Experience's preview, with Desktop and Mobile views, in a new tab (Tamy, 2026-12-14: the top bar's Preview and the Launch tab's).
 * The tab is opened before the link is ready so the browser allows it. Does nothing when there is no Respondent Experience to open.
 */
export function openRespondentPreview(activity: Activity) {
  if (!RESPONDENT_URL) return
  const tab = window.open('', '_blank')
  void studyLink(activity).then((link) => {
    if (tab) tab.location.href = `${link}&preview=1`
  })
}
