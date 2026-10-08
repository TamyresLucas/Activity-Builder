import { useRef, useState } from 'react'
import { ChatInput, FileAttachment, ProjectSelector } from '@discuss-ds/ui'

const SAMPLE_TEXT = 'I want to understand why our subscribers stay with us instead of switching to a competing meal kit service'
const SAMPLE_FILE = { name: '_712020a30cd77748de4da1bbf42cf9fbf1d622-Design MD Research-110826-200546 (1).pdf', type: 'PDF' }

interface Props {
  /** Names of existing projects the selector can pick. */
  projects: string[]
}

/** The "New activity" start screen: describe what you want to learn, or attach a file. */
export function NewActivityScreen({ projects }: Props) {
  const [text, setText] = useState(SAMPLE_TEXT)
  const [file, setFile] = useState<{ name: string; type: string } | null>(SAMPLE_FILE)
  const [project, setProject] = useState<string | undefined>()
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
            if (picked) setFile({ name: picked.name, type: (picked.name.split('.').pop() ?? 'file').toUpperCase() })
          }}
        />
        <ChatInput
          value={text}
          onValueChange={setText}
          placeholder="Describe what you are trying to learn…"
          aria-label="What are you trying to learn?"
          addLabel="Attach a file"
          onAdd={() => picker.current?.click()}
          attachments={file && <FileAttachment name={file.name} type={file.type} onRemove={() => setFile(null)} removeLabel={`Remove ${file.name}`} />}
          trailing={<ProjectSelector project={project} projects={projects} newProjectLabel="Program as written" onProjectChange={setProject} />}
        />
      </div>
    </main>
  )
}
