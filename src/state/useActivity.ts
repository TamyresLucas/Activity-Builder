import { useCallback, useEffect, useReducer, useState } from 'react'
import { issuesSeedActivity, seedActivities, seedActivityFor } from '../data/seed'
import { DEFAULT_CAPTION } from '../lib'
import { DEFAULT_QUESTION_MINUTES } from '../methods'
import { DEFAULT_OPTIONS } from '../options'
import { creationChatTitle, withCreationChat } from './creationChat'
import { activityReducer, type ActivityAction, type ActivityState } from './activityReducer'
import type { Activity, Question, Stimulus } from '../types'

/** v1 held a single activity; v2 holds one activity per research method. */
const LEGACY_KEY = 'activity-builder:activity:v1'
const STORAGE_KEY = 'activity-builder:activities:v2'

/** Stimuli saved before they carried a file get a kind from their name; a video's object URL doesn't outlive the session. */
function restoreStimulus(q: Question): Question {
  const s = q.stimulus as Partial<Stimulus> | undefined
  if (!s?.name) return q.stimulus ? { ...q, stimulus: undefined } : q
  const kind = s.kind ?? (/\.(mp4|mov|webm)$/i.test(s.name) ? 'video' : 'image')
  const url = s.url?.startsWith('blob:') ? undefined : s.url
  return { ...q, stimulus: { name: s.name, size: s.size ?? '', kind, url, caption: s.caption ?? DEFAULT_CAPTION[kind] } }
}

/** Fills in fields that activities saved by older versions don't have, from the sample for the activity's method. */
export function restore(saved: Activity): Activity {
  const seed = seedActivityFor(saved.method ?? 'ai-interview')
  // A sample that has its own conversation (the Auto mode one) replaces the one reconstructed for it before it had.
  const own = seedActivities().find((a) => a.id === saved.id)?.creationChat
  const reconstructed = saved.creationChat?.[0]?.id.startsWith('creation-')
  return withCreationChat({
    ...saved,
    ...(own && (!saved.creationChat?.length || reconstructed) ? { creationChat: own } : {}),
    questions: saved.questions.map((q) => restoreStimulus({ ...q, minutes: q.minutes ?? DEFAULT_QUESTION_MINUTES })),
    goodbye: saved.goodbye ?? seed.goodbye,
    method: saved.method ?? seed.method,
    options: { ...DEFAULT_OPTIONS, ...saved.options },
    // Every AI interview has a research type: one saved before the type existed is Not sure.
    ...((saved.method ?? seed.method) === 'ai-interview' ? { researchType: saved.researchType ?? 'unknown' } : {}),
    welcomeMinutes: saved.welcomeMinutes ?? seed.welcomeMinutes,
    goodbyeMinutes: saved.goodbyeMinutes ?? seed.goodbyeMinutes,
    redirectUrl: saved.redirectUrl ?? seed.redirectUrl,
    collectInterest: saved.collectInterest ?? seed.collectInterest,
    welcomeTitle: saved.welcomeTitle ?? seed.welcomeTitle,
    goodbyeTitle: saved.goodbyeTitle ?? seed.goodbyeTitle,
  })
}

interface Store {
  currentId: string
  activities: Record<string, Activity>
  /** Activity ids in display order: the samples first, then the ones created from the New activity flow. */
  order: string[]
}

/** The sample activities (one per research method) every store starts with, in display order. */
/** The per-method samples, then the one with deliberate issues. */
const allSeeds = () => [...seedActivities(), issuesSeedActivity()].map(withCreationChat)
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
        activities[a.id] = restore(a)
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
  return { currentId, activities, order }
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
}

export function useActivity() {
  const [store] = useState(load)
  const [state, dispatch] = useReducer(activityReducer, store, (s): ActivityState => ({ activity: s.activities[s.currentId], past: [] }))
  // The other activities, kept beside the one being edited (which lives in the reducer).
  const [others, setOthers] = useState(store.activities)
  const [order, setOrder] = useState(store.order)

  useEffect(() => {
    const all = { ...others, [state.activity.id]: state.activity }
    setOthers((prev) => (prev[state.activity.id] === state.activity ? prev : { ...prev, [state.activity.id]: state.activity }))
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ currentId: state.activity.id, activities: order.map((id) => all[id]) }))
    } catch {
      /* ignore quota / private-mode errors */
    }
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

  const reset = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem(LEGACY_KEY)
    } catch {
      /* ignore */
    }
    window.location.reload()
  }, [])

  const everyActivity = order.map((id) => (id === state.activity.id ? state.activity : others[id]))
  const activities: ActivityListItem[] = everyActivity.map((a) => ({ id: a.id, name: a.name, method: a.method }))
  /** Every activity's chat title and the conversation that led to it: the shared chat lists them all. */
  const chatSources: ChatSource[] = everyActivity.map((a) => ({ id: a.id, title: creationChatTitle(a), creationChat: a.creationChat }))

  return {
    activity: state.activity,
    activities,
    chatSources,
    switchTo,
    addActivity,
    canUndo: state.past.length > 0,
    dispatch: dispatch as (action: ActivityAction) => void,
    reset,
  }
}
