/**
 * YouTube links as video stimuli, with no API key (Tamy, 2026-12-18: a POC-only choice, so no Google key). The title and thumbnail come from
 * YouTube's public link preview (oEmbed), which also fails for a removed or private video; the length comes from YouTube's player, loaded out of
 * sight. Product discovery: "Activity Builder: product discovery", Deliverables > User journey and flows.
 */

export interface YouTubeLink {
  id: string
  /** Seconds the video starts at (a `t=` or `start=` in the link); kept so a link to a moment plays from it. */
  start?: number
}

export type LinkProblem = 'not-youtube' | 'playlist'

const ID = /^[\w-]{11}$/

function seconds(value: string | null): number | undefined {
  if (!value) return undefined
  if (/^\d+$/.test(value)) return Number(value) || undefined
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value)
  if (!m || !m[0]) return undefined
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) || undefined
}

/** Reads a YouTube video link (watch, youtu.be, Shorts, embed, live). One video per stimulus: a playlist link is refused, a video link that also names a playlist keeps the video. */
export function parseYouTubeUrl(raw: string): YouTubeLink | LinkProblem {
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`)
  } catch {
    return 'not-youtube'
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '')
  let id: string | null = null
  if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0]
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const [, first, second] = url.pathname.split('/')
    if (first === 'watch') id = url.searchParams.get('v')
    else if (['shorts', 'embed', 'live', 'v'].includes(first)) id = second ?? null
    else if (first === 'playlist') return 'playlist'
  } else return 'not-youtube'
  if (!id || !ID.test(id)) return url.searchParams.has('list') ? 'playlist' : 'not-youtube'
  const start = seconds(url.searchParams.get('t') ?? url.searchParams.get('start'))
  return start ? { id, start } : { id }
}

export const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`
export const thumbnailUrl = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`

/** "3:05" or "1:02:03". */
export function formatLength(total: number): string {
  const s = Math.round(total)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}

export interface VideoDetails {
  title: string
  thumbnail: string
}

/** The video's title and thumbnail from YouTube's public link preview. `null` when YouTube has no such public video (removed, private or a wrong id). */
export async function fetchVideoDetails(id: string, signal?: AbortSignal): Promise<VideoDetails | null> {
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(id))}`, { signal })
  if (!res.ok) return null
  const body = (await res.json()) as { title?: string; thumbnail_url?: string }
  return { title: body.title?.trim() || 'YouTube video', thumbnail: body.thumbnail_url ?? thumbnailUrl(id) }
}

/** Whether the video still plays for others: YouTube's link preview fails once it is removed or made private. A network error counts as playing, so being offline never blocks Publish. */
export async function videoStillPlays(id: string): Promise<boolean> {
  try {
    return (await fetchVideoDetails(id)) !== null
  } catch {
    return true
  }
}

// --- YouTube's IFrame player ---------------------------------------------------------------------------------------------------------------

interface YTPlayer {
  getDuration(): number
  playVideo(): void
  pauseVideo(): void
  mute(): void
  seekTo(seconds: number, allowSeekAhead: boolean): void
  destroy(): void
}
interface YTNamespace {
  Player: new (el: HTMLElement, options: Record<string, unknown>) => YTPlayer
}
declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

let api: Promise<YTNamespace> | null = null

/** Loads YouTube's IFrame player API once. */
export function loadPlayerApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  api ??= new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previous?.()
      if (window.YT) resolve(window.YT)
    }
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.onerror = () => {
      api = null
      reject(new Error('YouTube player unavailable'))
    }
    document.head.append(script)
  })
  return api
}

/**
 * The video's length in seconds, read from a muted player out of sight. If the player says 0 before playing, it plays muted for a moment and
 * reads again, then stops (Tamy, 2026-12-18: "find a way without an API"). `null` when it can't tell within the time allowed.
 */
export async function readVideoLength(id: string, timeoutMs = 8000): Promise<number | null> {
  const YT = await loadPlayerApi()
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:320px;height:180px;pointer-events:none'
  host.setAttribute('aria-hidden', 'true')
  const mount = document.createElement('div')
  host.append(mount)
  document.body.append(host)
  return new Promise((resolve) => {
    let player: YTPlayer | null = null
    let settled = false
    const finish = (value: number | null) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      try {
        player?.destroy()
      } catch {
        /* already gone */
      }
      host.remove()
      resolve(value)
    }
    const timer = window.setTimeout(() => finish(null), timeoutMs)
    const read = () => {
      const d = player?.getDuration() ?? 0
      if (d > 0) finish(d)
      return d > 0
    }
    player = new YT.Player(mount, {
      videoId: id,
      width: 320,
      height: 180,
      host: 'https://www.youtube-nocookie.com',
      playerVars: { mute: 1, controls: 0, playsinline: 1 },
      events: {
        onReady: () => {
          if (read()) return
          player?.mute()
          player?.playVideo()
        },
        onStateChange: () => {
          if (read()) player?.pauseVideo()
        },
        onError: () => finish(null),
      },
    })
  })
}

// --- Videos that no longer play ------------------------------------------------------------------------------------------------------------

/**
 * Video ids YouTube no longer serves (removed or made private), found when a study opens and at Publish. Kept outside the study so finding one
 * doesn't edit the study (a published study would get a draft version just from being checked); the researcher fixes it by replacing or
 * removing the video (Tamy, 2026-12-18: notify the researcher and block Publish until it's fixed).
 */
const dead = new Set<string>()
const listeners = new Set<() => void>()
let version = 0

export const isDeadVideo = (id: string) => dead.has(id)
export const subscribeDeadVideos = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const deadVideosVersion = () => version

/** Checks each video id and records which no longer play. Returns the ids that don't. */
export async function checkVideos(ids: string[], plays: (id: string) => Promise<boolean> = videoStillPlays): Promise<string[]> {
  const unique = [...new Set(ids)]
  const results = await Promise.all(unique.map(async (id) => [id, await plays(id)] as const))
  let changed = false
  for (const [id, ok] of results) {
    if (ok === dead.has(id)) {
      if (ok) dead.delete(id)
      else dead.add(id)
      changed = true
    }
  }
  if (changed) {
    version++
    listeners.forEach((l) => l())
  }
  return results.filter(([, ok]) => !ok).map(([id]) => id)
}
