import { Button, StatCard, TopicCard } from '@discuss-ds/ui'
import { Gear, ListNumbers, Target } from '@phosphor-icons/react'
import { AudienceTopicCard } from './AudienceTopicCard'
import { ObjectivesTopicCard } from './ObjectivesTopicCard'
import { briefTag } from './BriefTag'
import { InferredTag } from './InferredTag'
import type { ConfirmedSettings, Proposal } from '../ai/intake'
import { answersOf } from '../intake/agent'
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
export function StudyPlanPanel({ proposal, method, confirmed, kept, onKeep, onAdjust, building, onCancel, inferredType, onKeepType, onChangeType }: Props) {
  const type = confirmed.researchType
  const open = proposal.questions.filter((q) => q.kind === 'open-end').length
  const tag = (field: 'goal' | 'audience' | 'objectives', text: string, name: string) => briefTag(proposal, field, text, name, kept, onKeep, onAdjust)
  return (
    <aside aria-label="Study plan" className="mt-4 ml-20 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface">
      <header className="flex flex-col gap-1 border-b border-border px-5 py-4">
        <h2 className="text-heading-h3 text-foreground">Study Plan</h2>
        <p className="text-body-small text-surface-foreground">Research goal, audience profile, learning objectives, questions and settings at a glance.</p>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-start gap-4 overflow-y-auto p-5">
        <div className="flex flex-col gap-4">
          <ObjectivesTopicCard className={WRAP_HEADER} objectives={proposal.objectives} badge={tag('objectives', (proposal.objectives ?? []).join('\n'), 'learning objectives')} />
          {/* The questions so far, as the chat adds them; with none, they are drafted from the research method when the study is built. */}
          <TopicCard
            icon={<ListNumbers size={24} aria-hidden />}
            title="Questions"
            className={WRAP_HEADER}
            description={
              proposal.questions.length ? (
                // Spans, not a list: the card's description is a paragraph.
                <span className="flex flex-col gap-3">
                  <span className="grid grid-cols-2 gap-2">
                    <StatCard label="Open-ends" value={open} />
                    <StatCard label="Close-ends" value={proposal.questions.length - open} />
                  </span>
                  <span className="flex flex-col gap-1">
                    {proposal.questions.map((q, i) => (
                      <span key={`${i}-${q.text}`} className="flex flex-col">
                        <span>
                          {i + 1}. {q.text}
                        </span>
                        {/* A choice question's options, or a rating's points with the labels at its ends, as bullets. */}
                        {answersOf(q).map((a, j) => (
                          <span key={j} className="flex gap-2 pl-5">
                            <span aria-hidden>•</span>
                            <span>{a}</span>
                          </span>
                        ))}
                      </span>
                    ))}
                  </span>
                </span>
              ) : (
                <span className="text-muted-foreground">None yet: they are drafted from the research method when the study is built, or ask the AI for them now.</span>
              )
            }
          />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <TopicCard icon={<Target size={24} aria-hidden />} title="Research Goal" className={WRAP_HEADER} badge={tag('goal', proposal.goal, 'research goal')} description={proposal.goal} />
          <AudienceTopicCard className={WRAP_HEADER} text={proposal.audience} selection={proposal.audienceSelection} badge={tag('audience', proposal.audience, 'audience profile')} />
          <TopicCard
            icon={<Gear size={24} aria-hidden />}
            title="Setup"
            className={WRAP_HEADER}
            // Inferred when at least one setting in it was chosen by the AI rather than the researcher (today: the research method it set because it plainly fits).
            badge={type && type === inferredType ? <InferredTag onConfirm={onKeepType} onRejectNow={onChangeType} /> : undefined}
            description={
              <span className="flex flex-col gap-4">
                {method && <Field label="Data collection mode">{RESEARCH_METHOD_LABELS[method]}</Field>}
                {type && <Field label="Research Method">{researchTypeInfo(type).label}</Field>}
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
      </footer>
    </aside>
  )
}
