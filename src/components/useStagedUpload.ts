import { useEffect, useRef, useState } from 'react'
import { formatBytes } from '../lib'

/** Prototype timing: the upload "takes" 3 s, shows as complete for 1 s, then is done. */
const UPLOAD_MS = 3000
const COMPLETE_MS = 1000
const TICK_MS = 100

interface Upload {
  name: string
  size: string
  progress: number
  phase: 'uploading' | 'complete'
}

/** A chosen file's staged upload (progress, then complete), and what `FileUploadItem` needs to show it: nothing is sent anywhere. Leaving the page or panel abandons it. */
export function useStagedUpload() {
  const [upload, setUpload] = useState<Upload | null>(null)
  const timers = useRef<number[]>([])

  const stop = () => {
    timers.current.forEach((t) => {
      window.clearInterval(t)
      window.clearTimeout(t)
    })
    timers.current = []
  }
  useEffect(() => stop, [])

  const cancel = () => {
    stop()
    setUpload(null)
  }
  /** `onDone` runs once the upload was shown as complete; it can wait for the file (the upload shows until then). */
  const start = (file: File, onDone: () => void | Promise<void>) => {
    stop()
    const info = { name: file.name, size: formatBytes(file.size) }
    setUpload({ ...info, progress: 0, phase: 'uploading' })
    const began = Date.now()
    const tick = window.setInterval(() => {
      setUpload((u) => (u && u.phase === 'uploading' ? { ...u, progress: Math.min(99, ((Date.now() - began) / UPLOAD_MS) * 100) } : u))
    }, TICK_MS)
    const done = window.setTimeout(() => {
      window.clearInterval(tick)
      setUpload({ ...info, progress: 100, phase: 'complete' })
      timers.current.push(window.setTimeout(() => void Promise.resolve(onDone()).then(() => setUpload(null)), COMPLETE_MS))
    }, UPLOAD_MS)
    timers.current.push(tick, done)
  }

  const secondsLeft = upload ? Math.max(1, Math.ceil(((100 - upload.progress) / 100) * (UPLOAD_MS / 1000))) : 0
  const item = upload && {
    name: upload.name,
    size: upload.size,
    status: upload.phase,
    progress: upload.progress,
    timeLeft: `${secondsLeft} ${secondsLeft === 1 ? 'second' : 'seconds'} left`,
    onRemove: cancel,
  }
  return { item, start, cancel }
}
