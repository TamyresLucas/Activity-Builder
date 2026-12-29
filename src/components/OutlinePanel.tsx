import { useState, type ReactNode } from 'react'
import { FEATURES } from '../features'
import { DndContext, DragOverlay, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core'
import { restrictToVerticalAxis } from '@dnd-kit/modifiers'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Badge, Button, QuestionNavItem, SearchBar, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, TabItem, TabNavigation, Tabs } from '@discuss-ds/ui'
import { ChatCircleDots, CheckCircle, Clipboard, Plus, Sparkle, X } from '@phosphor-icons/react'
import { useQuality } from '../quality/QualityContext'
import { applyEdits, canApply, noteTypeOf, NOTE_TYPES, notesFor, targetLabel, typoNotes, type ChatRecommendation, type NewQuestionNote, type OptimizeNote } from '../quality/optimize'
import { proofreadItems, useProofread } from '../proofread'
import { OptimizePanel } from './OptimizePanel'
import { useHoverState } from '../hover'
import { HealthStats, RunQualityCheck, type AiReviewControls } from './ActivitySummary'
import { iconType, type Activity } from '../types'

interface Props {
  activity: Activity
  selectedId: string | null
  onSelect: (id: string) => void
  onMove: (id: string, toIndex: number) => void
  onAddQuestion: () => void
  /** The panel is a drawer over the study (small windows): it has a close button. */
  onClose?: () => void
  /** A translation is being edited: rows can't be reordered and questions can't be added. */
  locked?: boolean
  /** The suggested improvements waiting in the study: apply the ones named (all when none are), or drop one. */
  onApplySuggestions: (ids?: string[]) => void
  onDismissSuggestion: (id: string) => void
  /** A text the proofreader reads (by its key, see `proofreadItems`) gets new wording: a typo was fixed from Optimize. */
  onFixText: (key: string, text: string) => void
  /** The questions the chat recommended that are still waiting, and adding one (at its index) to the study. */
  recommendations: ChatRecommendation[]
  onCreateQuestion: (note: NewQuestionNote) => Promise<void> | void
  /** The Run quality check button, under the Errors and Quality cards of the Optimize tab (none in a translation). */
  aiReview?: AiReviewControls
  /** Open the Optimize tab on the first note about this card (a click on a question's red tag); `n` makes a repeat request count. */
  noteRequest?: { target: string; n: number }
}

/** An outline row that can be dragged anywhere to reorder; its original slot is dimmed while a copy follows the pointer. */
function SortableOutlineItem({ id, locked, children }: { id: string; locked?: boolean; children: ReactNode }) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={isDragging ? 'opacity-40' : undefined} {...(locked ? {} : listeners)}>
      {children}
    </li>
  )
}

/**
 * The left bar: the Outline (the study's parts in order, to jump to and reorder) and, beside it, Optimize (every note on the study, to review one at a time; Tamy, 2026-11-05). The header button
 * follows the tab: Add Question on Outline, Apply all on Optimize when more than one note can be applied.
 */
