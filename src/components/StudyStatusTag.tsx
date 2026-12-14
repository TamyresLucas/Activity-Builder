import { Tag, Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'
import type { ActivityListItem } from '../state/useActivity'
import { STUDY_STATUS_LABELS } from '../studyStatus'

/**
 * A study's status, in the Mode column's Tag: the Overview's Status column and the builder's top bar, right of the study name (Tamy, 2026-12-14) (Tamy, 2026-12-14): a Draft in its oat (`secondary`) variant, Published in its purple (`neutral`) variant and Complete
 * in its success variant (Tamy, 2026-12-14). A Draft's tooltip says what keeps it from being published. A published study that is edited shows as a Draft (Tamy, 2026-12-14).
 */
export function StudyStatusTag({ study }: { study: Pick<ActivityListItem, 'status' | 'draftReasons'> }) {
  if (study.status === 'complete') return <Tag variant="success">{STUDY_STATUS_LABELS.complete}</Tag>
  if (study.status === 'published') return <Tag variant="neutral">{STUDY_STATUS_LABELS.published}</Tag>
  const tag = <Tag variant="secondary">{STUDY_STATUS_LABELS.draft}</Tag>
  if (!study.draftReasons.length) return tag
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex">{tag}</span>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">
        <p className="font-semibold">To publish it:</p>
        <ul className="list-disc pl-4">
          {study.draftReasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </TooltipContent>
    </Tooltip>
  )
}
