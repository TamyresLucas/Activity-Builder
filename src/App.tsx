import { useWidePopups } from './components/useWidePopups'
import { FEATURES } from './features'
import { isReviewRequest } from './ai/reviewMode'
import { toStored } from './state/creationChat'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AIMiniAvatar, Button, ToastInline, ToastProvider, ToastViewport, TooltipProvider } from '@discuss-ds/ui'
import { useActivity } from './state/useActivity'
import { activityReducer, type ActivityAction } from './state/activityReducer'
import { coverageKey } from './ai/wording'
import { cohortsOf } from './projectAudiences'
import { otherStudies } from './intake/projectStudies'
import { fixableOn } from './quality/aiNotes'
import { MIN_QUESTION_LENGTH, objectivesOf, type Activity, type BriefField, type ActivityOptions, type Question, type QuestionField, type QuestionKind } from './types'
import { useGeminiChat, type ChatBlock, type ChatMessage, type MissingInputs } from './ai/useGeminiChat'
import { defaultContext, type Proposal } from './ai/intake'
import { settingsSteps } from './intake/steps'
import { creationSummary, FIRST_CHECK, suggestionsSentence } from './creationSummary'
import { statedMinutes } from './intake/length'
import { improveWho, improvedNote } from './intake/improvePlan'
import { findLink, needsLink, withLink } from './intake/needs'
import { chosenIds } from './intake/improvements'
import { applyAndRecord, applySuggestions } from './suggestions'
import { blankActivity } from './blankActivity'
import type { ScratchPlan } from './scratchPlan'
import { buildActivity, confirmedSettingsText, nameStudy, withMessagesFor, type ConfirmedSettings } from './ai/intake'
import { defaultScale, ruleNamed, scaleMisfits } from './intake/system'
import { useIntake } from './ai/useIntake'
import { IntakeChat } from './components/IntakeChat'
import { UsageNotice } from './components/UsageNotice'
import { NewActivityScreen } from './components/NewActivityScreen'
import { NEW_ACTIVITY, TopBar, type Stage } from './components/TopBar'
import { OutlinePanel } from './components/OutlinePanel'
import { HoverProvider } from './hover'
import { evaluate } from './quality/evaluate'
import type { NewQuestionNote } from './quality/optimize'
import { QualityContext, type QualityState } from './quality/QualityContext'
import { ImprovementsContext, type ImprovementsApi } from './improvements'
import { tidyOnBuild } from './ai/tidy'
import { aiFailingNow } from './ai/availability'
import { perfectStudy, reviewWrittenMessages } from './ai/perfect'
import { missingWelcomeItems } from './quality/welcome'
import { statesAsWritten } from './intake/asWritten'
import { improveContent } from './ai/improve'
import { objectivesFromLines } from './ai/objectives'
import { useWordingCheck } from './ai/useWordingCheck'
import { useAiReviewMode } from './ai/reviewMode'
import { ProofreadContext, useProofreading } from './proofread'
import { recordFeedback } from './ai/feedback'
import { applyMethodSettings, type ResearchTypeId } from './researchTypes'
import { planShorten } from './shorten'
import { canPopulate, populateFromType, proposedFrom } from './ai/populate'
import { researchTypeInfo } from './researchTypes'
import { changeHeadline, describeChange } from './ai/changeSummary'
import { METHODS } from './methods'
import { fixWithAI, lowerProbesWithAI } from './ai/fix'
import { groupByComponent } from './components/FeedbackList'
import { useCoverageReview } from './ai/useCoverageReview'
import { useMessageReview } from './ai/useMessageReview'
import type { Finding } from './quality/types'
import { DEFAULT_RIGHT_PANEL, MAX_RIGHT_PANEL, MIN_RIGHT_PANEL, PANEL_WIDTH, RIGHT_PANEL_WIDTH, SLIDE_MS, SlidePanel } from './components/SlidePanel'
import { ChatPanel, isOpenReview, type ChatLayout } from './components/ChatPanel'
import { Canvas } from './components/Canvas'
import { LaunchPanel } from './components/LaunchPanel'
import { ActivityPanel } from './components/ActivityPanel'
import { EditQuestionPanel } from './components/EditQuestionPanel'
import { ConfirmDeleteProvider } from './components/ConfirmDelete'
import { GoodbyeSettingsPanel } from './components/GoodbyeSettingsPanel'
import { PreviewDialog } from './components/PreviewDialog'
import { blankQuestion, newId } from './data/seed'
import { outOfSync, translateActivity, type TranslateScope } from './ai/translate'
import { translateErrorMessage } from './translate/engine'
import { TranslationSyncContext, scopeId, type TranslationSync } from './translationSync'
import { LANGUAGES, availableLanguages } from './options'
import { routeAction, translatedView } from './translation'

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
    ids.includes('welcome') ? 'the welcome screen' : '',
    picked.length ? `${picked.length === 1 ? 'Question' : 'Questions'} ${picked.map(label).join(', ')}` : '',
    ids.includes('goodbye') ? 'the goodbye message' : '',
  ].filter(Boolean)
  return parts.length ? `${parts.join(', ')}: ` : ''
}

/** Where this viewer's right-column width is kept. */
const PANEL_WIDTH_KEY = 'activity-builder:right-panel-width'
/** The Outline column's width (`PANEL_WIDTH` in SlidePanel), in pixels. */
const OUTLINE_WIDTH_PX = parseInt(PANEL_WIDTH, 10)

