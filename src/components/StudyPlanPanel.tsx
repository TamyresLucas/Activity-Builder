import { Button, TopicCard } from '@discuss-ds/ui'
import { ListBullets, Target } from '@phosphor-icons/react'
import { AudienceTopicCard } from './AudienceTopicCard'
import { ObjectivesTopicCard } from './ObjectivesTopicCard'
import { briefTag } from './BriefTag'
import { withSupport } from './CardSupport'
import type { Proposal } from '../ai/intake'
import { hasStudyDetails, studyDetailLines } from '../types'

interface Props {
  proposal: Proposal
  /** The goal and the objectives the researcher kept (thumbs up), by text: their Inferred tag is gone. */
  kept: string[]
  onKeep: (key: string) => void
  /** What the researcher asks to change about the goal or the objectives (thumbs down): sent to the chat as their message. */
  onAdjust: (request: string) => void
  /** Builds the study, once the plan is ready and the researcher brought nothing to improve (Tamy, 2026-11-18): the plan's footer shows Build study. */
  onBuild?: () => void
  building?: boolean
  /** The width the researcher dragged the plan to (px), or undefined for the default widths by screen size. */
  width?: number
}

/** A card's header wraps when the card is narrow, so the title, the Inferred tag and its thumbs are never cut off. */
const WRAP_HEADER = '[&>div:first-child]:flex-wrap [&>div:first-child]:gap-y-2'

/**
 * The study plan beside the chat, like a document that fills in as the chat collects it: the research goal, the learning objectives, the audience profile and the study details, what the
 * interview will be drafted from. No questions (Jilleun, after talking with Zolin and Amy, 2026-11-17) and no research method card (Tamy): the questions are written when the study is built.
 * Build study is in the footer when the researcher brought nothing to improve (Tamy, 2026-11-18).
 */
export function StudyPlanPanel({ proposal, kept, onKeep, onAdjust, onBuild, building, width }: Props) {
  const tag = (field: 'goal' | 'audience' | 'objectives', text: string, name: string) => briefTag(proposal, field, text, name, kept, onKeep, onAdjust)
  return (
    // The chat keeps at least 400px whatever width the plan was dragged to (the divider beside it is 24px).
    <aside
      aria-label="Study plan"
      className={`mt-4 flex min-h-0 shrink-0 flex-col overflow-hidden rounded-2xl border border-border bg-surface ${width ? '' : 'w-88 lg:w-100 xl:w-120'}`}
      style={width ? { width, maxWidth: 'calc(100% - 424px)' } : undefined}
    >
      <header className="flex flex-col gap-1 border-b border-border px-5 py-4">
        <h2 className="text-heading-h3 text-foreground">Study Plan</h2>
        <p className="text-body-small text-surface-foreground">Here’s what I’ll build your study from. You can keep refining it in the chat.</p>
      </header>
      {/* The goal, objectives, audience and details only: no drafted questions (Jilleun, after talking with Zolin and Amy, 2026-11-17) and no research method (Tamy). */}
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        <div className="flex min-w-0 flex-col gap-4">
          {/* No Inferred tag on the goal or the audience (Tamy, 2026-11-13): the chat's clarifying questions settled them with the researcher. Each card has a support line in the chat's plain
              words, under its research term (Tamy, 2026-11-17). */}
          <TopicCard icon={<Target size={24} aria-hidden />} title="Research Goal" className={WRAP_HEADER} description={withSupport('What you want to learn, and why', proposal.goal)} />
          {/* The learning objectives sit under the research goal they break down (user, 2026-11-05). */}
          <ObjectivesTopicCard className={WRAP_HEADER} support="The topics you want to find out about" objectives={proposal.objectives} badge={tag('objectives', (proposal.objectives ?? []).join('\n'), 'learning objectives')} />
          <AudienceTopicCard className={WRAP_HEADER} support="Who you want to interview" text={proposal.audience} selection={proposal.audienceSelection} />
          {/* What the questions depend on, in their own fields (Zolin's item 3, 2026-11-16): links, the wording to test, how many images or videos, the task length and the device. */}
          {hasStudyDetails(proposal.details) && (
            <TopicCard
              icon={<ListBullets size={24} aria-hidden />}
              title="Study details"
              className={WRAP_HEADER}
              description={withSupport(
                'What your questions depend on',
                <span className="flex flex-col gap-1 text-body-base text-surface-foreground break-words">
                  {studyDetailLines(proposal.details).map((line) => (
                    <span key={line} className="flex gap-2">
                      <span aria-hidden>•</span>
                      <span>{line}</span>
                    </span>
                  ))}
                </span>,
              )}
            />
          )}
        </div>
      </div>
      {/* Build study is a button on the plan again when the researcher started from an idea (Tamy, 2026-11-18), not an option in the chat box; with a file or questions brought, the
          chat's "Build with improvements / Build it as written" builds it instead. */}
      {onBuild && (
        <footer className="flex items-center justify-end gap-2 border-t border-border px-5 py-4">
          <Button disabled={building} onClick={onBuild}>
            Build study
          </Button>
        </footer>
      )}
    </aside>
  )
}
