import { useState } from 'react'
import { Button, FileUploadItem, FileUploadZone, ToastInline } from '@discuss-ds/ui'
import { UploadSimple } from '@phosphor-icons/react'
import { formatBytes } from '../lib'
import { useStagedUpload } from './useStagedUpload'

/** The biggest recording that can be uploaded, and the formats: placeholders until the platform's own list is here (Tamy, 2026-12-31). */
const MAX_BYTES = 10 * 1024 ** 3
const FORMATS = ['mp4', 'mov', 'mp3', 'wav']

/** Why a file can't be uploaded as a recording, or null when it can. By its extension: browsers disagree on the types of audio files. */
export function recordingRefusal({ name, size }: Pick<File, 'name' | 'size'>): string | null {
  if (!FORMATS.includes(name.split('.').pop()!.toLowerCase())) return `${name} isn’t an MP4, MOV, MP3 or WAV file.`
  return size > MAX_BYTES ? `${name} is ${formatBytes(size)}. Recordings can be up to 10 GB.` : null
}

/** The Off-Platform Research card's upload area, the stimulus's own component, with its formats and limit in it (Tamy, 2026-12-31; it was a button). The upload is staged: nothing is sent or kept. */
export function UploadRecordings({ onUploaded }: { onUploaded: () => void }) {
  const { item, start } = useStagedUpload()
  const [refused, setRefused] = useState<string | null>(null)
  if (item) return <FileUploadItem {...item} />
  return (
    <div className="flex flex-col gap-2">
      <FileUploadZone
        // Looks like a ghost button, so it reads as something to tap (Tamy, 2026-12-31). A span: the whole zone is the file field's label, and a real button in it would take the tap.
        title={<Button asChild variant="ghost"><span>Upload a recording</span></Button>}
        hint="MP4, MOV, MP3 or WAV up to 10 GB"
        icon={<UploadSimple size={24} aria-hidden />}
        accept={FORMATS.map((f) => `.${f}`).join(',')}
        onFiles={([file]) => {
          if (!file) return
          const why = recordingRefusal(file)
          setRefused(why)
          if (!why) start(file, onUploaded)
        }}
      />
      {refused && (
        <ToastInline variant="destructive" role="alert" onClose={() => setRefused(null)} closeLabel="Dismiss">
          {refused}
        </ToastInline>
      )}
    </div>
  )
}
