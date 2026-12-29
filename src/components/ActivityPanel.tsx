import { useEffect, useState } from 'react'
import { Button, TabItem, TabNavigation, Tabs } from '@discuss-ds/ui'
import { X } from '@phosphor-icons/react'
import { ActivitySummary } from './ActivitySummary'
import { PhoneSettings } from './PhoneSettings'
import { ActivitySettings, AiModeratorSettings } from './ActivitySettingsPanel'
import type { BriefStepField } from '../ai/useGeminiChat'
import { METHODS } from '../methods'
import type { ResearchTypeId } from '../researchTypes'
import { RESEARCH_METHOD_LABELS, type Activity, type ActivityOptions, type BriefField, type LearningObjective } from '../types'

type Tab = 'summary' | 'settings' | 'moderator'

interface Props {
  activity: Activity
  onGoalChange: (goal: string) => void
  onAudienceChange: (audience: string) => void
  onObjectivesChange: (objectives: LearningObjective[]) => void
  onConfirmBrief?: (field: BriefField) => void
  /** The research type the researcher picked in the Summary, and a thumbs up on the one the AI chose. */
  onResearchTypeChange?: (type: ResearchTypeId) => void
  onConfirmResearchType?: () => void
  onRejectResearchType?: () => void
  onRejectBrief?: (field: BriefField, wanted: string) => void
  onConfirmBackground: () => void
  onRejectBackground: (wanted: string) => void
  onBackgroundChange: (updates: Partial<Pick<Activity, 'backgroundContext' | 'backgroundFiles' | 'attachedFiles' | 'inferred'>>) => void
  onOptionsChange: (options: ActivityOptions, inferredOptions: (keyof ActivityOptions)[] | undefined) => void
  onConfirmInferred?: (key: keyof ActivityOptions) => void
  onRejectInferred?: (key: keyof ActivityOptions, wanted: string) => void
  viewLanguage: string
  translatingTo: string | null
  translateError: string | null
  onViewLanguageChange: (language: string) => void
  /** Opens a tab (a finding about the audience profile, which lives in Settings, was asked to be edited). */
  tabRequest?: { tab: Tab; n: number }
  /** The panel is a drawer over the study (narrow windows): it has a close button. */
  onClose?: () => void
  /** A phone's review step about one of the study's texts: only its card shows (Tamy, 2026-12-29). */
  only?: BriefStepField | null
  /** On a phone the Summary's cards are above the Welcome card and its numbers in the menu, so the panel is only Settings, in a phone's own layout (`PhoneSettings`; Tamy, 2026-12-29). */
  phone?: boolean
}

/**
 * The activity panel (on the right): the study type's name and three tabs. Summary (the language, the numbers, the research goal and the target
 * audience), Settings (the activity-level settings) and AI Moderator (the voice; only for methods with an AI moderator).
 */
export function ActivityPanel({ tabRequest, onClose, only, phone, activity, onGoalChange, onAudienceChange, onBackgroundChange, onConfirmBackground, onRejectBackground, onObjectivesChange, onConfirmBrief, onRejectBrief, onResearchTypeChange, onConfirmResearchType, onRejectResearchType, onOptionsChange, onConfirmInferred, onRejectInferred, viewLanguage, translatingTo, translateError, onViewLanguageChange }: Props) {
  const [tab, setTab] = useState<Tab>('summary')
  useEffect(() => {
    if (tabRequest) setTab(tabRequest.tab)
  }, [tabRequest])
  const hasModerator = METHODS[activity.method].options.interviewer
  // Falls back to the summary when the activity switches to a method without an AI moderator.
  const shown: Tab = only === 'background' ? 'moderator' : only ? 'summary' : phone ? 'settings' : tab === 'moderator' && !hasModerator ? 'summary' : tab

  return (
    <aside className={`flex w-(--right-panel-width) shrink-0 flex-col gap-6 scroll-pb-(--phone-ask-ai-room) overflow-y-auto p-4 pb-[calc(var(--sys-space-unit)*4+var(--phone-ask-ai-room,0px))] ${only ? 'bg-background pt-8' : phone ? 'bg-background' : 'border-l border-border bg-surface'}`} aria-label="Study">
      {phone && !only && (
        <PhoneSettings key={activity.id} onClose={onClose} activity={activity} onChange={onOptionsChange} onConfirmInferred={onConfirmInferred} onRejectInferred={onRejectInferred} onBackgroundChange={onBackgroundChange} onConfirmBackground={onConfirmBackground} onRejectBackground={onRejectBackground} />
      )}
      {!phone && !only && <div className="flex flex-col gap-4">
<div className="flex items-center justify-between gap-2">
                  <h2 className="text-body-section text-surface-foreground">
            {/* Sentence case, as in the design: "AI interview". */}
            {RESEARCH_METHOD_LABELS[activity.method].replace(/ ([A-Z])/g, (_, c: string) => ` ${c.toLowerCase()}`)}
        </h2>
          {onClose && (
            <Button variant="ghost" size="icon" aria-label="Close side panel" onClick={onClose}>
              <X size={18} aria-hidden />
            </Button>
          )}
        </div>
        <Tabs value={shown} onValueChange={(v) => setTab(v as Tab)}>
          <TabNavigation aria-label="Study sections">
            <TabItem value="summary">Summary</TabItem>
            <TabItem value="settings">Settings</TabItem>
            {hasModerator && <TabItem value="moderator">AI Moderator</TabItem>}
          </TabNavigation>
        </Tabs>
      </div>}
      {shown === 'summary' && (
        <ActivitySummary
          only={only}
          activity={activity}
          onGoalChange={onGoalChange}
          onAudienceChange={onAudienceChange}
          onObjectivesChange={onObjectivesChange}
          onConfirmBrief={onConfirmBrief}
          onRejectBrief={onRejectBrief}
          viewLanguage={viewLanguage}
          translatingTo={translatingTo}
          translateError={translateError}
          onViewLanguageChange={onViewLanguageChange}
        />
      )}
      {!phone && shown === 'settings' && (
        <ActivitySettings activity={activity} onChange={onOptionsChange} onConfirmInferred={onConfirmInferred} onRejectInferred={onRejectInferred} onResearchTypeChange={onResearchTypeChange} onConfirmResearchType={onConfirmResearchType} onRejectResearchType={onRejectResearchType} />
      )}
      {shown === 'moderator' && <AiModeratorSettings only={only} activity={activity} onChange={onOptionsChange} onBackgroundChange={onBackgroundChange} onConfirmBackground={onConfirmBackground} onRejectBackground={onRejectBackground} />}
    </aside>
  )
}
