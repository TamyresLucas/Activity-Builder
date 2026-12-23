import { withBackground } from '../background'
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { backfillObjectives, needsObjectives } from '../ai/objectives'
import { IMPROVED_Q8, issuesSeedActivity, newId, seedActivities, seedActivityFor, usabilitySeedActivity, withThirdFollowUp } from '../data/seed'
import { canPublish, draftReasons, draftVersion, publishRecord, studyStatus, type StudyStatus } from '../studyStatus'
import { DEFAULT_CAPTION } from '../lib'
import { templateLeadIn } from '../ai/videoLeadIn'
import { keepOnly, videoUrl, videoUrlNow } from '../videoStore'
import { addInferredProfile, validSelection } from '../projectAudiences'
import { DEFAULT_QUESTION_MINUTES } from '../methods'
import { DEFAULT_OPTIONS } from '../options'
import { isResearchTypeId } from '../researchTypes'
import { creationChatTitle, withCreationChat } from './creationChat'
import { activityReducer, type ActivityAction, type ActivityState } from './activityReducer'
import { fitName, type Activity, type Question, type Stimulus } from '../types'

/** v1 held a single activity; v2 holds one activity per study type. */
const LEGACY_KEY = 'activity-builder:activity:v1'
const STORAGE_KEY = 'activity-builder:activities:v3'
/** The studies deleted from the Overview (Tamy, 2026-12-04): the samples are rebuilt on every load, so a deleted sample is kept out by id. */
const DELETED_KEY = 'activity-builder:deleted:v1'
const deletedIds = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(DELETED_KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

/** Stimuli saved before they carried a file get a kind from their name; a video's object URL doesn't outlive the session. */
/** A chat review note that was not matched to its question is dropped: it may belong to the question before or after it. */
const withoutUnverifiedReview = (q: Question): Question => (q.reviewNote && !q.reviewVerified ? { ...q, reviewNote: undefined, reviewSuggestion: undefined, reviewTitle: undefined, reviewQuote: undefined, reviewReplacement: undefined } : q)

const OLD_SAMPLE_AD_CAPTION = 'Watch this short ad'

function restoreStimulus(q: Question): Question {
  const s = q.stimulus as Partial<Stimulus> | undefined
  if (!s?.name) return q.stimulus ? { ...q, stimulus: undefined } : q
  const kind = s.kind ?? (/\.(mp4|mov|webm)$/i.test(s.name) ? 'video' : 'image')
  // A video kept in this browser gets its object URL back from the store (at once when made this session, else once read: useActivity).
  const url = s.url?.startsWith('blob:') ? (s.local ? videoUrlNow(s.local) : undefined) : s.url
  // A saved Decision Drivers sample whose ad still has its old caption gets the video lead-in template, as the sample now does (Tamy, 2026-12-22); a caption the researcher changed stays.
  const sampleAd = kind === 'video' && /\/samples\/meal-kit-ad\.webm$/.test(url ?? '') && s.caption === OLD_SAMPLE_AD_CAPTION
  const caption = sampleAd ? templateLeadIn(8) : (s.caption ?? DEFAULT_CAPTION[kind])
  const size = sampleAd && s.size === '237KB' ? '187KB' : (s.size ?? '')
  return { ...q, stimulus: { name: s.name, size, kind, url, ...(s.youtube?.id ? { youtube: s.youtube } : {}), ...(s.local ? { local: s.local } : {}), caption } }
}

/**
 * A Description item from a study saved before descriptions were removed (Tamy, 2026-12-14) becomes an open-end question with the same text and stimulus, so nothing is lost; the
 * quality check flags it if it doesn't read as a question. A ranking question, out of scope since 2026-12-14 (Tamy), becomes Select multiple with the same options.
 */
const withoutDescription = (q: Question): Question =>
  (q.kind as string) === 'description' ? { ...q, kind: 'open-end' } : (q.kind as string) === 'ranking' ? { ...q, kind: 'select-multiple' } : q

/** The Decision Drivers sample saved before Auto improved its question 8 gets that improvement (and its Inferred tag), as long as the question is still the researcher's original. */
function withSampleImprovement(a: Activity): Activity {
  if (a.id !== 'ai-interview' || a.improvements) return a
  const q = a.questions.find((x) => x.id === 'q7')
  if (!q || q.text !== IMPROVED_Q8.original) return a
  return { ...a, improvements: { 'q:q7:text': IMPROVED_Q8 }, questions: a.questions.map((x) => (x.id === 'q7' ? { ...x, text: IMPROVED_Q8.improved } : x)) }
}

/** Fills in fields that activities saved by older versions don't have, from the sample for the activity's method. */
export function restore(saved: Activity): Activity {
  const seed = seedActivityFor(saved.method ?? 'ai-interview')
  // A sample's conversation that is still only the one the app wrote for it (every message's id starts with "creation-"; nothing the researcher said in the builder chat since) is
  // written again, so it follows the current New study flow (Tamy, 2026-12-01): from the sample's own one (the Auto mode one) or reconstructed (`withCreationChat`).
  const own = [...seedActivities(), issuesSeedActivity()].find((a) => a.id === saved.id)?.creationChat
  const reconstructed = !!saved.creationChat?.length && saved.creationChat.every((m) => m.id.startsWith('creation-'))
  // The sample's conversation is being replaced by a different one now (not on every load): a sample imported from a file then gets its import's Inferred tags with it, once, so a tag
  // the researcher confirmed since never comes back.
  const refreshed = !!own && (!saved.creationChat?.length || reconstructed) && own.map((m) => m.text).join('\n') !== (saved.creationChat ?? []).map((m) => m.text).join('\n')
  // The sample with deliberate issues was once named "Needs Review: …"; the label is gone from the name of a saved copy too.
  const sampled = withSampleImprovement(saved)
  const named = saved.id === 'ai-interview-issues' ? { ...saved, name: saved.name.replace(/^Needs Review:\s*/, ''), ...(saved.creationChat ? { creationChat: saved.creationChat.map((m) => ({ ...m, text: m.text.replace('Needs Review: ', '') })) } : {}) } : sampled
  // Older saves hold the list as `inferredBrief`.
  const { inferredBrief: older, ...current } = named as Activity & { inferredBrief?: Activity['inferred'] }
  const seeded = [...seedActivities(), issuesSeedActivity()].find((a) => a.id === saved.id)
  const sampleBackground = !!seeded?.backgroundFiles && !saved.backgroundFiles && saved.backgroundContext === undefined
  const brief = sampleBackground ? [...new Set([...(current.inferred ?? older ?? []), 'background' as const])] : (current.inferred ?? older)
  return withCreationChat(withBackground({
    ...current,
    // The sample's example documents come back to a saved copy of it.
    ...(seeded?.backgroundFiles && !saved.backgroundFiles ? { backgroundFiles: seeded.backgroundFiles, backgroundContext: saved.backgroundContext ?? seeded.backgroundContext } : {}),
    inferred: brief?.length ? brief : undefined,
    // A sample imported from a file (Subscriber Study) says so on a saved copy too, with what the AI wrote because the file did not have it.
    ...(seeded?.importedFrom && (!saved.importedFrom || refreshed) ? { importedFrom: seeded.importedFrom, ...(refreshed ? { inferred: seeded.inferred } : {}) } : {}),
    ...(own && (!saved.creationChat?.length || reconstructed) ? { creationChat: own } : reconstructed ? { creationChat: undefined } : {}),
    questions: current.questions.map((q) => restoreStimulus(withoutUnverifiedReview(withoutDescription({ ...q, minutes: q.minutes ?? DEFAULT_QUESTION_MINUTES })))),
    goodbye: saved.goodbye ?? seed.goodbye,
    method: saved.method ?? seed.method,
    // A study saved with a consent form file asks for consent once that is a setting (Tamy, 2026-12-01).
    options: { ...DEFAULT_OPTIONS, ...saved.options, ...(saved.consentForm && saved.options?.requireConsent === undefined ? { requireConsent: true } : {}) },
    // Every activity has a research type: one saved before the type existed is Not sure.
    researchType: saved.researchType && isResearchTypeId(saved.researchType) ? saved.researchType : 'unknown',
    welcomeMinutes: saved.welcomeMinutes ?? seed.welcomeMinutes,
    goodbyeMinutes: saved.goodbyeMinutes ?? seed.goodbyeMinutes,
    redirectUrl: saved.redirectUrl ?? seed.redirectUrl,
    collectInterest: saved.collectInterest ?? seed.collectInterest,
    // The audience is a profile of the project: a study saved with its own wording of it (or with a profile the project no longer has) gets that wording as a profile, as if it came from the project's settings.
    ...(validSelection(saved.audienceSelection) || !saved.audienceDescription?.trim() ? {} : { audienceSelection: addInferredProfile(saved.audienceDescription).id }),
    welcomeTitle: saved.welcomeTitle ?? seed.welcomeTitle,
    goodbyeTitle: saved.goodbyeTitle ?? seed.goodbyeTitle,
  }))
}

interface Store {
  currentId: string
  activities: Record<string, Activity>
  /** Activity ids in display order: the samples first, then the ones created from the New activity flow. */
  order: string[]
}

/** The sample activities (one per study type) every store starts with, in display order. */
/** The per-method samples, then the one with deliberate issues. */
// Only AI interviews are offered for now (the other research methods are hidden in the first release).
const allSeeds = () => [...seedActivities(), issuesSeedActivity(), usabilitySeedActivity()].filter((a) => a.method === 'ai-interview').map((a) => withCreationChat(withBackground(a)))
const SEED_IDS = allSeeds().map((a) => a.id)

function load(): Store {
  const activities: Record<string, Activity> = Object.fromEntries(allSeeds().map((a) => [a.id, a]))
  let currentId = SEED_IDS[0]
  const order = [...SEED_IDS]
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const saved = JSON.parse(raw) as { currentId?: string; activities?: Activity[] }
      for (const a of saved.activities ?? []) {
        if (a.method && a.method !== 'ai-interview') continue
        // The usability test study used to be a no-follow-ups copy of Decision Drivers (replaced 2026-12-18 by Home Coffee Habits).
        if (a.id === 'ai-interview-usability') continue
        // Home Coffee Habits saved before it was kept to three questions (Tamy, 2026-12-23) comes back as the sample.
        if (a.id === 'ai-interview-coffee' && !a.questions?.some((x) => x.id === 'c7')) continue
        // Decision Drivers saved before it had every question type and its stimuli (Tamy, 2026-12-18) comes back as the sample.
        if (a.id === 'ai-interview' && !a.questions?.some((x) => x.id === 'q10')) continue
        activities[a.id] = restore(withThirdFollowUp(a))
        if (!order.includes(a.id)) order.push(a.id)
      }
      if (saved.currentId && saved.currentId in activities) currentId = saved.currentId
    } else {
      const legacy = localStorage.getItem(LEGACY_KEY)
      if (legacy) {
        // The single activity saved before there were several becomes the one for its method.
        const migrated = restore(JSON.parse(legacy) as Activity)
        migrated.id = migrated.method
        activities[migrated.id] = migrated
        currentId = migrated.id
      }
    }
  } catch {
    /* storage unavailable or corrupt — fall back to the samples */
  }
  const gone = new Set(deletedIds())
  for (const id of gone) delete activities[id]
  const kept = order.filter((id) => !gone.has(id) && id in activities)
  // Every study can't be deleted (the Overview keeps the last one), but an old save might say so: the samples come back.
  if (!kept.length) return { currentId: SEED_IDS[0], activities: Object.fromEntries(allSeeds().map((a) => [a.id, a])), order: [...SEED_IDS] }
  if (!kept.includes(currentId)) currentId = kept[0]
  return { currentId, activities, order: kept }
}

