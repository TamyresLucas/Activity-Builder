import { Badge, Button, StatCard, TopicCard } from '@discuss-ds/ui'
import { Gear, Target } from '@phosphor-icons/react'
import { AudienceTopicCard } from './AudienceTopicCard'
import { ObjectivesTopicCard } from './ObjectivesTopicCard'
import { InferredTag } from './InferredTag'
import type { ConfirmedSettings, IntakeMode, Proposal } from '../ai/intake'
import { LANGUAGES } from '../options'
import { researchTypeInfo } from '../researchTypes'
import { RESEARCH_METHOD_LABELS, type ResearchMethod } from '../types'

interface Props {
  proposal: Proposal
  /** The method picked so far, if any. */
  method: ResearchMethod | null
  /** What was confirmed in the settings steps so far. */
  confirmed: Partial<ConfirmedSettings>
  /** Everything is collected: Build Study shows. */
  complete: boolean
  mode: IntakeMode
  /** The goal and the objectives the researcher kept (thumbs up), by text: their Inferred tag is gone. */
  kept: string[]
  onKeep: (key: string) => void
  /** What the researcher asks to change about the goal or the objectives (thumbs down): sent to the chat as their message. */
  onAdjust: (request: string) => void
  building: boolean
  onBuild: () => void
  /** Drops the unfinished plan and returns to the initial intake screen. */
  onCancel: () => void
}

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex flex-col gap-1">
    <span className="text-ui-label text-surface-foreground">{label}</span>
    <span className="text-body-base text-surface-foreground">{children}</span>
  </div>
)

/**
 * The study plan beside the chat, like a document that fills in as the chat collects it: the research goal, the audience profile and the learning objectives, and the setup (method, research type,
 * language, recording) as each is known. Build Study appears only once everything is collected; Cancel goes back to the first intake screen.
 */
export function StudyPlanPanel({ proposal, method, confirmed, complete, mode, kept, onKeep, onAdjust, building, onBuild, onCancel }: Props) {
  const type = confirmed.researchType ?? proposal.researchType
  const open = proposal.questions.filter((q) => q.kind === 'open-end').length
  // Every language the activity can use, the chosen default first.
  const languages = confirmed.language ? [...LANGUAGES].sort((a, b) => Number(b.value === confirmed.language) - Number(a.value === confirmed.language)) : []
  /** The Inferred tag, with thumbs up (keep it) and thumbs down (say what to change, sent to the chat), on what the AI wrote itself. */
  const tag = (field: 'goal' | 'objectives', text: string, name: string) => {
    const key = `${field}:${text}`
    const written = mode !== 'review' && proposal.inferredBrief && (proposal.inferredFields ?? ['goal', 'objectives']).includes(field)
    return written && !kept.includes(key) ? <InferredTag onConfirm={() => onKeep(key)} onReject={(wanted) => onAdjust(`Change the ${name}: ${wanted}`)} /> : undefined
  }
  return (
    <aside aria-label="Study plan" className="mt-4 ml-20 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface">
      <header className="flex flex-col gap-1 border-b border-border px-5 py-4">
        <h2 className="text-heading-h3 text-foreground">Study Plan</h2>
        <p className="text-body-small text-surface-foreground">Research goal, audience profile, learning objectives and settings at a glance.</p>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-start gap-4 overflow-y-auto p-5">
        <div className="flex flex-col gap-4">
          <TopicCard icon={<Target size={24} aria-hidden />} title="Research Goal" badge={tag('goal', proposal.goal, 'research goal')} description={proposal.goal} />
          <AudienceTopicCard text={proposal.audience} selection={proposal.audienceSelection} />
          <ObjectivesTopicCard objectives={proposal.objectives} badge={tag('objectives', (proposal.objectives ?? []).join('\n'), 'learning objectives')} />
        </div>
        <TopicCard
          icon={<Gear size={24} aria-hidden />}
          title="Setup"
          description={
            <span className="flex flex-col gap-4">
              {proposal.questions.length > 0 && (
                <span className="grid grid-cols-2 gap-2">
                  <StatCard label="Open-ends" value={open} />
                  <StatCard label="Close-ends" value={proposal.questions.length - open} />
                </span>
              )}
              {method && <Field label="Data collection mode">{RESEARCH_METHOD_LABELS[method]}</Field>}
              {type && <Field label="Research Method">{researchTypeInfo(type).label}</Field>}
              {confirmed.language && (
                <Field label="Languages">
                  <span className="flex flex-col gap-1">
                    {languages.map((l) => (
                      <span key={l.value} className="flex items-center gap-2">
                        {l.label}
                        {l.value === confirmed.language && <Badge type="secondary">Default</Badge>}
                      </span>
                    ))}
                  </span>
                </Field>
              )}
              {confirmed.recordVideo !== undefined && <Field label="Video Recording">{confirmed.recordVideo ? 'On' : 'Off'}</Field>}
            </span>
          }
        />
      </div>
      <footer className="flex items-center justify-end gap-2 border-t border-border px-5 py-4">
        <Button variant="ghost" disabled={building} onClick={onCancel}>
          Cancel
        </Button>
        {complete && (
          <Button disabled={building} onClick={onBuild}>
            Build Study
          </Button>
        )}
      </footer>
    </aside>
  )
}