export default function App() {
  useWidePopups()
  const { activity, activities, chatSources, switchTo, addActivity, lastBeforeChange, dispatch: dispatchEdit } = useActivity()
  const lastBeforeRef = useRef(lastBeforeChange)
  lastBeforeRef.current = lastBeforeChange
  // The texts the researcher edited since the last quality check: the highlights on them are gone until the check runs again and finds something in the new version.
  const [edited, setEdited] = useState<ReadonlySet<string>>(new Set())
  const dispatch = useCallback(
    (action: Parameters<typeof dispatchEdit>[0]) => {
      if (action.type === 'UPDATE_QUESTION' && action.updates.text !== undefined) {
        setEdited((s) => new Set(s).add(action.id))
        setFresh((f) => (f === action.id ? null : f))
      }
      // In Auto, a question the researcher adds and writes is improved once when its text is first saved; the questions the study already had (and those the AI wrote) are left to the checks.
      const seen = (seenQuestions.current[latestActivity.current.id] ??= new Set(latestActivity.current.questions.map((q) => q.id)))
      if (action.type === 'UPDATE_QUESTION' && action.updates.text !== undefined && latestActivity.current.handling === 'review' && !seen.has(action.id) && action.updates.text.trim().length >= MIN_QUESTION_LENGTH) {
        seen.add(action.id)
        window.setTimeout(() => void improveRef.current(action.id), 0)
      }
      if (action.type === 'UPDATE_META') {
        const u = action.updates
        setEdited((s) => {
          const next = new Set(s)
          if (u.welcome !== undefined) next.add('welcome:body')
          if (u.goodbye !== undefined) next.add('goodbye:body')
          if (u.goal !== undefined) next.add('goal')
          return next
        })
      }
      dispatchEdit(action)
    },
    [dispatchEdit],
  )
  const seenQuestions = useRef<Record<string, Set<string>>>({})
  const improveRef = useRef<(id: string) => Promise<void>>(async () => undefined)
  // Before "Improve it, or build it as written?": what improve-content would change in the researcher's own questions, as suggestions only (nothing is applied; Tamy, 2026-11-13).
  const intake = useIntake({ name: activity.projectName, studies: otherStudies(activities, activity) }, async (proposal, method) => {
    const created = buildActivity(proposal, method, activity.projectName, undefined, 'review')
    const theirs = created.questions.filter((q) => q.text.trim() && !q.inferred?.includes('text')).map((q) => `q:${q.id}` as const)
    if (!theirs.length || aiFailingNow()) return null
    const out = await improveContent(created, { record: [], silent: [], suggest: theirs })
    return out.suggestedChanges ?? []
  })
  // Every study already in the project (the one open included): a new study's name must differ from them (Tamy, 2026-11-09).
  const projectStudyNames = activities.filter((a) => a.projectName === activity.projectName).map((a) => a.name)
  // The panel on the left shows the outline, or the AI chat, and can be hidden; the activity panel (summary, settings, AI moderator) is on the right.
  const [sideOpen, setSideOpen] = useState(true)
  const [activityOpen, setActivityOpen] = useState(true)
  // The right column shows the activity's tabs, or the AI chat in their place.
  const [rightPanel, setRightPanel] = useState<'activity' | 'chat'>('activity')
  // A click on a question's red tag asks the left bar to open that question's note in Optimize.
  const [noteRequest, setNoteRequest] = useState<{ target: string; n: number }>()
  const [tabRequest, setTabRequest] = useState<{ tab: 'summary' | 'settings' | 'moderator'; n: number }>()
  // Safe by default: the AI asks about what a request leaves out, unless the researcher lets it infer.
  const [missing, setMissing] = useState<MissingInputs>('manual')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // Whether the right column was open before the chat replaced it: closing the chat returns to that.
  const columnWasOpen = useRef(true)
  // How the chat is shown: floating over the page, as the right column's content (sidebar), or full screen.
  const [chatLayout, setChatLayout] = useState<ChatLayout>('sidebar')
  const resetTimer = useRef<number>(undefined)
  const openChat = () => {
    window.clearTimeout(resetTimer.current)
    if (chatLayout === 'sidebar') {
      // Only the first opening counts: reopening a chat that is already the column's content (e.g. hidden with the top toggle) must not overwrite where to return to.
      if (rightPanel !== 'chat') columnWasOpen.current = activityOpen
      // The chat takes the place of the right column's content, so a question's settings are closed.
      setSelectedId(null)
      setActivityOpen(true)
    }
    setRightPanel('chat')
  }
  /** Moves the chat between floating, sidebar and full screen; the column gives the chat's place back, or takes it, as needed. */
  const changeChatLayout = (next: ChatLayout) => {
    if (next === chatLayout) return
    window.clearTimeout(resetTimer.current)
    if (rightPanel === 'chat') {
      if (next === 'sidebar') {
        columnWasOpen.current = activityOpen
        setSelectedId(null)
        setActivityOpen(true)
      } else if (chatLayout === 'sidebar' && !columnWasOpen.current) setActivityOpen(false)
    }
    setChatLayout(next)
  }
  const [draft, setDraft] = useState('')
  const [askAiIds, setAskAiIds] = useState<string[]>([])
  const scroller = useRef<HTMLDivElement>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  // First release: the Preview button stays but shows nothing yet. Flip to `setPreviewOpen(true)` to turn it on.
  const showPreview = () => {}
  // The "New activity" start screen shows instead of the activity until another activity is picked. The app opens on it (Tamy, 2026-11-12: "have the app's first screen be new study").
  const [creating, setCreating] = useState(true)
  // Design is where the activity is built; Launch is a placeholder table of distributions (email invitations and screeners).
  const [stage, setStage] = useState<Stage>('design')
  const [pendingScroll, setPendingScroll] = useState<string | null>(null)
  // The language being viewed (and edited): null is the one the activity is written in. Another language shows the translation of the respondent-facing text.
  const [viewLanguage, setViewLanguage] = useState<string | null>(null)
  const [translatingTo, setTranslatingTo] = useState<string | null>(null)
  const [translateError, setTranslateError] = useState<string | null>(null)
  useEffect(() => {
    setViewLanguage(null)
    setTranslateError(null)
  }, [activity.id])
  // Turning Autotranslate off (or changing the languages) while a translation is showing returns to the written language, which is the only one left.
  useEffect(() => {
    if (viewLanguage && !availableLanguages(activity.options).includes(viewLanguage)) setViewLanguage(null)
  }, [activity.options, viewLanguage])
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
    chatSources,
    () => lastBeforeRef.current,
  )
  /**
   * Switching language: the first time into a language the whole activity is translated at once; after that the translation is just shown, as it was left. What changed in the
   * written language since is not translated here: the cards that are out of sync offer a Translate button.
   */
  const changeViewLanguage = async (language: string) => {
    setTranslateError(null)
    if (language === activity.options.language) return setViewLanguage(null)
    if (activity.options.translateTo !== language) dispatch({ type: 'UPDATE_META', updates: { options: { ...activity.options, translateTo: language } } })
    if (activity.translations?.[language]) return setViewLanguage(language)
    setTranslatingTo(language)
    try {
      const translation = await translateActivity(activity, language)
      if (translation) dispatch({ type: 'SET_TRANSLATION', language, translation })
      setViewLanguage(language)
    } catch (err) {
      console.error(err)
      setTranslateError(`${translateErrorMessage(err)} The study is still shown in its written language.`)
    } finally {
      setTranslatingTo(null)
    }
  }
  /** Translate on a card: only that question, or that welcome or goodbye message, is brought up to date with the written language. */
  const [syncing, setSyncing] = useState<string | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const translateScope = async (scope: TranslateScope) => {
    if (!viewLanguage || syncing) return
    setSyncing(scopeId(scope))
    setSyncError(null)
    try {
      const translation = await translateActivity(activity, viewLanguage, scope)
      if (translation) dispatch({ type: 'SET_TRANSLATION', language: viewLanguage, translation })
    } catch (err) {
      console.error(err)
      setSyncError(translateErrorMessage(err))
    } finally {
      setSyncing(null)
    }
  }
  const translationSync: TranslationSync = {
    stale: viewLanguage && activity.translations?.[viewLanguage] ? outOfSync(activity, viewLanguage) : null,
    busy: syncing,
    error: syncError,
    defaultName,
    translate: (scope) => void translateScope(scope),
  }

  const selectedIndex = activity.questions.findIndex((q) => q.id === selectedId)
  // A translation can only have its text edited: the question settings panel is not offered there.
  const locked = view !== activity
  // The AI reads the wording once when an activity is created and again only when the researcher clicks Run quality check (never while a translation is shown).
  const aiReview = useAiReviewMode()
  // Typos and grammar are found by LanguageTool (rule based, not AI) as the researcher writes, never while a translation is shown.
  const proofread = useProofreading(activity, !locked && !creating)
  // A new quality check starts from the texts as they are now.
  useEffect(() => setEdited(new Set()), [aiReview.runs, activity.id])
  useWordingCheck(activity, dispatch, !locked && !creating, aiReview.runs)
  useMessageReview(activity, dispatch, !locked && !creating, aiReview.runs)
  useCoverageReview(activity, dispatch, !locked && !creating, aiReview.runs)
  const selected = selectedIndex >= 0 && !locked ? view.questions[selectedIndex] : null
  // The settings sidebar replaces the summary column for a question or for the goodbye message.
  // A question's or the goodbye message's settings replace the left panel's tabs until they are closed.
  const hasSettings = !!selected || selectedId === 'goodbye'
  const rightOpen = hasSettings || activityOpen
  /** The chat's close (X) button: returns to what the column showed before: the tabs, or a closed column that slides shut with the chat still in it. */
  const closeChat = () => {
    if (chatLayout !== 'sidebar' || columnWasOpen.current) return setRightPanel('activity')
    setActivityOpen(false)
    resetTimer.current = window.setTimeout(() => setRightPanel('activity'), SLIDE_MS)
  }
  /** The top bar's right toggle: hides the right column, or shows it again with whatever it was showing (the chat stays the chat; only its own close button leaves it). */
  const toggleRight = () => {
    if (!rightOpen) return setActivityOpen(true)
    if (hasSettings) setSelectedId(null)
    setActivityOpen(false)
  }

  // Whether the sidebar chat gave its place to a question's settings: the settings offer "Back to chat", and closing them brings the chat back (2026-11-13: Lev thought the chat was gone).
  const [chatSwapped, setChatSwapped] = useState(false)
  useEffect(() => {
    // Selecting a question swaps the sidebar chat for its settings; a floating or full-screen chat stays.
    if (hasSettings && chatLayout === 'sidebar') {
      if (rightPanel === 'chat') setChatSwapped(true)
      setRightPanel('activity')
    } else if (!hasSettings && chatSwapped) {
      setChatSwapped(false)
      if (chatLayout === 'sidebar') setRightPanel('chat')
    }
  }, [hasSettings, chatLayout, rightPanel, chatSwapped])

  // The right column's width: dragged from its edge, kept for this viewer (2026-11-13).
  const [panelWidth, setPanelWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(PANEL_WIDTH_KEY))
      return saved >= MIN_RIGHT_PANEL && saved <= MAX_RIGHT_PANEL ? saved : DEFAULT_RIGHT_PANEL
    } catch {
      return DEFAULT_RIGHT_PANEL
    }
  })
  const [resizing, setResizing] = useState(false)
  /** The Outline's width the sidebar chat takes over while the Outline is collapsed (see `chatExtra`), read by the resize handler. */
  const chatExtraRef = useRef(0)
  const resizePanel = (width: number) => {
    const next = Math.round(Math.min(MAX_RIGHT_PANEL, Math.max(MIN_RIGHT_PANEL, width)))
    setPanelWidth(next)
    try {
      localStorage.setItem(PANEL_WIDTH_KEY, String(next))
    } catch {
      // The width is only a convenience.
    }
  }
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault()
    setResizing(true)
    // While the sidebar chat also has the Outline's width, the dragged edge sets the column's own width under it, so the column does not jump.
    const move = (ev: PointerEvent) => resizePanel(window.innerWidth - ev.clientX - chatExtraRef.current)
    const up = () => {
      setResizing(false)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const select = useCallback((id: string | null) => setSelectedId(id), [])
  /** Scrolls the canvas to a part of the study; `select` also opens its settings (which take the sidebar chat's place, so the chat stepper only scrolls). */
  const scrollTo = (id: string, select = true, center = false) => {
    if (select) setSelectedId(id)
    const container = scroller.current
    const target = document.getElementById(id === 'consent' || id === 'welcome' || id === 'goodbye' ? id : `question-${id}`)
    if (container && target) {
      const offset = target.getBoundingClientRect().top - container.getBoundingClientRect().top
      // Centered in the canvas (a review step's question), or near the top.
      const lead = center ? (container.clientHeight - target.getBoundingClientRect().height) / 2 : 80
      container.scrollTo({ top: container.scrollTop + offset - Math.max(16, lead), behavior: 'smooth' })
    }
  }
  /** A review is waiting for answers in the chat: the canvas can't select questions until it is done or skipped. */
  const reviewOpen = chat.messages.some(isOpenReview)
  // The Outline is hidden while a review is open (Tamy, 2026-11-16): its rows can't be selected then, and the sidebar chat takes its width. It comes back as it was when the review ends.
  const outlineBeforeReview = useRef<boolean | null>(null)
  useEffect(() => {
    if (reviewOpen && outlineBeforeReview.current === null) {
      outlineBeforeReview.current = sideOpen
      setSideOpen(false)
    } else if (!reviewOpen && outlineBeforeReview.current !== null) {
      if (outlineBeforeReview.current) setSideOpen(true)
      outlineBeforeReview.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewOpen])
  /** The question the open review step is about: highlighted on the canvas like a selected card, with its settings left closed (Tamy, 2026-11-16). */
  const [reviewFocus, setReviewFocus] = useState<string | null>(null)

  // Launch can't be opened while a Blocking finding is open: the tab never leaves Design, which already shows each blocker on its card, message or goal. The first one
  // (welcome message, questions in order, goodbye message) is selected and scrolled to. The check is deterministic (no AI, nothing cached) on the activity as it is now.
  const changeStage = (next: Stage) => {
    if (next === 'launch') {
      const blockers = evaluate(latestActivity.current).findings.filter((f) => f.severity === 'blocking')
      if (blockers.length) {
        const at = (target: string) => (target === 'welcome' ? -1 : target === 'goodbye' ? latestActivity.current.questions.length : latestActivity.current.questions.findIndex((q) => q.id === target))
        const first = [...blockers].sort((a, b) => at(a.target) - at(b.target))[0]
        if (first.target === 'welcome' || first.target === 'goodbye' || latestActivity.current.questions.some((q) => q.id === first.target)) scrollTo(first.target)
        return
      }
    }
    setStage(next)
  }

  // The quality report is about the activity as written, never a translated view (the researcher fixes findings in the written language).
  // The question just added with Add question, until its text is saved or another card is selected: its notes wait (it would open with errors before anything is written).
  const [fresh, setFresh] = useState<string | null>(null)
  useEffect(() => {
    if (fresh && selectedId !== fresh) setFresh(null)
  }, [fresh, selectedId])
  const report = useMemo(() => evaluate(activity, edited, fresh), [activity, edited, fresh])
  // The latest activity and report, for work that spans several changes (fixing every message one after the other).
  const latestActivity = useRef(activity)
  latestActivity.current = activity
  const latestReport = useRef(report)
  latestReport.current = report
  /** Opens the control that fixes a finding: selects the card, then clicks into the text or focuses the field once it is on screen. */
  const editFinding = (f: Finding) => {
    const later = (find: () => HTMLElement | null | undefined) =>
      window.setTimeout(() => {
        const el = find()
        if (!el) return
        if (el.tagName === 'BUTTON' && (el.getAttribute('aria-label') ?? '').endsWith('Edit')) el.click()
        else el.focus()
      }, 400)
    const q = (selector: string) => () => document.querySelector<HTMLElement>(selector)
    if (f.target === 'goal') {
      setSelectedId(null)
      setActivityOpen(true)
      setRightPanel('activity')
      later(q('button[aria-label^="Research Goal:"]'))
      return
    }
    if (f.target === 'audience') {
      setSelectedId(null)
      setActivityOpen(true)
      setRightPanel('activity')
      // The audience profile is in Settings.
      setTabRequest({ tab: 'settings', n: Date.now() })
      later(q('button[aria-label="Audience profile"]'))
      return
    }
    if (f.target === 'objectives') {
      setSelectedId(null)
      setActivityOpen(true)
      setRightPanel('activity')
      later(q('button[aria-label^="Learning objectives:"]'))
      return
    }
    // A finding about the activity as a whole (its completion time) has no card to go to: the researcher shortens it on the canvas.
    if (f.target === 'interview') return
    scrollTo(f.target)
    // A header finding opens the header; anything else the paragraph.
    if (f.target === 'welcome') later(q(f.part === 'title' ? '#welcome button[aria-label^="Welcome Screen header:"]' : '#welcome button[aria-label^="Welcome Screen:"]'))
    else if (f.target === 'goodbye') later(q(f.part === 'title' ? '#goodbye button[aria-label^="Goodbye Message header:"]' : '#goodbye button[aria-label^="Goodbye Message:"]'))
    else if (f.fix === 'text') later(q(`#question-${f.target} button[aria-label^="Question title"]`))
    else if (f.fix === 'options') later(q(`#question-${f.target} input[aria-label="Option label"]`))
    else if (f.fix === 'scale') later(q('aside[aria-label^="Edit question"] [aria-label="Scale points"]'))
    else if (f.fix === 'objectives') later(q('aside[aria-label^="Edit question"] [aria-label="Learning objective"]'))
    else if (f.fix === 'probes') later(q('aside[aria-label^="Edit question"] [aria-label="Number of follow-up questions"]'))
    else if (f.fix === 'context') later(q('aside[aria-label^="Edit question"] button[aria-label^="Context for AI:"]'))
    else if (f.fix === 'kind') later(q('aside[aria-label^="Edit question"] [aria-label="Question type"]'))
  }
  /** What the researcher did about something the AI inferred. A thumbs up confirms it; a thumbs down comes with what they want instead, which goes to the AI chat as their own message so the AI answers and updates it. Either way it is no longer Inferred, and the AI learns from it. */
  const FIELD_NAMES: Record<QuestionField, string> = { label: 'label', kind: 'question type', followUps: 'number of follow-ups', aiContext: 'Context for AI', text: 'wording' }
  const inferredValue = (q: Question, field: QuestionField) => (field === 'followUps' ? String(q.followUps) : field === 'kind' ? q.kind : field === 'aiContext' ? q.aiContext : field === 'text' ? q.text : q.label)
  const confirmInferred = (question: Question, field: QuestionField) => {
    recordFeedback({ subject: `${FIELD_NAMES[field]} for the question “${question.text.slice(0, 60)}”`, value: inferredValue(question, field), rating: 'up' })
    dispatch({ type: 'RESOLVE_INFERRED', id: question.id, field })
  }
  const rejectInferred = (question: Question, field: QuestionField, wanted: string) => {
    const number = activity.questions.findIndex((x) => x.id === question.id) + 1
    recordFeedback({ subject: `${FIELD_NAMES[field]} for the question “${question.text.slice(0, 60)}”`, value: inferredValue(question, field), rating: 'down', wanted })
    dispatch({ type: 'RESOLVE_INFERRED', id: question.id, field })
    // Said on the researcher's behalf: it shows in the chat, which is not opened for it, and the AI answers and updates the question.
    setAskAiIds([])
    void chat.send(`For question ${number}, I don't want the ${FIELD_NAMES[field]} you chose (“${inferredValue(question, field)}”). I want this instead: ${wanted}`, missing, null)
  }
  const confirmResearchType = () => {
    recordFeedback({ subject: 'research method', value: activity.researchType ?? 'none', rating: 'up' })
    dispatch({ type: 'UPDATE_META', updates: { inferredResearchType: undefined } })
  }
  /** The researcher picks a research type: it is theirs now (no Inferred tag) and the devices follow it. */
  const changeResearchType = (type: ResearchTypeId) => {
    if (activity.inferredResearchType) recordFeedback({ subject: 'research method', value: activity.researchType ?? 'none', rating: 'down', wanted: type })
    dispatch({ type: 'UPDATE_META', updates: { researchType: type, options: applyMethodSettings(activity.options, activity.researchType, type, activity.method, [], cohortsOf(activity.audienceSelection)) } })
  }
  /** The goal, audience profile or learning objectives the AI wrote: a thumbs up keeps it; a thumbs down goes to the chat as the researcher's own request. Either way it is no longer Inferred. */
  const BRIEF_NAMES = { goal: 'research goal', objectives: 'learning objectives', audience: 'audience profile' } as const
  const briefText = (field: BriefField) => (field === 'goal' ? activity.goal : field === 'audience' ? activity.audienceDescription : objectivesOf(activity).map((o, i) => `${i + 1}. ${o.text}`).join(' '))
  const resolveBrief = (field: BriefField) => {
    const left = activity.inferred?.filter((f) => f !== field)
    dispatch({ type: 'UPDATE_META', updates: { inferred: left?.length ? left : undefined } })
  }
  const confirmBrief = (field: BriefField) => {
    recordFeedback({ subject: BRIEF_NAMES[field], value: briefText(field), rating: 'up' })
    resolveBrief(field)
  }
  const rejectBrief = (field: BriefField, wanted: string) => {
    recordFeedback({ subject: BRIEF_NAMES[field], value: briefText(field), rating: 'down', wanted })
    resolveBrief(field)
    setAskAiIds([])
    void chat.send(`I don't want the ${BRIEF_NAMES[field]} you wrote (“${briefText(field)}”). I want this instead: ${wanted}`, missing, null)
  }
  const resolveBackground = () => {
    const left = activity.inferred?.filter((f) => f !== 'background')
    dispatch({ type: 'UPDATE_META', updates: { inferred: left?.length ? left : undefined } })
  }
  const confirmInferredOption = (key: keyof ActivityOptions) => {
    recordFeedback({ subject: `${key} setting`, value: String(activity.options[key]), rating: 'up' })
    const left = activity.inferredOptions?.filter((k) => k !== key)
    dispatch({ type: 'UPDATE_META', updates: { inferredOptions: left?.length ? left : undefined } })
  }
  const rejectInferredOption = (key: keyof ActivityOptions, wanted: string) => {
    recordFeedback({ subject: `${key} setting`, value: String(activity.options[key]), rating: 'down', wanted })
    const left = activity.inferredOptions?.filter((k) => k !== key)
    dispatch({ type: 'UPDATE_META', updates: { inferredOptions: left?.length ? left : undefined } })
    setAskAiIds([])
    void chat.send(`I don't want the ${key} setting you chose (${String(activity.options[key])}). I want this instead: ${wanted}`, missing, null)
  }
  /** Applies a finding's suggestion, only ever from the researcher's click. */
  const applyFinding = (f: Finding) => {
    const { suggestion } = f
    if (!suggestion) return
    if (suggestion.field === 'welcome' || suggestion.field === 'goodbye' || suggestion.field === 'welcomeTitle' || suggestion.field === 'goodbyeTitle') dispatch({ type: 'UPDATE_META', updates: { [suggestion.field]: String(suggestion.value) } })
    else if (suggestion.field === 'goal') dispatch({ type: 'UPDATE_META', updates: { goal: String(suggestion.value) } })
    else if (suggestion.field === 'audience') dispatch({ type: 'UPDATE_META', updates: { audienceDescription: String(suggestion.value) } })
    else if (suggestion.field === 'context') dispatch({ type: 'UPDATE_QUESTION', id: f.target, updates: { aiContext: String(suggestion.value) } })
    else if (suggestion.field === 'option') {
      const question = latestActivity.current.questions.find((x) => x.id === f.target)
      if (question && suggestion.index !== undefined) dispatch({ type: 'UPDATE_QUESTION', id: f.target, updates: { options: question.options.map((o, i) => (i === suggestion.index ? String(suggestion.value) : o)) } })
    } else dispatch({ type: 'UPDATE_QUESTION', id: f.target, updates: suggestion.field === 'followUps' ? { followUps: Number(suggestion.value) } : { text: String(suggestion.value) } })
  }
  /** What Fix or Apply did: the AI rewrote it, a ready suggestion was applied, nothing could be done, or the AI service is busy or rate limited. */
  type FixOutcome = 'ai' | 'suggestion' | 'none' | 'limited'
  /**
   * Fix or Apply: the AI rewrites what the message is about so everything it says is resolved. If the AI can't (busy, rate limited, or the part isn't text), the ready
   * suggestion is applied, or (from a single click, not a batch) the field is opened to edit.
   */
  const fixFindings = async (findings: Finding[], batch = false, index?: number): Promise<FixOutcome> => {
    let limited = false
    try {
      const result = await fixWithAI(latestActivity.current, findings)
      if (result) {
        if (result.kind === 'meta') dispatch({ type: 'UPDATE_META', updates: { [result.field]: result.value } })
        else if (result.kind === 'add-question') {
          const add = { type: 'ADD_QUESTION', question: result.question, ...(index !== undefined ? { index } : {}) } as const
          const before = latestActivity.current
          dispatch(add)
          // The AI's reading of the questions against the objectives still stands for the other topics: only the one this question was added for is done.
          if (before.coverageReview && before.coverageReview.key === coverageKey(before)) {
            const after = activityReducer({ activity: before, past: [] }, add).activity
            dispatch({ type: 'UPDATE_META', updates: { coverageReview: { ...before.coverageReview, key: coverageKey(after), gaps: before.coverageReview.gaps.filter((g) => g.objectiveId !== result.question.objectiveId) } } })
          }
        }
        else if (result.kind === 'objectives') {
          // An objective that is kept keeps its id (so the links to it stay); the others are new.
          const had = objectivesOf(latestActivity.current)
          const learningObjectives = result.objectives.map((text) => ({ id: had.find((o) => o.text === text)?.id ?? newId(), text }))
          dispatch({ type: 'UPDATE_META', updates: { learningObjectives } })
          latestActivity.current.questions.forEach((q, i) => {
            const n = result.links[i]
            const objectiveId = n ? learningObjectives[n - 1].id : undefined
            if (objectiveId !== q.objectiveId) dispatch({ type: 'UPDATE_QUESTION', id: q.id, updates: { objectiveId } })
          })
        }
        else if (result.kind === 'question-text') dispatch({ type: 'UPDATE_QUESTION', id: result.questionId, updates: { text: result.value } })
        else if (result.kind === 'shorten-interview') result.changes.forEach((c) => dispatch({ type: 'UPDATE_QUESTION', id: c.questionId, updates: { followUps: c.followUps } }))
        else if (result.kind === 'remove-question') dispatch({ type: 'DELETE_QUESTION', id: result.questionId })
        else if (result.kind === 'merge-questions') {
          dispatch({ type: 'UPDATE_QUESTION', id: result.keepId, updates: result.options ? { text: result.text, options: result.options } : { text: result.text } })
          dispatch({ type: 'DELETE_QUESTION', id: result.removeId })
        } else if (result.kind === 'question-context') dispatch({ type: 'UPDATE_QUESTION', id: result.questionId, updates: { aiContext: result.value } })
        else if (result.kind === 'split-question') {
          const original = latestActivity.current.questions.find((q) => q.id === result.questionId)
          const at = latestActivity.current.questions.findIndex((q) => q.id === result.questionId)
          if (original) {
            dispatch({ type: 'UPDATE_QUESTION', id: original.id, updates: { text: result.first } })
            dispatch({ type: 'ADD_QUESTION', question: { ...original, id: newId(), text: result.second }, index: at + 1 })
          }
        } else if (result.kind === 'question-follow-ups') dispatch({ type: 'UPDATE_QUESTION', id: result.questionId, updates: { followUps: result.value } })
        else if (result.kind === 'question-scale') {
          const rated = latestActivity.current.questions.find((q) => q.id === result.questionId)
          if (rated) dispatch({ type: 'UPDATE_QUESTION', id: result.questionId, updates: { rating: { ...rated.rating, lowLabel: result.lowLabel, highLabel: result.highLabel } } })
        } else dispatch({ type: 'UPDATE_QUESTION', id: result.questionId, updates: { options: result.value } })
        return 'ai'
      }
    } catch (err) {
      console.error(err)
      limited = err instanceof Error && (err.message === 'rate_limited' || err.message === 'busy' || err.message === 'daily_limit')
    }
    const ready = findings.find((f) => f.suggestion)
    if (ready) {
      applyFinding(ready)
      return 'suggestion'
    }
    if (!batch) editFinding(findings[0])
    return limited ? 'limited' : 'none'
  }
  /**
   * Fix all issues / Incorporate all recommendations: the messages are worked through one at a time (the report is read again after each, since fixing one can
   * change or remove others), and the reply says what was done and what is left for the researcher.
   */
  const fixAll = (kind: 'issues' | 'recommendations') =>
    chat.act(kind === 'issues' ? 'Apply all fixes' : 'Apply all recommendations', async () => {
      const tried = new Set<string>()
      let done = 0
      let stopped = false
      for (let i = 0; i < 40 && !stopped; i++) {
        const next = groupByComponent(latestReport.current.findings).find((g) => (g.variant === 'destructive') === (kind === 'issues') && !tried.has(g.key))
        if (!next) break
        tried.add(next.key)
        const outcome = await fixFindings(next.findings, true)
        if (outcome === 'ai' || outcome === 'suggestion') done += 1
        if (outcome === 'limited') stopped = true
        // Let the change land so the next message is read from the updated activity.
        await new Promise((resolve) => window.setTimeout(resolve, 200))
      }
      const noun = kind === 'issues' ? (tried.size === 1 ? 'issue' : 'issues') : tried.size === 1 ? 'recommendation' : 'recommendations'
      const left = tried.size - done
      return [
        done ? `Done: I handled ${done} of ${tried.size} ${noun}.` : tried.size === 1 ? `I couldn’t handle that ${noun} right now.` : `I couldn’t handle any of the ${tried.size} ${noun} right now.`,
        stopped ? 'The AI service is busy, so I stopped there. Try again in a minute.' : left > 0 ? `${left} ${left === 1 ? 'needs' : 'need'} your decision, for example a setting I can’t rewrite. They are still marked on the canvas.` : '',
      ]
        .filter(Boolean)
        .join('\n\n')
    }, latestActivity.current)
  /** Fix all on a card: its notes (the AI's and the built-in checks') are worked through one at a time, except the ones that remove the card (the report is read again after each, since applying one can change or remove others), without opening any editor. */
  const applyAllOn = async (target: string) => {
    const tried = new Set<string>()
    for (let i = 0; i < 20; i++) {
      const next = groupByComponent(fixableOn(latestReport.current.byTarget[target] ?? [])).find((g) => !tried.has(g.key))
      if (!next) break
      tried.add(next.key)
      const outcome = await fixFindings(next.findings, true)
      if (outcome === 'limited') break
      // Let the change land so the next note is read from the updated activity.
      await new Promise((resolve) => window.setTimeout(resolve, 200))
    }
  }
  // Every error that blocks launch, one group at a time, reading the next from the updated activity (what a fix cannot do on its own opens its field instead).
  /** Fixes the findings that match one group at a time, reading the next from the updated activity. Returns how many groups it went through. */
  const fixMatching = async (pick: (f: Finding) => boolean) => {
    const tried = new Set<string>()
    for (let i = 0; i < 30; i++) {
      const next = groupByComponent(latestReport.current.findings.filter(pick)).find((g) => !tried.has(g.key))
      if (!next) break
      tried.add(next.key)
      const outcome = await fixFindings(next.findings, true)
      if (outcome === 'limited') break
      await new Promise((resolve) => window.setTimeout(resolve, 200))
    }
    return tried.size
  }
  const fixAllErrors = async () => {
    await fixMatching((f) => f.severity === 'blocking')
  }
  /**
   * "Shorten the interview": rules first, the AI only where rules cannot do it. The blank and out-of-scope questions are removed, the pairs with a recommendation to combine are combined (the later
   * question into the earlier one; an overlap the quality check found without a combined wording has the AI write it), and only when there is none of that the AI picks the lower-priority
   * questions to probe less. Run quality check finds more to cut; click again.
   */
  const shortenInterview = async () => {
    const plan = planShorten(latestActivity.current, latestReport.current.findings)
    for (const m of plan.merges) {
      let { text, options } = m
      if (m.finding) {
        try {
          const written = await fixWithAI(latestActivity.current, [m.finding])
          if (written?.kind === 'merge-questions') ({ text, options } = { text: written.text, options: written.options ?? options })
        } catch (err) {
          // No model answers: the earlier question keeps its own wording.
          console.error(err)
        }
      }
      const updates = { ...(text ? { text } : {}), ...(options ? { options } : {}) }
      if (Object.keys(updates).length) dispatch({ type: 'UPDATE_QUESTION', id: m.keepId, updates })
      dispatch({ type: 'DELETE_QUESTION', id: m.removeId })
    }
    for (const id of plan.remove) dispatch({ type: 'DELETE_QUESTION', id })
    if (plan.lowerProbes) for (const c of await lowerProbesWithAI(latestActivity.current)) dispatch({ type: 'UPDATE_QUESTION', id: c.questionId, updates: { followUps: c.followUps } })
  }
  /** What the researcher's click said, as the message the chat shows for it ("Combine Questions 7 and 8", "Remove question 3", "Shorten the interview" …). */
  const requestLabel = (findings: Finding[]) => {
    const f = findings[0]
    const place = latestActivity.current.questions.findIndex((q) => q.id === f?.target) + 1
    if (!f) return 'Fix this'
    if (f.rule === 'QLT-4') return 'Shorten the interview'
    if (f.rule === 'ERR-2' || f.rule === 'QLT-5') return `Remove question ${place}`
    if (f.rule === 'ERR-7') return `Add context for AI to question ${place}`
    const said = (f.summary || f.headline).replace(/[.]+$/, '')
    return f.severity === 'blocking' ? `Fix: ${said}` : said
  }
  /** An action the researcher asked for by clicking: it shows in the chat as their message, then the assistant describes what changed, and the message can restore the version before it. The chat is not opened. */
  const chatRef = useRef(chat)
  chatRef.current = chat
  const request = async (label: string, work: () => Promise<void>) => {
    const before = latestActivity.current
    await chatRef.current.act(
      label,
      async () => {
        await work()
        // Let the changes land before they are read back.
        await new Promise((resolve) => window.setTimeout(resolve, 300))
        announceChange(before)
        return describeChange(before, latestActivity.current)
      },
      before,
    )
  }
  /**
   * After a change the researcher asked for by clicking (Fix, Apply, Remove, Combine, Apply all, deleting a question), a toast names what changed with Undo, which puts back the version
   * from before it (Kirsten Nantz's guided setup feedback, 2026-11-05: what an Apply changed was not visible, and a question deleted by mistake had no way back).
   */
  const [notice, setNotice] = useState<{ n: number; title: string; before: Activity } | null>(null)
  const announceChange = (before: Activity) => {
    const title = changeHeadline(before, latestActivity.current)
    if (title) setNotice((n) => ({ n: (n?.n ?? 0) + 1, title, before }))
  }
  // Deleting a question from its card (after the confirmation) and duplicating one are announced, with Undo: duplicating happens so fast that nothing else shows it worked
  // (Zolin, 2026-11-16). The message names the question: "Question 3 deleted", "Question 3 duplicated".
  const canvasDispatch = (action: ActivityAction) => {
    if (action.type !== 'DELETE_QUESTION' && action.type !== 'DUPLICATE_QUESTION') return viewDispatch(action)
    const before = latestActivity.current
    const n = before.questions.findIndex((q) => q.id === action.id) + 1
    viewDispatch(action)
    const what = before.questions[n - 1]?.kind === 'description' ? 'Description' : `Question ${n}`
    const title = n ? `${what} ${action.type === 'DELETE_QUESTION' ? 'deleted' : 'duplicated'}` : null
    window.setTimeout(() => (title ? setNotice((x) => ({ n: (x?.n ?? 0) + 1, title, before })) : announceChange(before)), 50)
  }
  const undoNotice = () => {
    if (!notice || notice.before.id !== latestActivity.current.id) return
    dispatch({ type: 'RESTORE_ACTIVITY', activity: notice.before })
    setEdited(new Set())
    setNotice(null)
  }
  /** Puts back the version before a request: the activity as the message saved it (the version it replaces stays in Undo). */
  const restoreVersion = (messageId: string) => {
    const message = chat.messages.find((m) => m.id === messageId)
    if (!message?.snapshot || message.snapshot.id !== latestActivity.current.id) return
    dispatch({ type: 'RESTORE_ACTIVITY', activity: message.snapshot })
    setEdited(new Set())
    chat.say(`I restored the version from before “${message.text}”.`)
  }
  const quality = useMemo<QualityState>(
    () => ({ report, readOnly: locked, dismiss: (f) => dispatch({ type: 'DISMISS_FINDING', key: f.key }), apply: applyFinding, fix: async (findings) => request(requestLabel(findings), async () => (findings.length && findings.every((f) => f.rule === 'QLT-4') ? shortenInterview() : void (await fixFindings(findings)))), applyAll: (target) => request(`Apply all${target === 'goal' ? ' on the research goal' : target === 'welcome' || target === 'goodbye' ? ` on the ${target} message` : target === 'audience' ? ' on the audience profile' : target === 'objectives' ? ' on the learning objectives' : ' on question ' + (latestActivity.current.questions.findIndex((q) => q.id === target) + 1)}`, () => applyAllOn(target)), fixAllErrors: () => request('Apply all fixes', fixAllErrors), edit: editFinding, goTo: scrollTo, showNotes: (target) => setNoteRequest({ target, n: Date.now() }) }),
    // The handlers only use state setters and `dispatch`, which don't change; they close over `scrollTo`, which is recreated each render but behaves the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [report, locked, dispatch],
  )

  // What the AI improved in Auto mode (shown as Inferred tags with the researcher's original): putting the original back, or keeping the improved text.
  const improvementsApi: ImprovementsApi = (() => {
    const drop = (keys: string[]) => {
      const rest = { ...latestActivity.current.improvements }
      for (const k of keys) delete rest[k]
      dispatch({ type: 'UPDATE_META', updates: { improvements: rest } })
    }
    const list = (keys: string | string[]) => (Array.isArray(keys) ? keys : [keys])
    /** What an improvement is about, as the researcher would say it. */
    const aboutKey = (key: string) => (key === 'goal' ? 'the research goal' : key === 'objectives' ? 'the learning objectives' : key === 'welcome' || key === 'goodbye' ? `the ${key} message` : `question ${latestActivity.current.questions.findIndex((q) => q.id === key.split(':')[1]) + 1}`)
    return {
      improvements: activity.improvements ?? {},
      keepWritten: (question) => confirmInferred(question, 'text'),
      rejectWritten: (question, wanted) => rejectInferred(question, 'text', wanted),
      keep: (keys) => {
        for (const key of list(keys)) recordFeedback({ subject: `improved ${aboutKey(key)}`, value: latestActivity.current.improvements?.[key]?.improved ?? '', rating: 'up' })
        drop(list(keys))
      },
      // A thumbs down: what they want instead goes to the chat as their own message, the AI answers and updates it, and the tag goes.
      reject: (keys, wanted) => {
        const ks = list(keys)
        const now = latestActivity.current
        const what = [...new Set(ks.map(aboutKey))].join(' and ')
        recordFeedback({ subject: `improved ${what}`, value: ks.map((k) => now.improvements?.[k]?.improved ?? '').join(' | '), rating: 'down', wanted })
        drop(ks)
        setAskAiIds([])
        void chat.send(`I don't want the way you improved ${what} (“${now.improvements?.[ks[0]]?.improved ?? ''}”). I want this instead: ${wanted}`, missing, null)
      },
      revert: (keys) => {
        const now = latestActivity.current
        for (const key of list(keys)) {
          const imp = now.improvements?.[key]
          if (!imp) continue
          if (key === 'goal') dispatch({ type: 'UPDATE_META', updates: { goal: imp.original } })
          else if (key === 'objectives') dispatch({ type: 'UPDATE_META', updates: { learningObjectives: objectivesFromLines(imp.original.split('\n'), objectivesOf(now)) } })
          else if (key === 'welcome' || key === 'goodbye') dispatch({ type: 'UPDATE_META', updates: { [key]: imp.original } })
          else {
            const [, id, field] = key.split(':')
            dispatch({ type: 'UPDATE_QUESTION', id, updates: field === 'options' ? { options: imp.original.split('\n') } : { text: imp.original } })
          }
        }
        drop(list(keys))
      },
    }
  })()

  /** Auto: improves a question the researcher added and wrote, once, keeping their original behind its Inferred tag. */
  improveRef.current = async (id: string) => {
    const sent = latestActivity.current.questions.find((q) => q.id === id)?.text
    if (!sent) return
    const improved = await improveContent(latestActivity.current, { record: [`q:${id}`], silent: [] })
    const now = latestActivity.current
    const next = improved.questions.find((q) => q.id === id)
    // The researcher may have gone on editing while the AI worked: then their text stays.
    if (!next || now.questions.find((q) => q.id === id)?.text !== sent || (next.text === sent && next.options.join('\n') === now.questions.find((q) => q.id === id)!.options.join('\n'))) return
    const mine = Object.fromEntries(Object.entries(improved.improvements ?? {}).filter(([k]) => k.startsWith(`q:${id}:`)))
    dispatch({ type: 'UPDATE_QUESTION', id, updates: { text: next.text, options: next.options } })
    dispatch({ type: 'UPDATE_META', updates: { improvements: { ...now.improvements, ...mine } } })
  }

  const toggleAskAi = (id: string, pressed: boolean) => {
    const next = pressed ? [...askAiIds, id] : askAiIds.filter((x) => x !== id)
    // Swap the context prefix, keeping anything the user has typed after it.
    const oldPrefix = askAiPrefix(activity, askAiIds)
    const rest = draft.startsWith(oldPrefix) ? draft.slice(oldPrefix.length) : draft
    setDraft(askAiPrefix(activity, next) + rest)
    setAskAiIds(next)
    if (pressed) openChat()
  }

  // New questions are checkbox (multiple choice) questions, added last (or at `index`), selected and scrolled into view.
  /** The questions the chat recommended that have not been added yet: listed in Optimize too, each at the place it would go. */
  const chatRecommendations = chat.messages.flatMap((m) => (m.blocks ?? []).flatMap((b) => (b.type === 'recommendations' ? b.items.filter((i) => !i.added).map((item) => ({ messageId: m.id, item })) : [])))
  /** Adds a recommended question at its place (from the Optimize tab): the chat's recommendation as it was written, or the note on the learning objectives, which adds the question it holds. */
  const createNewQuestion = async (n: NewQuestionNote) => {
    if (n.rec) return createRecommendation(n.rec.messageId, n.rec.item, n.index)
    const f = n.finding
    if (f) await request(requestLabel([f]), async () => void (await fixFindings([f], false, n.index)))
  }

  /** New wording for a text the proofreader reads, by its key (`proofreadItems`): a typo fixed from the Optimize tab. */
  const fixText = (key: string, text: string) => {
    const [kind, id, index] = key.split(':')
    if (kind === 'q') dispatch({ type: 'UPDATE_QUESTION', id, updates: { text } })
    else if (kind === 'c') dispatch({ type: 'UPDATE_QUESTION', id, updates: { aiContext: text } })
    else if (kind === 'o') {
      const q = activity.questions.find((x) => x.id === id)
      if (q) dispatch({ type: 'UPDATE_QUESTION', id, updates: { options: q.options.map((o, i) => (i === Number(index) ? text : o)) } })
    } else if (key === 'goal' || key === 'welcome' || key === 'goodbye' || key === 'welcomeTitle' || key === 'goodbyeTitle') dispatch({ type: 'UPDATE_META', updates: { [key]: text } })
  }

  const addQuestion = (index?: number, kind?: QuestionKind) => {
    // An AI interview is a conversation, so a new question starts open-ended (it was a checkbox question, which opened with blank options and their errors). A description is added the same way.
    const question = blankQuestion(kind ?? METHODS[latestActivity.current.method].kinds[0])
    dispatch({ type: 'ADD_QUESTION', question, index })
    setFresh(question.id)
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
  /** The settings the researcher confirmed, kept while the study waits for their answer about the suggested improvements. */
  const confirmedRef = useRef<ConfirmedSettings | null>(null)
  /**
   * The questions drafted for the setup's Study Plan (Tamy, 2026-11-12, after the usability test: the Question list stayed empty until Build study). Once the research method is settled and the
   * researcher brought no questions, `questions-from-type` writes them at once, so the plan shows them before the study is built; Build study then uses them. They are drafted again when the plan
   * changes (goal, audience, objectives, method or settings), keyed by `planKey`.
   */
  type PlanDraft = { key: string; status: 'running' } | { key: string; status: 'optimizing' | 'done'; activity: Activity } | null
  const [planDraft, setPlanDraftState] = useState<PlanDraft>(null)
  const planDraftRef = useRef(planDraft)
  // The ref follows each change at once, not on the next render: with no model the draft fails in a moment, before React renders again, and a ref still holding the previous draft made it look
  // stale, so the plan stayed on "Drafting the questions…" with Build study disabled (QA, 2026-11-12).
  const setPlanDraft = (next: PlanDraft) => {
    planDraftRef.current = next
    setPlanDraftState(next)
  }
  const planKey = (confirmed: ConfirmedSettings, p: Proposal | null = intake.proposal) =>
    JSON.stringify([intake.method, intake.mode, p?.goal, p?.audience, p?.audienceSelection, p?.objectives, p?.researchType, p?.details, p?.questions.map((q) => [q.text, q.kind, q.options, q.scale, q.context, q.followUps, q.objective, q.url]), confirmed])
  /** The settings the Study Plan was last ready to build with: the drafted questions show only while they were drafted for the plan as it is now. */
  const [planConfirmed, setPlanConfirmed] = useState<ConfirmedSettings | null>(null)
  const plannedDraft = planDraft && planConfirmed && planDraft.key === planKey(planConfirmed) ? planDraft : null
  /**
   * Improve it, before the plan shows: the same improvement Build study made (`improveContent` with `improveWho`, every answer checked, each change recorded so the builder's Inferred tag can
   * revert it), on the researcher's questions as the plan holds them. The improved wording goes into the plan, each changed question tagged; Build study then builds this study as it is.
   */
  const improveForPlan = (created: Activity, confirmed: ConfirmedSettings, key: string) => {
    const proposal = intake.proposal
    if (!proposal) return
    setPlanDraft({ key, status: 'running' })
    const said = intake.messages.filter((m) => m.role === 'user').map((m) => m.text).join('\n')
    void (async () => {
      const improvedOnce = applyAndRecord(await improveContent(created, improveWho(created, proposal, said, intake.mode, false)).catch(() => created))
      // Then the same quality pass the drafted questions get (objectives' coverage with the chat check, the wording review with its repeats, the built-in checks' repairs and fixes), so
      // what the plan shows meets the quality check (Tamy, 2026-11-13: one improvement pass left a double question and a reversed scale).
      const checked = tidyOnBuild(aiFailingNow() ? improvedOnce : await perfectStudy({ ...improvedOnce, suggestedChanges: undefined }, { messages: false, keepMeaning: true }).catch(() => improvedOnce))
      // A rating whose end labels do not fit its wording gets the ends its words call for (no check reads that).
      const reviewed = { ...checked, questions: checked.questions.map((q) => (q.kind === 'rating' && scaleMisfits(q.text, q.rating.lowLabel, q.rating.highLabel) ? { ...q, rating: { ...q.rating, ...defaultScale(q.text, q.rating.max) } } : q)) }
      if (planDraftRef.current?.key !== key) return
      const ids = objectivesOf(reviewed).map((o) => o.id)
      const original = new Map(created.questions.map((q) => [q.id, q]))
      // Matched by id (a split or a merge shifts the positions): a question whose wording or options changed is the AI's wording now, tagged, with the researcher's original kept so the
      // builder's Inferred tag can revert it; a question the review added is the AI's own.
      const improvements = { ...reviewed.improvements }
      const questions = reviewed.questions.map((q) => {
        const before = original.get(q.id)
        const textChanged = !before || before.text.trim() !== q.text.trim()
        const optionsChanged = !!before && (before.options.join('\n') !== q.options.join('\n') || JSON.stringify(before.rating) !== JSON.stringify(q.rating))
        if (before && textChanged) improvements[`q:${q.id}:text`] = { original: improvements[`q:${q.id}:text`]?.original ?? before.text, improved: q.text, reason: improvements[`q:${q.id}:text`]?.reason ?? 'Reworded to follow research best practice.' }
        if (before && optionsChanged) improvements[`q:${q.id}:options`] = { original: improvements[`q:${q.id}:options`]?.original ?? before.options.join('\n'), improved: q.options.join('\n'), reason: improvements[`q:${q.id}:options`]?.reason ?? 'Answer options adjusted to fit the question.' }
        return textChanged || optionsChanged ? { ...q, inferred: [...new Set([...(q.inferred ?? []), 'text' as const])] } : q
      })
      const done = { ...reviewed, questions, improvements, suggestedChanges: undefined }
      const next = intake.setImprovedQuestions(done.questions.map((q) => {
        const before = original.get(q.id)
        const changed = !before || before.text.trim() !== q.text.trim() || before.options.join('\n') !== q.options.join('\n') || JSON.stringify(before.rating) !== JSON.stringify(q.rating)
        const was = proposal.questions[created.questions.findIndex((x) => x.id === q.id)]
        return { ...proposedFrom(q, ids), byAssistant: !before ? true : was?.byAssistant, ...(changed && before ? { improvedFrom: before.text } : {}), stated: was?.stated }
      }))
      if (next) {
        const changed: number[] = []
        const added: number[] = []
        done.questions.forEach((q, i) => {
          const before = original.get(q.id)
          if (!before) added.push(i + 1)
          else if (before.text.trim() !== q.text.trim() || before.options.join('\n') !== q.options.join('\n') || JSON.stringify(before.rating) !== JSON.stringify(q.rating)) changed.push(i + 1)
        })
        intake.noteImprovement(improvedNote(changed, added))
      }
      setPlanDraft({ key: next ? planKey(confirmed, next) : key, status: 'done', activity: done })
    })()
  }
  const draftPlanQuestions = (confirmed: ConfirmedSettings | null) => {
    const method = intake.method
    if (!confirmed || !intake.proposal || !method) return
    setPlanConfirmed(confirmed)
    const key = planKey(confirmed)
    if (planDraftRef.current?.key === key) return
    const created = buildActivity(intake.proposal, method, activity.projectName, confirmed, intake.mode)
    // The drafted questions the chat changed since (a thumbs down, a request) are reviewed again: what the plan shows is always what the quality check passed (Tamy, 2026-11-12).
    const redo = !!intake.proposal.draftedFromMethod && created.questions.length > 0
    // Improve it: the researcher's questions are improved now, so the plan shows them improved (Tamy, 2026-11-13), once per plan.
    const improve = intake.mode === 'review' && created.questions.length > 0 && !intake.proposal.draftedFromMethod && !intake.proposal.improvedInPlan
    if (improve) return improveForPlan(created, confirmed, key)
    if (!canPopulate(created) && !redo) return setPlanDraft(null)
    // A re-review changes only what the quality check notes: the questions it passed keep their wording, and their readings are saved, so they are not asked about again.
    setPlanDraft(redo ? { key, status: 'optimizing', activity: created } : { key, status: 'running' })
    const said = intake.messages.filter((m) => m.role === 'user').map((m) => m.text).join('\n')
    void (async () => {
      const questions = redo ? created.questions : await populateFromType(created, { minutes: statedMinutes(said) })
      // Shown at once while they are reviewed (the review takes about a minute); Build study waits for the reviewed ones.
      if (planDraftRef.current?.key !== key) return
      setPlanDraft({ key, status: 'optimizing', activity: { ...created, questions } })
      // Written to the quality check's own criteria (the prompts share them), then one pass of the question side of the quality check (objectives' coverage with the chat check, the
      // wording review with its repeats) and the built-in checks' fixes. The AI review does not judge these questions again while nobody edits them (`onUneditedAiContent`; Tamy,
      // 2026-11-12: a read-and-fix loop never reached zero notes). When no model answers, only the built-in checks' fixes are made.
      const optimized = tidyOnBuild(aiFailingNow() ? { ...created, questions } : await perfectStudy({ ...created, questions }, { messages: false }).catch(() => ({ ...created, questions })))
      if (planDraftRef.current?.key !== key) return
      // The reviewed questions go into the plan, so the chat sees them and a thumbs down on one can change it; the draft is keyed by the plan as it now is, so it is not reviewed twice.
      const next = intake.setDraftedQuestions(optimized.questions.map((q) => proposedFrom(q, objectivesOf(optimized).map((o) => o.id))), { goal: optimized.goal, audience: optimized.audienceDescription, objectives: objectivesOf(optimized).map((o) => o.text) })
      setPlanDraft({ key: next ? planKey(confirmed, next) : key, status: 'done', activity: optimized })
    })()
  }
  // A new conversation starts with no drafted questions.
  useEffect(() => {
    if (!intake.proposal) setPlanDraft(null)
  }, [intake.proposal])
  /**
   * The study as it would be built, up to improve-content: a blank study is filled from its research type (a template adapted to the goal, the audience profile and the learning objectives), and the content
   * is optimized before the researcher lands in the builder (what to look at: `improveWho`).
   */
  const prepareStudy = async (confirmed: ConfirmedSettings): Promise<{ created: Activity; fromTemplate: boolean } | null> => {
    const method = intake.method
    if (!intake.proposal || !method) return null
    // The questions drafted for the Study Plan while the researcher reviewed it are the ones the study gets, when nothing changed since (no second call).
    const draft = planDraftRef.current
    const reuse = draft?.status === 'done' && draft.key === planKey(confirmed) ? draft.activity : undefined
    let created = reuse ?? buildActivity(intake.proposal, method, activity.projectName, confirmed, intake.mode)
    // Questions the AI drafted into the plan are built like a study filled from its method (messages written from them, tidied, not improved again).
    const fromTemplate = canPopulate(created) || !!intake.proposal.draftedFromMethod
    const said = intake.messages.filter((m) => m.role === 'user').map((m) => m.text).join('\n')
    if (fromTemplate && !reuse) created = { ...created, questions: await populateFromType(created, { minutes: statedMinutes(said) }) }
    // The link to the site or prototype the research method tests goes with the screen-recording questions.
    const url = intake.link?.url ?? intake.proposal.details?.links?.[0] ?? findLink(said)
    if (url) created = { ...created, questions: withLink(created.questions, url) }
    // What the plan showed was already improved (or drafted and reviewed): it is built as it is.
    if (!reuse) created = await improveContent(created, improveWho(created, intake.proposal, said, intake.mode, fromTemplate))
    return { created, fromTemplate }
  }
  /** The settings the researcher confirmed, kept while the study waits for the link a research method asks for. */
  const linkConfirmedRef = useRef<ConfirmedSettings | null>(null)
  const finishIntake = (confirmed: ConfirmedSettings) => {
    if (building || !intake.proposal || !intake.method) return
    // Manual: a research method that tests a site or prototype asks for its link first (once; the researcher can skip it).
    if (intake.mode !== 'review' && confirmed.researchType && !intake.link && needsLink(confirmed.researchType, intake.messages.filter((m) => m.role === 'user').map((m) => m.text).join('\n'))) {
      linkConfirmedRef.current = confirmed
      intake.askLink(researchTypeInfo(confirmed.researchType).label)
      return
    }
    // A short, visible pause (the AI "building") before the builder opens.
    setBuilding(true)
    window.setTimeout(
      () =>
        void (async () => {
          const prepared = await prepareStudy(confirmed)
          if (!prepared) return setBuilding(false)
          // Manual: what the researcher brought is only suggested to be improved, and the study waits for their answer in the chat (as written, with the improvements, or the ones they name).
          if (intake.mode !== 'review' && prepared.created.suggestedChanges?.length) {
            confirmedRef.current = confirmed
            intake.askImprovements(prepared.created)
            return setBuilding(false)
          }
          // Improve it: what is held is applied (and recorded, so it can be reverted) before landing, so no suggestions wait in the builder (Tamy and Zolin, 2026-11-05).
          await buildFromIntake(confirmed, intake.mode === 'review' ? { ...prepared, created: applyAndRecord(prepared.created) } : prepared)
        })(),
      2000,
    )
  }
  // The researcher answered about the link: the study goes on.
  useEffect(() => {
    if (!intake.link?.answered || building || !linkConfirmedRef.current) return
    const confirmed = linkConfirmedRef.current
    linkConfirmedRef.current = null
    finishIntake(confirmed)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intake.link?.answered])
  // The researcher answered: the study is built with what they chose.
  useEffect(() => {
    const ask = intake.improvement
    if (!ask?.choice || building || !confirmedRef.current) return
    const confirmed = confirmedRef.current
    confirmedRef.current = null
    const ids = chosenIds(ask.choice, ask.changes)
    const asWritten = !!ids && ids.length === 0
    const created = asWritten ? { ...ask.prepared, suggestedChanges: undefined } : applySuggestions(ask.prepared, ids).activity
    setBuilding(true)
    void buildFromIntake(confirmed, { created, fromTemplate: false, asWritten })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intake.improvement?.choice])
  const buildFromIntake = async (confirmed: ConfirmedSettings, prepared?: { created: Activity; fromTemplate: boolean; asWritten?: boolean }) => {
    const method = intake.method
    if (!intake.proposal || !method) return setBuilding(false)
    const prep = prepared ?? (await prepareStudy(confirmed))
    if (!prep) return setBuilding(false)
    let created = prep.created
    const fromTemplate = prep.fromTemplate
    // A study nobody named (no name from the researcher or a document) is named by the AI from its goal, objectives and questions; the rules' name from the goal stands when no model answers.
    if (ruleNamed(created)) {
      const named = await nameStudy({ goal: created.goal, audience: created.audienceDescription, objectives: objectivesOf(created).map((o) => o.text), questions: created.questions.map((q) => q.text).filter(Boolean), otherStudyNames: projectStudyNames }).catch(() => '')
      if (named) created = { ...created, name: named }
    }
    // The welcome and goodbye were written before there were questions: they are written again with the questions in them (the researcher's own are kept).
    if (fromTemplate) created = withMessagesFor(created, intake.proposal)
    // A welcome the app wrote before there were questions leaves out what only they tell (how the interview is structured): it is written again now. The researcher's own stays (live test, 2026-11-10).
    else if (created.inferred?.includes('welcome') && missingWelcomeItems(created).length) created = withMessagesFor(created, { goodbye: created.goodbye })
    // What the AI built or improved lands with nothing to fix: the built-in checks' mechanical fixes are made now, with no model call (Tamy, 2026-11-10). Only a researcher who chose to build
    // as written (in their message, or as their answer to the suggested improvements) keeps their text as it is; what the AI wrote from a template is tidied either way.
    const keptAsWritten = prepared?.asWritten ?? (!!intake.proposal.asWritten || statesAsWritten(intake.messages.filter((m) => m.role === 'user').map((m) => m.text).join('\n')))
    if (!keptAsWritten || fromTemplate) created = tidyOnBuild(created)
    // The welcome and goodbye the app wrote (not the researcher's own) land passing the quality checks: the message review of Run quality check runs now and its rewordings are taken when the
    // built-in checks agree, then their mechanical fixes again (Tamy, 2026-11-12).
    const appWritten = ([...(intake.proposal.welcome ? [] : (['welcomeTitle', 'welcome'] as const)), ...(intake.proposal.goodbye ? [] : (['goodbyeTitle', 'goodbye'] as const))])
    if (appWritten.length) {
      created = await reviewWrittenMessages(created, [...appWritten])
      // The researcher who kept their questions as written keeps them so: only a study the AI built or improved is tidied again.
      if (!keptAsWritten || fromTemplate) created = tidyOnBuild(created)
    }
    // No quality-check read runs before the researcher lands (decided 2026-11-02): the built-in checks show on the cards, and the AI reads run when the researcher clicks Run quality check.
    setBuilding(false)
    const attached = intake.messages.find((m) => m.role === 'user' && m.file)?.file
    /** The goal and audience cards were on screen: in Auto only when the researcher brought no questions (otherwise it writes the brief silently). */
    const shown = (p: Proposal | undefined) => !!p && !p.clarifications.length && (intake.mode !== 'review' || !p.questions.length)
    const history: ChatMessage[] = intake.messages.map((m) =>
      m.role === 'user'
        ? { id: m.id, role: 'user', text: m.text, at: m.at, file: m.file }
        : { id: m.id, role: 'ai', text: m.text, at: m.at, proposal: shown(m.proposal) ? { goal: m.proposal!.goal, audience: m.proposal!.audience, ...(m.proposal!.audienceSelection ? { audienceSelection: m.proposal!.audienceSelection } : {}), ...(m.proposal!.objectives?.length ? { objectives: m.proposal!.objectives } : {}) } : undefined, after: shown(m.proposal) ? m.proposal!.outro : undefined },
    )
    // What was confirmed on the settings step reads as the researcher's own last message (Auto mode asks nothing, so there is none).
    if (intake.mode !== 'review' && settingsSteps(method, intake.proposal, intake.mode).length) history.push({ id: `${Date.now()}-settings`, role: 'user', text: confirmedSettingsText(confirmed), at: new Date() })
    // The conversation that led to this activity is kept with it: it opens its chat, and is in the chat's list with the others.
    // What the AI says on landing in the builder is part of that conversation too (the live message also carries the issues found, so it is added by `announce`).
    const source = attached ? 'the content of your attached file' : 'your message'
    const proposal = intake.proposal
    const summary = creationSummary(created, source, intake.mode === 'review' ? { wroteBrief: !!proposal.inferredBrief, fromProject: (['language', 'recordVideo'] as const).filter((k) => !proposal.settings[k]) } : null, created.inferred)
    const custom = !created.researchType || created.researchType === 'unknown'
    const templated = fromTemplate && created.questions.length ? (custom ? ' I drafted its questions from your research goal, audience profile and learning objectives.' : ` I started it with the questions of the ${researchTypeInfo(created.researchType ?? 'unknown').label} template, adapted to your research goal, audience profile and learning objectives.`) : ''
    const suggested = suggestionsSentence(created.suggestedChanges?.length ?? 0)
    const landed: ChatMessage = { id: `${Date.now()}-created`, role: 'ai', text: created.questions.length ? `${summary}${templated}${suggested ? `\n\n${suggested}` : ''}\n\n${FIRST_CHECK}` : summary, at: new Date() }
    // The files attached in the New study chat stay with the study: the assistants get them on every turn, in the builder chat too (decided 2026-11-04).
    addActivity({ ...created, ...(intake.files.length ? { attachedFiles: intake.files } : {}), creationChat: toStored([...history, landed]) })
    setCreating(false)
    setSelectedId(null)
    setAskAiIds([])
    openChat()
    chat.seed(history, created.id)
    intake.reset()
    void chat.announce(created, `${summary}${templated}${suggested ? `\n\n${suggested}` : ''}`, intake.mode)
  }

  /** Create from scratch (the New study screen's first card, 2026-11-05; in steps since 2026-11-09): the study with what the researcher filled in opens in the builder. */
  const createBlank = ({ name, researchType, ...brief }: ScratchPlan) => {
    addActivity(blankActivity(name, researchType ?? 'unknown', activity.projectName, brief))
    setCreating(false)
    setSelectedId(null)
    setAskAiIds([])
    intake.reset()
  }

  // The AI's rewording is only used when the researcher presses Apply.
  const applySuggestion = (messageId: string, number: number, suggestion?: string) => {
    const question = activity.questions[number - 1]
    const text = suggestion ?? question?.qualitySuggestion
    if (!question || !text) return
    dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { text } })
    chat.markApplied(messageId, number)
    if (otherNames.length) chat.say(`I applied the suggested rewording to question ${number} in ${defaultName} (the language it is translated from). The ${otherNames.join(' and ')} ${otherNames.length > 1 ? 'versions are' : 'version is'} not changed yet: the new wording is translated when you switch to ${otherNames.length > 1 ? 'them' : 'it'}.`)
  }

  /** Done on a review's stepper (2026-11-13): the accepted rewordings are applied and the accepted questions added, together; then one short message says what changed. */
  const resolveReview = (messageId: string, answers: Record<string, string>) => {
    const message = chat.messages.find((m) => m.id === messageId)
    if (!message) return
    setReviewFocus(null)
    let reworded = 0
    let added = 0
    // Improve it, per question (Tamy, 2026-11-16): a question whose only note comes with its exact wording gets that wording; any other is rewritten by the chat from all its notes, in one
    // request after this. Dismissed or skipped questions are left as they are.
    const issues = message.blocks?.flatMap((b) => (b.type === 'issues' ? b.items.filter((i) => i.tone === 'quality') : [])) ?? []
    const toRewrite: { number: number; notes: string[] }[] = []
    let contexts = 0
    for (const number of [...new Set(issues.map((i) => i.number))].sort((a, b) => a - b)) {
      if (answers[`issue:${number}`] !== 'improve') continue
      // A missing Context for AI is filled in with the one the review recommended; the question's other notes are handled below.
      const context = issues.find((i) => i.number === number && i.context)?.context
      const question = latestActivity.current.questions[number - 1]
      if (context && question) {
        dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { aiContext: context } })
        contexts++
      }
      const notes = issues.filter((i) => i.number === number && !i.context)
      if (!notes.length) continue
      const only = notes.length === 1 ? notes[0] : undefined
      if (only?.suggestion && !only.applied) {
        applySuggestion(messageId, number, only.suggestion)
        reworded++
      } else toRewrite.push({ number, notes: [...new Set(notes.map((n) => n.note.trim()))] })
    }
    for (const block of message.blocks ?? []) if (block.type === 'recommendations') for (const item of block.items) if (answers[`rec:${item.id}`] === 'accept' && !item.added && (createRecommendation(messageId, item), true)) added++
    chat.markResolved(messageId, answers)
    const done = [contexts && `added the Context for AI to ${contexts === 1 ? 'a question' : `${contexts} questions`}`, reworded && `reworded ${reworded === 1 ? 'a question' : `${reworded} questions`}`, added && `added ${added === 1 ? 'a question' : `${added} questions`}`].filter(Boolean)
    if (toRewrite.length) {
      if (done.length) chat.say(`I ${done.join(' and ')}. You can undo ${contexts + reworded + added === 1 ? 'it' : 'them'}.`)
      const asks = toRewrite.map((r) => `question ${r.number} (${r.notes.join(' ')})`)
      void chat.send(`Improve ${asks.length === 1 ? asks[0] : `${asks.slice(0, -1).join(', ')} and ${asks[asks.length - 1]}`}, following these recommendations. Keep what each question asks about.`, missing, null)
    } else chat.say(done.length ? `Done: I ${done.join(' and ')}. You can undo ${contexts + reworded + added === 1 ? 'it' : 'them'}.` : 'Done: nothing changed.')
  }

  const createRecommendation = (messageId: string, item: Extract<ChatBlock, { type: 'recommendations' }>['items'][number], index?: number) => {
    const question = blankQuestion(item.kind)
    const needsOptions = item.kind === 'select-one' || item.kind === 'select-multiple' || item.kind === 'ranking'
    // A question the AI wrote is Inferred end to end, and its moderator context is always filled.
    dispatch({
      type: 'ADD_QUESTION',
      ...(index !== undefined ? { index } : {}),
      question: {
        ...question,
        text: item.text,
        label: item.label ?? '',
        options: needsOptions ? (item.options?.length ? item.options : question.options) : [],
        aiContext: item.context?.trim() || defaultContext(),
        followUps: item.followUps ?? question.followUps,
        // Rooted in the learning objective it was recommended for.
        objectiveId: item.objectiveId,
        inferred: item.label ? ['label', 'kind', 'followUps', 'aiContext', 'text'] : ['kind', 'followUps', 'aiContext', 'text'],
      },
    })
    chat.markAdded(messageId, item.id)
    if (otherNames.length) chat.say(`I added this as question ${(index ?? activity.questions.length) + 1} in ${defaultName} (the language it is translated from). It is added to the ${otherNames.join(' and ')} ${otherNames.length > 1 ? 'versions' : 'version'} when you switch to ${otherNames.length > 1 ? 'them' : 'it'}: it is translated then.`)
  }

  // What the AI offers to do in a new chat, from what is open on the canvas (one option for all issues, one for all recommendations).
  const openGroups = groupByComponent(report.findings)
  const issueCount = openGroups.filter((g) => g.variant === 'destructive').length
  const recommendationCount = openGroups.length - issueCount
  /** Run quality check: the AI reads the canvas as it is now (wording, welcome and goodbye messages, and the missing questions it would suggest in the chat). */
  const runQualityCheck = () => {
    if (chat.status !== 'idle') return
    aiReview.run()
    // The request shows in the chat as the researcher's message, with the version before it to restore; the chat is not opened for it.
    void chat.runReview(latestActivity.current, 'Run quality check')
  }
  const starters = locked
    ? []
    : !FEATURES.qualityCheck
      ? [
          // With the quality check off, the review is asked for here and answered one finding at a time (2026-11-13).
          ...(activity.questions.length ? [{ title: 'Review my questions', description: 'Against how an AI interview works, one finding at a time', onClick: () => void chat.runReview(latestActivity.current, 'Review my questions') }] : []),
          { title: 'Suggest questions I may be missing', description: 'Based on your research goal and audience', onClick: () => void chat.send('Suggest questions I may be missing for my research goal and audience profile.', missing, null) },
        ]
      : [
        ...(issueCount ? [{ title: 'Apply all fixes', description: `${issueCount} to fix before launch`, onClick: () => void fixAll('issues') }] : []),
        ...(recommendationCount ? [{ title: 'Apply all recommendations', description: `${recommendationCount} ways to improve your study`, onClick: () => void fixAll('recommendations') }] : []),
        ...(!issueCount && !recommendationCount ? [{ title: 'Suggest questions I may be missing', description: 'Based on your research goal and audience', onClick: () => void chat.send('Suggest questions I may be missing for my research goal and audience profile.', missing, null) }] : []),
      ]
  const chatInColumn = rightPanel === 'chat' && chatLayout === 'sidebar'
  /**
   * With the Outline collapsed and the sidebar chat showing in the right column, the chat also takes the Outline's width (Tamy, 2026-11-16), and gives it back when the Outline opens or a
   * question's settings take the column. The floating and full-screen chats are not in the column, so they keep their size.
   */
  const chatExtra = !sideOpen && rightOpen && chatInColumn && !hasSettings ? OUTLINE_WIDTH_PX : 0
  chatExtraRef.current = chatExtra
  const renderChat = () => (
        <ChatPanel
          suggestions={activity.suggestedChanges}
          onApplySuggestions={(ids) => {
            const all = activity.suggestedChanges ?? []
            const chosen = ids ?? all.map((c) => c.id)
            const rest = all.filter((c) => !chosen.includes(c.id)).map((c) => c.id)
            if (chosen.length) dispatch({ type: 'APPLY_SUGGESTIONS', ids: chosen })
            if (rest.length) dispatch({ type: 'DISMISS_SUGGESTIONS', ids: rest })
            const n = chosen.length
            chat.say(n ? `Done: I applied ${n === 1 ? 'the suggestion' : `the ${n} suggestions`} you accepted${rest.length ? ' and kept the rest as you wrote it' : ''}. You can undo it.` : 'Understood: I kept what you wrote, exactly as it is.')
          }}
          onDismissSuggestions={() => {
            dispatch({ type: 'DISMISS_SUGGESTIONS' })
            chat.say('Understood: I kept what you wrote, exactly as it is.')
          }}
          messages={chat.messages}
          status={chat.status}
          activityId={activity.id}
          onRestore={restoreVersion}
          draft={draft}
          onDraftChange={setDraft}
          conversations={chat.conversations}
          activeId={chat.activeId}
          onNewConversation={() => {
            chat.newConversation()
            setDraft('')
          }}
          onSelectConversation={chat.selectConversation}
          missing={missing}
          onMissingChange={setMissing}
          layout={chatLayout}
          onLayoutChange={changeChatLayout}
          onCollapse={closeChat}
          onSend={(text, file) => {
            setAskAiIds([])
            // With Optimize off, a request to review the questions runs the review (answered one finding at a time), not a reply in prose (2026-11-13).
            if (!FEATURES.qualityCheck && !file && isReviewRequest(text) && chat.status === 'idle') return void chat.runReview(latestActivity.current, text.trim())
            void chat.send(text, missing, file)
          }}
          onSelectQuestion={(number) => activity.questions[number - 1] && scrollTo(activity.questions[number - 1].id)}
          onShowQuestion={(number) => {
            // The question a review step is about is centered and highlighted on the canvas, without opening its settings (they would take the sidebar chat's place).
            const question = number ? activity.questions[number - 1] : undefined
            setReviewFocus(question?.id ?? null)
            if (question) scrollTo(question.id, false, true)
          }}
          onApplySuggestion={applySuggestion}
          onCreateRecommendation={createRecommendation}
          onResolveReview={resolveReview}
          onSkipReview={(messageId) => {
            // Skipped: the review closes with nothing changed, and the canvas is free again.
            chat.markResolved(messageId, {})
            setReviewFocus(null)
          }}
          starters={starters}
        />
  )

  return (
    <TooltipProvider>
      <ToastProvider>
        <HoverProvider>
        <ConfirmDeleteProvider>
        <QualityContext.Provider value={quality}>
        <ImprovementsContext.Provider value={improvementsApi}>
        <ProofreadContext.Provider value={proofread}>
        <TranslationSyncContext.Provider value={translationSync}>
        <div className="relative flex h-screen flex-col overflow-clip bg-background text-foreground" style={{ '--right-panel-width': `${panelWidth + chatExtra}px` } as React.CSSProperties}>
          <TopBar
            activity={activity}
            activities={activities}
            creating={creating}
            onSwitchActivity={(id) => {
              setSelectedId(null)
              setAskAiIds([])
              setCreating(id === NEW_ACTIVITY)
              setStage('design')
              // Starting a new activity starts a fresh conversation; leaving it drops the unfinished one.
              intake.reset()
              if (id !== NEW_ACTIVITY) switchTo(id)
            }}
            sideOpen={sideOpen}
            onToggleSide={() => setSideOpen((v) => !v)}
            rightOpen={rightOpen}
            onToggleRight={toggleRight}
            onExport={() => exportActivity(activity)}
            onPreview={showPreview}
            stage={stage}
            onStageChange={changeStage}
          />
          {creating && <UsageNotice />}
          {creating ? (
            intake.messages.length === 0 ? (
              <NewActivityScreen onStart={(text, file, mode) => void intake.send(text, file, mode)} onCreateBlank={createBlank} studyNames={projectStudyNames} />
            ) : (
              <IntakeChat
                messages={intake.messages}
                status={intake.status}
                typeRanking={intake.typeRanking}
                error={intake.error}
                building={building}
                mode={intake.mode}
                onSend={(text, file, mode, ticked) => void intake.send(text, file, mode, false, ticked)}
                onRegenerate={() => void intake.regenerate()}
                method={intake.method}
                proposal={intake.proposal}
                briefConfirmed={intake.briefConfirmed}
                onChooseMethod={intake.chooseMethod}
                onConfirmSettings={finishIntake}
                onAnswerSetting={intake.answerSetting}
                improvement={intake.improvement}
                modeAsk={intake.modeAsk}
                onAnswerMode={(picked, said) => void intake.answerMode(picked, said)}
                link={intake.link}
                onSkipLink={() => intake.answerLink({ skip: true }, 'Skip')}
                onAnswerImprovement={intake.answerImprovements}
                onPlanReady={draftPlanQuestions}
                drafting={plannedDraft?.status === 'running' || plannedDraft?.status === 'optimizing'}
                draftedQuestions={plannedDraft && plannedDraft.status !== 'running' ? plannedDraft.activity.questions.map((q) => proposedFrom(q, objectivesOf(plannedDraft.activity).map((o) => o.id))) : undefined}
              />
            )
          ) : stage === 'launch' ? (
            <LaunchPanel />
          ) : (
          <div className="relative flex min-h-0 flex-1">
            <SlidePanel open={sideOpen} side="left">
              <OutlinePanel
                activity={view}
                locked={locked}
                selectedId={selectedId}
                // While a review waits in the chat, the questions can't be selected (their settings would take the chat's place); Skip review frees them (Tamy, 2026-11-16).
                onSelect={(id) => !reviewOpen && scrollTo(id)}
                onMove={(id, toIndex) => dispatch({ type: 'MOVE_QUESTION', id, toIndex })}
                onAddQuestion={addQuestion}
                onApplySuggestions={(ids) => dispatch({ type: 'APPLY_SUGGESTIONS', ...(ids ? { ids } : {}) })}
                onDismissSuggestion={(id) => dispatch({ type: 'DISMISS_SUGGESTIONS', ids: [id] })}
                onFixText={fixText}
                recommendations={chatRecommendations}
                onCreateQuestion={createNewQuestion}
                aiReview={locked ? undefined : { busy: chat.status !== 'idle', onRun: runQualityCheck }}
                noteRequest={noteRequest}
              />
            </SlidePanel>
            {/* The AI assistant: opens the chat in the right column. */}
            {!(rightPanel === 'chat' && (chatLayout !== 'sidebar' || (activityOpen && !hasSettings))) && (
              // More visible than a grey icon (Zolin, 2026-11-05): a raised button with a shadow and its name; the outline style keeps the AI mark readable.
              <Button variant="outline" className="absolute right-4 bottom-4 h-12 gap-2 rounded-full px-4 shadow-lg" aria-label="Open AI chat" onClick={openChat}>
                <AIMiniAvatar />
                Ask AI
              </Button>
            )}

            {/* The canvas column: the usage notice is its own bar above the canvas (not above the sidebars). */}
            <div className="flex min-w-0 flex-1 flex-col">
            <UsageNotice className="px-2 pt-2" />
            <div ref={scroller} className="min-h-0 min-w-0 flex-1 overflow-y-auto" onClick={() => select(null)}>
              <div className="min-w-[420px] px-8 pt-16">
                <Canvas
                  activity={view}
                  locked={locked}
                  selectedId={selectedId}
                  focusedId={reviewFocus}
                  onSelect={(id) => !reviewOpen && select(id)}
                  dispatch={canvasDispatch}
                  onAddQuestion={addQuestion}
                  askAiIds={askAiIds}
                  onToggleAskAi={(q, _i, pressed) => toggleAskAi(q.id, pressed)}
                  onToggleAskAiMessage={toggleAskAi}
                  onPreview={showPreview}
                />
              </div>
            </div>
            </div>

            {/* On the right: the activity's tabs or the AI chat, until a question's or the goodbye message's settings replace them. */}
            {/* The column's edge: drag it (or use the arrow keys) to make the column wider or narrower. */}
            {rightOpen && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize the side panel"
                aria-valuemin={MIN_RIGHT_PANEL}
                aria-valuemax={MAX_RIGHT_PANEL}
                aria-valuenow={panelWidth}
                tabIndex={0}
                onPointerDown={startResize}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') resizePanel(panelWidth + 16)
                  if (e.key === 'ArrowRight') resizePanel(panelWidth - 16)
                }}
                className={`relative z-10 -mr-1 w-1 shrink-0 cursor-col-resize transition-colors hover:bg-border focus-visible:bg-accent-foreground focus-visible:outline-none ${resizing ? 'bg-accent-foreground' : ''}`}
              />
            )}
            <SlidePanel open={rightOpen} side="right" width={RIGHT_PANEL_WIDTH} resizing={resizing}>
            {!hasSettings && chatInColumn && renderChat()}
            {!hasSettings && !chatInColumn && (
              <ActivityPanel
                tabRequest={tabRequest}
                activity={activity}
                onGoalChange={(goal) => dispatch({ type: 'UPDATE_META', updates: { goal } })}
                onAudienceChange={(audienceDescription) => dispatch({ type: 'UPDATE_META', updates: { audienceDescription, audienceSelection: undefined } })}
                onObjectivesChange={(learningObjectives) => dispatch({ type: 'UPDATE_META', updates: { learningObjectives } })}
                onConfirmBrief={confirmBrief}
                onRejectBrief={rejectBrief}
                onResearchTypeChange={changeResearchType}
                onConfirmResearchType={confirmResearchType}
                onBackgroundChange={(updates) => dispatch({ type: 'UPDATE_META', updates })}
                onConfirmBackground={() => {
                  recordFeedback({ subject: 'background context', value: activity.backgroundContext ?? '', rating: 'up' })
                  resolveBackground()
                }}
                onRejectBackground={(wanted) => {
                  recordFeedback({ subject: 'background context', value: activity.backgroundContext ?? '', rating: 'down', wanted })
                  // What they want instead is their own text now (the chat has no tool for this field).
                  dispatch({ type: 'UPDATE_META', updates: { backgroundContext: wanted } })
                }}
                onOptionsChange={(options, inferredOptions) => dispatch({ type: 'UPDATE_META', updates: { options, inferredOptions } })}
                onConfirmInferred={confirmInferredOption}
                onRejectInferred={rejectInferredOption}
                viewLanguage={translatingTo ?? viewLanguage ?? activity.options.language}
                translatingTo={translatingTo}
                translateError={translateError}
                onViewLanguageChange={(language) => void changeViewLanguage(language)}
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
                key={selected.id}
                question={selected}
                method={activity.method}
                number={selectedIndex + 1}
                onChange={(updates) => viewDispatch({ type: 'UPDATE_QUESTION', id: selected.id, updates })}
                onChangeKind={(kind) => dispatch({ type: 'CHANGE_KIND', id: selected.id, kind })}
                objectives={objectivesOf(activity)}
                onConfirmInferred={(field) => confirmInferred(selected, field)}
                onRejectInferred={(field, wanted) => rejectInferred(selected, field, wanted)}
                onClose={() => select(null)}
                onBackToChat={chatSwapped ? () => select(null) : undefined}
              />
            )}
            </SlidePanel>
            {/* A floating or full-screen chat sits over the page (the top bar stays); the sidebar chat is in the column above. */}
            {rightPanel === 'chat' && chatLayout !== 'sidebar' && renderChat()}
          </div>
          )}
        </div>
        <PreviewDialog activity={view} open={previewOpen} onOpenChange={setPreviewOpen} />
        {/* The design system's persistent message (Figma "Persistent message", ToastInline) in its info variant, on one line with Dismiss and Undo (Tamy, 2026-11-16: the stacked Toast did
            not match), floating at the bottom center (the bottom right is the Ask AI button) and closing by itself after 8 seconds (NoticeTimer). */}
        {notice && (
          <div role="status" aria-live="polite" className="fixed bottom-4 left-1/2 z-50 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 shadow-lg">
            <NoticeTimer key={notice.n} onDone={() => setNotice(null)} />
            <ToastInline
              variant="info"
              actions={
                <>
                  <Button size="sm" variant="ghost" onClick={() => setNotice(null)}>
                    Dismiss
                  </Button>
                  <Button size="sm" variant="outline" onClick={undoNotice}>
                    Undo
                  </Button>
                </>
              }
            >
              {notice.title}
            </ToastInline>
          </div>
        )}
        <ToastViewport />
        </TranslationSyncContext.Provider>
        </ProofreadContext.Provider>
        </ImprovementsContext.Provider>
        </QualityContext.Provider>
        </ConfirmDeleteProvider>
        </HoverProvider>
      </ToastProvider>
    </TooltipProvider>
  )
}

/** Closes the change notice after a while, as a toast would; remounted (by key) for each new notice so its timer starts again. */
function NoticeTimer({ onDone, ms = 8000 }: { onDone: () => void; ms?: number }) {
  useEffect(() => {
    const t = window.setTimeout(onDone, ms)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}