/** What the shared chat needs to know about each activity. */
export interface ChatSource {
  id: string
  /** The name of the conversation that led to the activity. */
  title: string
  creationChat?: Activity['creationChat']
}

export interface ActivityListItem {
  id: string
  name: string
  method: Activity['method']
  /** What the study is about, and the project it belongs to: the New study chat bases its quick topic choices on the project's other studies. */
  goal: string
  projectName: string
  /** Last edit, for the project Overview's Asynchronous Studies list (newest first). */
  updatedAt: string
  /** Draft, Published or Complete (`studyStatus`), and what keeps it from being published. */
  status: StudyStatus
  draftReasons: string[]
  /** The draft version a published study's edits made (`draftVersion`), or null. */
  draftVersion: number | null
  /** Publish is offered for it (`canPublish`). */
  canPublish: boolean
  /** When it closes (ISO), or '' for no end date: the Overview's End Date column. */
  endDate: string
}

export function useActivity() {
  const [store] = useState(load)
  const [state, dispatch] = useReducer(activityReducer, store, (s): ActivityState => ({ activity: s.activities[s.currentId], past: [] }))
  // The other activities, kept beside the one being edited (which lives in the reducer).
  const [others, setOthers] = useState(store.activities)
  const [order, setOrder] = useState(store.order)
  // What the backfill below reads when it runs (it outlives the render that started it).
  const current = useRef(state.activity)
  current.current = state.activity
  const othersNow = useRef(others)
  othersNow.current = others
  const orderNow = useRef(order)
  orderNow.current = order
  const running = useRef(false)
  const tried = useRef(new Set<string>())
  // Videos kept in this browser that no saved study refers to any more are removed, once per load.
  useEffect(() => {
    void keepOnly(new Set(Object.values(store.activities).flatMap((a) => a.questions.flatMap((q) => (q.stimulus?.local ? [q.stimulus.local] : [])))))
  }, [store])
  // The open study's videos kept in this browser get their object URLs back; a video whose file is gone (browser data cleared) stays without one.
  useEffect(() => {
    for (const q of state.activity.questions) {
      const key = q.stimulus?.local
      if (!key || q.stimulus?.url) continue
      void videoUrl(key).then((url) => url && dispatch({ type: 'SET_STIMULUS_URL', id: q.id, local: key, url }))
    }
  }, [state.activity.id, state.activity.questions])

  // Every study that has no learning objectives gets the ones the AI writes, whatever mode it was made in (the researcher confirms or rewrites them: they are tagged Inferred). It runs
  // once the app is open and again when another study is opened or added, one study at a time, and does nothing while no model answers.
  useEffect(() => {
    if (running.current) return
    running.current = true
    const list = () => orderNow.current.map((id) => (id === current.current.id ? current.current : othersNow.current[id])).filter(Boolean)
    const apply = (id: string, actions: ActivityAction[]) => {
      if (id === current.current.id) return actions.forEach((a) => dispatch(a))
      // A study that is not open is updated where it is kept, and saved.
      let next = othersNow.current[id]
      for (const a of actions) next = activityReducer({ activity: next, past: [] }, a).activity
      const all = { ...othersNow.current, [id]: next }
      othersNow.current = all
      setOthers(all)
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ currentId: current.current.id, activities: orderNow.current.map((x) => (x === current.current.id ? current.current : all[x])) }))
      } catch {
        /* ignore quota / private-mode errors */
      }
    }
    const pass = async (): Promise<void> => {
      const done = await backfillObjectives({ list, apply, tried: tried.current })
      // A study opened or added while the AI was reading is the next one; nothing is asked twice (tried studies are skipped).
      if (done && list().some((a) => needsObjectives(a) && !tried.current.has(a.id))) await pass()
    }
    void pass().finally(() => {
      running.current = false
    })
  }, [state.activity.id, order.length])

  /** The browser refused the last save (storage full, or blocked): the top bar says so instead of "Edited just now" (auto-save handoff, 2026-12-08: a refused save was silent). */
  const [saveFailed, setSaveFailed] = useState(false)
  const othersRef = useRef(others)
  othersRef.current = others
  const orderRef = useRef(order)
  orderRef.current = order
  /** Writes every study now, the open one as it is this moment; false when the browser refuses. */
  const write = (activity: Activity, all: Record<string, Activity>, ids: string[]): boolean => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ currentId: activity.id, activities: ids.map((id) => (id === activity.id ? activity : all[id])) }))
      return true
    } catch {
      return false
    }
  }
  /** Saves at once, without waiting for a render: for the page closing or reloading, after the open field was committed. */
  const saveNow = useCallback(() => {
    write(current.current, othersRef.current, orderRef.current)
  }, [])

  useEffect(() => {
    const all = { ...others, [state.activity.id]: state.activity }
    setOthers((prev) => (prev[state.activity.id] === state.activity ? prev : { ...prev, [state.activity.id]: state.activity }))
    const saved = write(state.activity, all, order)
    setSaveFailed((was) => (was === !saved ? was : !saved))
    // `others` is only read to fill in the activities that aren't being edited.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.activity])

  const switchTo = useCallback(
    (id: string) => {
      const target = others[id]
      if (target && id !== state.activity.id) dispatch({ type: 'LOAD_ACTIVITY', activity: target })
    },
    [others, state.activity.id],
  )

  /** Adds a newly created activity and opens it. */
  const addActivity = useCallback((activity: Activity) => {
    setOthers((prev) => ({ ...prev, [activity.id]: activity }))
    setOrder((prev) => (prev.includes(activity.id) ? prev : [...prev, activity.id]))
    dispatch({ type: 'LOAD_ACTIVITY', activity })
  }, [])

  /** Adds an activity without opening it: a study whose build finished after the researcher left the building screen (Tamy, 2026-12-02). Saved at once. */
  const storeActivity = useCallback((activity: Activity) => {
    const all = { ...othersNow.current, [activity.id]: activity }
    othersNow.current = all
    setOthers(all)
    const order = orderNow.current.includes(activity.id) ? orderNow.current : [...orderNow.current, activity.id]
    orderNow.current = order
    setOrder(order)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ currentId: current.current.id, activities: order.map((x) => (x === current.current.id ? current.current : all[x])) }))
    } catch {
      /* ignore quota / private-mode errors */
    }
  }, [])

  /** Saves every study as they are now (the open one from the reducer), after a change to one that is not open. */
  const persist = (all: Record<string, Activity>, order: string[]) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ currentId: current.current.id, activities: order.map((x) => (x === current.current.id ? current.current : all[x])) }))
    } catch {
      /* ignore quota / private-mode errors */
    }
  }

  /** Changes a study's details, open or not (the Overview's rename and Set study as completed): the open one through the reducer, any other where it is kept, and saved. */
  const updateStudy = useCallback((id: string, updates: Extract<ActivityAction, { type: 'UPDATE_META' }>['updates']) => {
    if (id === current.current.id) return dispatch({ type: 'UPDATE_META', updates })
    const target = othersNow.current[id]
    if (!target) return
    const next = activityReducer({ activity: target, past: [] }, { type: 'UPDATE_META', updates }).activity
    const all = { ...othersNow.current, [id]: next }
    othersNow.current = all
    setOthers(all)
    persist(all, orderNow.current)
  }, [])

  /** Renames a study, open or not (the Overview's studies table, Tamy 2026-11-28). */
  const renameActivity = useCallback((id: string, name: string) => updateStudy(id, { name }), [updateStudy])

  /**
   * Publishes a study, open or not (Publish in the top bar or the Overview's More menu, Tamy 2026-12-14): a Draft becomes Published as version 1; a published study's draft version
   * becomes its published version.
   */
  const publishActivity = useCallback((id: string) => {
    const target = id === current.current.id ? current.current : othersNow.current[id]
    if (target && canPublish(target)) updateStudy(id, { published: publishRecord(target) })
  }, [updateStudy])

  /** Moves a Complete study back to a Draft from the Overview's More menu (Set as Draft, Tamy 2026-12-14): neither complete nor published any more. */
  const draftActivity = useCallback((id: string) => updateStudy(id, { completedAt: undefined, published: undefined }), [updateStudy])

  /** Sets a study as complete from the Overview's More menu (Tamy, 2026-12-04). */
  const completeActivity = useCallback((id: string) => updateStudy(id, { completedAt: new Date().toISOString() }), [updateStudy])

  /**
   * Duplicates a study from the Overview's More menu (Tamy, 2026-12-04): a copy named "Copy of …", listed right after it, not opened. It starts again as a Draft (never Published or Completed),
   * without the original's chat.
   */
  const duplicateActivity = useCallback((id: string) => {
    const source = id === current.current.id ? current.current : othersNow.current[id]
    if (!source) return
    const now = new Date().toISOString()
    const copy: Activity = { ...structuredClone(source), id: `activity-${newId()}`, name: fitName(`Copy of ${source.name}`) || source.name, completedAt: undefined, published: undefined, creationChat: undefined, updatedAt: now }
    const all = { ...othersNow.current, [copy.id]: copy }
    othersNow.current = all
    setOthers(all)
    const at = orderNow.current.indexOf(id)
    const order = [...orderNow.current.slice(0, at + 1), copy.id, ...orderNow.current.slice(at + 1)]
    orderNow.current = order
    setOrder(order)
    persist(all, order)
  }, [])

  /** Deletes a study from the Overview's More menu, after the researcher confirms (Tamy, 2026-12-04). The last study can't be deleted; deleting the open one opens the next. */
  const deleteActivity = useCallback((id: string) => {
    const order = orderNow.current.filter((x) => x !== id)
    if (!order.length || order.length === orderNow.current.length) return
    const { [id]: _gone, ...all } = othersNow.current
    othersNow.current = all
    setOthers(all)
    orderNow.current = order
    setOrder(order)
    try {
      localStorage.setItem(DELETED_KEY, JSON.stringify([...new Set([...deletedIds(), id])]))
    } catch {
      /* ignore */
    }
    if (id === current.current.id) {
      // The study opened in its place saves the list (the autosave runs on the new open study).
      const next = all[order[0]]
      current.current = next
      dispatch({ type: 'LOAD_ACTIVITY', activity: next })
    } else persist(all, order)
  }, [])

  const reset = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem(LEGACY_KEY)
    } catch {
      /* ignore */
    }
    window.location.reload()
  }, [])

  /** A study as saved, by id (the Overview's Preview opens it in the Respondent Experience). */
  const activityById = useCallback((id: string): Activity | undefined => (id === current.current.id ? current.current : othersNow.current[id]), [])

  const everyActivity = order.map((id) => (id === state.activity.id ? state.activity : others[id]))
  const activities: ActivityListItem[] = everyActivity.map((a) => ({ id: a.id, name: a.name, method: a.method, goal: a.goal, projectName: a.projectName, updatedAt: a.updatedAt, status: studyStatus(a), draftReasons: draftReasons(a), draftVersion: draftVersion(a), canPublish: canPublish(a), endDate: a.options.endDate ?? '' }))
  /** Every activity's chat title and the conversation that led to it: the shared chat lists them all. */
  const chatSources: ChatSource[] = everyActivity.map((a) => ({ id: a.id, title: creationChatTitle(a), creationChat: a.creationChat }))

  return {
    activity: state.activity,
    activities,
    activityById,
    chatSources,
    switchTo,
    addActivity,
    storeActivity,
    renameActivity,
    completeActivity,
    draftActivity,
    publishActivity,
    duplicateActivity,
    deleteActivity,
    canUndo: state.past.length > 0,
    /** The study as it was before the last change that can be undone (deleting, moving or retyping a question), for the chat assistant's undo. */
    lastBeforeChange: state.past[state.past.length - 1] as Activity | undefined,
    dispatch: dispatch as (action: ActivityAction) => void,
    reset,
    saveFailed,
    saveNow,
  }
}
