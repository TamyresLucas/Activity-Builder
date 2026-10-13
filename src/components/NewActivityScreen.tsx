import { useRef, useState } from 'react'
import { ChatInput, FileAttachment } from '@discuss-ds/ui'
import { readIntakeFile } from '../lib'
import type { IntakeFile, IntakeMode } from '../ai/intake'
import { AutoManualSelect, type AutoManual } from './AutoManualSelect'

const SAMPLE_TEXT = 'I want to understand why our subscribers stay with us instead of switching to a competing meal kit service'
const SAMPLE_FILE = { name: '_712020a30cd77748de4da1bbf42cf9fbf1d622-Design MD Research-110826-200546 (1).pdf', type: 'PDF' }

interface Props {
  /** The researcher sent their message (and file), and chose how the AI treats their wording. */
  onStart: (text: string, file: IntakeFile | null, mode: IntakeMode) => void
}

const MODE_DESCRIPTIONS: Record<AutoManual, string> = {
  manual: 'Your questions are built exactly as you wrote them, and I ask you to define anything missing. Nothing is reworded, reordered or critiqued.',
  auto: 'I fill in what is missing, and suggest better wording and extra questions. Nothing changes until you approve it.',
}

/** Manual = program as written and ask; Auto = infer and review. Approved wording is only ever changed with the researcher's say-so. */
export function ModeSelect({ value, onChange }: { value: IntakeMode; onChange: (mode: IntakeMode) => void }) {
  return <AutoManualSelect value={value === 'review' ? 'auto' : 'manual'} onChange={(v) => onChange(v === 'auto' ? 'review' : 'as-written')} descriptions={MODE_DESCRIPTIONS} />
}

/** The "New activity" start screen: describe what you want to learn, or attach a file. */
export function NewActivityScreen({ onStart }: Props) {
  const [text, setText] = useState(SAMPLE_TEXT)
  const [file, setFile] = useState<IntakeFile | null>(SAMPLE_FILE)
  // Safe by default: wording only changes when the researcher picks review and improve, and then approves a suggestion.
  const [mode, setMode] = useState<IntakeMode>('as-written')
  const picker = useRef<HTMLInputElement>(null)

  return (
    <main className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-6 py-4">
      <div className="flex w-full max-w-188 flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-heading-h1 text-surface-foreground">Let’s turn your questions into insights</h1>
          <p className="text-body-base text-secondary-muted-foreground">Describe what are you trying to learn, or attach your file.</p>
        </div>
        <input
          ref={picker}
          type="file"
          accept=".pdf,.doc,.docx,.txt"
          className="sr-only"
          tabIndex={-1}
          aria-label="Attach a file"
          onChange={(e) => {
            const picked = e.target.files?.[0]
            e.target.value = ''
            if (picked) void readIntakeFile(picked).then(setFile)
          }}
        />
        <ChatInput
          value={text}
          onValueChange={setText}
          placeholder="Describe what you are trying to learn…"
          aria-label="What are you trying to learn?"
          addLabel="Attach a file"
          onAdd={() => picker.current?.click()}
          onSubmit={(value) => onStart(value, file, mode)}
          attachments={file && <FileAttachment name={file.name} type={file.type} onRemove={() => setFile(null)} removeLabel={`Remove ${file.name}`} />}
          trailing={<ModeSelect value={mode} onChange={setMode} />}
        />
      </div>
    </main>
  )
}
