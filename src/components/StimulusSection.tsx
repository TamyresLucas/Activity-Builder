import { useEffect, useRef, useState } from 'react'
import { Button, FileUploadItem, FileUploadZone, TabItem, TabNavigation, Tabs, TabsContent, ToastInline } from '@discuss-ds/ui'
import { Image, VideoCamera, YoutubeLogo } from '@phosphor-icons/react'
import { FEATURES } from '../features'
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

type Kind = StimulusData['kind']
/** What each tab's upload area says and takes. */
const UPLOADS = {
  image: { title: 'Upload an image or GIF', hint: 'PNG, JPEG or GIF up to 20 MB', types: IMAGE_TYPES, max: MAX_IMAGE_BYTES, icon: Image, formats: 'a PNG, JPEG or GIF', tooBig: 'Images and GIFs can be up to 20 MB.' },
  video: { title: 'Upload a video', hint: 'MP4, MOV or WebM up to 200 MB', types: VIDEO_TYPES, max: MAX_VIDEO_BYTES, icon: VideoCamera, formats: 'an MP4, MOV or WebM', tooBig: 'Videos can be up to 200 MB.' },
} as const

/** Why a file can't go in that tab, or null when it can. A file for the other tab says so. */
export function refusal(file: Pick<File, 'name' | 'type' | 'size'>, kind: Kind): string | null {
  const { types, max, formats, tooBig } = UPLOADS[kind]
  if (!types.includes(file.type)) {
    const other = kind === 'image' ? 'video' : 'image'
    return UPLOADS[other].types.includes(file.type) ? `${file.name} is ${other === 'video' ? 'a video' : 'an image'}. Add it in the ${other === 'video' ? 'Video' : 'Image'} tab.` : `${file.name} isn’t ${formats} file.`
  }
  return file.size > max ? `${file.name} is ${formatBytes(file.size)}. ${tooBig}` : null
}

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
 * With none yet, an Image and a Video tab, each with an upload area of its own (Tamy, 2026-12-31; one area took both).
 */
export function StimulusSection({ stimulus, onChange }: Props) {
  const [upload, setUpload] = useState<Upload | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const [linking, setLinking] = useState(false)
  const [kind, setKind] = useState<Kind>('image')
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
    const why = refusal(file, kind)
    if (why) return setRefused(why)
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
      <Tabs
        value={kind}
        onValueChange={(v) => {
          setKind(v as Kind)
          setRefused(null)
        }}
        className="flex flex-col gap-3"
      >
        {/* The Summary's tabs. Tablets and phones: half the width each, as tall as the buttons (Tamy, 2026-12-31). */}
        <TabNavigation aria-label="Type of stimulus" className="self-start max-lg:w-full">
          <TabItem value="image" className="max-lg:h-10 max-lg:flex-1">Image</TabItem>
          <TabItem value="video" className="max-lg:h-10 max-lg:flex-1">Video</TabItem>
        </TabNavigation>
        {(['image', 'video'] as const).map((k) => (
          <TabsContent key={k} value={k} className="mt-0">
            <StimulusUpload kind={k} onFile={start} onLink={() => setLinking(true)} />
          </TabsContent>
        ))}
      </Tabs>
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

/** A tab's upload area. Videos can also be a YouTube link, off for the feature release (`youtubeLinks`). */
export function StimulusUpload({ kind, onFile, onLink }: { kind: Kind; onFile: (file: File) => void; onLink: () => void }) {
  const { title, hint, types, icon: Icon } = UPLOADS[kind]
  return (
    <div className="flex flex-col gap-2">
      <FileUploadZone title={title} hint={hint} icon={<Icon size={24} aria-hidden />} accept={types.join(',')} onFiles={([file]) => file && onFile(file)} />
      {/* Beside the zone, not inside it: the zone is a label, and a button in it would take every click on the zone. */}
      {kind === 'video' && FEATURES.youtubeLinks && (
        <Button variant="ghost" size="sm" className="self-start" onClick={onLink}>
          <YoutubeLogo size={16} aria-hidden />
          Add a YouTube link
        </Button>
      )}
    </div>
  )
}
