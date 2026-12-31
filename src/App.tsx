import { flushSync } from 'react-dom'
import { undoChange } from './undoChange'
import { useWidePopups } from './components/useWidePopups'
import { FEATURES } from './features'
import { isReviewRequest } from './ai/reviewMode'
import { toStored } from './state/creationChat'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { inferBackground } from './background'
import { writeBackground } from './ai/writeBackground'
import { Button, NavRail, NavRailItem, Toast, ToastAction, ToastInline, ToastProvider, ToastViewport, TooltipProvider, SelectionComment } from '@discuss-ds/ui'
import { ArrowCounterClockwise, ArrowSquareOut, ListBullets, Sparkle } from '@phosphor-icons/react'
import { AskAiContext } from './components/CardAskAi'
import { askAiPrefix, quoteLabel, quotedMessage } from './askAiQuotes'
import { useActivity } from './state/useActivity'
import { activityReducer, type ActivityAction } from './state/activityReducer'
import { coverageKey } from './ai/wording'
import { cohortsOf } from './projectAudiences'
import { fixableOn } from './quality/aiNotes'
import { MIN_QUESTION_LENGTH, objectivesOf, type Activity, type BriefField, type ActivityOptions, type LearningObjective, type Question, type QuestionField, type QuestionKind, type SuggestedChange } from './types'
import type { IntakeFile } from './ai/intake'
import { BRIEF_STEP_LABELS, briefStepName, useGeminiChat, type ChatBlock, type ChatMessage, type MissingInputs, type BriefStepField } from './ai/useGeminiChat'
import { defaultContext, type Proposal } from './ai/intake'
import { settingsSteps } from './intake/steps'
import { creationSummary, FIRST_CHECK, suggestionsSentence } from './creationSummary'
import { importRecap } from './importRecap'
import { statedMinutes } from './intake/length'
import { composeReply, improveWho } from './intake/improvePlan'
import { contentKey, untouchedSinceBuild } from './builtContent'
import { reviseReviewStep, type ReviewStep } from './ai/reviseStep'
import { findLink, needsLink, withLink } from './intake/needs'
import { chosenIds } from './intake/improvements'
import { applyAndRecord, applyChange, applySuggestions, carryReviewed } from './suggestions'
import { blankActivity } from './blankActivity'
import { draftChat, removeDraftChat, saveDraftChat } from './intakeDrafts'
import type { ScratchPlan } from './scratchPlan'
import { buildActivity, confirmedSettingsText, nameStudy, withMessagesFor, type ConfirmedSettings } from './ai/intake'
import { ruleNamed } from './intake/system'
import { useIntake, type IntakeMessage } from './ai/useIntake'
import { IntakeChat } from './components/IntakeChat'
import { NewActivityScreen } from './components/NewActivityScreen'
import { OVERVIEW_PROJECT, ProjectOverview } from './components/ProjectOverview'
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
import { setBuild } from './ai/askJson'
import { reviewCoverage } from './ai/wording'
import { MIN_INTERVIEW_MINUTES, chooseCut, improvementsPreview, pairReplacements, type PlanFit } from './intake/improvements'
import { withoutPlanReady } from './intake/modeAsk'
import { buildSteps, type BuildStage } from './intake/buildSteps'
import { missingWelcomeAll } from './quality/welcome'
import { statesAsWritten } from './intake/asWritten'
import { openingText } from './intake/opening'
import { improveContent } from './ai/improve'
import { objectivesFromLines } from './ai/objectives'
import { useWordingCheck } from './ai/useWordingCheck'
import { useAiReviewMode } from './ai/reviewMode'
import { ProofreadContext, useProofreading } from './proofread'
import { recordFeedback } from './ai/feedback'
import { applyMethodSettings, type ResearchTypeId } from './researchTypes'
import { planShorten } from './shorten'
import { canPopulate, populateFromType, withStimuli } from './ai/populate'
import { researchTypeInfo } from './researchTypes'
import { changeHeadline, describeChange } from './ai/changeSummary'
import { METHODS, estimateMinutes } from './methods'
import { fixWithAI, lowerProbesWithAI } from './ai/fix'
import { ReviewProposalContext, type ReviewProposal } from './reviewProposal'
import { groupByComponent } from './components/FeedbackList'
import { useCoverageReview } from './ai/useCoverageReview'
import { useMessageReview } from './ai/useMessageReview'
import type { Finding } from './quality/types'
import { BuilderLoading, LOADING_MS } from './components/BuilderLoading'
import { ASK_AI_WIDTH, FLOATING_CARD, MAX_ASK_AI, MIN_ASK_AI, RIGHT_PANEL_WIDTH, SlidePanel } from './components/SlidePanel'
import { ResizeEdge } from './components/ResizeEdge'
import { useFieldAboveKeyboard } from './fieldAboveKeyboard'
import { useStoredWidth } from './storedWidth'
import { ChatPanel, isOpenReview, type ChatLayout } from './components/ChatPanel'
import { Canvas } from './components/Canvas'
import { PhoneAskAi } from './components/PhoneAskAi'
import { LaunchPanel } from './components/LaunchPanel'
import { ActivitySummary } from './components/ActivitySummary'
import { NO_TRANSLATION, PhoneSettings } from './components/PhoneSettings'
import { ActivityPanel, type StudyTab } from './components/ActivityPanel'
import { EditQuestionPanel, type SettingsSection } from './components/EditQuestionPanel'
import { ConfirmDeleteProvider } from './components/ConfirmDelete'
import { GoodbyeSettingsPanel } from './components/GoodbyeSettingsPanel'
import { PreviewDialog } from './components/PreviewDialog'
import { openRespondentPreview, copyRespondentLink } from './respondentPreview'
import { PublishDialog } from './components/PublishDialog'
import { draftVersion, publishBlocked } from './studyStatus'
import { blankQuestion, newId } from './data/seed'
import { outOfSync, translateActivity, type TranslateScope } from './ai/translate'
import { translateErrorMessage } from './translate/engine'
import { TranslationSyncContext, scopeId, type TranslationSync } from './translationSync'
import { LANGUAGES, availableLanguages } from './options'
import { routeAction, translatedView } from './translation'
import { checkVideos, deadVideosVersion, subscribeDeadVideos } from './youtube'
import { CARD_GAP, CARD_GUTTER, EDGE_GUTTER, MAX_SIDE_PANEL, MIN_OUTLINE, MIN_RIGHT_PANEL, MIN_STUDY_CONTENT, SIDE_PANEL, STUDY_PADDING, isTablet, panelWidths, useWindowWidth, widestChat } from './narrowPanels'

/** Downloads the activity as a JSON file named after it. */
/**
 * An intake reply as the New study chat showed it, for the conversation kept with the study (Tamy, 2026-12-04: the AI assistant showed less than the intake did): the reply with Improve
 * it's note, the question it asked when the reply doesn't already say it, and what the chat said next by itself.
 */
function keptReplyText(m: IntakeMessage): string {
  const intro = m.proposal?.intro ?? m.text
  const reply = intro ? composeReply(intro, m.improvedNote) : ''
  const asked = (m.proposal?.clarifications ?? []).map((c) => c.question.trim()).filter((q) => q && !intro.includes(q))
  // The review of their questions is kept as the chat showed it (Tamy, 2026-12-08: "keep the chat history with same content as intake chat"), and the line about the plan being ready that
  // Build study adds after it is not, since the chat never showed it there.
  const review = m.preview ? improvementsPreview(m.preview, m.previewTotal, m.previewFit, true) : ''
  const after = m.followUp && review ? withoutPlanReady(m.followUp) : m.followUp
  return [reply, ...asked, review, after].filter(Boolean).join('\n\n') || m.text
}

/**
 * A review step as `reviseReviewStep` reads it (Tamy, 2026-12-04): its label, its recommendation, the text it is about and the wording it proposed. Null when the step is gone.
 */
function reviewStepFor(message: ChatMessage | undefined, stepId: string, activity: Activity): ReviewStep | null {
  if (!message) return null
  const blocks = message.blocks ?? []
  if (stepId.startsWith('brief:')) {
    const item = blocks.flatMap((b) => (b.type === 'brief' ? b.items : [])).find((b) => `brief:${b.field}` === stepId)
    return item ? { label: BRIEF_STEP_LABELS[item.field], recommendation: item.note, current: item.field === 'goal' ? activity.goal : item.field === 'audience' ? activity.audienceDescription : activity.backgroundContext, proposed: item.suggestion } : null
  }
  if (stepId.startsWith('study:')) {
    const item = blocks.flatMap((b) => (b.type === 'study' ? b.items : [])).find((s) => `study:${s.rule}` === stepId)
    return item ? { label: 'The study as a whole', recommendation: item.note } : null
  }
  if (stepId.startsWith('rec:')) {
    const item = blocks.flatMap((b) => (b.type === 'recommendations' ? b.items : [])).find((r) => `rec:${r.id}` === stepId)
    return item ? { label: 'Question to add', recommendation: `Add this question. ${item.note ?? ''}`.trim(), proposed: item.text } : null
  }
  const number = Number(stepId.replace('issue:', ''))
  const issues = blocks.flatMap((b) => (b.type === 'issues' ? b.items.filter((i) => i.tone === 'quality' && i.number === number) : []))
  if (!issues.length) return null
  const only = issues.filter((i) => !i.context)
  return {
    label: `Question ${number}`,
    recommendation: [...new Set(issues.map((i) => i.note.trim()))].join(' '),
    current: activity.questions[number - 1]?.text ?? issues[0].text,
    proposed: only.length === 1 ? (only[0].split ? `${only[0].split.first} / ${only[0].split.second}` : only[0].convert?.text ?? only[0].suggestion) : only.length ? undefined : issues[0].context,
    remove: only.some((i) => i.remove),
  }
}

