import { useState } from 'react'
import { Button, QuestionNavItem, SearchBar } from '@discuss-ds/ui'
import { ChatCircleDots, Plus } from '@phosphor-icons/react'
import type { Activity } from '../types'

interface Props {
  activity: Activity
  selectedId: string | null
  onSelect: (id: string) => void
  onMove: (id: string, toIndex: number) => void
  onAddQuestion: () => void
}

export function OutlinePanel({ activity, selectedId, onSelect, onMove, onAddQuestion }: Props) {
  const [query, setQuery] = useState('')
  const [dragId, setDragId] = useState<string | null>(null)
  const q = query.trim().toLowerCase()
  const visible = activity.questions.filter((x) => !q || x.text.toLowerCase().includes(q) || x.label.toLowerCase().includes(q))

  return (
    <aside className="flex max-h-[calc(100vh-8rem)] w-[370px] shrink-0 flex-col gap-4 overflow-hidden rounded-lg bg-card p-4" aria-label="Outline">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-xl font-semibold text-primary">Outline</h2>
        <Button variant="outline" size="sm" onClick={onAddQuestion}>
          <Plus size={16} aria-hidden /> Add question
        </Button>
      </div>
      <SearchBar placeholder="Search questions" value={query} onChange={(e) => setQuery(e.target.value)} onClear={() => setQuery('')} />
      <ul className="flex flex-col gap-2 overflow-y-auto">
        <li>
          <button
            type="button"
            onClick={() => onSelect('welcome')}
            className="flex h-10 w-full items-center gap-2 rounded-md border border-border px-3 text-left text-sm text-card-foreground"
          >
            <ChatCircleDots size={16} className="text-muted-foreground" />
            <span className="truncate">Welcome message</span>
          </button>
        </li>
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
                questionType={item.kind}
                selected={item.id === selectedId}
                onClick={() => onSelect(item.id)}
                title={item.text}
              >
                {item.text || 'Untitled question'}
              </QuestionNavItem>
            </li>
          )
        })}
        {visible.length === 0 && <li className="px-1 text-sm text-muted-foreground">No questions match “{query}”.</li>}
      </ul>
    </aside>
  )
}
