import { useCallback, useRef, useState } from 'react'
import { ToastProvider, ToastViewport, TooltipProvider } from '@discuss-ds/ui'
import { useActivity } from './state/useActivity'
import { useGeminiChat } from './ai/useGeminiChat'
import { TopBar } from './components/TopBar'
import { OutlinePanel } from './components/OutlinePanel'
import { ChatPanel } from './components/ChatPanel'
import { Canvas } from './components/Canvas'
import { ActivitySummary } from './components/ActivitySummary'
import { EditQuestionPanel } from './components/EditQuestionPanel'

export default function App() {
  const { activity, canUndo, dispatch, reset } = useActivity()
  const chat = useGeminiChat(activity, dispatch)
  const [leftPanel, setLeftPanel] = useState<'outline' | 'chat'>('outline')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [askAiId, setAskAiId] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)

  const selectedIndex = activity.questions.findIndex((q) => q.id === selectedId)
  const selected = selectedIndex >= 0 ? activity.questions[selectedIndex] : null

  const select = useCallback((id: string | null) => setSelectedId(id), [])
  const scrollTo = (id: string) => {
    setSelectedId(id === 'welcome' ? null : id)
    const container = scroller.current
    const target = document.getElementById(id === 'welcome' ? id : `question-${id}`)
    if (container && target) {
      const offset = target.getBoundingClientRect().top - container.getBoundingClientRect().top
      container.scrollTo({ top: container.scrollTop + offset - 80, behavior: 'smooth' })
    }
  }

  return (
    <TooltipProvider>
      <ToastProvider>
        <div className="relative flex h-screen flex-col overflow-clip bg-background text-foreground">
          <TopBar
            activity={activity}
            leftPanel={leftPanel}
            canUndo={canUndo}
            onToggleLeftPanel={() => setLeftPanel((p) => (p === 'outline' ? 'chat' : 'outline'))}
            onRename={(updates) => dispatch({ type: 'UPDATE_META', updates })}
            onPublish={() => dispatch({ type: 'SET_STATUS', status: 'published' })}
            onUndo={() => dispatch({ type: 'UNDO' })}
            onReset={reset}
          />
          <div className="flex min-h-0 flex-1">
            {leftPanel === 'chat' ? (
              <ChatPanel messages={chat.messages} status={chat.status} draft={draft} onDraftChange={setDraft} onSend={(text) => {
                  setAskAiId(null)
                  void chat.send(text)
                }} />
            ) : null}

            <div ref={scroller} className="flex min-w-0 flex-1 gap-6 overflow-y-auto px-8 pt-16" onClick={() => select(null)}>
              {leftPanel === 'outline' && (
                <div className={`sticky top-0 self-start ${selected ? "hidden 2xl:block" : ""}`} onClick={(e) => e.stopPropagation()}>
                  <OutlinePanel
                    activity={activity}
                    selectedId={selectedId}
                    onSelect={scrollTo}
                    onMove={(id, toIndex) => dispatch({ type: 'MOVE_QUESTION', id, toIndex })}
                  />
                </div>
              )}
              <div className="min-w-[420px] flex-1">
                <Canvas
                  activity={activity}
                  selectedId={selectedId}
                  onSelect={select}
                  dispatch={dispatch}
                  askAiId={askAiId}
                  onToggleAskAi={(q, i, pressed) => {
                    const prefix = (n: number, text: string) => `Question ${n} (“${text}”): `
                    // Deactivating drops the prefix only if the user hasn't typed past it.
                    const previous = activity.questions.find((x) => x.id === askAiId)
                    if (previous && draft === prefix(activity.questions.indexOf(previous) + 1, previous.text)) setDraft('')
                    if (pressed) {
                      setAskAiId(q.id)
                      setLeftPanel('chat')
                      setDraft(prefix(i + 1, q.text))
                    } else {
                      setAskAiId(null)
                    }
                  }}
                />
              </div>
              {!selected && (
                <div className="sticky top-0 hidden w-[385px] shrink-0 self-start xl:block" onClick={(e) => e.stopPropagation()}>
                  <ActivitySummary
                    activity={activity}
                    onGoalChange={(goal) => dispatch({ type: 'UPDATE_META', updates: { goal } })}
                    onAudienceChange={(audienceDescription) => dispatch({ type: 'UPDATE_META', updates: { audienceDescription } })}
                    onAddTag={(tag) => dispatch({ type: 'ADD_TAG', tag })}
                    onRemoveTag={(tag) => dispatch({ type: 'REMOVE_TAG', tag })}
                  />
                </div>
              )}
            </div>

            {selected && (
              <EditQuestionPanel
                question={selected}
                number={selectedIndex + 1}
                onChange={(updates) => dispatch({ type: 'UPDATE_QUESTION', id: selected.id, updates })}
                onChangeKind={(kind) => dispatch({ type: 'CHANGE_KIND', id: selected.id, kind })}
                onClose={() => select(null)}
              />
            )}
          </div>
        </div>
        <ToastViewport />
      </ToastProvider>
    </TooltipProvider>
  )
}
