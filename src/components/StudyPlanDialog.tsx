import { Button, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, TopicCard } from '@discuss-ds/ui'
import { Gear, Target } from '@phosphor-icons/react'
import { AudienceText } from './AudienceTopicCard'
import { ObjectivesTopicCard } from './ObjectivesTopicCard'
import type { ConfirmedSettings, Proposal } from '../ai/intake'
import { LANGUAGES } from '../options'
import { researchTypeInfo } from '../researchTypes'
import { RESEARCH_METHOD_LABELS, type ResearchMethod } from '../types'

interface Props {
  open: boolean
  proposal: Proposal
  method: ResearchMethod
  settings: ConfirmedSettings
  onBuild: () => void
  /** Closes the plan and returns to the initial intake screen. */
  onCancel: () => void
}

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex flex-col gap-1">
    <span className="text-ui-label text-surface-foreground">{label}</span>
    <span className="text-body-base text-surface-foreground">{children}</span>
  </div>
)

/**
 * Everything the chat collected, at a glance, before the study is built: the research goal, the learning objectives, and the setup (method, research type, audience profile,
 * language, recording). It opens only once nothing is left to ask; Cancel goes back to the first intake screen.
 */
export function StudyPlanDialog({ open, proposal, method, settings, onBuild, onCancel }: Props) {
  const type = settings.researchType ?? proposal.researchType
  const language = LANGUAGES.find((l) => l.value === settings.language)?.label ?? settings.language
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent className="max-w-250">
        <DialogHeader>
          <DialogTitle>Study Plan</DialogTitle>
          <DialogDescription>Research goal, audience profile, learning objectives and settings at a glance.</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-start gap-6">
          <div className="flex flex-col gap-4">
            <TopicCard icon={<Target size={24} aria-hidden />} title="Research Goal" description={proposal.goal} />
            <ObjectivesTopicCard objectives={proposal.objectives} />
          </div>
          <TopicCard
            icon={<Gear size={24} aria-hidden />}
            title="Setup"
            description={
              <span className="flex flex-col gap-4">
                <Field label="Method">{RESEARCH_METHOD_LABELS[method]}</Field>
                {type && <Field label="Research Type">{researchTypeInfo(type).label}</Field>}
                <Field label="Audience Profile">
                  <AudienceText text={proposal.audience} selection={proposal.audienceSelection} />
                </Field>
                <Field label="Languages">
                  <span className="flex items-center justify-between gap-2">
                    {language}
                    <span className="rounded-md bg-secondary px-2 py-1 text-body-small text-secondary-foreground">Default</span>
                  </span>
                </Field>
                {settings.recordVideo !== undefined && <Field label="Video Recording">{settings.recordVideo ? 'On' : 'Off'}</Field>}
              </span>
            }
          />
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onBuild}>Build Study</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
