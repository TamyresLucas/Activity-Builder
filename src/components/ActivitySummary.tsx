import { useState } from 'react'
import { ActivityStructure, Input, Textarea } from '@discuss-ds/ui'
import { estimateMinutes } from '../data/seed'
import type { Activity } from '../types'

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
  const [editing, setEditing] = useState<'goal' | 'audience' | null>(null)

  const commitTag = () => {
    if (draft.trim()) onAddTag(draft)
    setDraft('')
    setAdding(false)
  }

  const editable = (field: 'goal' | 'audience', value: string, onChange: (v: string) => void) =>
    editing === field ? (
      <Textarea
        autoFocus
        aria-label={field === 'goal' ? 'Research goal' : 'Target audience'}
        value={value}
        rows={5}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setEditing(null)}
      />
    ) : (
      <button type="button" className="-mx-2 w-[calc(100%+1rem)] cursor-text rounded-sm px-2 text-left hover:bg-accent-soft" onClick={() => setEditing(field)}>
        {value}
      </button>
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
          { id: 'goal', heading: 'Research Goal', body: editable('goal', activity.goal, onGoalChange) },
          {
            id: 'audience',
            heading: 'Target Audience',
            body: editable('audience', activity.audienceDescription, onAudienceChange),
            tags: activity.audience,
          },
        ]}
        onRemoveTag={(_, tag) => onRemoveTag(tag)}
        onAddTag={() => setAdding(true)}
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
