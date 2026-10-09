import { useState } from 'react'
import {
  AIMiniAvatar,
  ActivityStructure,
  Button,
  EditableTag,
  Field,
  InlineEdit,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatCard,
} from '@discuss-ds/ui'
import { Gear } from '@phosphor-icons/react'
import { estimateMinutes } from '../methods'
import { LANGUAGES } from '../options'
import { RESEARCH_METHOD_LABELS, type Activity } from '../types'

/** Tag management (audience tags, add/remove) is hidden for now. Flip to bring it back; the state and actions are intact. */
const SHOW_TAGS = false

interface Props {
  activity: Activity
  onGoalChange: (goal: string) => void
  onAudienceChange: (text: string) => void
  onAddTag: (tag: string) => void
  onRemoveTag: (tag: string) => void
  onOpenSettings: () => void
  /** The language being viewed: the written one, or one the content is shown translated into. */
  viewLanguage: string
  /** Set while the AI is translating into this language. */
  translatingTo: string | null
  translateError: string | null
  onViewLanguageChange: (language: string) => void
}

/** Three separate widgets with the same card, title style and colour: the summary stats, the research goal and the target audience. */
export function ActivitySummary({ activity, onAddTag, onRemoveTag, onGoalChange, onAudienceChange, onOpenSettings, viewLanguage, translatingTo, translateError, onViewLanguageChange }: Props) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')


  const commitTag = () => {
    if (draft.trim()) onAddTag(draft)
    setDraft('')
    setAdding(false)
  }

  // Inline-edit text, offset by the field's own padding so it lines up with the card title.
  const editable = (label: string, value: string, onChange: (v: string) => void) => (
    <InlineEdit multiline className="-mx-3 w-auto" aria-label={label} value={value} onValueChange={onChange} />
  )

  return (
    <div className="flex flex-col gap-4">
      <ActivityStructure
        title={RESEARCH_METHOD_LABELS[activity.method]}
        action={
          <Button variant="outline" onClick={onOpenSettings}>
            <Gear size={16} /> Settings
          </Button>
        }
        stats={[]}
      >
        <Field label="Language" description={translateError ?? undefined} status={translateError ? 'error' : undefined}>
          {(control) => (
            <Select value={viewLanguage} onValueChange={onViewLanguageChange} disabled={!!translatingTo}>
              <SelectTrigger {...control}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l.value} value={l.value}>
                    {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
        {translatingTo && <AIMiniAvatar status="thinking" label={`Translating to ${LANGUAGES.find((l) => l.value === translatingTo)?.label ?? translatingTo}...`} />}
        <div className="grid grid-cols-2 gap-3">
          <StatCard label="Total questions" value={activity.questions.length} />
          <StatCard label="Completion time" value={`${estimateMinutes(activity)} minutes`} />
        </div>
      </ActivityStructure>
      <ActivityStructure title="Research Goal" stats={[]}>
        {editable('Research goal', activity.goal, onGoalChange)}
      </ActivityStructure>
      <ActivityStructure title="Target Audience" stats={[]}>
        {editable('Target audience', activity.audienceDescription, onAudienceChange)}
        {SHOW_TAGS && (
          <div className="flex flex-wrap items-center gap-2">
            {activity.audience.map((tag) => (
              <EditableTag key={tag} type="editable" onRemove={() => onRemoveTag(tag)}>
                {tag}
              </EditableTag>
            ))}
            <EditableTag type="add" onClick={() => setAdding(true)}>
              Add tag
            </EditableTag>
          </div>
        )}
        {SHOW_TAGS && adding && (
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
      </ActivityStructure>
    </div>
  )
}
