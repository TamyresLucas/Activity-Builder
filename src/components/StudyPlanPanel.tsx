import { Badge, Button, TopicCard } from '@discuss-ds/ui'
import { Gear, Target } from '@phosphor-icons/react'
import { AudienceTopicCard } from './AudienceTopicCard'
import { ObjectivesTopicCard } from './ObjectivesTopicCard'
import type { ConfirmedSettings, Proposal } from '../ai/intake'
import { LANGUAGES } from '../options'
import { researchTypeInfo } from '../researchTypes'
import { RESEARCH_METHOD_LABELS, type ResearchMethod } from '../types'

interface Props {
  proposal: Proposal
  /** The method picked so far, if any. */
  method: ResearchMethod | null
  /** What was collected in the settings steps; null until everything is. */
  settings: ConfirmedSettings | null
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
export function StudyPlanPanel({ proposal, method, settings, building, onBuild, onCancel }: Props) {
  const type = settings?.researchType ?? proposal.researchType
  // Every language the activity can use, the chosen default first.
  const languages = settings ? [...LANGUAGES].sort((a, b) => Number(b.value === settings.language) - Number(a.value === settings.language)) : []
  return (
    <aside aria-label="Study plan" className="mt-4 ml-20 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface">
      <header className="flex flex-col gap-1 border-b border-border px-5 py-4">
        <h2 className="text-heading-h3 text-foreground">Study Plan</h2>
        <p className="text-body-small text-surface-foreground">Research goal, audience profile, learning objectives and settings at a glance.</p>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-start gap-4 overflow-y-auto p-5">
        <div className="flex flex-col gap-4">
          <TopicCard icon={<Target size={24} aria-hidden />} title="Research Goal" description={proposal.goal} />
          <AudienceTopicCard text={proposal.audience} selection={proposal.audienceSelection} />
          <ObjectivesTopicCard objectives={proposal.objectives} />
        </div>
        <TopicCard
          icon={<Gear size={24} aria-hidden />}
          title="Setup"
          description={
            <span className="flex flex-col gap-4">
              {method && <Field label="Method">{RESEARCH_METHOD_LABELS[method]}</Field>}
              {settings && type && <Field label="Research Type">{researchTypeInfo(type).label}</Field>}
              {settings && (
                <Field label="Languages">
                  <span className="flex flex-col gap-1">
                    {languages.map((l) => (
                      <span key={l.value} className="flex items-center gap-2">
                        {l.label}
                        {l.value === settings.language && <Badge type="secondary">Default</Badge>}
                      </span>
                    ))}
                  </span>
                </Field>
              )}
              {settings?.recordVideo !== undefined && <Field label="Video Recording">{settings.recordVideo ? 'On' : 'Off'}</Field>}
            </span>
          }
        />
      </div>
      <footer className="flex items-center justify-end gap-2 border-t border-border px-5 py-4">
        <Button variant="ghost" disabled={building} onClick={onCancel}>
          Cancel
        </Button>
        {settings && (
          <Button disabled={building} onClick={onBuild}>
            Build Study
          </Button>
        )}
      </footer>
    </aside>
  )
}
