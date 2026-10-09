import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ToastProvider, ToastViewport, TooltipProvider } from '@discuss-ds/ui'
import { useActivity } from './state/useActivity'
import type { ActivityAction } from './state/activityReducer'
import type { Activity, Question } from './types'
import { useGeminiChat, type ChatBlock, type ChatMessage } from './ai/useGeminiChat'
import { defaultContext } from './ai/intake'
import { buildActivity, confirmedSettingsText, type ConfirmedSettings } from './ai/intake'
import { useIntake } from './ai/useIntake'
import { IntakeChat } from './components/IntakeChat'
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
import { translateActivity } from './ai/translate'
import { LANGUAGES, availableLanguages } from './options'
import { routeAction, translatedView } from './translation'
import { intakeErrorMessage } from './ai/intake'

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
  const { activity, activities, switchTo, addActivity, dispatch } = useActivity()
  const intake = useIntake()
  const [leftPanel, setLeftPanel] = useState<'outline' | 'chat'>('outline')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [askAiIds, setAskAiIds] = useState<string[]>([])
  const scroller = useRef<HTMLDivElement>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  // The "New activity" start screen shows instead of the activity until another activity is picked.
  const [creating, setCreating] = useState(false)
  const [pendingScroll, setPendingScroll] = useState<string | null>(null)
  // The language being viewed (and edited): null is the one the activity is written in. Another language shows the AI translation of the respondent-facing text.
  const [viewLanguage, setViewLanguage] = useState<string | null>(null)
  const [translatingTo, setTranslatingTo] = useState<string | null>(null)
  const [translateError, setTranslateError] = useState<string | null>(null)
  useEffect(() => {
    setViewLanguage(null)
    setTranslateError(null)
  }, [activity.id])
  const view = useMemo(() => translatedView(activity, viewLanguage), [activity, viewLanguage])
  // Edits made in a translated view go to the translation; structure and settings are shared with the written language.
  const viewDispatch = useCallback(
    (action: ActivityAction) => routeAction(activity, viewLanguage, action).forEach(dispatch),
    [activity, viewLanguage, dispatch],
  )
  // The chat works on the default language version whichever language is shown. In a translation, wording edits it makes land there;
  // everything the editor locks in a translation is made in the default language, and it says which version each change was made in.
  const languageName = (code: string) => LANGUAGES.find((l) => l.value === code)?.label ?? code
  const translatedInto = view !== activity && viewLanguage ? languageName(viewLanguage) : null
  const defaultName = languageName(activity.options.language)
  const otherNames = availableLanguages(activity.options).filter((l) => l !== activity.options.language).map(languageName)
  const viewRef = useRef(view)
  viewRef.current = view
  const chat = useGeminiChat(
    activity,
    dispatch,
    translatedInto ? { getView: () => viewRef.current, dispatch: viewDispatch, name: translatedInto } : null,
    otherNames.length ? { defaultName, others: otherNames, shown: translatedInto } : null,
  )
  const changeViewLanguage = async (language: string) => {
    setTranslateError(null)
    if (language === activity.options.language) return setViewLanguage(null)
    if (activity.options.translateTo !== language) dispatch({ type: 'UPDATE_META', updates: { options: { ...activity.options, translateTo: language } } })
    setTranslatingTo(language)
    try {
      const translation = await translateActivity(activity, language)
      if (translation) dispatch({ type: 'SET_TRANSLATION', language, translation })
      setViewLanguage(language)
    } catch (err) {
      console.error(err)
      setTranslateError(`${intakeErrorMessage(err)} The activity is still shown in its written language.`)
    } finally {
      setTranslatingTo(null)
    }
  }

  const selectedIndex = activity.questions.findIndex((q) => q.id === selectedId)
  // A translation can only have its text edited: the question settings panel is not offered there.
  const locked = view !== activity
  const selected = selectedIndex >= 0 && !locked ? view.questions[selectedIndex] : null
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

  // Once the researcher confirms the high-impact settings for their chosen method, the conversation becomes an activity: the chat moves to the sidebar and the AI reports on it.
  const [building, setBuilding] = useState(false)
  const finishIntake = (confirmed: ConfirmedSettings) => {
    if (building || !intake.proposal || !intake.method) return
    // A short, visible pause (the AI "building") before the builder opens.
    setBuilding(true)
    window.setTimeout(() => buildFromIntake(confirmed), 2000)
  }
  const buildFromIntake = (confirmed: ConfirmedSettings) => {
    setBuilding(false)
    const method = intake.method
    if (!intake.proposal || !method) return
    const created = buildActivity(intake.proposal, method, activity.projectName, confirmed)
    const attached = intake.messages.find((m) => m.role === 'user' && m.file)?.file
    const history: ChatMessage[] = intake.messages.map((m) =>
      m.role === 'user'
        ? { id: m.id, role: 'user', text: m.text, at: m.at, file: m.file }
        : { id: m.id, role: 'ai', text: m.text, at: m.at, proposal: m.proposal && !m.proposal.clarifications.length ? { goal: m.proposal.goal, audience: m.proposal.audience } : undefined, after: m.proposal?.outro },
    )
    // What was confirmed on the settings step reads as the researcher's own last message.
    history.push({ id: `${Date.now()}-settings`, role: 'user', text: confirmedSettingsText(confirmed), at: new Date() })
    addActivity(created)
    setCreating(false)
    setSelectedId(null)
    setAskAiIds([])
    setLeftPanel('chat')
    chat.seed(history)
    intake.reset()
    void chat.announce(created, attached ? 'the content of your attached file' : 'your message', intake.mode)
  }

  // The AI's rewording is only used when the researcher presses Apply.
  const applySuggestion = (messageId: string, number: number) => {
    const question = activity.questions[number - 1]
    if (!question?.qualitySuggestion) return
    dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { text: question.qualitySuggestion } })
    chat.markApplied(messageId, number)
    if (otherNames.length) chat.say(`I applied the suggested rewording to question ${number} in ${defaultName} (the default language). The ${otherNames.join(' and ')} ${otherNames.length > 1 ? 'versions are' : 'version is'} not changed yet: the new wording is translated when you switch to ${otherNames.length > 1 ? 'them' : 'it'}.`)
  }

  const createRecommendation = (messageId: string, item: Extract<ChatBlock, { type: 'recommendations' }>['items'][number]) => {
    const question = blankQuestion(item.kind)
    const needsOptions = item.kind === 'select-one' || item.kind === 'select-multiple' || item.kind === 'ranking'
    // A question the AI wrote is Inferred end to end, and its moderator context is always filled.
    dispatch({
      type: 'ADD_QUESTION',
      question: {
        ...question,
        text: item.text,
        label: item.label ?? '',
        options: needsOptions ? (item.options?.length ? item.options : question.options) : [],
        aiContext: item.context?.trim() || defaultContext(activity.goal),
        followUps: item.followUps ?? question.followUps,
        inferred: item.label ? ['label', 'kind', 'followUps', 'aiContext'] : ['kind', 'followUps', 'aiContext'],
      },
    })
    chat.markAdded(messageId, item.id)
    if (otherNames.length) chat.say(`I added this as question ${activity.questions.length + 1} in ${defaultName} (the default language). It is added to the ${otherNames.join(' and ')} ${otherNames.length > 1 ? 'versions' : 'version'} when you switch to ${otherNames.length > 1 ? 'them' : 'it'}: it is translated then.`)
  }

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
              // Starting a new activity starts a fresh conversation; leaving it drops the unfinished one.
              intake.reset()
              if (id !== NEW_ACTIVITY) switchTo(id)
            }}
            leftPanel={leftPanel}
            onToggleLeftPanel={() => setLeftPanel((p) => (p === 'outline' ? 'chat' : 'outline'))}
            onExport={() => exportActivity(activity)}
            onPreview={() => setPreviewOpen(true)}
          />
          {creating ? (
            intake.messages.length === 0 ? (
              <NewActivityScreen onStart={(text, file, mode) => void intake.send(text, file, mode)} />
            ) : (
              <IntakeChat
                messages={intake.messages}
                status={intake.status}
                error={intake.error}
                building={building}
                onSend={(text) => void intake.send(text)}
                onRegenerate={() => void intake.regenerate()}
                method={intake.method}
                proposal={intake.proposal}
                onChooseMethod={intake.setMethod}
                onConfirmSettings={finishIntake}
              />
            )
          ) : (
          <div className="flex min-h-0 flex-1">
            {leftPanel === 'chat' ? (
              <ChatPanel compact={hasPanel} messages={chat.messages} status={chat.status} draft={draft} onDraftChange={setDraft} onSend={(text) => {
                  setAskAiIds([])
                  void chat.send(text)
                }} onSelectQuestion={(number) => activity.questions[number - 1] && scrollTo(activity.questions[number - 1].id)} onApplySuggestion={applySuggestion} onCreateRecommendation={createRecommendation} />
            ) : null}

            <div ref={scroller} className="flex min-w-0 flex-1 gap-6 overflow-y-auto px-8 pt-16" onClick={() => select(null)}>
              {leftPanel === 'outline' && (
                <div className="sticky top-0 self-start" onClick={(e) => e.stopPropagation()}>
                  <OutlinePanel
                    activity={view}
                    locked={locked}
                    selectedId={selectedId}
                    onSelect={scrollTo}
                    onMove={(id, toIndex) => dispatch({ type: 'MOVE_QUESTION', id, toIndex })}
                    onAddQuestion={addQuestion}
                    compact={hasPanel}
                  />
                </div>
              )}
              <div className={`flex-1 ${hasPanel ? "min-w-0" : "min-w-[420px]"}`}>
                <Canvas
                  activity={view}
                  locked={locked}
                  selectedId={selectedId}
                  onSelect={select}
                  dispatch={viewDispatch}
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
                    viewLanguage={translatingTo ?? viewLanguage ?? activity.options.language}
                    translatingTo={translatingTo}
                    translateError={translateError}
                    onViewLanguageChange={(language) => void changeViewLanguage(language)}
                  />
                </div>
              )}
            </div>

            {selectedId === 'settings' && (
              <ActivitySettingsPanel
                activity={activity}
                onChange={(options, inferredOptions) => dispatch({ type: 'UPDATE_META', updates: { options, inferredOptions } })}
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
                onChange={(updates) => viewDispatch({ type: 'UPDATE_QUESTION', id: selected.id, updates })}
                onChangeKind={(kind) => dispatch({ type: 'CHANGE_KIND', id: selected.id, kind })}
                onClose={() => select(null)}
              />
            )}
          </div>
          )}
        </div>
        <PreviewDialog activity={view} open={previewOpen} onOpenChange={setPreviewOpen} />
        <ToastViewport />
      </ToastProvider>
    </TooltipProvider>
  )
}