export function OutlinePanel({ activity, selectedId, onSelect, onMove, onAddQuestion, onClose, locked, onApplySuggestions, onDismissSuggestion, onFixText, recommendations, onCreateQuestion, aiReview, noteRequest }: Props) {
  const [tab, setTab] = useState<'outline' | 'optimize'>('outline')
  const [applyingAll, setApplyingAll] = useState(false)
  const [query, setQuery] = useState('')
  const { hoveredId, setHoveredId } = useHoverState()
  const { report, readOnly, applyAll, dismiss } = useQuality()
  // A recommendation from the chat the researcher dismissed here: it stays in the chat, it is not listed again.
  const [hiddenRecs, setHiddenRecs] = useState<Set<string>>(new Set())
  const proofread = useProofread()
  // Typos are listed too (Tamy, 2026-11-05), but not in a translation being edited: the checker reads the written-in language only.
  const notes = notesFor(activity, report, locked ? [] : typoNotes(activity, proofread.marksFor), locked ? [] : recommendations.filter((r) => !hiddenRecs.has(`rec:${r.messageId}:${r.item.id}`)))
  type Typo = Extract<OptimizeNote, { kind: 'typo' }>
  type Reworded = Extract<OptimizeNote, { kind: 'finding' }> & { text: { key: string; start: number; end: number }; after: string }
  const isReworded = (n: OptimizeNote): n is Reworded => n.kind === 'finding' && !!n.text && n.after !== undefined
  /** Makes these edits (a typo's correction, or a rewording that has its typos folded in), each text once, later positions first. */
  const editTexts = (edits: { key: string; start: number; end: number; text: string }[]) => {
    const texts = new Map(proofreadItems(activity).map((i) => [i.key, i.text]))
    for (const key of [...new Set(edits.map((e) => e.key))]) {
      const text = texts.get(key)
      if (text !== undefined) onFixText(key, applyEdits(text, edits.filter((e) => e.key === key)))
    }
  }
  const typoEdit = (t: Typo) => ({ key: t.key, start: t.mark.start, end: t.mark.end, text: t.after })
  const rewordEdit = (n: Reworded) => ({ ...n.text, text: n.after })
  // The dropdown under the tabs filters the Optimize list by the type of note (Must fix, Recommendation, …); a type with no notes left falls back to All.
  const [filter, setFilter] = useState('all')
  const [seenRequest, setSeenRequest] = useState(noteRequest?.n)
  // The request switches to Optimize with every type of note shown; the note itself is opened by OptimizePanel.
  if (FEATURES.qualityCheck && noteRequest && noteRequest.n !== seenRequest) {
    setSeenRequest(noteRequest.n)
    setTab('optimize')
    setFilter('all')
  }
  const types = NOTE_TYPES.filter((t) => notes.all.some((n) => noteTypeOf(n) === t))
  const activeFilter = (types as string[]).includes(filter) ? filter : 'all'
  const shown = activeFilter === 'all' ? notes.all : notes.all.filter((n) => noteTypeOf(n) === activeFilter)
  const applicable = shown.filter(canApply)
  /** Every note that can be applied, card by card (the same as each card's own Apply all), then the suggested improvements; Undo takes each back. */
  const applyEverything = async () => {
    setApplyingAll(true)
    try {
      // Typos and the rewordings that carry their typos first: their positions are in the text as it is now, before any other fix rewrites it.
      const typos = applicable.filter((n): n is Typo => n.kind === 'typo')
      const reworded = applicable.filter(isReworded)
      editTexts([...reworded.map(rewordEdit), ...typos.map(typoEdit)])
      // The other fixes read the notes that are left from the updated study.
      if (reworded.length) await new Promise((resolve) => setTimeout(resolve, 300))
      // New questions go in from the last place to the first, so the places still to come do not move.
      const created = applicable.filter((n): n is NewQuestionNote => n.kind === 'newQuestion').sort((a, b) => b.index - a.index)
      for (const n of created) {
        await onCreateQuestion(n)
        await new Promise((resolve) => setTimeout(resolve, 300))
      }
      const done = new Set(reworded.map((n) => n.id))
      for (const target of [...new Set(applicable.filter((n) => n.kind === 'finding' && !done.has(n.id)).map((n) => n.target))]) await applyAll(target)
      if (applicable.some((n) => n.kind === 'suggestion')) onApplySuggestions()
    } finally {
      setApplyingAll(false)
    }
  }
  const hoverHandlers = (id: string) => ({ onMouseEnter: () => setHoveredId(id), onMouseLeave: () => setHoveredId(null) })
  const [dragId, setDragId] = useState<string | null>(null)
  // A short drag distance keeps a plain click on a row from starting a drag.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const q = query.trim().toLowerCase()
  const visible = activity.questions.filter((x) => !q || x.text.toLowerCase().includes(q) || x.label.toLowerCase().includes(q))

  const dragged = activity.questions.find((x) => x.id === dragId)
  const handleDragStart = (event: DragStartEvent) => setDragId(String(event.active.id))
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setDragId(null)
    if (!over || active.id === over.id) return
    onMove(String(active.id), activity.questions.findIndex((x) => x.id === over.id))
  }
  const number = (id: string) => activity.questions.findIndex((q) => q.id === id) + 1
  const navItem = (item: (typeof activity.questions)[number]) => (
    <QuestionNavItem
      questionType={iconType(item.kind)}
      error={(report.byTarget[item.id] ?? []).some((f) => f.severity === 'blocking')}
      // Only the one error (probes with no Context for AI) is marked here; everything else is an improvement offered in the chat review, not a warning (Tamy, 2026-11-16).
      warning={FEATURES.qualityCheck && (report.byTarget[item.id] ?? []).some((f) => f.severity === 'warning')}
      selected={item.id === selectedId}
      hovered={item.id === hoveredId}
      {...hoverHandlers(item.id)}
      showDragHandle={!locked}
      onClick={() => onSelect(item.id)}
      title={item.text}
      aria-label={`Question ${number(item.id)}: ${item.text || 'Untitled question'}`}
    >
      {/* The number the question's card shows, across all questions even while the list is filtered, so the outline and the canvas match (Tamy, 2026-12-02). */}
      <span className="mr-1.5 tabular-nums text-muted-foreground">Q{number(item.id)}</span>
      {item.text || 'Untitled question'}
    </QuestionNavItem>
  )

  const messageRow = (id: 'consent' | 'welcome' | 'goodbye', text: string) => (
    <li>
      <button
        type="button"
        aria-current={selectedId === id ? 'true' : undefined}
        onClick={() => onSelect(id)}
        {...hoverHandlers(id)}
        className={`flex h-9.5 w-full items-center gap-2 rounded-sm border px-2 text-left text-sm text-card-foreground transition-colors hover:bg-accent-soft focus-visible:border-input-accent focus-visible:outline-none ${hoveredId === id ? 'bg-accent-soft' : ''} ${selectedId === id ? 'border-input-accent' : 'border-border'}`}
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
    <aside className="flex w-(--left-panel-width) shrink-0 flex-col gap-4 overflow-hidden border-r border-border bg-surface p-4" aria-label="Outline and Optimize">
      {/* As tall as its button (Add Question or Apply all) even when Optimize has no Apply all, so the list below never jumps when switching tabs (Tamy, 2026-11-05).
          The same 56px bar as the AI assistant's header (border under it, title 24px in), so switching the left panel leaves the title in place (Tamy, 2026-11-26). */}
      {/* The header holds the title row and, on Outline, the search; its bottom line separates them from the list (Tamy, 2026-11-26). */}
      <div className="-mx-4 -mt-4 flex shrink-0 flex-col border-b border-border px-4 pb-4 data-[search=false]:pb-0" data-search={tab === 'outline' && FEATURES.outlineSearch}>
      <div className="flex h-14 shrink-0 items-center justify-between gap-2">
        {/* With Optimize off, a single tab read as a control with nothing to switch to (Tamy and Zolin, 2026-11-16): the panel has a plain heading instead. */}
        {!FEATURES.qualityCheck ? (
          <h2 className="min-w-0 flex-1 truncate px-2 text-body-section text-surface-foreground">Outline</h2>
        ) : (
        <Tabs value={tab} onValueChange={(v) => setTab(v as 'outline' | 'optimize')}>
          <TabNavigation aria-label="Left panel">
            {/* Each tab has an icon, line when not selected and fill when selected (Tamy, 2026-11-12). */}
            <TabItem value="outline">
              <span className="flex items-center gap-1.5">
                <Clipboard size={16} weight={tab === 'outline' ? 'fill' : 'regular'} aria-hidden />
                Outline
              </span>
            </TabItem>
            {/* Optimize is off for now (`FEATURES.qualityCheck`, 2026-11-13): a review can be asked for in the chat. */}
            {FEATURES.qualityCheck && (
            <TabItem value="optimize">
              <span className="flex items-center gap-1.5">
                <Sparkle size={16} weight={tab === 'optimize' ? 'fill' : 'regular'} aria-hidden />
                Optimize
                {/* The destructive tokens the DS uses for its red tags and cards (Tamy, 2026-11-05), with the error badge's border (Tamy, 2026-11-12). */}
                {notes.all.length > 0 && <Badge type="count" className="border border-destructive-soft-border bg-destructive-soft text-destructive-soft-foreground">{notes.all.length}</Badge>}
              </span>
            </TabItem>
            )}
          </TabNavigation>
        </Tabs>
        )}
        {tab === 'outline'
          ? !locked && (
              <Button variant="outline" onClick={() => onAddQuestion()}>
                <Plus size={16} aria-hidden /> Add Question
              </Button>
            )
          : !readOnly &&
            applicable.length > 1 && (
              <Button variant="outline" disabled={applyingAll} aria-busy={applyingAll} onClick={() => void applyEverything()}>
                <CheckCircle size={16} aria-hidden /> {applyingAll ? 'Applying…' : 'Apply all'}
              </Button>
            )}
        {onClose && (
          <Button variant="ghost" size="icon" aria-label="Close outline" onClick={onClose}>
            <X size={18} aria-hidden />
          </Button>
        )}
      </div>
      {tab === 'outline' && FEATURES.outlineSearch && <SearchBar placeholder="Search..." value={query} onChange={(e) => setQuery(e.target.value)} onClear={() => setQuery('')} />}
      </div>
      {tab === 'optimize' && <HealthStats />}
      {tab === 'optimize' && aiReview && <RunQualityCheck aiReview={aiReview} />}
      {tab === 'optimize' && notes.all.length > 0 && (
        <Select value={activeFilter} onValueChange={setFilter}>
          <SelectTrigger aria-label="Show notes of type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types of note</SelectItem>
            {types.map((t) => (
              <SelectItem key={t} value={t}>
                {t} ({notes.all.filter((n) => noteTypeOf(n) === t).length})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {tab === 'optimize' ? (
        <OptimizePanel
          notes={shown}
          label={(target) => targetLabel(activity, target)}
          request={noteRequest}
          onSelect={onSelect}
          onApplySuggestion={(id) => onApplySuggestions([id])}
          onDismissSuggestion={onDismissSuggestion}
          onFixTypo={(n) => editTexts([typoEdit(n)])}
          onApplyReworded={(n) => isReworded(n) && editTexts([rewordEdit(n)])}
          onCreateQuestion={onCreateQuestion}
          onDismissNew={(n) => (n.finding ? dismiss(n.finding) : setHiddenRecs((h) => new Set(h).add(n.id)))}
          onDismissTypo={(n) => proofread.dismiss(n.key, n.before)}
        />
      ) : (
        <>
      <ul className="no-scrollbar flex flex-col gap-2 overflow-y-auto">
        {messageRow('welcome', 'Welcome screen')}
        <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragStart={handleDragStart} onDragEnd={handleDragEnd} onDragCancel={() => setDragId(null)}>
          <SortableContext items={visible.map((x) => x.id)} strategy={verticalListSortingStrategy}>
            {visible.map((item) => (
              <SortableOutlineItem key={item.id} id={item.id} locked={locked}>
                {navItem(item)}
              </SortableOutlineItem>
            ))}
          </SortableContext>
          {/* The whole row follows the pointer while dragging. */}
          <DragOverlay>{dragged ? <div className="pointer-events-none cursor-grabbing">{navItem(dragged)}</div> : null}</DragOverlay>
        </DndContext>
        {messageRow('goodbye', 'Goodbye message')}
        {visible.length === 0 && <li className="px-1 text-sm text-muted-foreground">No questions match “{query}”.</li>}
      </ul>
        </>
      )}
    </aside>
  )
}
