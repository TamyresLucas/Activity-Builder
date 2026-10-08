import { useState } from 'react'
import { Button, QuestionNavItem, SearchBar } from '@discuss-ds/ui'
import { ChatCircleDots, Clipboard, Plus } from '@phosphor-icons/react'
import { questionError } from '../methods'
import { iconType, type Activity } from '../types'

interface Props {
  activity: Activity
  selectedId: string | null
  onSelect: (id: string) => void
  onMove: (id: string, toIndex: number) => void
  onAddQuestion: () => void
  /** A settings panel is open beside it: the outline narrows so everything fits, and stays visible. */
  compact?: boolean
}

export function OutlinePanel({ activity, selectedId, onSelect, onMove, onAddQuestion, compact }: Props) {
  const [query, setQuery] = useState('')
  const [dragId, setDragId] = useState<string | null>(null)
  const q = query.trim().toLowerCase()
  const visible = activity.questions.filter((x) => !q || x.text.toLowerCase().includes(q) || x.label.toLowerCase().includes(q))

  const messageRow = (id: 'consent' | 'welcome' | 'goodbye', text: string) => (
    <li>
      <button
        type="button"
        aria-current={selectedId === id ? 'true' : undefined}
        onClick={() => onSelect(id)}
        className={`flex h-9.5 w-full items-center gap-2 rounded-sm border px-2 text-left text-sm text-card-foreground transition-colors hover:bg-accent-soft focus-visible:border-input-accent focus-visible:outline-none ${selectedId === id ? 'border-input-accent' : 'border-border'}`}
      >
        {id === 'consent' ? (
          <Clipboard size={16} weight="duotone" className={selectedId === id ? 'text-accent-foreground' : 'text-muted-foreground'} />
        ) : (
          <ChatCircleDots size={16} className={selectedId === id ? 'text-accent-foreground' : 'text-muted-foreground'} />
        )}
        <span className="truncate">{text}</span>
      </button>
    </li>
  )

  return (
    <aside className={`flex max-h-[calc(100vh-8rem)] shrink-0 flex-col gap-4 overflow-hidden rounded-xl bg-card p-4 transition-[width] ${compact ? "w-[300px]" : "w-[370px]"}`} aria-label="Outline">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-body-section text-surface-foreground">Outline</h2>
        <Button variant="outline" onClick={() => onAddQuestion()}>
          <Plus size={16} aria-hidden /> Add question
        </Button>
      </div>
      <SearchBar placeholder="Search questions" value={query} onChange={(e) => setQuery(e.target.value)} onClear={() => setQuery('')} />
      <ul className="flex flex-col gap-2 overflow-y-auto">
        {activity.consentForm && messageRow('consent', 'Consent form')}
        {messageRow('welcome', 'Welcome message')}
        {visible.map((item) => {
          const index = activity.questions.indexOf(item)
          return (
            <li
              key={item.id}
              draggable
              onDragStart={() => setDragId(item.id)}
              onDragEnd={() => setDragId(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragId && dragId !== item.id) onMove(dragId, index)
                setDragId(null)
              }}
              className={dragId === item.id ? 'opacity-50' : undefined}
            >
              <QuestionNavItem
                questionType={iconType(item.kind)}
                error={!!questionError(activity.method, item.kind)}
                selected={item.id === selectedId}
                onClick={() => onSelect(item.id)}
                title={item.text}
              >
                {item.text || 'Untitled question'}
              </QuestionNavItem>
            </li>
          )
        })}
        {messageRow('goodbye', 'Goodbye message')}
        {visible.length === 0 && <li className="px-1 text-sm text-muted-foreground">No questions match “{query}”.</li>}
      </ul>
    </aside>
  )
}
