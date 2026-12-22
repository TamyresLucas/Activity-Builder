import { useEffect, useRef, useState } from 'react'
import { Button, FileUploadItem, FileUploadZone, ToastInline } from '@discuss-ds/ui'
import { Image, YoutubeLogo } from '@phosphor-icons/react'
import { formatBytes, readStimulus } from '../lib'
import { Stimulus } from './questions/Stimulus'
import type { Stimulus as StimulusData } from '../types'
import { YouTubeDialog } from './YouTubeDialog'

/** The competitors' limit for an image or GIF (Outset's 20 MB; Tamy, 2026-12-18: "use same limit as competitors"). */
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif']
/** Videos may be uploaded again (Tamy, 2026-12-22), kept in this browser with the study (src/videoStore.ts), up to this size. */
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm']

/** Prototype timing: the upload "takes" 3 s, shows as complete for 1 s, then becomes the media preview. */
const UPLOAD_MS = 3000
const COMPLETE_MS = 1000
const TICK_MS = 100

interface Upload {
  name: string
  size: string
  progress: number
  phase: 'uploading' | 'complete'
}

interface Props {
  stimulus: StimulusData | undefined
  onChange: (stimulus: StimulusData | undefined) => void
}

/**
 * The Stimulus section of the question settings. A chosen file goes through a staged upload (progress, then complete)
 * and only then becomes the question's stimulus, which is what puts the stimulus card on the question card.
 */
export function StimulusSection({ stimulus, onChange }: Props) {
  const [upload, setUpload] = useState<Upload | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const [linking, setLinking] = useState(false)
  const timers = useRef<number[]>([])

  const cancel = () => {
    timers.current.forEach((t) => {
      window.clearInterval(t)
      window.clearTimeout(t)
    })
    timers.current = []
  }
  // Leaving the question (the panel unmounts) abandons the upload.
  useEffect(() => cancel, [])

  const start = (file: File) => {
    cancel()
    // Images, GIFs and videos (MP4, MOV, WebM); a video can also be a YouTube link.
    const video = VIDEO_TYPES.includes(file.type)
    if (!video && !IMAGE_TYPES.includes(file.type)) {
      setRefused(`${file.name} isn’t a PNG, JPEG, GIF, MP4, MOV or WebM file.`)
      return
    }
    if (file.size > (video ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES)) {
      setRefused(video ? `${file.name} is ${formatBytes(file.size)}. Videos can be up to 200 MB.` : `${file.name} is ${formatBytes(file.size)}. Images and GIFs can be up to 20 MB.`)
      return
    }
    setRefused(null)
    const loaded = readStimulus(file)
    const info = { name: file.name, size: formatBytes(file.size) }
    setUpload({ ...info, progress: 0, phase: 'uploading' })
    const began = Date.now()
    const tick = window.setInterval(() => {
      setUpload((u) => (u && u.phase === 'uploading' ? { ...u, progress: Math.min(99, ((Date.now() - began) / UPLOAD_MS) * 100) } : u))
    }, TICK_MS)
    const done = window.setTimeout(() => {
      window.clearInterval(tick)
      setUpload({ ...info, progress: 100, phase: 'complete' })
      const finish = window.setTimeout(() => {
        void loaded.then((next) => {
          setUpload(null)
          onChange(next)
        })
      }, COMPLETE_MS)
      timers.current.push(finish)
    }, UPLOAD_MS)
    timers.current.push(tick, done)
  }

  if (stimulus) {
    return <Stimulus stimulus={stimulus} onRemove={() => onChange(undefined)} />
  }
  if (upload) {
    const secondsLeft = Math.max(1, Math.ceil(((100 - upload.progress) / 100) * (UPLOAD_MS / 1000)))
    return (
      <FileUploadItem
        name={upload.name}
        size={upload.size}
        status={upload.phase}
        progress={upload.progress}
        timeLeft={`${secondsLeft} ${secondsLeft === 1 ? 'second' : 'seconds'} left`}
        onRemove={() => {
          cancel()
          setUpload(null)
        }}
      />
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <FileUploadZone
        title="Upload an image, GIF or video"
        // Where the stimulus appears was unclear (feedback, 2026-11-05): it is shown with this question, whatever its type.
        hint="PNG, JPEG or GIF up to 20 MB, or MP4, MOV or WebM up to 200 MB. Respondents see it with this question, open-ended or closed."
        icon={<Image size={24} aria-hidden />}
        accept={[...IMAGE_TYPES, ...VIDEO_TYPES].join(',')}
        onFiles={([file]) => file && start(file)}
      />
      {/* Beside the zone, not inside it: the zone is a label, and a button in it would take every click on the zone. */}
      <Button variant="ghost" size="sm" className="self-start" onClick={() => setLinking(true)}>
        <YoutubeLogo size={16} aria-hidden />
        Add a YouTube link
      </Button>
      {refused && (
        <ToastInline variant="destructive" role="alert" onClose={() => setRefused(null)} closeLabel="Dismiss">
          {refused}
        </ToastInline>
      )}
      <YouTubeDialog
        open={linking}
        onOpenChange={setLinking}
        onAdd={(next) => {
          setRefused(null)
          onChange(next)
        }}
      />
    </div>
  )
}
