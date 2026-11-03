import { useRef, useState } from 'react'
import { ChatChoices, ChatInput, ChatOption, FileAttachment } from '@discuss-ds/ui'
import { readIntakeFile } from '../lib'
import type { IntakeFile, IntakeMode } from '../ai/intake'
import { AutoManualSelect, type AutoManual } from './AutoManualSelect'

interface Props {
  /** The researcher sent their message (and file), and chose how the AI treats their wording. */
  onStart: (text: string, file: IntakeFile | null, mode: IntakeMode) => void
  /** The researcher picked a path that starts with the assistant speaking (thinking it through together, or having it draft the questions). */
  onOpen: (path: 'shape' | 'draft') => void
}

const MODE_DESCRIPTIONS: Record<AutoManual, string> = {
  manual: 'Builds your questions as written and asks about gaps',
  auto: 'Fills in gaps and suggests better wording',
}

/** Manual = program as written and ask; Auto = infer and review. Approved wording is only ever changed with the researcher's say-so. */
export function ModeSelect({ value, onChange }: { value: IntakeMode; onChange: (mode: IntakeMode) => void }) {
  return <AutoManualSelect value={value === 'review' ? 'auto' : 'manual'} onChange={(v) => onChange(v === 'auto' ? 'review' : 'as-written')} descriptions={MODE_DESCRIPTIONS} />
}

/** The "New activity" start screen: describe what you want to learn, or attach a file. */
export function NewActivityScreen({ onStart, onOpen }: Props) {
  // A blank slate: nothing is typed or attached until the researcher does it.
  const [text, setText] = useState('')
  const [file, setFile] = useState<IntakeFile | null>(null)
  // Safe by default: wording only changes when the researcher picks review and improve, and then approves a suggestion.
  // The Manual / Auto switch is hidden for now (2026-11-02), so the mode stays Manual.
  const mode: IntakeMode = 'as-written'
  const picker = useRef<HTMLInputElement>(null)
  /** The researcher said they have questions: the box asks for them. */
  const [pasting, setPasting] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const focusBox = () => window.setTimeout(() => box.current?.querySelector('textarea')?.focus(), 0)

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
        <div ref={box}>
          <ChatInput
            value={text}
            onValueChange={setText}
            placeholder={pasting ? 'Paste your questions, one per line…' : 'Describe what you are trying to learn, or ask me anything…'}
            aria-label="What are you trying to learn?"
            addLabel="Attach a file"
            onAdd={() => picker.current?.click()}
            onSubmit={(value) => onStart(value, file, mode)}
            attachments={file && <FileAttachment name={file.name} type={file.type} onRemove={() => setFile(null)} removeLabel={`Remove ${file.name}`} />}
            choices={
              // Ways to start: the researcher can also just type. Gone once something is typed or attached.
              text.trim() || file ? undefined : (
                <ChatChoices title="Or pick a way to start">
                  <ChatOption title="Help me shape my research" description="Think it through with the AI: ask questions, brainstorm, get ideas." onClick={() => onOpen('shape')} />
                  <ChatOption title="Draft the questions for me" description="Say what you want to learn and who it’s for; the AI drafts the questions." onClick={() => onOpen('draft')} />
                  <ChatOption
                    title="I have my questions"
                    description="Paste them, and the AI drafts the goal and objectives around them."
                    onClick={() => {
                      setPasting(true)
                      focusBox()
                    }}
                  />
                  <ChatOption title="Use a document" description="Attach a brief or discussion guide; the AI extracts the questions and the plan." onClick={() => picker.current?.click()} />
                </ChatChoices>
              )
            }
          />
        </div>
      </div>
    </main>
  )
}
