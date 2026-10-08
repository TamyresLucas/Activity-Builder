import { useCallback, useEffect, useRef, useState } from 'react'
import { ToastProvider, ToastViewport, TooltipProvider } from '@discuss-ds/ui'
import { useActivity } from './state/useActivity'
import type { Activity, Question } from './types'
import { useGeminiChat } from './ai/useGeminiChat'
import { NewActivityScreen } from './components/NewActivityScreen'
import { NEW_ACTIVITY, TopBar } from './components/TopBar'
import { OutlinePanel } from './components/OutlinePanel'
import { ChatPanel } from './components/ChatPanel'
import { Canvas } from './components/Canvas'
import { ActivitySummary } from './components/ActivitySummary'
import { EditQuestionPanel } from './components/EditQuestionPanel'
import { ActivitySettingsPanel } from './components/ActivitySettingsPanel'
import { GoodbyeSettingsPanel } from './components/GoodbyeSettingsPanel'
import { PreviewDialog } from './components/PreviewDialog'
import { blankQuestion } from './data/seed'

/** Downloads the activity as a JSON file named after it. */
function exportActivity(activity: Activity) {
  const blob = new Blob([JSON.stringify(activity, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${(activity.name || 'activity').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'activity'}.json`
  link.click()
  URL.revokeObjectURL(url)
}

/** "Question 2 (“…”): " for one active question; lists all when several are on. */
function askAiPrefix(activity: Activity, ids: string[]): string {
  const picked = activity.questions
    .map((q, i) => ({ q, n: i + 1 }))
    .filter(({ q }) => ids.includes(q.id))
  const label = ({ q, n }: { q: Question; n: number }) => `${n} (“${q.text}”)`
  const parts = [
    ids.includes('welcome') ? 'the welcome message' : '',
    picked.length ? `${picked.length === 1 ? 'Question' : 'Questions'} ${picked.map(label).join(', ')}` : '',
    ids.includes('goodbye') ? 'the goodbye message' : '',
  ].filter(Boolean)
  return parts.length ? `${parts.join(', ')}: ` : ''
}

export default function App() {
  const { activity, activities, switchTo, dispatch } = useActivity()
  const chat = useGeminiChat(activity, dispatch)
  const [leftPanel, setLeftPanel] = useState<'outline' | 'chat'>('outline')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [askAiIds, setAskAiIds] = useState<string[]>([])
  const scroller = useRef<HTMLDivElement>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  // The "New activity" start screen shows instead of the activity until another activity is picked.
  const [creating, setCreating] = useState(false)
  const [pendingScroll, setPendingScroll] = useState<string | null>(null)

  const selectedIndex = activity.questions.findIndex((q) => q.id === selectedId)
  const selected = selectedIndex >= 0 ? activity.questions[selectedIndex] : null
  // The settings sidebar replaces the summary column for a question or for the goodbye message.
  const hasPanel = !!selected || selectedId === 'goodbye' || selectedId === 'settings'

  const select = useCallback((id: string | null) => setSelectedId(id), [])
  const scrollTo = (id: string) => {
    setSelectedId(id)
    const container = scroller.current
    const target = document.getElementById(id === 'consent' || id === 'welcome' || id === 'goodbye' ? id : `question-${id}`)
    if (container && target) {
      const offset = target.getBoundingClientRect().top - container.getBoundingClientRect().top
      container.scrollTo({ top: container.scrollTop + offset - 80, behavior: 'smooth' })
    }
  }

  const toggleAskAi = (id: string, pressed: boolean) => {
    const next = pressed ? [...askAiIds, id] : askAiIds.filter((x) => x !== id)
    // Swap the context prefix, keeping anything the user has typed after it.
    const oldPrefix = askAiPrefix(activity, askAiIds)
    const rest = draft.startsWith(oldPrefix) ? draft.slice(oldPrefix.length) : draft
    setDraft(askAiPrefix(activity, next) + rest)
    setAskAiIds(next)
    if (pressed) setLeftPanel('chat')
  }

  // New questions are checkbox (multiple choice) questions, added last (or at `index`), selected and scrolled into view.
  const addQuestion = (index?: number) => {
    const question = blankQuestion('select-multiple')
    dispatch({ type: 'ADD_QUESTION', question, index })
    setSelectedId(question.id)
    setPendingScroll(question.id)
  }
  useEffect(() => {
    if (!pendingScroll) return
    const container = scroller.current
    const target = document.getElementById(`question-${pendingScroll}`)
    if (!container || !target) return
    const offset = target.getBoundingClientRect().top - container.getBoundingClientRect().top
    container.scrollTo({ top: container.scrollTop + offset - 80, behavior: 'smooth' })
    setPendingScroll(null)
  }, [pendingScroll, activity.questions])

  return (
    <TooltipProvider>
      <ToastProvider>
        <div className="relative flex h-screen flex-col overflow-clip bg-background text-foreground">
          <TopBar
            activity={activity}
            activities={activities}
            creating={creating}
            onSwitchActivity={(id) => {
              setSelectedId(null)
              setAskAiIds([])
              setCreating(id === NEW_ACTIVITY)
              if (id !== NEW_ACTIVITY) switchTo(id)
            }}
            leftPanel={leftPanel}
            onToggleLeftPanel={() => setLeftPanel((p) => (p === 'outline' ? 'chat' : 'outline'))}
            onExport={() => exportActivity(activity)}
            onPreview={() => setPreviewOpen(true)}
          />
          {creating ? (
            <NewActivityScreen projects={[activity.projectName]} />
          ) : (
          <div className="flex min-h-0 flex-1">
            {leftPanel === 'chat' ? (
              <ChatPanel messages={chat.messages} status={chat.status} draft={draft} onDraftChange={setDraft} onSend={(text) => {
                  setAskAiIds([])
                  void chat.send(text)
                }} />
            ) : null}

            <div ref={scroller} className="flex min-w-0 flex-1 gap-6 overflow-y-auto px-8 pt-16" onClick={() => select(null)}>
              {leftPanel === 'outline' && (
                <div className={`sticky top-0 self-start ${hasPanel ? "hidden 2xl:block" : ""}`} onClick={(e) => e.stopPropagation()}>
                  <OutlinePanel
                    activity={activity}
                    selectedId={selectedId}
                    onSelect={scrollTo}
                    onMove={(id, toIndex) => dispatch({ type: 'MOVE_QUESTION', id, toIndex })}
                    onAddQuestion={addQuestion}
                  />
                </div>
              )}
              <div className="min-w-[420px] flex-1">
                <Canvas
                  activity={activity}
                  selectedId={selectedId}
                  onSelect={select}
                  dispatch={dispatch}
                  onAddQuestion={addQuestion}
                  askAiIds={askAiIds}
                  onToggleAskAi={(q, _i, pressed) => toggleAskAi(q.id, pressed)}
                  onToggleAskAiMessage={toggleAskAi}
                  onPreview={() => setPreviewOpen(true)}
                />
              </div>
              {!hasPanel && (
                <div className="sticky top-0 hidden w-[385px] shrink-0 self-start xl:block" onClick={(e) => e.stopPropagation()}>
                  <ActivitySummary
                    activity={activity}
                    onGoalChange={(goal) => dispatch({ type: 'UPDATE_META', updates: { goal } })}
                    onAudienceChange={(audienceDescription) => dispatch({ type: 'UPDATE_META', updates: { audienceDescription } })}
                    onAddTag={(tag) => dispatch({ type: 'ADD_TAG', tag })}
                    onRemoveTag={(tag) => dispatch({ type: 'REMOVE_TAG', tag })}
                    onOpenSettings={() => setSelectedId('settings')}
                    onDefaultLanguageChange={(defaultLanguage) =>
                      dispatch({ type: 'UPDATE_META', updates: { options: { ...activity.options, defaultLanguage } } })
                    }
                  />
                </div>
              )}
            </div>

            {selectedId === 'settings' && (
              <ActivitySettingsPanel
                activity={activity}
                onChange={(options) => dispatch({ type: 'UPDATE_META', updates: { options } })}
                onClose={() => select(null)}
              />
            )}
            {selectedId === 'goodbye' && (
              <GoodbyeSettingsPanel
                activity={activity}
                onChange={(updates) => dispatch({ type: 'UPDATE_META', updates })}
                onClose={() => select(null)}
              />
            )}
            {selected && (
              <EditQuestionPanel
                question={selected}
                method={activity.method}
                number={selectedIndex + 1}
                onChange={(updates) => dispatch({ type: 'UPDATE_QUESTION', id: selected.id, updates })}
                onChangeKind={(kind) => dispatch({ type: 'CHANGE_KIND', id: selected.id, kind })}
                onClose={() => select(null)}
              />
            )}
          </div>
          )}
        </div>
        <PreviewDialog activity={activity} open={previewOpen} onOpenChange={setPreviewOpen} />
        <ToastViewport />
      </ToastProvider>
    </TooltipProvider>
  )
}
