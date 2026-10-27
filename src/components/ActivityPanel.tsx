import { useEffect, useState } from 'react'
import { TabItem, TabNavigation, Tabs } from '@discuss-ds/ui'
import { ActivitySummary, AudienceProfileCard, type AiReviewControls } from './ActivitySummary'
import { InferredTag } from './InferredTag'
import { ActivitySettings, AiModeratorSettings } from './ActivitySettingsPanel'
import { METHODS } from '../methods'
import type { ResearchTypeId } from '../researchTypes'
import { RESEARCH_METHOD_LABELS, type Activity, type ActivityOptions, type BriefField, type LearningObjective } from '../types'

type Tab = 'summary' | 'settings' | 'moderator'

interface Props {
  activity: Activity
  onGoalChange: (goal: string) => void
  onAudienceSelect: (selection: string) => void
  onObjectivesChange: (objectives: LearningObjective[]) => void
  onConfirmBrief?: (field: BriefField) => void
  /** The research type the researcher picked in the Summary, and a thumbs up on the one the AI chose. */
  onResearchTypeChange?: (type: ResearchTypeId) => void
  onConfirmResearchType?: () => void
  onRejectBrief?: (field: BriefField, wanted: string) => void
  onOptionsChange: (options: ActivityOptions, inferredOptions: (keyof ActivityOptions)[] | undefined) => void
  onConfirmInferred?: (key: keyof ActivityOptions) => void
  onRejectInferred?: (key: keyof ActivityOptions, wanted: string) => void
  viewLanguage: string
  translatingTo: string | null
  translateError: string | null
  onViewLanguageChange: (language: string) => void
  aiReview?: AiReviewControls
  /** Opens a tab (a finding about the audience profile, which lives in Settings, was asked to be edited). */
  tabRequest?: { tab: Tab; n: number }
}

/**
 * The activity panel (on the right): the research method's name and three tabs. Summary (the language, the numbers, the research goal and the target
 * audience), Settings (the activity-level settings) and AI Moderator (the voice; only for methods with an AI moderator).
 */
export function ActivityPanel({ tabRequest, activity, onGoalChange, onAudienceSelect, onObjectivesChange, onConfirmBrief, onRejectBrief, onResearchTypeChange, onConfirmResearchType, onOptionsChange, onConfirmInferred, onRejectInferred, viewLanguage, translatingTo, translateError, onViewLanguageChange, aiReview }: Props) {
  const [tab, setTab] = useState<Tab>('summary')
  useEffect(() => {
    if (tabRequest) setTab(tabRequest.tab)
  }, [tabRequest])
  const hasModerator = METHODS[activity.method].options.interviewer
  // Falls back to the summary when the activity switches to a method without an AI moderator.
  const shown: Tab = tab === 'moderator' && !hasModerator ? 'summary' : tab

  return (
    <aside className="flex w-[419px] shrink-0 flex-col gap-6 overflow-y-auto border-l border-border bg-surface p-4" aria-label="Activity">
      <div className="flex flex-col gap-4">
<div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-semibold text-primary">
            {/* Sentence case, as in the design: "AI interview". */}
            {RESEARCH_METHOD_LABELS[activity.method].replace(/ ([A-Z])/g, (_, c: string) => ` ${c.toLowerCase()}`)}
        </h2>
        </div>
        <Tabs value={shown} onValueChange={(v) => setTab(v as Tab)}>
          <TabNavigation aria-label="Activity sections">
            <TabItem value="summary">Summary</TabItem>
            <TabItem value="settings">Settings</TabItem>
            {hasModerator && <TabItem value="moderator">AI Moderator</TabItem>}
          </TabNavigation>
        </Tabs>
      </div>
      {shown === 'summary' && (
        <ActivitySummary
          activity={activity}
          onGoalChange={onGoalChange}
          onObjectivesChange={onObjectivesChange}
          onConfirmBrief={onConfirmBrief}
          onRejectBrief={onRejectBrief}
          viewLanguage={viewLanguage}
          translatingTo={translatingTo}
          translateError={translateError}
          onViewLanguageChange={onViewLanguageChange}
          aiReview={aiReview}
        />
      )}
      {shown === 'settings' && (
        <div className="flex flex-col gap-8">
          {/* Who the study addresses is chosen from the project's audience profiles: a setting of the study, not part of its summary. */}
          <AudienceProfileCard activity={activity} onSelect={onAudienceSelect} tag={activity.inferredBrief?.includes('audience') ? <InferredTag onConfirm={onConfirmBrief && (() => onConfirmBrief('audience'))} onReject={onRejectBrief && ((wanted) => onRejectBrief('audience', wanted))} /> : null} />
          <ActivitySettings activity={activity} onChange={onOptionsChange} onConfirmInferred={onConfirmInferred} onRejectInferred={onRejectInferred} onResearchTypeChange={onResearchTypeChange} onConfirmResearchType={onConfirmResearchType} />
        </div>
      )}
      {shown === 'moderator' && <AiModeratorSettings activity={activity} onChange={onOptionsChange} />}
    </aside>
  )
}
