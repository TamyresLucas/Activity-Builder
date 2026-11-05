import { Button, Tooltip, TooltipContent, TooltipTrigger, TopicCard } from '@discuss-ds/ui'
import { Gear, Target } from '@phosphor-icons/react'
import { PlanQuestionsCard } from './PlanQuestionsCard'
import { AudienceTopicCard } from './AudienceTopicCard'
import { ObjectivesTopicCard } from './ObjectivesTopicCard'
import { briefTag } from './BriefTag'
import { InferredTag } from './InferredTag'
import type { ConfirmedSettings, Proposal } from '../ai/intake'
import { LANGUAGES } from '../options'
import { researchTypeInfo, type ResearchTypeId } from '../researchTypes'
import { RESEARCH_METHOD_LABELS, type ResearchMethod } from '../types'

interface Props {
  proposal: Proposal
  /** The method picked so far, if any. */
  method: ResearchMethod | null
  /** What was confirmed in the settings steps so far. */
  confirmed: Partial<ConfirmedSettings>
  /** The goal and the objectives the researcher kept (thumbs up), by text: their Inferred tag is gone. */
  kept: string[]
  onKeep: (key: string) => void
  /** What the researcher asks to change about the goal or the objectives (thumbs down): sent to the chat as their message. */
  onAdjust: (request: string) => void
  building: boolean
  /** Drops the unfinished plan and returns to the initial intake screen. */
  onCancel: () => void
  /** Builds the study; set once everything is collected (the button sits right of Cancel, Tamy 2026-11-05). */
  onBuild?: () => void
  /** The researcher asked the AI to improve what they brought (Improve it): the questions are tagged Inferred, as they are when the assistant wrote them. */
  improved?: boolean
  /** The research method the AI set itself (it plainly fits), until the researcher keeps it or chooses another: marked Inferred in Setup. */
  inferredType?: ResearchTypeId
  onKeepType?: () => void
  /** Thumbs down on the method the AI set: the chat lists the methods again. */
  onChangeType?: () => void
}

/** A card's header wraps when the card is narrow, so the title, the Inferred tag and its thumbs are never cut off. */
const WRAP_HEADER = '[&>div:first-child]:flex-wrap [&>div:first-child]:gap-y-2'

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex flex-col gap-1">
    <span className="text-ui-label text-surface-foreground">{label}</span>
    <span className="text-body-base text-surface-foreground">{children}</span>
  </div>
)

/**
 * The study plan beside the chat, like a document that fills in as the chat collects it: the research goal, the audience profile and the learning objectives, and the setup (method, research type,
 * language, recording) as each is known. Building the study is an option in the chat (`IntakeChat`), once everything is collected; Cancel goes back to the first intake screen.
 */
export function StudyPlanPanel({ proposal, method, confirmed, kept, onKeep, onAdjust, building, onCancel, onBuild, improved, inferredType, onKeepType, onChangeType }: Props) {
  // Improve it sets the research method itself (nothing is asked), so it is on the proposal and not among the confirmed settings: it is shown, marked Inferred, once the method is known.
  const aiType = !confirmed.researchType && method && proposal.researchType ? proposal.researchType : undefined
  const type = confirmed.researchType ?? aiType
  // The questions are Inferred when the AI improved what the researcher brought, or wrote them (the researcher began with none); a thumbs up keeps them, a thumbs down says what to change.
  const questionsInferred = proposal.questions.length > 0 && (!!improved || proposal.questions.some((q) => q.byAssistant)) && !kept.includes('questions')
  const questionsBadge = questionsInferred ? <InferredTag onConfirm={() => onKeep('questions')} onReject={(wanted) => onAdjust(`Change the questions: ${wanted}`)} /> : undefined
  const tag = (field: 'goal' | 'audience' | 'objectives', text: string, name: string) => briefTag(proposal, field, text, name, kept, onKeep, onAdjust)
  return (
    <aside aria-label="Study plan" className="@container mt-4 ml-20 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface">
      <header className="flex flex-col gap-1 border-b border-border px-5 py-4">
        <h2 className="text-heading-h3 text-foreground">Study Plan</h2>
        <p className="text-body-small text-surface-foreground">Research goal, audience profile, learning objectives, questions and settings at a glance.</p>
      </header>
      {/* Two columns only when the panel is wide enough: on a narrower screen the second column was about 165px and cut off its cards' headers (feedback, 2026-11-05), so
          the cards stack in one column, the research goal, objectives, audience and setup first and the questions after them. */}
      <div className="grid min-h-0 flex-1 grid-cols-1 items-start gap-4 overflow-y-auto p-5 @min-[760px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="order-last flex flex-col gap-4 @min-[760px]:order-none">
          {/* The questions so far, as the chat adds them; with none, they are drafted from the research method when the study is built. */}
          <PlanQuestionsCard title="Question list" questions={proposal.questions} badge={questionsBadge} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <TopicCard icon={<Target size={24} aria-hidden />} title="Research Goal" className={WRAP_HEADER} badge={tag('goal', proposal.goal, 'research goal')} description={proposal.goal} />
          {/* The learning objectives sit under the research goal they break down (user, 2026-11-05). */}
          <ObjectivesTopicCard className={WRAP_HEADER} objectives={proposal.objectives} badge={tag('objectives', (proposal.objectives ?? []).join('\n'), 'learning objectives')} />
          <AudienceTopicCard className={WRAP_HEADER} text={proposal.audience} selection={proposal.audienceSelection} badge={tag('audience', proposal.audience, 'audience profile')} />
          <TopicCard
            icon={<Gear size={24} aria-hidden />}
            title="Setup"
            className={WRAP_HEADER}
            // Inferred when at least one setting in it was chosen by the AI rather than the researcher (today: the research method it set because it plainly fits).
            badge={type && type === inferredType ? <InferredTag onConfirm={onKeepType} onRejectNow={onChangeType} /> : aiType ? <InferredTag /> : undefined}
            description={
              <span className="flex flex-col gap-4">
                {method && <Field label="Data collection mode">{RESEARCH_METHOD_LABELS[method]}</Field>}
                {type && (
                  <Field label="Research Method">
                    {/* What the method is, on hover or focus, for a researcher who doesn't know the one the AI picked (Tamy, 2026-11-05). */}
                    {researchTypeInfo(type).description ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span tabIndex={0} className="cursor-help underline decoration-dotted underline-offset-4">
                            {researchTypeInfo(type).label}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-80">{researchTypeInfo(type).description}</TooltipContent>
                      </Tooltip>
                    ) : (
                      researchTypeInfo(type).label
                    )}
                  </Field>
                )}
                {confirmed.language && (
                  <Field label="Translate from">{LANGUAGES.find((l) => l.value === confirmed.language)?.label ?? confirmed.language}</Field>
                )}
                {confirmed.recordVideo !== undefined && <Field label="Video Recording">{confirmed.recordVideo ? 'On' : 'Off'}</Field>}
              </span>
            }
          />
        </div>
      </div>
      <footer className="flex items-center justify-end gap-2 border-t border-border px-5 py-4">
        <Button variant="ghost" disabled={building} onClick={onCancel}>
          Cancel
        </Button>
        {onBuild && (
          <Button disabled={building} onClick={onBuild}>
            Build study
          </Button>
        )}
      </footer>
    </aside>
  )
}