function exportActivity(activity: Activity) {
  const blob = new Blob([JSON.stringify(activity, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${(activity.name || 'activity').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'activity'}.json`
  link.click()
  URL.revokeObjectURL(url)
}

/** Where this viewer's Ask AI panel width is kept. */
const ASK_AI_WIDTH_KEY = 'activity-builder:ask-ai-width'

export default function App() {
  useWidePopups()
  const { activity, activities, activityById, chatSources, switchTo, addActivity, storeActivity, renameActivity, completeActivity, draftActivity, publishActivity, duplicateActivity, deleteActivity, lastBeforeChange, dispatch: dispatchEdit, saveFailed, saveNow } = useActivity()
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
  /** The project the researcher is in: the Overview shows it, its breadcrumb switches it, and a new study is created in it (Tamy, 2026-12-01). Kept in a ref too for the
   * callbacks made once (the New study chat's). */
  const [project, setProject] = useState(OVERVIEW_PROJECT)
  const projectRef = useRef(project)
  projectRef.current = project
  const seenQuestions = useRef<Record<string, Set<string>>>({})
  const improveRef = useRef<(id: string) => Promise<void>>(async () => undefined)
  /** The changes the New study chat's review showed, with its questions' wording, for Build study with Improve my questions on (`carryReviewed`). */
  const reviewedRef = useRef<{ changes: SuggestedChange[]; texts: Map<string, string> } | null>(null)
  // Before "Improve it, or build it as written?": what improve-content would change in the researcher's own questions, as suggestions only (nothing is applied; Tamy, 2026-11-13).
  // The New study chat is not told the project's name or its other studies (Tamy, 2026-11-17): the prototype has one project holding unrelated studies, so neither may shape how a
  // study's questions are suggested or reviewed.
  const intake = useIntake(undefined, async (proposal, method, said) => {
    const created = buildActivity(proposal, method, projectRef.current, undefined, 'review')
    const theirs = created.questions.filter((q) => q.text.trim() && !q.inferred?.includes('text')).map((q) => `q:${q.id}` as const)
    if (!theirs.length || aiFailingNow()) return null
    // How the questions fit what the researcher told the chat is checked too (Tamy, 2026-11-17): the coverage check names topics no question covers (with a question to add) and questions
    // that serve none of them. It runs beside the wording review; when it fails, the review shows without it.
    const asked = created.questions
    const [out, coverage] = await Promise.all([
      // One "busy" or rate-limited answer would drop the whole review (live test, 2026-11-28: a 503 "busy" left the old mode question), so it is asked once more after a short wait.
      improveContent(created, { record: [], silent: [], suggest: theirs }).catch(async (err) => {
        if (!(err instanceof Error && ['busy', 'rate_limited'].includes(err.message))) throw err
        await new Promise((r) => setTimeout(r, 2500))
        return improveContent(created, { record: [], silent: [], suggest: theirs })
      }),
      objectivesOf(created).length ? reviewCoverage(created).catch(() => null) : Promise.resolve(null),
    ])
    const topics = objectivesOf(created)
    // A question outside the topics comes with a reason; a standard demographic question is unlinked with no reason and is never flagged (as the prompt says).
    const flagged = (coverage?.assignments ?? []).filter((a) => a.objectiveId === null && !!a.note?.trim())
    // Every one of the researcher's questions misses the plan (Tamy, 2026-11-17): each gets a replacement written from the plan, shown with the reason as its heading and the new wording,
    // instead of a list of removals and a list of additions. Any other case is unchanged.
    const theirsCount = asked.filter((q) => theirs.includes(`q:${q.id}`)).length
    const complete = theirsCount >= 1 && flagged.filter((a) => theirs.includes(`q:${a.questionId}`)).length === theirsCount
    const outside = flagged
    const missing = coverage && !complete ? coverage.gaps.map((g) => ({ topic: topics.find((o) => o.id === g.objectiveId)?.text ?? '', question: g.question })).filter((m) => m.topic) : []
    // Every question outside the topics is recommended for removal. When what is left (with the questions added for uncovered topics) would run under MIN_INTERVIEW_MINUTES, the
    // question writer suggests more from the study plan, told the questions it already has, and they are added one at a time until it does (Tamy, 2026-11-17).
    const topicId = (text: string) => topics.find((o) => o.text === text)?.id
    const adding = missing.filter((m) => m.question).map((m) => ({ ...blankQuestion('open-end'), text: m.question!, followUps: 2, objectiveId: topicId(m.topic) }))
    const removed = new Set(outside.map((a) => a.questionId))
    const kept = [...created.questions.filter((q) => !removed.has(q.id)), ...adding]
    const minutes = (qs: typeof kept) => estimateMinutes({ ...created, questions: qs })
    const words = (t: string) => new Set(t.toLowerCase().match(/[a-z]{4,}/g) ?? [])
    const similar = (x0: string, y0: string) => {
      const [x, y] = [words(x0), words(y0)]
      const shared = [...x].filter((w) => y.has(w)).length
      return shared / Math.max(1, Math.min(x.size, y.size)) >= 0.6
    }
    // The question writer is asked once, for the replacements and the questions to reach the length together.
    let pool: Awaited<ReturnType<typeof populateFromType>> | null = null
    const written = async () => (pool ??= await populateFromType({ ...created, questions: kept }, { minutes: MIN_INTERVIEW_MINUTES, avoid: kept.map((q) => q.text) }).catch(() => []))
    const replacements = new Map<string, string>()
    if (coverage && complete) {
      const offered = [...(await written())]
      for (const a of outside) {
        const i = offered.findIndex((q) => ![...kept.map((k) => k.text), ...replacements.values()].some((t) => similar(t, q.text)))
        if (i < 0) break
        const [q] = offered.splice(i, 1)
        replacements.set(a.questionId, q.text)
        kept.push({ ...blankQuestion('open-end'), text: q.text, followUps: 2, objectiveId: q.objectiveId })
      }
      pool = offered
    }
    // A length the researcher stated (in a message or their file) is the interview's length (Tamy, 2026-11-28): no questions are added past it, and when their questions run well over it
    // (a quarter over is tolerated, as `lengthPushback`), the review lists the ones to remove so it fits.
    const stated = statedMinutes(said ?? '')
    const floor = stated ? Math.min(stated, MIN_INTERVIEW_MINUTES) : MIN_INTERVIEW_MINUTES
    const extra: NonNullable<PlanFit['extra']> = []
    if (coverage && minutes(kept) < floor) {
      const known = kept.map((q) => q.text)
      const more = await written()
      // Each extra question serves a topic; the thinnest topics come first, so each question gives the study more where it has least, which is its reason beside the length (Tamy,
      // 2026-11-17: the 10 minutes alone is too weak a reason).
      // A question with no topic link yet counts under the topic the coverage check assigned it.
      const assigned = new Map((coverage.assignments ?? []).filter((a) => a.objectiveId).map((a) => [a.questionId, a.objectiveId as string]))
      const count = (id?: string) => kept.filter((q) => id && (q.objectiveId ?? assigned.get(q.id)) === id).length
      const ordered = more.filter((q) => q.objectiveId).sort((x, y) => count(x.objectiveId) - count(y.objectiveId))
      for (const q of ordered) {
        if (minutes(kept) >= floor) break
        if ([...known, ...extra.map((e) => e.question)].some((t) => similar(t, q.text))) continue
        const topic = topics.find((o) => o.id === q.objectiveId)?.text
        extra.push({ question: q.text, ...(topic ? { topic, already: count(q.objectiveId) } : {}) })
        kept.push({ ...blankQuestion('open-end'), text: q.text, followUps: 2, objectiveId: q.objectiveId })
      }
    }
    let cut: PlanFit['cut']
    if (stated) {
      const assigned = new Map((coverage?.assignments ?? []).filter((a) => a.objectiveId).map((a) => [a.questionId, a.objectiveId as string]))
      // How long all their questions run, as the review's sentence says ("your 8 questions take about…"), before anything is removed.
      const estimate = minutes(created.questions)
      // Only their own questions are cut: the ones the review adds were added for a reason.
      const chosen = chooseCut(kept, (q) => theirs.includes(`q:${q.id}`), topics, (q) => q.objectiveId ?? assigned.get(q.id), minutes, stated)
      if (chosen) {
        kept.splice(0, kept.length, ...chosen.kept)
        const numberOf = (id: string) => asked.findIndex((q) => q.id === id) + 1
        const questions = chosen.removed.map((q) => ({ number: numberOf(q.id), text: q.text })).filter((q) => q.number > 0).sort((a, b) => a.number - b.number)
        if (questions.length) cut = { minutes: stated, estimate, after: minutes(kept), questions, ...(topics.length ? { covered: chosen.covered, topics: topics.length } : {}) }
      }
    }
    // A removal while questions are added reads as a replacement (Tamy, 2026-11-23): `pairReplacements`.
    const fit: PlanFit | undefined = coverage
      ? pairReplacements({
          missing,
          offTopic: asked.flatMap((q, i) => {
            const a = outside.find((x) => x.questionId === q.id)
            const by = replacements.get(q.id)
            return a ? [{ number: i + 1, text: q.text, ...(a.note ? { note: a.note } : {}), ...(by ? { replaceWith: by } : {}) }] : []
          }),
          ...(extra.length ? { extra } : {}),
          ...(cut ? { cut } : {}),
        })
      : cut
        ? { missing: [], offTopic: [], cut }
        : undefined
    // A question the review recommends removing gets no other suggestion (Tamy, 2026-11-17): its key names its id (q:<id>:…, split:<id>, combine:<id>:<id>).
    const gone = new Set([...removed, ...(cut?.questions ?? []).map((q) => asked[q.number - 1]?.id).filter(Boolean)])
    const changes = (out.suggestedChanges ?? []).filter((c) => ![...gone].some((id) => c.key.split(':').includes(id as string)))
    // Kept so Build study makes exactly these changes, not a second, different reading (Tamy, 2026-12-08).
    reviewedRef.current = { changes, texts: new Map(created.questions.map((q) => [q.id, q.text])) }
    return { changes, fit }
  })
  // Every study already in the project (the one open included): a new study's name must differ from them (Tamy, 2026-11-09).
  const projectStudyNames = activities.filter((a) => a.projectName === activity.projectName).map((a) => a.name)
  // The panel on the left shows the outline, or the AI chat, and can be hidden; the activity panel (summary, settings, AI moderator) is on the right.
  const [sideOpen, setSideOpen] = useState(true)
  const [activityOpen, setActivityOpen] = useState(true)
  // The floating or full-screen chat is open over the page ('chat'); the sidebar chat is in the left panel instead (`leftView`).
  const [rightPanel, setRightPanel] = useState<'activity' | 'chat'>('activity')
  // What the left panel shows, picked on the rail at the left edge (Tamy, 2026-11-25): the Outline, or the AI chat (its sidebar layout). The right column keeps the study's tabs.
  const [leftView, setLeftView] = useState<'outline' | 'chat'>('outline')
  // A click on a question's red tag asks the left bar to open that question's note in Optimize.
  const [noteRequest, setNoteRequest] = useState<{ target: string; n: number }>()
  /** The right panel's tab. */
  const [studyTab, setStudyTab] = useState<StudyTab>('summary')
  // Safe by default: the AI asks about what a request leaves out, unless the researcher lets it infer.
  const [missing, setMissing] = useState<MissingInputs>('manual')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // How the chat is shown: floating over the page, as the right column's content (sidebar), or full screen.
  const [chatLayout, setChatLayout] = useState<ChatLayout>('sidebar')
  const resetTimer = useRef<number>(undefined)
  const openChat = () => {
    window.clearTimeout(resetTimer.current)
    // The sidebar chat opens in the left panel, beside the Outline's place; a question's settings on the right stay open.
    if (chatLayout === 'sidebar') {
      setLeftView('chat')
      showLeft()
      return
    }
    setRightPanel('chat')
  }
  /** Moves the chat between floating, sidebar and full screen; the column gives the chat's place back, or takes it, as needed. */
  const changeChatLayout = (next: ChatLayout) => {
    if (next === chatLayout) return
    window.clearTimeout(resetTimer.current)
    const showing = chatLayout === 'sidebar' ? leftView === 'chat' : rightPanel === 'chat'
    if (showing) {
      if (next === 'sidebar') {
        // Into the left panel.
        setRightPanel('activity')
        setLeftView('chat')
        showLeft()
      } else if (chatLayout === 'sidebar') {
        // Out of the left panel, which shows the Outline again.
        setLeftView('outline')
        setRightPanel('chat')
      }
    }
    setChatLayout(next)
  }
  const [draft, setDraft] = useState('')
  /**
   * Ask AI opens a comment box beside the item (`commentFor`); sending it sends the comment to the chat about that item (`attachQuote`). Quotes are left only for a comment sent while
   * the AI is answering: they go in front of the next message and are cleared when it is sent. On a phone Ask AI opens no comment box (Tamy, 2026-12-29): it selects the item in the chat
   * box at the bottom, as a quote with no comment, one at a time. One whose question was deleted is left out.
   */
  const [allQuotes, setQuotes] = useState<{ id: string; comment: string }[]>([])
  const [commentFor, setCommentFor] = useState<{ id: string; rect: DOMRect } | null>(null)
  const quotes = allQuotes.filter((q) => askAiPrefix(activity, [q.id]))
  const askAiIds = [...(commentFor ? [commentFor.id] : []), ...quotes.filter((q) => !q.comment).map((q) => q.id)]
  const clearQuotes = () => {
    setQuotes([])
    setCommentFor(null)
  }
  /** The button last pressed: where the comment box opens. */
  const lastPressed = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const note = (e: PointerEvent) => (lastPressed.current = (e.target as HTMLElement).closest('button'))
    document.addEventListener('pointerdown', note, true)
    return () => document.removeEventListener('pointerdown', note, true)
  }, [])
  const scroller = useRef<HTMLDivElement>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  /** The study waiting for the researcher to confirm Publish (Tamy, 2026-12-14), from the top bar or the Overview. */
  const [publishing, setPublishing] = useState<string | null>(null)
  /**
   * The notification Publish shows (Tamy, 2026-12-18): success once a study is published, or an error saying why it couldn't be, since Publish is never disabled. `n` remounts the
   * toast so a second click restarts it.
   */
  const [publishNote, setPublishNote] = useState<{ n: number; variant: 'success' | 'destructive'; title: string; description?: string; reasons?: string[] } | null>(null)
  /** Publish, from the top bar or the Overview's More menu: asks to confirm when the study can be published, else says why it can't. */
  const requestPublish = async (id: string) => {
    const target = activityById(id)
    if (!target) return
    // A YouTube video can be removed or made private at any time, so Publish checks them again first (Tamy, 2026-12-18).
    await checkVideos(youtubeIds(target))
    const blocked = publishBlocked(target)
    if (blocked) setPublishNote((p) => ({ n: (p?.n ?? 0) + 1, variant: 'destructive', ...blocked }))
    else setPublishing(id)
  }
  // Preview opens the study in the Respondent Experience, in a new tab (Tamy, 2026-12-14: "when I click preview, I want to see the respondent experience in a new tab").
  const showPreview = () => openRespondentPreview(view)
  // The "New activity" start screen shows instead of the activity until another activity is picked. The app opens on it (Tamy, 2026-11-12: "have the app's first screen be new study").
  const [creating, setCreating] = useState(true)
  // The project's Overview page comes first (Tamy, 2026-11-26): New AI Interview leads to the New study screen, Edit opens an interview, the top bar's "Back to project" returns here.
  const [overview, setOverview] = useState(true)
  /** A study is opening from its project's page: placeholders show in place of the builder's panels (Tamy, 2026-12-29). */
  const [loadingStudy, setLoadingStudy] = useState(false)
  useEffect(() => {
    if (!loadingStudy) return
    const timer = setTimeout(() => setLoadingStudy(false), LOADING_MS)
    return () => clearTimeout(timer)
  }, [loadingStudy])
  /** Opens an activity in the builder, or the New study screen for `NEW_ACTIVITY`. */
  const openActivity = (id: string) => {
    // The chat of a study still in it is kept, so its Draft row opens it again; one left while it builds is not (the build replaces the row).
    const leaving = draftStudyId.current
    if (leaving && building) removeDraftChat(leaving)
    else if (leaving && intake.messages.some((m) => m.role === 'user')) saveDraftChat(leaving, intake.snapshot())
    if (building) leaveBuild()
    const resumed = id === NEW_ACTIVITY ? undefined : draftChat(id)
    setOverview(false)
    setLoadingStudy(overview && id !== NEW_ACTIVITY && !resumed)
    setSelectedId(null)
    setDrawerOpen(false)
    setLeftDrawer(false)
    clearQuotes()
    setCreating(id === NEW_ACTIVITY || !!resumed)
    setStage('design')
    setTranslate(NO_TRANSLATION)
    setReviewingSuggestions(false)
    // An existing study opens in its own project.
    const opened = activities.find((a) => a.id === id)
    if (opened) setProject(opened.projectName)
    // Starting a new activity starts a fresh conversation; leaving it drops the unfinished one.
    intake.reset()
    draftStudyId.current = null
    if (resumed) {
      intake.restore(resumed)
      draftStudyId.current = id
    } else if (id !== NEW_ACTIVITY) switchTo(id)
  }
  // Design is where the activity is built; Launch is a placeholder table of distributions (email invitations and screeners).
  const [stage, setStage] = useState<Stage>('design')
  /** Autotranslate in a phone's settings: shown but not wired to translation yet, so it isn't saved with the study; kept here as the menu's content goes when it closes. */
  const [translate, setTranslate] = useState(NO_TRANSLATION)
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
  // Videos that no longer play re-render the study, so its status and Publish's reasons follow.
  useSyncExternalStore(subscribeDeadVideos, deadVideosVersion)
  // Opening a study checks its YouTube videos, and tells the researcher which questions' videos no longer play (Tamy, 2026-12-18: notify, and block Publish until fixed).
  useEffect(() => {
    const ids = youtubeIds(activity)
    if (!ids.length) return
    let live = true
    void checkVideos(ids).then((gone) => {
      if (!live || !gone.length) return
      const numbers = activity.questions.flatMap((q, i) => (q.stimulus?.youtube && gone.includes(q.stimulus.youtube.id) ? [i + 1] : []))
      setPublishNote((p) => ({
        n: (p?.n ?? 0) + 1,
        variant: 'destructive',
        title: numbers.length === 1 ? `The video in question ${numbers[0]} of “${activity.name}” no longer plays` : `Videos in questions ${numbers.join(', ')} of “${activity.name}” no longer play`,
        description: 'They were removed or made private on YouTube. Replace or remove them to publish the study; respondents skip those questions until then.',
      }))
    })
    return () => {
      live = false
    }
    // Checked once per study opened, not on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activity.id])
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
  // The chat hears of another language only when a translation of the study exists (or is on screen), not from the Autotranslate setting every study gets by default (Lev, 2026-11-17: the
  // chat spoke of a Spanish version that was never made, and could not say why it was there or how to remove it).
  const otherNames = availableLanguages(activity.options).filter((l) => l !== activity.options.language && (!!activity.translations?.[l] || l === viewLanguage)).map(languageName)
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
  /** The chat's close (X) button: returns to what the column showed before: the tabs, or a closed column that slides shut with the chat still in it. */
  const closeChat = () => {
    // The sidebar chat gives the left panel back to the Outline; a floating or full-screen chat closes.
    if (chatLayout === 'sidebar') return layout.fullWidth ? setLeftDrawer(false) : floating ? setChatCard(false) : setLeftView('outline')
    setRightPanel('activity')
  }
  /** The top bar's right toggle: hides the right column, or shows it again with whatever it was showing (the chat stays the chat; only its own close button leaves it). */
  const toggleRight = () => {
    if (!rightOpen) return showStudyTabs()
    // In a small window the question stays selected: its settings are opened from here.
    if (hasSettings && !layout.fullWidth) setSelectedId(null)
    // In a narrow window only the drawer closes: the column comes back by itself once there is room, unless it was hidden there.
    if (layout.drawer || floating) setDrawerOpen(false)
    else setActivityOpen(false)
  }

  // The sidebar chat is in the left panel, so a question's settings on the right no longer take its place (they used to swap, with "Back to chat").

  // The side panels' widths, as this viewer dragged them (the chat's since 2026-12-04, the Outline's and the right column's since 2026-12-30; Tamy).
  // 419 was the chat's default until 2026-12-29: a viewer who has it saved didn't choose it, so they get the new one.
  const [askAiWidth, setAskAiWidth] = useStoredWidth(ASK_AI_WIDTH_KEY, { initial: MIN_ASK_AI, min: MIN_ASK_AI, max: MAX_ASK_AI, ignore: 419 })
  const [outlineDragged, setOutlineWidth] = useStoredWidth('activity-builder:outline-width', { initial: SIDE_PANEL, min: MIN_OUTLINE, max: MAX_SIDE_PANEL })
  const [rightDragged, setRightWidth] = useStoredWidth('activity-builder:right-panel-width', { initial: SIDE_PANEL, min: MIN_RIGHT_PANEL, max: MAX_SIDE_PANEL })
  const [resizing, setResizing] = useState(false)

  // Narrow windows (Tamy, 2026-12-29: "only on narrow"): without room for every column, the right one opens as a drawer over the study (narrowPanels.ts).
  /** The sidebar chat is showing in the left panel. */
  const chatInColumn = leftView === 'chat' && chatLayout === 'sidebar'
  const windowWidth = useWindowWidth()
  /** Tablet widths, close to a phone (Tamy, 2026-12-30): no rail, Outline or study panel. The study's texts are above the Welcome card and its settings in the menu; the chat, opened from the Ask AI box, and a question's settings are floating cards beside the study. */
  const floating = isTablet(windowWidth)
  /** The study's tabs are open in the drawer (or on phones and tablets, a review step's card). Apart from `activityOpen`, so the column is as the researcher left it when the window is wide again. */
  const [drawerOpen, setDrawerOpen] = useState(false)
  /** The study text the open review step is about, if it is one: on a phone only its card shows. */
  const [reviewField, setReviewField] = useState<BriefStepField | null>(null)
  /** Tablet widths: the chat's card is open. Apart from `sideOpen`, so a wide window has its left panel as it was left. */
  const [chatCard, setChatCard] = useState(false)
  /** Tablets: a review step about the background context, the one text that isn't above the Welcome card there, shows it on the right while the chat that asks about it is open. */
  const contextStep = floating && chatCard && drawerOpen && reviewField === 'background'
  /** The chat is as wide as it was dragged, or less where the study would keep too little room. */
  const maxChat = widestChat(windowWidth, MAX_ASK_AI)
  const chatWidth = Math.min(askAiWidth, maxChat)
  const widths = panelWidths(windowWidth, { left: !(floating ? chatCard && chatInColumn : sideOpen) ? null : chatInColumn ? { chat: chatWidth } : 'outline', outline: outlineDragged, right: rightDragged, rightShown: (floating ? contextStep : activityOpen) || hasSettings })
  const layout = widths.layout
  /** Small windows (Tamy, 2026-12-29): the left panel is a drawer too. Apart from `sideOpen` for the same reason. Only one drawer is open at a time. */
  const [leftDrawer, setLeftDrawer] = useState(false)
  useEffect(() => {
    if (!layout.drawer && !floating) setDrawerOpen(false)
    if (!layout.fullWidth) setLeftDrawer(false)
  }, [layout.drawer, layout.fullWidth, floating])
  // A window made narrower keeps the chat it was showing, a review being answered included.
  useEffect(() => {
    setChatCard(floating && sideOpen && chatInColumn)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floating])
  // In a small window selecting a card doesn't open its settings (they would cover the text being edited): the card's Settings button does.
  // On a phone the drawer is a question's or the goodbye message's settings, or a review step's card: the study's own settings are in the menu.
  const rightOpen = layout.fullWidth ? drawerOpen && (hasSettings || !!reviewField) : hasSettings || (floating ? contextStep : layout.drawer ? drawerOpen : activityOpen)
  const showStudyTabs = () => {
    if (!layout.drawer && !floating) return setActivityOpen(true)
    setDrawerOpen(true)
    setLeftDrawer(false)
  }
  const showLeft = () => {
    if (!layout.fullWidth) {
      if (floating) setChatCard(true)
      else setSideOpen(true)
      setLeftKept(hasSettings)
      return
    }
    // Over what is showing, a question's settings or the study's details included, which are there again when it closes.
    setLeftDrawer(true)
  }
  /** Small windows: a card's own Settings button, as selecting it doesn't open them (Tamy, 2026-12-29). */
  const openSettings = (id: string) => {
    select(id)
    toggleAskAi(id, true)
    setLeftDrawer(false)
    setDrawerOpen(true)
  }
  /** The question whose follow-ups badge or Add stimulus was clicked: its settings open at that section, once. */
  const [sectionOf, setSectionOf] = useState<{ id: string; section: SettingsSection } | null>(null)
  /** That question, for the focus to go back to its badge or menu when the settings close. A phone's drawer does it by itself. */
  const openedFrom = useRef<{ id: string; section: SettingsSection } | null>(null)
  const openSection = (id: string, section: SettingsSection) => {
    setSectionOf({ id, section })
    openedFrom.current = { id, section }
    // Selecting it opens the settings, except on a phone.
    if (layout.fullWidth) openSettings(id)
    else selectCard(id)
  }
  const closeSettings = () => {
    if (layout.fullWidth) return setDrawerOpen(false)
    setSelectedId(null)
    if (selectedId && openedFrom.current?.id === selectedId) {
      const badge = `[id="question-${selectedId}"] ${openedFrom.current.section === 'stimulus' ? '[aria-label^="More for question"]' : '[data-follow-ups]'}`
      requestAnimationFrame(() => document.querySelector<HTMLElement>(badge)?.focus({ preventScroll: true }))
    }
    openedFrom.current = null
  }
  /** The researcher opened the left panel again while a question's settings had put it aside. */
  const [leftKept, setLeftKept] = useState(false)
  useEffect(() => {
    if (!hasSettings) setLeftKept(false)
  }, [hasSettings])
  const drawerRef = useRef<HTMLDivElement>(null)
  const leftDrawerRef = useRef<HTMLDivElement>(null)
  const beforeDrawer = useRef<HTMLElement | null>(null)
  const drawerShown = layout.fullWidth && leftDrawer && chatInColumn ? 'left' : layout.drawer && rightOpen ? 'right' : null
  // Focus goes into the drawer when what had it is put aside or is the top bar's toggle, never away from a text being edited on the canvas; closing gives it back.
  useLayoutEffect(() => {
    const active = document.activeElement as HTMLElement | null
    const inDrawer = !!drawerRef.current?.contains(active) || !!leftDrawerRef.current?.contains(active)
    if (drawerShown) {
      const drawer = drawerShown === 'left' ? leftDrawerRef.current : drawerRef.current
      if (!drawer || drawer.contains(active)) return
      if (!inDrawer) beforeDrawer.current = active
      if (active?.closest('header, [inert], nav[aria-label="Left panel"]')) drawer.focus({ preventScroll: true })
    } else if (beforeDrawer.current) {
      // A wider window turns the drawer into a column, still open: focus stays where it is in it, and what had it before is kept for when it is a drawer again.
      if (inDrawer && !active?.closest('[inert]')) return
      if (!active || active === document.body || inDrawer) beforeDrawer.current.focus({ preventScroll: true })
      beforeDrawer.current = null
    }
  }, [drawerShown])
  // Escape closes the drawer, except while typing (there it ends the edit) or when a menu or dialog used it.
  useEffect(() => {
    if (!drawerShown) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable="true"], [role="dialog"], [role="menu"], [role="listbox"]')) return
      if (drawerShown === 'left') setLeftDrawer(false)
      else if (hasSettings && !layout.fullWidth) setSelectedId(null)
      else setDrawerOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [drawerShown, hasSettings, layout.fullWidth])

  const select = useCallback((id: string | null) => setSelectedId(id), [])
  /** Scrolls the canvas to a part of the study; `select` also opens its settings (which take the sidebar chat's place, so the chat stepper only scrolls). */
  const scrollTo = (id: string, select = true, center = false) => {
    if (select) {
      setSelectedId(id)
      // Picked in the chat on a phone: what is over the canvas closes, so the question shows.
      setLeftDrawer(false)
      if (layout.fullWidth) setDrawerOpen(false)
    }
    const container = scroller.current
    const target = document.getElementById(id === 'consent' || id === 'welcome' || id === 'goodbye' ? id : `question-${id}`)
    if (container && target) {
      const offset = target.getBoundingClientRect().top - container.getBoundingClientRect().top
      // Centered in the canvas (a review step's question), or near the top.
      const lead = center ? (container.clientHeight - target.getBoundingClientRect().height) / 2 : 80
      container.scrollTo({ top: container.scrollTop + offset - Math.max(16, lead), behavior: 'smooth' })
    }
  }
  /** The new wording the open review step proposes, shown on the card that holds the text (reviewProposal.ts; Tamy, 2026-12-01). */
  const [reviewProposal, setReviewProposal] = useState<ReviewProposal>(null)
  /** A review step opened a question's settings: the next step or the end of the review closes them. */
  const reviewOpenedSettings = useRef(false)
  const closeReviewSettings = () => {
    if (reviewOpenedSettings.current) setSelectedId(null)
    reviewOpenedSettings.current = false
  }
  /** Review study was clicked while suggested improvements wait for an answer: they show in the chat box, one at a time (Tamy, 2026-12-01). */
  const [reviewingSuggestions, setReviewingSuggestions] = useState(false)
  const endSuggestionReview = () => {
    setReviewingSuggestions(false)
    setReviewFocus(null)
    setReviewProposal(null)
  }
  /** How the suggestions answered one at a time went (applied, could not be applied), said in one line once the last is answered. */
  const suggestionTally = useRef({ applied: 0, dismissed: 0, stale: 0 })
  /** A review is waiting for answers in the chat (the AI review, or the suggested improvements in review mode): the canvas can't select questions until it is done or skipped. */
  const reviewOpen = chat.messages.some(isOpenReview) || reviewingSuggestions
  // While a review is open the left panel shows the sidebar chat, where it is answered (the Outline's rows can't be selected then; Tamy, 2026-11-16). It goes back to what it showed when
  // the review ends.
  const leftBeforeReview = useRef<'outline' | 'chat' | null>(null)
  useEffect(() => {
    // A review starts, and leaves the chat, with no message box on a phone.
    setPhoneWriting(false)
    if (chatLayout !== 'sidebar') return
    if (reviewOpen && leftBeforeReview.current === null) {
      leftBeforeReview.current = leftView
      setLeftView('chat')
      showLeft()
    } else if (!reviewOpen && leftBeforeReview.current !== null) {
      // Where there is no Outline to go back to (tablets and phones) the chat stays, with what the review ended on.
      if (!layout.fullWidth && !floating) setLeftView(leftBeforeReview.current)
      // What its last step showed closes with it.
      if (layout.fullWidth || floating) setDrawerOpen(false)
      leftBeforeReview.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewOpen])
  /** A question's settings are in the drawer: the left panel steps aside, so the question stays in view beside them. Never during a review, which is answered in that panel's chat. */
  const leftAside = layout.drawer && !layout.fullWidth && hasSettings && !reviewOpen && !leftKept
  // On phones and tablets the left panel only holds the chat: the Outline isn't shown there (Tamy, 2026-12-29 and 2026-12-30).
  const leftShown = layout.fullWidth ? leftDrawer && chatInColumn : (floating ? chatCard && chatInColumn : sideOpen) && !leftAside
  const toggleLeft = () => (leftShown ? setSideOpen(false) : showLeft())
  const gap = floating ? CARD_GAP : 0
  /** The left panel's edge: the chat and the Outline each keep their own width. On tablet widths it is as tall as the floating card. */
  const leftEdge = leftShown && !layout.fullWidth && (
    <ResizeEdge
      key={chatInColumn ? 'chat' : 'outline'}
      side="left"
      className={`relative -mr-5 -ml-1 ${floating ? 'my-6' : ''}`}
      onCollapse={() => (floating ? closeChatPanel() : setSideOpen(false))}
      reopen={floating ? 'Open the conversation' : 'Show outline'}
      onDragging={setResizing}
      {...(chatInColumn
        ? { label: 'Resize the AI assistant', width: chatWidth, min: MIN_ASK_AI, max: maxChat, onResize: setAskAiWidth }
        : { label: 'Resize the outline', width: widths.outline, min: MIN_OUTLINE, max: widths.maxOutline, onResize: setOutlineWidth })}
    />
  )
  /** What the study's scroller leaves free for the panels' edges: beside the right column, or the drawer the study keeps clear of. */
  const gutterLeft = leftEdge ? EDGE_GUTTER.left : 0
  const gutterRight = rightOpen && !layout.fullWidth && (!layout.drawer || leftAside) ? EDGE_GUTTER.right : 0
  // A question's settings, another stage or another study leave the study's tabs: they start on the Summary again.
  const tabsLeft = hasSettings || creating || stage !== 'design' || loadingStudy
  useEffect(() => {
    if (tabsLeft) setStudyTab('summary')
  }, [tabsLeft])
  /** The right drawer fills the window: what is behind it can't be reached (the chat over it, the top bar and what is below still can). */
  const behindDrawer = layout.fullWidth && rightOpen && !leftShown
  /** Phones: a review is answered in a chat that covers the lower half of the screen, with what its step is about above it (Tamy, 2026-12-29). */
  const phoneReview = leftShown && layout.fullWidth && reviewOpen
  /** Phones, and tablets since 2026-12-30 (Tamy): the Ask AI box at the bottom, which opens the chat: over the screen on a phone (2026-12-29), as a card beside the study on a tablet. */
  const askAiBox = layout.fullWidth || floating
  useFieldAboveKeyboard(askAiBox)
  const askAiBoxShown = askAiBox && !creating && stage === 'design' && !leftShown
  /** Phones: the open assistant has the whole screen, without the top bar (Tamy, 2026-12-29). */
  const phoneChatOpen = layout.fullWidth && !creating && stage === 'design' && leftShown
  const phoneAskAi = useRef<HTMLDivElement>(null)
  /** Phones: the chat's message box shows only while the researcher writes (Tamy, 2026-12-29): opened by a tap, gone once the message is sent. */
  const [phoneWriting, setPhoneWriting] = useState(false)
  /** The file attached to the next chat message, from the chat's box or the phone's Ask AI box. */
  const [chatFile, setChatFile] = useState<IntakeFile | null>(null)
  const writeInPhoneChat = (writing: boolean) => {
    flushSync(() => setPhoneWriting(writing))
    const panel = leftDrawerRef.current
    const box = writing && panel?.querySelector<HTMLTextAreaElement | HTMLInputElement>('[aria-label="Message the AI assistant"]:not(:disabled)')
    if (!box) return panel?.focus({ preventScroll: true })
    box.focus({ preventScroll: true })
    box.setSelectionRange(box.value.length, box.value.length)
  }
  const openFromBox = (then: 'send' | 'read') => {
    flushSync(() => {
      openChat()
      setPhoneWriting(then !== 'read')
    })
    // The history button: the conversation, with the message box at one line and no keyboard.
    if (then === 'read') return leftDrawerRef.current?.focus({ preventScroll: true })
    // Sent from the chat's own box, which has the same text, file and selected card.
    leftDrawerRef.current?.querySelector<HTMLButtonElement>('button[aria-label="Send"]')?.click()
  }
  /** Its X shows what was under it again. The keyboard's place is kept, without opening a phone's on-screen one. */
  const closeChatPanel = () => {
    flushSync(() => (floating ? setChatCard(false) : setLeftDrawer(false)))
    phoneAskAi.current?.focus({ preventScroll: true })
  }
  /** Coming back from Launch, Design is as it was left; picked in the menu while it shows, it goes back to its questions. */
  const showPhoneStage = (next: Stage) => {
    if (next === 'design' && stage === 'design') {
      setLeftDrawer(false)
      setDrawerOpen(false)
    }
    changeStage(next)
  }
  /** The question the open review step is about: highlighted on the canvas like a selected card, with its settings left closed (Tamy, 2026-11-16). */
  const [reviewFocus, setReviewFocus] = useState<string | null>(null)
  /** Phones: the one card above the chat during a review, the one its step is about (Tamy, 2026-12-29: "show one question card at a time"). None for a step about the whole study, which keeps the list. */
  const reviewCard = phoneReview ? (reviewProposal?.id === 'new' ? 'new' : reviewFocus) : null
  // Each card is read from its top.
  useEffect(() => {
    if (reviewCard) scroller.current?.scrollTo({ top: 0, behavior: 'instant' })
  }, [reviewCard])

  // Launch opens whatever the study's findings (Tamy, 2026-11-20: "drop it for now"). Until then a Blocking finding kept the tab on Design and scrolled to the first blocker, which
  // looked like the tab did nothing (Zolin, 2026-11-18).
  const changeStage = (next: Stage) => setStage(next)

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
    // On phones and tablets the study's texts are above the Welcome card.
    if (askAiBox && (f.target === 'goal' || f.target === 'audience' || f.target === 'objectives')) {
      setSelectedId(null)
      setDrawerOpen(false)
      setLeftDrawer(false)
      later(q(`main button[aria-label^="${f.target === 'goal' ? 'Research goal' : f.target === 'audience' ? 'Audience profile' : 'Learning objectives'}:"]`))
      return
    }
    if (f.target === 'goal') {
      setSelectedId(null)
      showStudyTabs()
      setRightPanel('activity')
      later(q('button[aria-label^="Research goal:"]'))
      return
    }
    if (f.target === 'audience') {
      setSelectedId(null)
      showStudyTabs()
      setRightPanel('activity')
      // The audience profile is in Settings.
      setStudyTab('settings')
      later(q('button[aria-label="Audience profile"]'))
      return
    }
    if (f.target === 'objectives') {
      setSelectedId(null)
      showStudyTabs()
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
    else if (f.fix === 'context') later(q('aside[aria-label^="Edit question"] button[aria-label^="Guidance for AI moderator:"]'))
    else if (f.fix === 'kind') later(q('aside[aria-label^="Edit question"] [aria-label="Question type"]'))
  }
  /** What the researcher did about something the AI inferred. A thumbs up confirms it; a thumbs down comes with what they want instead, which goes to the AI chat as their own message so the AI answers and updates it. Either way it is no longer Inferred, and the AI learns from it. */
  const FIELD_NAMES: Record<QuestionField, string> = { label: 'label', kind: 'question type', followUps: 'number of follow-ups', aiContext: 'guidance for the AI moderator', text: 'wording' }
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
    clearQuotes()
    void chat.send(`For question ${number}, I don't want the ${FIELD_NAMES[field]} you chose (“${inferredValue(question, field)}”). I want this instead: ${wanted}`, missing, null)
  }
  const confirmResearchType = () => {
    recordFeedback({ subject: 'study type', value: activity.researchType ?? 'none', rating: 'up' })
    dispatch({ type: 'UPDATE_META', updates: { inferredResearchType: undefined } })
  }
  /** The researcher picks a research type: it is theirs now (no Inferred tag) and the devices follow it. */
  const changeResearchType = (type: ResearchTypeId) => {
    if (activity.inferredResearchType) recordFeedback({ subject: 'study type', value: activity.researchType ?? 'none', rating: 'down', wanted: type })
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
    clearQuotes()
    void chat.send(`I don't want the ${BRIEF_NAMES[field]} you wrote (“${briefText(field)}”). I want this instead: ${wanted}`, missing, null)
  }
  /** The welcome or goodbye the AI wrote on import: a thumbs up keeps it; a thumbs down goes to the chat as the researcher's request (Tamy, 2026-12-01). Either way it is no longer Inferred. */
  const MESSAGE_NAMES = { welcome: 'welcome message', goodbye: 'goodbye message' } as const
  const resolveMessage = (field: 'welcome' | 'goodbye') => {
    const left = activity.inferred?.filter((f) => f !== field)
    dispatch({ type: 'UPDATE_META', updates: { inferred: left?.length ? left : undefined } })
  }
  const confirmMessage = (field: 'welcome' | 'goodbye') => {
    recordFeedback({ subject: MESSAGE_NAMES[field], value: activity[field], rating: 'up' })
    resolveMessage(field)
  }
  const rejectMessage = (field: 'welcome' | 'goodbye', wanted: string) => {
    recordFeedback({ subject: MESSAGE_NAMES[field], value: activity[field], rating: 'down', wanted })
    resolveMessage(field)
    clearQuotes()
    void chat.send(`I don't want the ${MESSAGE_NAMES[field]} you wrote (“${activity[field]}”). I want this instead: ${wanted}`, missing, null)
  }
  /** A thumbs down on the study type the AI chose: it is no longer Inferred, and the researcher picks another from the list beside it. */
  const rejectResearchType = () => {
    recordFeedback({ subject: 'study type', value: activity.researchType ?? 'none', rating: 'down' })
    dispatch({ type: 'UPDATE_META', updates: { inferredResearchType: undefined } })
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
    clearQuotes()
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
        else if (result.kind === 'convert-question') {
          dispatch({ type: 'CHANGE_KIND', id: result.questionId, kind: result.to })
          dispatch({ type: 'UPDATE_QUESTION', id: result.questionId, updates: { text: result.text, options: result.options } })
        }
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
    }, latestActivity.current, kind === 'issues' ? 'Applying fixes…' : 'Adding recommendations…')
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
    if (f.rule === 'ERR-7') return `Add guidance for the AI moderator to question ${place}`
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
  const [notice, setNotice] = useState<{ n: number; title: string; before: Activity; /** The study just after the change, so Undo reverses only that change. */ after: Activity; /** The question to put keyboard focus on after Undo (the one deleted or duplicated). */ focusId?: string } | null>(null)
  const announceChange = (before: Activity) => {
    const title = changeHeadline(before, latestActivity.current)
    if (title) setNotice((n) => ({ n: (n?.n ?? 0) + 1, title, before, after: latestActivity.current }))
  }
  // Duplicating a question from its card is announced, with Undo: it happens so fast that nothing else shows it worked (Zolin, 2026-11-16). The message names it: "Question 3
  // duplicated". Deleting one is confirmed first and then announced with Undo too (Kirsten's walkthrough, Tamy 2026-12-02; it had no Undo since Zolin, 2026-11-17).
  const canvasDispatch = (action: ActivityAction) => {
    if (action.type !== 'DUPLICATE_QUESTION' && action.type !== 'DELETE_QUESTION') return viewDispatch(action)
    const before = latestActivity.current
    const n = before.questions.findIndex((q) => q.id === action.id) + 1
    viewDispatch(action)
    const title = n ? `Question ${n} ${action.type === 'DELETE_QUESTION' ? 'deleted' : 'duplicated'}` : null
    window.setTimeout(() => (title ? setNotice((x) => ({ n: (x?.n ?? 0) + 1, title, before, after: latestActivity.current, focusId: action.id })) : announceChange(before)), 50)
  }
  // Reloading or closing the page while a field is open: the field is committed first (leaving it is what saves it) and the study saved at once, so what was typed is not lost
  // (auto-save handoff, 2026-12-08).
  useEffect(() => {
    const leave = () => {
      const open = document.activeElement
      if (open instanceof HTMLElement && (open instanceof HTMLInputElement || open instanceof HTMLTextAreaElement || open.isContentEditable)) flushSync(() => open.blur())
      saveNow()
    }
    window.addEventListener('pagehide', leave)
    window.addEventListener('beforeunload', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      window.removeEventListener('beforeunload', leave)
    }
  }, [saveNow])
  const undoNotice = () => {
    if (!notice || notice.before.id !== latestActivity.current.id) return
    // Only this change is reversed: what the researcher edited after it stays (`undoChange`).
    dispatch({ type: 'RESTORE_ACTIVITY', activity: undoChange(notice.before, notice.after, latestActivity.current) })
    setEdited(new Set())
    const focusId = notice.focusId
    setNotice(null)
    // The toast that held Undo is gone, so keyboard focus would fall to the page: put it on the question the undo brought back (its first control), else on the canvas (auto-save handoff, 2026-12-08).
    window.setTimeout(() => {
      const card = focusId ? document.getElementById(`question-${focusId}`) : null
      // A button first: the drag handle comes earlier in the card, and Space on it would start a drag.
      const target = card?.querySelector<HTMLElement>('button') ?? card?.querySelector<HTMLElement>('[href], input, textarea, select, [tabindex]:not([tabindex="-1"])') ?? scroller.current
      target?.focus({ preventScroll: true })
      if (card && focusId) scrollTo(focusId, false)
    }, 50)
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
        clearQuotes()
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
            dispatch({ type: 'UPDATE_QUESTION', id, updates: field === 'options' ? { options: imp.original.split('\n') } : field === 'guidance' ? { aiContext: imp.original } : { text: imp.original } })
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
    if (askAiBox) return setQuotes((q) => [...q.filter((x) => x.comment), ...(pressed ? [{ id, comment: '' }] : [])])
    if (!pressed) {
      setQuotes((q) => q.filter((x) => x.comment || x.id !== id))
      return setCommentFor(null)
    }
    const anchor = lastPressed.current ?? (document.activeElement as HTMLElement | null)
    setCommentFor({ id, rect: anchor?.getBoundingClientRect() ?? new DOMRect(window.innerWidth / 2, window.innerHeight / 2, 0, 0) })
  }
  /** A card tapped on the canvas. On tablets and phones it is tagged in the Ask AI box, in place of a button on the card (Tamy, 2026-12-31); tapping elsewhere clears that tag. */
  const selectCard = (id: string | null) => {
    if (reviewOpen) return
    select(id)
    if (!askAiBox) return
    if (id) toggleAskAi(id, true)
    else setQuotes((q) => q.filter((x) => x.comment))
  }
  /** The same for the study's text cards (Tamy, same day). A question's guidance is in that question's settings, which stay open; the others take the selection from the card that had it. */
  const tapTextCard = (id: string) => {
    if (reviewOpen) return
    if (!id.startsWith('context:')) setSelectedId(null)
    toggleAskAi(id, true)
  }
  /** Ask AI in a card's menu, on tablets and phones: tags it and goes to the message box. */
  const askAiAbout = (id: string) => {
    // Selected too on a phone; on a tablet that would open its settings.
    if (layout.fullWidth) select(id)
    toggleAskAi(id, true)
    focusAskAiBox()
  }
  const focusAskAiBox = () => requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-label="Message the AI assistant"]:not(:disabled, [inert] *)')?.focus({ preventScroll: true }))
  /** The Ask AI button of a text card. On tablets and phones only the keyboard reaches it: it does what a tap does and goes to the message box. */
  const askAiAboutText = (id: string, pressed: boolean) => {
    if (!askAiBox) return toggleAskAi(id, pressed)
    tapTextCard(id)
    focusAskAiBox()
  }
  /**
   * Sending the comment box sends the comment to the chat as a message of its own, about the item its toggle belongs to (Tamy, 2026-12-04: "just like a direct message … but with the
   * context of the item"), not a quote above the chat box. While the AI is still answering, it waits as a quote and goes with the next message.
   */
  const attachQuote = (id: string, comment: string) => {
    setCommentFor(null)
    openChat()
    if (chat.status === 'idle') return void chat.send(quotedMessage(latestActivity.current, [{ id, comment }], ''), missing)
    setQuotes((q) => [...q.filter((x) => x.id !== id), { id, comment }])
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
    // An AI interview is a conversation, so a new question starts open-ended (it was a checkbox question, which opened with blank options and their errors).
    const question = blankQuestion(kind ?? METHODS[latestActivity.current.method].kinds[0])
    dispatch({ type: 'ADD_QUESTION', question, index })
    setFresh(question.id)
    setSelectedId(question.id)
    // The Ask AI box's tag follows the selected card on tablets and phones.
    if (askAiBox) toggleAskAi(question.id, true)
    setLeftDrawer(false)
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
  // An AI interview's background context the researcher didn't write is written by AI (`writeBackground`): the rules' text (goal, audience and objectives strung together) shows
  // until it answers, and stays when no model does. Written again when the brief changes it (the reducer puts the rules' text back), never once the researcher has edited it.
  const backgroundTried = useRef(new Set<string>())
  const rulesBackground = activity.method === 'ai-interview' && activity.inferred?.includes('background') && activity.backgroundContext === inferBackground(activity) ? activity.backgroundContext : ''
  useEffect(() => {
    const key = `${activity.id}|${rulesBackground}`
    if (!rulesBackground || building || backgroundTried.current.has(key)) return
    const timer = window.setTimeout(() => {
      backgroundTried.current.add(key)
      const asked = latestActivity.current
      void writeBackground(asked).then((text) => {
        const now = latestActivity.current
        // Only onto the same study, still showing the text it was asked for (an edit or a newer brief wins).
        if (!text || now.id !== asked.id || now.backgroundContext !== rulesBackground || !now.inferred?.includes('background')) return
        dispatch({ type: 'UPDATE_META', updates: { backgroundContext: text, inferred: now.inferred } })
      })
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [activity.id, rulesBackground, building, dispatch])
  /** The stage the build is at, for the building screen's steps (Tamy, 2026-11-17). */
  const [buildStage, setBuildStage] = useState<BuildStage | null>(null)
  /**
   * Each build gets a number; one the researcher left (Back to project, another study) keeps running in the background, is saved without opening, and says so with a toast (Kirsten's
   * walkthrough, Tamy 2026-12-02: it was not clear whether leaving lost the study, and a late build wiped the conversation started meanwhile).
   */
  const buildToken = useRef(0)
  const leftBuilds = useRef(new Set<number>())
  /**
   * A new study is in the Overview's table from the researcher's first message in the New study chat (Tamy, 2026-12-04), as a Draft that isn't opened. The study the chat builds takes its
   * id, so it replaces that row instead of adding another. Leaving the chat before building keeps the Draft.
   */
  const draftStudyId = useRef<string | null>(null)
  const sendIntake: typeof intake.send = (text, ...rest) => {
    if (!draftStudyId.current && !intake.messages.some((m) => m.role === 'user')) {
      const draft = blankActivity('Untitled study', 'unknown', project)
      draftStudyId.current = draft.id
      storeActivity(draft)
    }
    return intake.send(text, ...rest)
  }
  // Saved as it goes, so the chat is there after a reload too.
  useEffect(() => {
    const id = draftStudyId.current
    if (!id || building || !intake.messages.some((m) => m.role === 'user')) return
    saveDraftChat(id, intake.snapshot())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intake.messages, intake.proposal, intake.method, intake.mode, intake.link, intake.improvement, intake.modeAsk, intake.briefConfirmed, intake.typeRanking, intake.files, intake.stimuli, intake.opened, building])
  const inFront = (token: number) => !leftBuilds.current.has(token)
  const [backgroundBuild, setBackgroundBuild] = useState<{ status: 'building' } | { status: 'ready'; id: string; name: string } | { status: 'failed' } | null>(null)
  const leaveBuild = () => {
    leftBuilds.current.add(buildToken.current)
    setBuilding(false)
    setBuildStage(null)
    setBackgroundBuild({ status: 'building' })
  }
  /** The settings the researcher confirmed, kept while the study waits for their answer about the suggested improvements. */
  const confirmedRef = useRef<ConfirmedSettings | null>(null)
  /**
   * The study as it would be built, up to improve-content: a blank study is filled from its research type (a template adapted to the goal, the audience profile and the learning objectives), and the content
   * is optimized before the researcher lands in the builder (what to look at: `improveWho`).
   */
  const prepareStudy = async (confirmed: ConfirmedSettings, token: number): Promise<{ created: Activity; fromTemplate: boolean } | null> => {
    const stage = (next: BuildStage) => inFront(token) && setBuildStage(next)
    const method = intake.method
    if (!intake.proposal || !method) return null
    // The Study Plan shows no questions (Jilleun, Zolin and Amy, 2026-11-17): they are drafted here, once, when the researcher says they are ready.
    let created = buildActivity(intake.proposal, method, project, confirmed, intake.mode)
    // Questions the AI drafts are built like a study filled from its method (messages written from them, tidied, not improved again).
    const fromTemplate = canPopulate(created) || !!intake.proposal.draftedFromMethod
    const said = intake.messages.filter((m) => m.role === 'user').map((m) => m.text).join('\n')
    stage(fromTemplate ? 'questions' : intake.mode === 'review' ? 'questions' : 'check')
    if (fromTemplate) {
      const questions = await populateFromType(created, { minutes: statedMinutes(said), stimuli: intake.stimuli })
      stage('check')
      // Written to the quality check's own criteria, then one pass of the question side of the quality check and the built-in checks' fixes, as the plan's draft had (Tamy, 2026-11-12);
      // the AI review does not judge them again while nobody edits them. With no model answering, only the built-in fixes are made.
      created = tidyOnBuild(aiFailingNow() ? { ...created, questions } : await perfectStudy({ ...created, questions }, { messages: false }).catch(() => ({ ...created, questions })))
    }
    // The link to the site or prototype the study type tests goes with the screen-recording questions.
    const url = intake.link?.url ?? intake.proposal.details?.links?.[0] ?? findLink(said)
    if (url) created = { ...created, questions: withLink(created.questions, url) }
    // The images and videos attached in the chat that no question shows yet each get an open-end question of their own (Tamy, 2026-12-14; they went on Description elements, now gone).
    created = withStimuli(created, intake.stimuli)
    const who = improveWho(created, intake.proposal, said, intake.mode, fromTemplate)
    // Improve my questions on, after a review: the researcher's own content gets the changes the review showed, and only those (Tamy, 2026-12-08: the build had asked again and changed
    // other questions and their welcome); what the AI wrote itself is still written well.
    const reviewed = intake.mode === 'review' && !fromTemplate ? reviewedRef.current : null
    reviewedRef.current = null
    if (reviewed) {
      created = await improveContent(created, { record: [], silent: who.silent })
      const carried = carryReviewed(reviewed.changes, reviewed.texts, created.questions)
      created = carried.length ? { ...created, suggestedChanges: [...(created.suggestedChanges ?? []), ...carried] } : created
    } else created = await improveContent(created, who)
    return { created, fromTemplate }
  }
  /** The settings the researcher confirmed, kept while the study waits for the link a study type asks for. */
  const linkConfirmedRef = useRef<ConfirmedSettings | null>(null)
  const finishIntake = (confirmed: ConfirmedSettings) => {
    if (building || !intake.proposal || !intake.method) return
    // Manual: a study type that tests a site or prototype asks for its link first (once; the researcher can skip it).
    if (intake.mode !== 'review' && confirmed.researchType && !intake.link && needsLink(confirmed.researchType, intake.messages.filter((m) => m.role === 'user').map((m) => m.text).join('\n'))) {
      linkConfirmedRef.current = confirmed
      intake.askLink(researchTypeInfo(confirmed.researchType).label)
      return
    }
    // A short, visible pause (the AI "building") before the builder opens.
    setBuildStage(null)
    setBuilding(true)
    const token = ++buildToken.current
    // Every call of this build carries one id in the Braintrust log (Zolin's log review, 2026-11-19).
    setBuild(crypto.randomUUID())
    window.setTimeout(
      () =>
        void (async () => {
          const prepared = await prepareStudy(confirmed, token).catch(() => buildFailed(token))
          if (!prepared) {
            setBuild(null)
            if (inFront(token)) setBuilding(false)
            return
          }
          // Manual: what the researcher brought is only suggested to be improved, and the study waits for their answer in the chat (as written, with the improvements, or the ones they name).
          if (intake.mode !== 'review' && prepared.created.suggestedChanges?.length) {
            confirmedRef.current = confirmed
            // Left meanwhile: the improvements can't be asked, so it builds as the researcher wrote it.
            if (!inFront(token)) return void buildFromIntake(confirmed, token, { ...prepared, created: { ...prepared.created, suggestedChanges: undefined }, asWritten: true }).catch(() => buildFailed(token))
            intake.askImprovements(prepared.created)
            setBuild(null)
            return setBuilding(false)
          }
          // Improve it: what is held is applied (and recorded, so it can be reverted) before landing, so no suggestions wait in the builder (Tamy and Zolin, 2026-11-05).
          await buildFromIntake(confirmed, token, intake.mode === 'review' ? { ...prepared, created: applyAndRecord(prepared.created) } : prepared).catch(() => buildFailed(token))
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
    setBuild(crypto.randomUUID())
    const token = ++buildToken.current
    void buildFromIntake(confirmed, token, { created, fromTemplate: false, asWritten }).catch(() => buildFailed(token))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intake.improvement?.choice])
  /** A build failed: on its screen it closes (the chat stays, so Build study can be clicked again); left in the background it says so. */
  const buildFailed = (token: number): null => {
    setBuild(null)
    if (inFront(token)) setBuilding(false)
    else {
      leftBuilds.current.delete(token)
      setBackgroundBuild({ status: 'failed' })
    }
    return null
  }
  const buildFromIntake = async (confirmed: ConfirmedSettings, token: number, prepared?: { created: Activity; fromTemplate: boolean; asWritten?: boolean }) => {
    const method = intake.method
    const stopBuilding = () => {
      setBuild(null)
      if (inFront(token)) setBuilding(false)
    }
    if (!intake.proposal || !method) return stopBuilding()
    // Read before the first wait: leaving while it builds starts a new chat, which forgets the Draft.
    const draftId = draftStudyId.current
    const prep = prepared ?? (await prepareStudy(confirmed, token))
    if (!prep) return stopBuilding()
    let created = prep.created
    const fromTemplate = prep.fromTemplate
    if (inFront(token)) setBuildStage('messages')
    // A study nobody named (no name from the researcher or a document) is named by the AI from its goal, objectives and questions; the rules' name from the goal stands when no model answers.
    // The name is asked for now and waited for after the welcome and goodbye review, which does not depend on it (Zolin's log review, 2026-11-19: nearly every build step waited for the one before).
    const naming = ruleNamed(created) ? nameStudy({ goal: created.goal, audience: created.audienceDescription, objectives: objectivesOf(created).map((o) => o.text), questions: created.questions.map((q) => q.text).filter(Boolean), otherStudyNames: projectStudyNames }).catch(() => '') : Promise.resolve('')
    // The welcome and goodbye were written before there were questions: they are written again with the questions in them (the researcher's own are kept).
    if (fromTemplate) created = withMessagesFor(created, intake.proposal)
    // A welcome the app wrote before there were questions leaves out what only they tell (how the interview is structured): it is written again now. The researcher's own stays (live test, 2026-11-10).
    else if (created.inferred?.includes('welcome') && missingWelcomeAll(created).length) created = withMessagesFor(created, { goodbye: created.goodbye })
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
    const named = await naming
    if (named) created = { ...created, name: named }
    if (draftId) {
      created = { ...created, id: draftId }
      removeDraftChat(draftId)
    }
    setBuild(null)
    const front = inFront(token)
    // No quality-check read runs before the researcher lands (decided 2026-11-02): the built-in checks show on the cards, and the AI reads run when the researcher clicks Run quality check.
    if (front) {
      setBuildStage('open')
      setBuilding(false)
    }
    const attached = intake.messages.find((m) => m.role === 'user' && m.file)?.file
    /** The goal and audience cards were on screen: in Auto only when the researcher brought no questions (otherwise it writes the brief silently). */
    const shown = (p: Proposal | undefined) => !!p && !p.clarifications.length && (intake.mode !== 'review' || !p.questions.length)
    // The chat's opening message (Share brief or idea) is kept first, so the conversation reads as it did.
    const opening: ChatMessage[] = intake.opened ? [{ id: `${Date.now()}-opening`, role: 'ai', text: openingText(), at: intake.messages[0]?.at ?? new Date() }] : []
    const history: ChatMessage[] = [...opening, ...intake.messages.map((m): ChatMessage =>
      m.role === 'user'
        ? { id: m.id, role: 'user', text: m.text, at: m.at, file: m.file }
        : { id: m.id, role: 'ai', text: keptReplyText(m), at: m.at, proposal: shown(m.proposal) ? { goal: m.proposal!.goal, audience: m.proposal!.audience, ...(m.proposal!.audienceSelection ? { audienceSelection: m.proposal!.audienceSelection } : {}), ...(m.proposal!.objectives?.length ? { objectives: m.proposal!.objectives } : {}) } : undefined, after: shown(m.proposal) ? m.proposal!.outro : undefined },
    )]
    // What was confirmed on the settings step reads as the researcher's own last message (Auto mode asks nothing, so there is none).
    if (intake.mode !== 'review' && settingsSteps(method, intake.proposal, intake.mode).length) history.push({ id: `${Date.now()}-settings`, role: 'user', text: confirmedSettingsText(confirmed), at: new Date() })
    // Clicking Build study is the researcher's turn: shown as their message, so the saved conversation doesn't jump from the plan straight to "I have created…" (Tamy, 2026-11-28).
    // Only when the conversation ends with the assistant: a typed yes, an early Build study (its message) or a build choice is already the researcher's last message.
    if (history.at(-1)?.role === 'ai') history.push({ id: `${Date.now()}-build`, role: 'user', text: 'Build study', at: new Date() })
    // The conversation that led to this activity is kept with it: it opens its chat, and is in the chat's list with the others.
    // What the AI says on landing in the builder is part of that conversation too (the live message also carries the issues found, so it is added by `announce`).
    const source = attached ? 'the content of your attached file' : 'your message'
    const proposal = intake.proposal
    const summary = creationSummary(created, source, intake.mode === 'review' ? { wroteBrief: !!proposal.inferredBrief, fromProject: (['language', 'recordVideo'] as const).filter((k) => !proposal.settings[k]) } : null, created.importedFrom ? created.inferred : undefined)
    const custom = !created.researchType || created.researchType === 'unknown'
    const templated = fromTemplate && created.questions.length ? (custom ? ' I drafted its questions from your research goal, audience profile and learning objectives.' : ` I started it with the questions of the ${researchTypeInfo(created.researchType ?? 'unknown').label} template, adapted to your research goal, audience profile and learning objectives.`) : ''
    const suggested = suggestionsSentence(created.suggestedChanges?.length ?? 0)
    const landed: ChatMessage = { id: `${Date.now()}-created`, role: 'ai', text: created.questions.length ? `${summary}${templated}${suggested ? `\n\n${suggested}` : ''}\n\n${FIRST_CHECK}` : summary, at: new Date() }
    // The files attached in the New study chat stay with the study: the assistants get them on every turn, in the builder chat too (decided 2026-11-04).
    const built = { ...created, ...(intake.files.length ? { attachedFiles: intake.files } : {}), creationChat: toStored([...history, landed]) }
    // Review study waits until the researcher changes something in what the AI built (Tamy, 2026-12-04).
    built.builtContent = contentKey(built)
    // Left while it built: saved without opening, and the toast offers to open it. Nothing of the screen the researcher is on now changes.
    if (!front) {
      leftBuilds.current.delete(token)
      storeActivity(built)
      setBackgroundBuild({ status: 'ready', id: built.id, name: built.name || 'Your study' })
      return
    }
    addActivity(built)
    setCreating(false)
    setSelectedId(null)
    clearQuotes()
    openChat()
    chat.seed(history, created.id)
    intake.reset()
    draftStudyId.current = null
    void chat.announce(created, `${summary}${templated}${suggested ? `\n\n${suggested}` : ''}`, intake.mode)
  }

  /** Create from scratch (the New study screen's first card, 2026-11-05; in steps since 2026-11-09): the study with what the researcher filled in opens in the builder. */
  const createBlank = ({ name, researchType, ...brief }: ScratchPlan) => {
    const created = blankActivity(name, researchType ?? 'unknown', project, brief)
    // A study imported from a file opens with the chat saying what it did (design review, 2026-11-20): what came from the file, what the AI wrote, what it couldn't build as written.
    const recap: ChatMessage | null = brief.file ? { id: `${Date.now()}-imported`, role: 'ai', text: importRecap(created, brief.inferred ?? [], brief.importNotes ?? [], brief.file.name, brief.questions?.map((q) => !!q.stated?.includes('aiContext'))), at: new Date() } : null
    addActivity(recap ? { ...created, creationChat: toStored([recap]) } : created)
    setCreating(false)
    setSelectedId(null)
    clearQuotes()
    intake.reset()
    if (recap) {
      openChat()
      chat.seed([recap], created.id)
    }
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
  /**
   * One finding of the chat review answered on its stepper, acted on at once (Tamy, 2026-12-01: there was a Done that applied them all, which was missed, so nothing changed). Accept on a
   * question: a recommended Context for AI is filled in; a single note with its exact wording takes that wording; any other is rewritten by the chat from its notes, together with the
   * others, in one message when the review ends (Tamy, 2026-12-01: not one message per Apply). Accept on a question to add adds it. Dismiss leaves the study as it is.
   */
  /** The review's rewrites the AI makes, kept until every step is answered or the review is closed, then asked for in one message (Tamy, 2026-12-01). By review message. */
  const pendingRewrites = useRef<Record<string, { label: string; subject: string; note: string }[]>>({})
  /** Out-of-scope questions the review's Apply removes, when the review ends. By review message. */
  const pendingRemovals = useRef<Record<string, string[]>>({})
  /** The second halves of split questions, added after their question when the review ends. By review message. */
  const pendingSplits = useRef<Record<string, { afterId: string; text: string }[]>>({})
  const queueRewrite = (messageId: string, label: string, subject: string, note: string) => {
    pendingRewrites.current[messageId] = [...(pendingRewrites.current[messageId] ?? []).filter((r) => r.label !== label), { label, subject, note }]
  }
  const answerReviewStep = (messageId: string, stepId: string, value: string) => {
    const message = chat.messages.find((m) => m.id === messageId)
    if (!message || value === 'dismiss') return
    // The research goal or the audience profile: the review's rewording when it wrote one, else the chat rewrites it from the note, now.
    if (stepId.startsWith('brief:')) {
      const item = message.blocks?.flatMap((b) => (b.type === 'brief' ? b.items : [])).find((b) => `brief:${b.field}` === stepId)
      if (!item) return
      const field = item.field
      if (item.suggestion) return dispatch({ type: 'UPDATE_META', updates: field === 'goal' ? { goal: item.suggestion } : field === 'audience' ? { audienceDescription: item.suggestion } : { backgroundContext: item.suggestion } })
      const name = briefStepName(field)
      queueRewrite(messageId, `the ${name}`, `the ${name}`, item.note.trim())
      return
    }
    // A note on the study as a whole: the AI makes it, with the other rewrites, in one message when the review ends.
    if (stepId.startsWith('study:')) {
      const item = message.blocks?.flatMap((b) => (b.type === 'study' ? b.items : [])).find((s) => `study:${s.rule}` === stepId)
      if (item) queueRewrite(messageId, 'the study', 'the study as a whole', item.note)
      return
    }
    if (stepId.startsWith('rec:')) {
      for (const block of message.blocks ?? []) if (block.type === 'recommendations') for (const item of block.items) if (`rec:${item.id}` === stepId && !item.added) createRecommendation(messageId, item)
      return
    }
    const number = Number(stepId.replace('issue:', ''))
    const issues = message.blocks?.flatMap((b) => (b.type === 'issues' ? b.items.filter((i) => i.tone === 'quality' && i.number === number) : [])) ?? []
    const question = latestActivity.current.questions[number - 1]
    const context = issues.find((i) => i.context)?.context
    if (context && question) dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { aiContext: context } })
    const notes = issues.filter((i) => !i.context)
    if (!notes.length) return
    const only = notes.length === 1 ? notes[0] : undefined
    // Fewer follow-ups, to shorten the interview: set now (no numbers change).
    if (only?.followUps !== undefined && question && !only.applied) {
      dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { followUps: only.followUps } })
      return chat.markApplied(messageId, number)
    }
    // An open-ended question made closed: its type, wording and options now (no numbers change).
    if (only?.convert && question && !only.applied) {
      dispatch({ type: 'CHANGE_KIND', id: question.id, kind: only.convert.to })
      dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { text: only.convert.text, options: only.convert.options } })
      return chat.markApplied(messageId, number)
    }
    // Two questions in one: the first part now, the second added after it when the review ends (the other steps' numbers stay right until then; a ghost card shows it meanwhile).
    if (only?.split && question && !only.applied) {
      dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { text: only.split.first } })
      pendingSplits.current[messageId] = [...(pendingSplits.current[messageId] ?? []).filter((s) => s.afterId !== question.id), { afterId: question.id, text: only.split.second }]
      return chat.markApplied(messageId, number)
    }
    // An out-of-scope question: removed when the review ends, so the other steps' question numbers stay right until then (its card shows it crossed out meanwhile).
    if (only?.remove && question && !only.applied) {
      pendingRemovals.current[messageId] = [...new Set([...(pendingRemovals.current[messageId] ?? []), question.id])]
      return chat.markApplied(messageId, number)
    }
    // New answer options the step showed on the card: written as shown (and the new wording with them, when there is one).
    if (only?.options && question && !only.applied) {
      dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { options: only.options } })
      if (!only.suggestion) return chat.markApplied(messageId, number)
    }
    if (only?.suggestion && !only.applied) return applySuggestion(messageId, number, only.suggestion)
    // Named by its text too: a question added by the review before the message is sent could change the numbers.
    queueRewrite(messageId, `question ${number}`, `question ${number}${question ? ` (“${question.text.trim()}”)` : ''}`, [...new Set(notes.map((n) => n.note.trim()))].join(' '))
  }
  /** The review is closed with its X: the answers given are recorded (each was already acted on) and the canvas is free again. */
  const resolveReview = (messageId: string, answers: Record<string, string>) => {
    chat.markResolved(messageId, answers)
    setReviewFocus(null)
    setReviewProposal(null)
    closeReviewSettings()
    // The rewrites applied that the AI makes, as one message of the researcher's, sent once the review ends (Tamy, 2026-12-01: not one message per Apply).
    for (const s of pendingSplits.current[messageId] ?? []) {
      const all = latestActivity.current.questions
      const at = all.findIndex((q) => q.id === s.afterId)
      const original = all[at]
      if (original) dispatch({ type: 'ADD_QUESTION', question: { ...original, id: newId(), text: s.text }, index: at + 1 })
    }
    delete pendingSplits.current[messageId]
    for (const id of pendingRemovals.current[messageId] ?? []) dispatch({ type: 'DELETE_QUESTION', id })
    delete pendingRemovals.current[messageId]
    const rewrites = pendingRewrites.current[messageId] ?? []
    delete pendingRewrites.current[messageId]
    if (!rewrites.length) return
    clearQuotes()
    const text =
      rewrites.length === 1
        ? `Improve ${rewrites[0].subject}, following this recommendation: ${rewrites[0].note} Keep what it is about. I approved this in the review, so make the change now.`
        : // Applied in the review is the researcher's yes (Tamy, 2026-12-01: "I just clicked applied so AI should consider that already user input"): the chat assistant asks before a big change unless told it is approved.
          `I approved these changes in the review. Make them now, without asking again, and keep what each is about:\n${rewrites.map((r) => `- ${r.subject}: ${r.note}`).join('\n')}`
    void chat.send(text, missing, null, { statusText: rewrites.length === 1 ? `Rewriting ${rewrites[0].label}…` : `Rewriting ${rewrites.length} items…` })
  }

  const createRecommendation = (messageId: string, item: Extract<ChatBlock, { type: 'recommendations' }>['items'][number], index?: number) => {
    const question = blankQuestion(item.kind)
    const needsOptions = item.kind === 'select-one' || item.kind === 'select-multiple'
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
  const renderChat = () => (
        <ChatPanel
          suggestions={activity.suggestedChanges}
          reviewingSuggestions={reviewingSuggestions}
          onAnswerSuggestion={(id, apply) => {
            const all = activity.suggestedChanges ?? []
            const change = all.find((c) => c.id === id)
            if (!change) return
            // Apply changes the study now; Dismiss keeps what the researcher wrote (Tamy, 2026-12-01). A change whose text was edited since can't be applied: it goes, and the summary says so.
            const tally = suggestionTally.current
            if (apply && applyChange(activity, change).applied) tally.applied++
            else if (apply) tally.stale++
            else tally.dismissed++
            dispatch(apply ? { type: 'APPLY_SUGGESTIONS', ids: [id], keepRest: true } : { type: 'DISMISS_SUGGESTIONS', ids: [id] })
          }}
          onCloseSuggestions={() => {
            // Closed with the X: the chat says what was applied; any not answered keep waiting for the next Review study.
            endSuggestionReview()
            const { applied, stale } = suggestionTally.current
            suggestionTally.current = { applied: 0, dismissed: 0, stale: 0 }
            if (!applied && !stale) return
            chat.say(
              [applied ? `I applied ${applied === 1 ? 'the suggestion' : `the ${applied} suggestions`} you accepted${FEATURES.chatUndo ? '; you can undo it' : ''}.` : 'I kept what you wrote, exactly as it is.', stale ? `${stale === 1 ? 'One' : stale} couldn’t be applied, because that text changed since.` : ''].filter(Boolean).join(' '),
            )
          }}
          onShowSuggestion={(key, improved) => {
            // A rewording of one text shows on its card: a question's text, the welcome or goodbye, the research goal.
            const textId = /^q:([^:]+):text$/.exec(key)?.[1] ?? (key === 'welcome' || key === 'goodbye' || key === 'goal' ? key : null)
            setReviewProposal(textId && improved ? { id: textId, text: improved } : null)
            if (layout.fullWidth) {
              setReviewField(key === 'goal' ? 'goal' : null)
              setDrawerOpen(key === 'goal')
              if (key === 'goal') {
                setSelectedId(null)
                setStudyTab('summary')
              }
            }
            if (floating && key === 'goal') scroller.current?.scrollTo({ top: 0, behavior: 'smooth' })
            // What the step changes is selected on the canvas: a question (by its id in the key: q:<id>:…, split:<id>, combine:<kept id>:…), or the welcome or goodbye.
            const id = /^(?:q|split|combine):([^:]+)/.exec(key)?.[1] ?? (key === 'welcome' || key === 'goodbye' ? key : null)
            setReviewFocus(id)
            if (id) scrollTo(id, false, true)
          }}
          onApplySuggestions={(ids) => {
            endSuggestionReview()
            const all = activity.suggestedChanges ?? []
            const chosen = ids ?? all.map((c) => c.id)
            const rest = all.filter((c) => !chosen.includes(c.id)).map((c) => c.id)
            if (chosen.length) dispatch({ type: 'APPLY_SUGGESTIONS', ids: chosen })
            if (rest.length) dispatch({ type: 'DISMISS_SUGGESTIONS', ids: rest })
            const n = chosen.length
            chat.say(n ? `I applied ${n === 1 ? 'the suggestion' : `the ${n} suggestions`} you accepted${rest.length ? ' and kept the rest as you wrote it' : ''}.${FEATURES.chatUndo ? ' You can undo it.' : ''}` : 'I kept what you wrote, exactly as it is.')
          }}
          onDismissSuggestions={() => {
            endSuggestionReview()
            dispatch({ type: 'DISMISS_SUGGESTIONS' })
            chat.say('I kept what you wrote, exactly as it is.')
          }}
          messages={chat.messages}
          status={chat.status}
          statusText={chat.statusText}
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
          onClose={askAiBox && chatInColumn ? closeChatPanel : undefined}
          half={phoneReview}
          file={chatFile}
          onFileChange={setChatFile}
          writing={layout.fullWidth && chatInColumn ? phoneWriting : undefined}
          onWritingChange={layout.fullWidth && chatInColumn ? writeInPhoneChat : undefined}
          quotes={quotes.map((q) => ({ key: q.id, label: quoteLabel(activity, q.id), comment: q.comment }))}
          onRemoveQuote={(id) => setQuotes((q) => q.filter((x) => x.id !== id))}
          onSend={(typed, file, step) => {
            // An item selected on a phone with nothing asked about it yet: there is no request to send.
            if (!typed.trim() && !file && quotes.length && quotes.every((q) => !q.comment)) return
            const text = quotedMessage(latestActivity.current, quotes, typed)
            clearQuotes()
            // Sent while a review step shows: a reply to that step, which the AI rewrites to follow it; the review stays open (Tamy, 2026-12-04).
            const reviewed = step && !file ? reviewStepFor(chat.messages.find((m) => m.id === step.messageId), step.stepId, latestActivity.current) : null
            if (step && reviewed && chat.status === 'idle')
              return void chat.act(typed.trim(), async () => {
                const revised = await reviseReviewStep(reviewed, text, latestActivity.current.goal)
                if (revised.note) chat.reviseFinding(step.messageId, step.stepId, revised)
                return revised.reply
              }, undefined, 'Updating the recommendation…')
            // With Optimize off, a request to review the questions runs the review (answered one finding at a time), not a reply in prose (2026-11-13).
            if (!FEATURES.qualityCheck && !file && isReviewRequest(text) && chat.status === 'idle') return void chat.runReview(latestActivity.current, text.trim())
            void chat.send(text, missing, file)
          }}
          onSelectQuestion={(number) => activity.questions[number - 1] && scrollTo(activity.questions[number - 1].id)}
          onShowQuestion={(number, proposed, field) => {
            // The question a review step is about is centered and highlighted on the canvas, without opening its settings (they would take the sidebar chat's place).
            const question = number ? activity.questions[number - 1] : undefined
            setReviewFocus(question?.id ?? null)
            setReviewField(field ?? null)
            // The text a brief step is about is on its tab of the right panel: the Summary, or AI Moderator for the background context.
            if (field) {
              setStudyTab(field === 'background' ? 'moderator' : 'summary')
              if (floating) {
                setSelectedId(null)
                setDrawerOpen(field === 'background')
                if (field !== 'background') scroller.current?.scrollTo({ top: 0, behavior: 'smooth' })
              } else if (!layout.fullWidth) showStudyTabs()
            }
            // On a phone what the step is about takes the half above the chat: the study's texts, a question's settings, or the canvas.
            if (layout.fullWidth) {
              setDrawerOpen(!!field || !!(question && proposed?.context))
              if (field) setSelectedId(null)
            }
            // Its proposed rewording shows on its card; a research goal or audience profile rewording on the Summary's card.
            setReviewProposal(
              proposed?.add && !question ? { id: 'new', add: proposed.add } : proposed?.text || proposed?.options || proposed?.context || proposed?.remove || proposed?.convert || proposed?.followUps !== undefined ? (field ? { id: field, ...proposed } : question ? { id: question.id, ...proposed } : null) : null,
            )
            // The ghost card of a question to add is centered once it is drawn.
            if (proposed?.add && !question) window.setTimeout(() => scrollTo('ghost', false, true), 60)
            // A question made closed is shown by its preview card, in its place.
            if (proposed?.convert && question) window.setTimeout(() => scrollTo(`${question.id}-preview`, false, true), 60)
            // A step about a question setting (its guidance) opens the question's settings, with that card highlighted; another step closes what a step opened (Tamy, 2026-12-01).
            if (question && proposed?.context) {
              reviewOpenedSettings.current = true
              setSelectedId(question.id)
            } else if (reviewOpenedSettings.current) {
              reviewOpenedSettings.current = false
              setSelectedId(null)
            }
            if (question) scrollTo(question.id, false, true)
          }}
          onApplySuggestion={applySuggestion}
          onCreateRecommendation={createRecommendation}
          onResolveReview={resolveReview}
          onAnswerReview={answerReviewStep}
          onSkipReview={(messageId) => {
            // Skipped: the review closes with nothing changed, and the canvas is free again.
            delete pendingRewrites.current[messageId]
            delete pendingRemovals.current[messageId]
            delete pendingSplits.current[messageId]
            chat.markResolved(messageId, {})
            setReviewFocus(null)
            setReviewProposal(null)
            closeReviewSettings()
          }}
          starters={starters}
          // With suggested improvements waiting, Review study goes through them first, in review mode (Tamy, 2026-12-01); the full review runs when none wait.
          // Hidden on a study the AI built from the New study chat until the researcher changes something in it (Tamy, 2026-12-04); suggested improvements waiting still show it.
          onReviewStudy={(activity.questions.length && !untouchedSinceBuild(activity)) || activity.suggestedChanges?.length ? () => (activity.suggestedChanges?.length ? setReviewingSuggestions(true) : void chat.runReview(latestActivity.current, 'Review my study')) : undefined}
          onEditLast={(text) => void chat.editLast(text, missing)}
        />
  )

  /** The study's texts (goal, audience, objectives): in the right column's Summary, or above the Welcome card on a phone (Tamy, 2026-12-29). */
  const briefProps = {
    onGoalChange: (goal: string) => dispatch({ type: 'UPDATE_META', updates: { goal } }),
    onAudienceChange: (audienceDescription: string) => dispatch({ type: 'UPDATE_META', updates: { audienceDescription, audienceSelection: undefined } }),
    onObjectivesChange: (learningObjectives: LearningObjective[]) => dispatch({ type: 'UPDATE_META', updates: { learningObjectives } }),
    onConfirmBrief: confirmBrief,
    onRejectBrief: rejectBrief,
    viewLanguage: translatingTo ?? viewLanguage ?? activity.options.language,
    translatingTo,
    translateError,
    onViewLanguageChange: (language: string) => void changeViewLanguage(language),
  }
  /** The study's settings: in the right column's tabs, or in the menu on a phone (Tamy, 2026-12-29). */
  const settingsProps = {
    onOptionsChange: (options: ActivityOptions, inferredOptions: (keyof ActivityOptions)[] | undefined) => dispatch({ type: 'UPDATE_META', updates: { options, inferredOptions } }),
    onConfirmInferred: confirmInferredOption,
    onRejectInferred: rejectInferredOption,
    onBackgroundChange: (updates: Partial<Pick<Activity, 'backgroundContext' | 'backgroundFiles' | 'attachedFiles' | 'inferred'>>) => dispatch({ type: 'UPDATE_META', updates }),
    onConfirmBackground: () => {
      recordFeedback({ subject: 'background context', value: activity.backgroundContext ?? '', rating: 'up' })
      resolveBackground()
    },
    onRejectBackground: (wanted: string) => {
      recordFeedback({ subject: 'background context', value: activity.backgroundContext ?? '', rating: 'down', wanted })
      // What they want instead is their own text now (the chat has no tool for this field).
      dispatch({ type: 'UPDATE_META', updates: { backgroundContext: wanted } })
    },
  }
  const askAiBoxView = (
    <PhoneAskAi
      ref={phoneAskAi}
      draft={draft}
      onDraftChange={setDraft}
      quotes={quotes.map((q) => ({ key: q.id, label: quoteLabel(activity, q.id), comment: q.comment }))}
      onRemoveQuote={(id) => setQuotes((q) => q.filter((x) => x.id !== id))}
      onOpen={openFromBox}
      file={chatFile}
      onFileChange={setChatFile}
      busy={chat.status !== 'idle'}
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
        <ReviewProposalContext.Provider value={reviewProposal}>
        <TranslationSyncContext.Provider value={translationSync}>
        <div className="relative flex h-screen max-lg:h-dvh flex-col overflow-clip bg-background text-foreground" style={{ '--ask-ai-width': layout.fullWidth ? '100vw' : `${chatWidth}px`, '--left-panel-width': layout.fullWidth ? '100vw' : `${widths.outline}px`, '--right-panel-width': layout.fullWidth ? '100vw' : `${widths.right}px` } as React.CSSProperties}>
          {overview ? (
            <ProjectOverview activities={activities} project={project} onNewInterview={() => openActivity(NEW_ACTIVITY)} onEdit={openActivity} onRename={renameActivity} onComplete={completeActivity} onSetDraft={draftActivity} onPublish={requestPublish} onPreview={(id) => { const a = activityById(id); if (a) openRespondentPreview(a) }} onCopyLink={(id) => { const a = activityById(id); return a ? copyRespondentLink(a) : Promise.reject(new Error('No study')) }} onDuplicate={duplicateActivity} onDelete={(id) => {
              removeDraftChat(id)
              deleteActivity(id)
            }} />
          ) : (
          // Opening a study (or a new one) from the Overview eases the builder in instead of swapping it in one frame (Tamy, 2026-12-01); switching studies inside the builder
          // does not replay it, since this wrapper stays mounted.
          <div className="study-enter flex min-h-0 flex-1 flex-col">
          {/* On a phone the open assistant takes the top bar's place (Tamy, 2026-12-29): its X brings it back. */}
          <div className={phoneChatOpen ? 'hidden' : 'contents'}>
          <TopBar
            activity={activity}
            saveFailed={saveFailed}
            activities={activities}
            creating={creating}
            draftId={draftStudyId.current}
            projectName={creating ? project : activity.projectName}
            onSwitchActivity={openActivity}
            onBack={() => {
              openActivity(NEW_ACTIVITY)
              setOverview(true)
            }}
            sideOpen={leftShown}
            onToggleSide={toggleLeft}
            rightOpen={rightOpen}
            onToggleRight={toggleRight}
            settings={(nav) => (
              // Picking the background context for the AI goes back to the study, where the Ask AI box shows it.
              <AskAiContext.Provider
                value={{
                  ids: askAiIds,
                  toggle: (id, pressed) => {
                    toggleAskAi(id, pressed)
                    if (!pressed) return
                    setStage('design')
                    nav.closeMenu()
                  },
                }}
              >
                <PhoneSettings key={activity.id} view={nav.view} onOpen={nav.onOpen} {...settingsProps} onChange={settingsProps.onOptionsChange} activity={activity} translate={translate} onTranslateChange={setTranslate} />
              </AskAiContext.Provider>
            )}
            onExport={() => exportActivity(activity)}
            onPreview={showPreview}
            onPublish={() => requestPublish(activity.id)}
            stage={stage}
            onStageChange={layout.fullWidth ? showPhoneStage : changeStage}
          />
          </div>
          {creating ? (
            intake.messages.length === 0 && !intake.opened ? (
              <NewActivityScreen onStart={(text, file, mode) => void sendIntake(text, file, mode)} onOpenChat={intake.open} onCreateBlank={createBlank} studyNames={projectStudyNames} />
            ) : (
              <IntakeChat
                opening={intake.opened}
                messages={intake.messages}
                status={intake.status}
                typeRanking={intake.typeRanking}
                error={intake.error}
                building={building}
                mode={intake.mode}
                onSend={(text, file, mode, ticked, stimuli) => void sendIntake(text, file, mode, false, ticked, stimuli)}
                onRegenerate={() => void intake.regenerate()}
                onEditLast={(text) => void intake.editLast(text)}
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
                buildSteps={buildSteps(
                  !intake.proposal?.questions.some((q) => !q.byAssistant)
                    ? { kind: 'draft' }
                    : intake.mode === 'review'
                      ? { kind: 'improve', ...intake.builtWith }
                      : { kind: 'as-written' },
                )}
                buildStage={buildStage}
              />
            )
          ) : stage === 'launch' ? (
            <LaunchPanel activity={activity} />
          ) : (
          <div className="relative flex min-h-0 flex-1" aria-busy={loadingStudy || undefined}>
            {/* The rail at the left edge picks what the left panel shows (Tamy, 2026-11-25; the design system's NavRail, Figma "Design rail"). A picked item opens the panel if it was hidden.
                The selected one's icon is filled (Tamy, 2026-12-29). */}
            {!layout.fullWidth && !floating && <NavRail
              aria-label="Left panel"
              className="bg-surface"
            >
              {/* A bullet list that stays regular when selected, unlike Ask AI's icon (Tamy, 2026-12-30). */}
              <NavRailItem icon={<ListBullets weight="regular" />} label="Outline" selected={leftShown && leftView === 'outline'} onClick={() => { setLeftView('outline'); showLeft() }} />
              <NavRailItem
                icon={<Sparkle weight={chatLayout === 'sidebar' && leftShown && leftView === 'chat' ? 'fill' : 'regular'} />}
                label="Ask AI"
                // Selected only while the chat is in the left panel: a floating or full-screen chat is its own window, and the panel still shows the Outline.
                selected={chatLayout === 'sidebar' && leftShown && leftView === 'chat'}
                onClick={openChat}
              />
            </NavRail>}
            {loadingStudy ? (
              <BuilderLoading floating={floating} left={leftShown && !layout.fullWidth ? (chatInColumn ? chatWidth : widths.outline) + gap : 0} right={rightOpen && !layout.drawer ? widths.right + gap : 0} />
            ) : (<>
            <div className="flex shrink-0" inert={behindDrawer}>
            <SlidePanel ref={leftDrawerRef} drawer={layout.fullWidth} open={leftShown} side="left" floating={floating} width={`calc(${chatInColumn ? ASK_AI_WIDTH : 'var(--left-panel-width)'} + ${gap}px)`} resizing={resizing || layout.fullWidth} half={phoneReview ? 'bottom' : undefined}>
              <div className={floating ? 'flex min-h-0 w-full flex-col py-6 pl-4' : 'contents'}>
              <div className={floating ? `${FLOATING_CARD} h-full [&>aside]:flex-1` : 'contents'}>
              {chatInColumn ? renderChat() : (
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
              )}
              </div>
              </div>
            </SlidePanel>
            {leftEdge}
            </div>

            {/* The canvas column. */}
            {/* With the left panel aside, the study keeps clear of the drawer. */}
            <div className={`flex min-w-0 flex-1 flex-col ${phoneReview ? 'h-1/2 self-start' : ''} transition-[padding] duration-500 ease-in-out motion-reduce:transition-none`} style={{ paddingRight: leftAside ? widths.right + gap : 0 }} inert={behindDrawer || (layout.fullWidth && leftShown && (!phoneReview || rightOpen))}>
            <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
            <div ref={scroller} tabIndex={-1} className="min-h-0 min-w-0 flex-1 scroll-pb-(--phone-ask-ai-room) overflow-auto outline-none transition-[margin] duration-500 ease-in-out motion-reduce:transition-none" style={{ marginLeft: gutterLeft, marginRight: gutterRight }} onClick={() => (reviewOpen ? select(null) : selectCard(null))}>
              {/* Beside the panels the cards keep a least width, and this scrolls sideways when there is less room (Tamy, 2026-12-29). */}
              <div className="px-8 pt-16 pb-(--phone-ask-ai-room) has-[main[data-narrow]]:px-4 max-md:pt-8 transition-[padding] duration-500 ease-in-out motion-reduce:transition-none" style={layout.fullWidth ? undefined : { minWidth: MIN_STUDY_CONTENT - (floating ? CARD_GUTTER : 0) - gutterLeft - gutterRight, paddingLeft: STUDY_PADDING / 2 - gutterLeft, paddingRight: STUDY_PADDING / 2 - gutterRight }}>
                <Canvas
                  phone={layout.fullWidth}
                  activity={view}
                  intro={askAiBox ? (
                    <AskAiContext.Provider value={{ ids: askAiIds, toggle: askAiAboutText, tap: askAiBox ? tapTextCard : undefined }}>
                      <ActivitySummary noStats activity={activity} {...briefProps} />
                    </AskAiContext.Provider>
                  ) : undefined}
                  locked={locked}
                  selectedId={selectedId}
                  focusedId={reviewFocus}
                  proposal={reviewProposal}
                  only={reviewCard}
                  onSelect={selectCard}
                  dispatch={canvasDispatch}
                  onAddQuestion={addQuestion}
                  askAiIds={askAiIds}
                  onToggleAskAi={(q, _i, pressed) => (askAiBox && pressed ? askAiAbout(q.id) : toggleAskAi(q.id, pressed))}
                  onToggleAskAiMessage={(id, pressed) => (askAiBox ? askAiAbout(id) : toggleAskAi(id, pressed))}
                  onPreview={showPreview}
                  onOpenSettings={layout.fullWidth && !locked && !reviewOpen ? openSettings : undefined}
                  onOpenSection={!locked && !reviewOpen ? openSection : undefined}
                  onConfirmMessage={confirmMessage}
                  onRejectMessage={rejectMessage}
                />
              </div>
              {/* Room to bring the last field up from under the on-screen keyboard. Not padding above: that changes over half a second, and the field is scrolled to at once. */}
              <div aria-hidden style={{ height: 'var(--keyboard, 0px)' }} />
            </div>
            {/* On a tablet the Ask AI box is in the study's column, clear of the right card. */}
            {floating && askAiBoxShown && askAiBoxView}
            </div>
            </div>

            {/* On the right: the activity's tabs or the AI chat, until a question's or the goodbye message's settings replace them. */}
            <SlidePanel ref={drawerRef} open={rightOpen} side="right" floating={floating} width={`calc(${RIGHT_PANEL_WIDTH} + ${gap}px)`} resizing={resizing || layout.fullWidth} drawer={layout.drawer} covered={layout.fullWidth && leftShown && !phoneReview} half={phoneReview ? 'top' : undefined}>
            <div className={floating ? 'flex min-h-0 w-full flex-col py-6 pr-4' : 'contents'} style={floating ? ({ '--phone-ask-ai-room': '0px' } as React.CSSProperties) : undefined}>
            <div className={floating ? 'pointer-events-auto relative flex min-h-0 flex-col' : 'contents'}>
            {!layout.fullWidth && (
              <ResizeEdge label="Resize the right panel" side="right" width={widths.right} min={MIN_RIGHT_PANEL} max={widths.maxRight} onResize={setRightWidth} onCollapse={toggleRight} reopen={floating ? 'Open the conversation' : 'Show side panel'} onDragging={setResizing} className="absolute inset-y-0 -left-3" />
            )}
            <div className={floating ? `${FLOATING_CARD} ${layout.drawer ? 'shadow-md' : ''}` : 'contents'}>
            {/* The study's text cards on the right pick what to ask the AI about, as the canvas's cards do (Tamy, 2026-11-25). */}
            <AskAiContext.Provider value={{ ids: askAiIds, toggle: askAiAboutText, tap: askAiBox ? tapTextCard : undefined }}>
            {!hasSettings && (
              <ActivityPanel
                tab={studyTab}
                onTabChange={setStudyTab}
                only={phoneReview || floating ? reviewField : null}
                onClose={layout.drawer ? () => setDrawerOpen(false) : undefined}
                activity={activity}
                {...briefProps}
                onResearchTypeChange={changeResearchType}
                onConfirmResearchType={confirmResearchType}
                onRejectResearchType={rejectResearchType}
                {...settingsProps}
              />
            )}
            {selectedId === 'goodbye' && (
              <GoodbyeSettingsPanel
                activity={activity}
                onChange={(updates) => dispatch({ type: 'UPDATE_META', updates })}
                onClose={closeSettings}
              />
            )}
            {selected && (
              <EditQuestionPanel
                key={selected.id}
                onlyGuidance={phoneReview}
                showSection={sectionOf?.id === selected.id ? sectionOf.section : undefined}
                onSectionShown={() => setSectionOf(null)}
                question={selected}
                method={activity.method}
                number={selectedIndex + 1}
                onChange={(updates) => viewDispatch({ type: 'UPDATE_QUESTION', id: selected.id, updates })}
                onLeadIn={(from, to) => dispatch({ type: 'SET_LEAD_IN', id: selected.id, from, to })}
                onChangeKind={(kind) => dispatch({ type: 'CHANGE_KIND', id: selected.id, kind })}
                objectives={objectivesOf(activity)}
                video={{ records: !!activity.options.recordVideo, phones: !!activity.options.mobile }}
                onConfirmInferred={(field) => confirmInferred(selected, field)}
                onRejectInferred={(field, wanted) => rejectInferred(selected, field, wanted)}
                onClose={closeSettings}
              />
            )}
            </AskAiContext.Provider>
            </div>
            </div>
            </div>
            </SlidePanel>
            {/* A floating or full-screen chat sits over the page (the top bar stays); the sidebar chat is in the column above. */}
            {rightPanel === 'chat' && chatLayout !== 'sidebar' && renderChat()}
            </>)}
          </div>
          )}
          {layout.fullWidth && askAiBoxShown && askAiBoxView}
          </div>)}
        </div>
        <PreviewDialog activity={view} open={previewOpen} onOpenChange={setPreviewOpen} />
        <PublishDialog
          study={activities.find((a) => a.id === publishing) ?? null}
          onCancel={() => setPublishing(null)}
          onPublish={() => {
            const target = publishing ? activityById(publishing) : undefined
            if (publishing && target) {
              const next = draftVersion(target)
              publishActivity(publishing)
              const name = target.name.trim() || 'Your study'
              setPublishNote((p) => ({
                n: (p?.n ?? 0) + 1,
                variant: 'success',
                title: next !== null ? `Version ${next} of “${name}” is published` : `“${name}” is published`,
                description: next !== null ? 'Respondents get your changes from now on.' : 'Respondents with its link can take it.',
              }))
            }
            setPublishing(null)
          }}
        />
        {/* The design system's persistent message (Figma "Persistent message", ToastInline) in its info variant, on one line with Dismiss and Undo (Tamy, 2026-11-16: the stacked Toast did
            not match), floating at the bottom center (the bottom right is the Ask AI button) and closing by itself after 8 seconds (NoticeTimer). */}
        {notice && (
          <div role="status" aria-live="polite" className={`fixed bottom-4 ${askAiBoxShown ? 'max-lg:bottom-[calc(var(--sys-space-unit)*9+var(--phone-ask-ai,0px))]' : 'max-md:bottom-20'} left-1/2 z-50 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 shadow-lg`}>
            <NoticeTimer key={notice.n} onDone={() => setNotice(null)} />
            <ToastInline
              variant="info"
              actions={
                <>
                  <Button size="sm" variant="ghost" onClick={() => setNotice(null)}>
                    Dismiss
                  </Button>
                  <Button size="sm" variant="outline" onClick={undoNotice}>
                    <ArrowCounterClockwise size={16} aria-hidden />
                    Undo
                  </Button>
                </>
              }
            >
              {notice.title}
            </ToastInline>
          </div>
        )}
        {commentFor && (
          <SelectionComment
            open
            requireComment
            anchorRect={commentFor.rect}
            align="start"
            aria-label={`Comment on ${quoteLabel(activity, commentFor.id)}`}
            placeholder="Add a comment"
            sendLabel="Send"
            onOpenChange={(open) => !open && setCommentFor(null)}
            onSubmit={(comment) => attachQuote(commentFor.id, comment)}
          />
        )}
        {/* A build the researcher left goes on in the background (Tamy, 2026-12-02): this says so while it runs, then that the study is ready, with Open. A toast in the bottom-right
            corner (Tamy, 2026-12-02: it was an inline notice at the top). It stays while the study builds; ready or failed, it closes with its X, or Open. */}
        {backgroundBuild && (
          <Toast
            key={backgroundBuild.status}
            open
            duration={Number.POSITIVE_INFINITY}
            onOpenChange={(open) => !open && setBackgroundBuild(null)}
            variant={backgroundBuild.status === 'failed' ? 'destructive' : backgroundBuild.status === 'ready' ? 'success' : 'info'}
            title={backgroundBuild.status === 'building' ? 'Your study is still building' : backgroundBuild.status === 'ready' ? `${backgroundBuild.name} is ready` : 'We couldn’t build your study'}
            description={backgroundBuild.status === 'building' ? 'We’ll let you know when it’s ready.' : backgroundBuild.status === 'failed' ? 'Start it again from New AI Interview.' : undefined}
            action={
              backgroundBuild.status === 'ready' ? (
                <ToastAction asChild altText={`Open ${backgroundBuild.name}`}>
                  <Button
                    size="sm"
                    variant="outline"
                    // On the right, under the message (Tamy, 2026-12-02).
                    className="mt-1 self-end"
                    onClick={() => {
                      const id = backgroundBuild.id
                      setBackgroundBuild(null)
                      openActivity(id)
                    }}
                  >
                    <ArrowSquareOut size={16} aria-hidden />
                    Open
                  </Button>
                </ToastAction>
              ) : undefined
            }
          />
        )}
        {/* Publish's result, a toast in the bottom-right corner like the background build's (Tamy, 2026-12-18): success closes by itself, an error stays longer to be read. */}
        {publishNote && (
          <Toast
            key={publishNote.n}
            open
            duration={publishNote.variant === 'success' ? 5000 : 10000}
            onOpenChange={(open) => !open && setPublishNote(null)}
            variant={publishNote.variant}
            title={publishNote.title}
            description={
              publishNote.description || publishNote.reasons?.length ? (
                <>
                  {publishNote.description}
                  {!!publishNote.reasons?.length && (
                    <ul className="list-disc pl-4">
                      {publishNote.reasons.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  )}
                </>
              ) : undefined
            }
          />
        )}
        <ToastViewport className={askAiBoxShown ? 'max-lg:bottom-[calc(var(--sys-space-unit)*5+var(--phone-ask-ai,0px))]' : 'max-md:bottom-16'} />
        </TranslationSyncContext.Provider>
        </ReviewProposalContext.Provider>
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

/** The YouTube videos a study's questions show. */
const youtubeIds = (a: Activity): string[] => a.questions.flatMap((q) => (q.stimulus?.youtube ? [q.stimulus.youtube.id] : []))
