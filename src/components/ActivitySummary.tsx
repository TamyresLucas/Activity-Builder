import { useState } from 'react'
import { ActivityStructure, InlineEdit, Input } from '@discuss-ds/ui'
import { estimateMinutes } from '../data/seed'
import type { Activity } from '../types'

/** Tag management (audience tags, add/remove) is hidden for now. Flip to bring it back; the state and actions are intact. */
const SHOW_TAGS = false

interface Props {
  activity: Activity
  onGoalChange: (goal: string) => void
  onAudienceChange: (text: string) => void
  onAddTag: (tag: string) => void
  onRemoveTag: (tag: string) => void
}

export function ActivitySummary({ activity, onAddTag, onRemoveTag, onGoalChange, onAudienceChange }: Props) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')

  const commitTag = () => {
    if (draft.trim()) onAddTag(draft)
    setDraft('')
    setAdding(false)
  }

  const editable = (label: string, value: string, onChange: (v: string) => void) => (
    <InlineEdit multiline className="-mx-3 w-auto" aria-label={label} value={value} onValueChange={onChange} />
  )

  return (
    <div className="flex flex-col gap-3">
      <ActivityStructure
        title="Activity Summary"
        stats={[
          { id: 'questions', label: 'Total questions', value: activity.questions.length },
          { id: 'time', label: 'Completion time', value: `${estimateMinutes(activity.questions)} minutes` },
        ]}
        sections={[
          { id: 'goal', heading: 'Research Goal', body: editable('Research goal', activity.goal, onGoalChange) },
          {
            id: 'audience',
            heading: 'Target Audience',
            body: editable('Target audience', activity.audienceDescription, onAudienceChange),
            tags: SHOW_TAGS ? activity.audience : undefined,
          },
        ]}
        onRemoveTag={SHOW_TAGS ? (_, tag) => onRemoveTag(tag) : undefined}
        onAddTag={SHOW_TAGS ? () => setAdding(true) : undefined}
      />
      {adding && (
        <Input
          autoFocus
          aria-label="New audience tag"
          placeholder="Add a tag and press Enter"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitTag}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitTag()
            if (e.key === 'Escape') {
              setDraft('')
              setAdding(false)
            }
          }}
        />
      )}
    </div>
  )
}
