import { useEffect, useState } from 'react'
import { Button, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Field, ImagePreview, Input } from '@discuss-ds/ui'
import { Plus } from '@phosphor-icons/react'
import { templateLeadIn } from '../ai/videoLeadIn'
import type { Stimulus } from '../types'
import { fetchVideoDetails, formatLength, parseYouTubeUrl, readVideoLength, type VideoDetails, type YouTubeLink } from '../youtube'

type Lookup =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'error'; message: string }
  | { state: 'found'; link: YouTubeLink; details: VideoDetails; seconds: number | null | undefined }

const MESSAGES = {
  'not-youtube': 'Paste a link to a YouTube video, for example youtube.com/watch?v=…',
  playlist: 'This is a playlist. Paste a link to one video: each question shows one.',
  unavailable: 'This video can’t be used. It may be private, removed or not allowed to play on other sites.',
  offline: 'We couldn’t reach YouTube. Check your connection and try again.',
} as const

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdd: (stimulus: Stimulus) => void
}

/**
 * Add a YouTube link (Tamy, 2026-12-18): the researcher pastes a link, the pop-up shows the video's thumbnail, title and length, and Add video puts
 * it on the question. One video per stimulus; a playlist or a video that can't play elsewhere is refused with what to do.
 */
export function YouTubeDialog({ open, onOpenChange, onAdd }: Props) {
  const [link, setLink] = useState('')
  const [lookup, setLookup] = useState<Lookup>({ state: 'idle' })

  useEffect(() => {
    if (!open) {
      setLink('')
      setLookup({ state: 'idle' })
    }
  }, [open])

  useEffect(() => {
    const text = link.trim()
    if (!text) {
      setLookup({ state: 'idle' })
      return
    }
    const parsed = parseYouTubeUrl(text)
    if (typeof parsed === 'string') {
      setLookup({ state: 'error', message: MESSAGES[parsed] })
      return
    }
    const abort = new AbortController()
    setLookup({ state: 'checking' })
    const timer = window.setTimeout(() => {
      fetchVideoDetails(parsed.id, abort.signal)
        .then((details) => {
          if (abort.signal.aborted) return
          if (!details) {
            setLookup({ state: 'error', message: MESSAGES.unavailable })
            return
          }
          setLookup({ state: 'found', link: parsed, details, seconds: undefined })
          // The length comes from YouTube's player; until it answers the pop-up says it is still reading it.
          void readVideoLength(parsed.id)
            .catch(() => null)
            .then((seconds) => !abort.signal.aborted && setLookup((l) => (l.state === 'found' && l.link.id === parsed.id ? { ...l, seconds } : l)))
        })
        .catch(() => !abort.signal.aborted && setLookup({ state: 'error', message: MESSAGES.offline }))
    }, 300)
    return () => {
      abort.abort()
      window.clearTimeout(timer)
    }
  }, [link])

  const add = () => {
    if (lookup.state !== 'found') return
    const { link: video, details, seconds } = lookup
    onAdd({
      kind: 'video',
      name: details.title,
      size: seconds ? formatLength(seconds) : '',
      url: details.thumbnail,
      youtube: { id: video.id, ...(video.start ? { start: video.start } : {}), ...(seconds ? { seconds: Math.round(seconds) } : {}) },
      // The template lead-in shows at once; the AI's, written from the title and the question, replaces it if the researcher hasn't edited it (EditQuestionPanel).
      caption: templateLeadIn(seconds ?? undefined),
    })
    onOpenChange(false)
  }

  const length = lookup.state === 'found' ? (lookup.seconds === undefined ? 'Reading the length…' : lookup.seconds ? formatLength(lookup.seconds) : 'Length unknown') : ''

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel="Cancel">
        <DialogHeader>
          <DialogTitle>Add a YouTube video</DialogTitle>
          <DialogDescription>Respondents watch it to the end before they answer.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              add()
            }}
          >
            <Field
              label="YouTube link"
              status={lookup.state === 'error' ? 'error' : undefined}
              message={lookup.state === 'error' ? lookup.message : undefined}
              description="Public or unlisted videos only. A link to a moment starts the video there."
            >
              {(control) => <Input {...control} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" autoFocus />}
            </Field>
            <div aria-live="polite" className="contents">
              {lookup.state === 'checking' && <p className="text-body-small text-muted-foreground">Finding the video…</p>}
              {lookup.state === 'found' && (
                <ImagePreview name={lookup.details.title} details={[length]}>
                  <img src={lookup.details.thumbnail} alt="" />
                </ImagePreview>
              )}
            </div>
          </form>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={add} disabled={lookup.state !== 'found'}>
            <Plus size={16} aria-hidden />
            Add video
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
