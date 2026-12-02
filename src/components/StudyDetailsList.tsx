import type { StudyDetails } from '../types'

/** What the study details step says it holds, in the Study Plan and the builder's Summary (Kirsten's walkthrough, Tamy 2026-12-02; it was "What your questions depend on"). */
/** One line under the card's label (Tamy, 2026-12-02: support text never goes over one line). */
export const STUDY_DETAILS_SUPPORT = 'Background, brand and materials for the AI'

/** Each study detail with how it is used, so the researcher sees what what they gave does (Tamy, 2026-12-02). */
export function studyDetailItems(d?: StudyDetails): { text: string; use: string }[] {
  if (!d) return []
  return [
    ...(d.links?.length ? [{ text: `Links: ${d.links.join(', ')}`, use: 'Participants open these during the interview' }] : []),
    ...(d.material?.length ? [{ text: `Material to test: ${d.material.map((m) => `“${m}”`).join('; ')}`, use: 'Shown to participants word for word' }] : []),
    ...(d.stimuli ? [{ text: `Images or videos: ${d.stimuli}`, use: 'Shown to participants' }] : []),
    ...(d.taskMinutes ? [{ text: `Task length: about ${d.taskMinutes} minutes`, use: 'Sets the time for the task' }] : []),
    ...(d.device && d.device !== 'any' ? [{ text: `Device: ${d.device}`, use: 'Decides who can take part' }] : []),
    ...(d.context ?? []).map((text) => ({ text, use: 'Shapes how your questions are written' })),
  ]
}

/** The study details as a list, each with how it is used under it. */
export function StudyDetailsList({ details }: { details?: StudyDetails }) {
  return (
    <ul className="flex flex-col gap-2">
      {studyDetailItems(details).map((item, i) => (
        <li key={`${i}-${item.text}`} className="flex gap-2 break-words">
          <span aria-hidden>•</span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span>{item.text}</span>
            <span className="text-body-small text-secondary-muted-foreground">{item.use}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
