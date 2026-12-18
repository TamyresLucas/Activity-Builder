import { useEffect, useRef, useState } from 'react'
import { FileUploadItem, FileUploadZone } from '@discuss-ds/ui'
import { Image } from '@phosphor-icons/react'
import { formatBytes, readStimulus } from '../lib'
import { Stimulus } from './questions/Stimulus'
import type { Stimulus as StimulusData } from '../types'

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
    <FileUploadZone
      title="Upload an image or a video"
      // Where the stimulus appears was unclear (feedback, 2026-11-05): it is shown with this question, whatever its type.
      // GIF and more video formats added at the design review (2026-12-18).
      hint="MP4, MOV, WebM, PNG, JPEG and GIF. Respondents see it with this question, open-ended or closed."
      icon={<Image size={24} aria-hidden />}
      accept="video/mp4,video/quicktime,video/webm,image/png,image/jpeg,image/gif"
      onFiles={([file]) => file && start(file)}
    />
  )
}
