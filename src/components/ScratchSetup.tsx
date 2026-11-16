import { useState } from 'react'
import { AIMiniAvatar, Button, Field, FileUploadItem, FileUploadZone, Input, Textarea } from '@discuss-ds/ui'
import { ArrowLeft, FileText } from '@phosphor-icons/react'
import { readIntakeFile } from '../lib'
import { withFile } from '../ai/attachedFile'
import { analyzeImport, type ImportReading } from '../scratchImport'
import { detailsProblems, EMPTY_SCRATCH_PLAN, planReady, type ScratchPlan } from '../scratchPlan'
import { NAME_LENGTH } from '../types'

interface Props {
  onCreate: (plan: ScratchPlan) => void
  /** Back: to the ways to create a study. */
  onBack: () => void
  /** The names of the project's studies: the name the AI reads from a file differs from them. */
  studyNames?: string[]
}

/** A required field's label: the name with a destructive asterisk (Tamy, 2026-11-12); the control carries aria-required for screen readers. */
function Required({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children} <span className="text-destructive-foreground" aria-hidden>*</span>
    </>
  )
}

/**
 * Create from scratch: one page, the name, goal and audience first and the file to import under them (2026-11-16) (Tamy, 2026-11-12, from Zolin's feedback in the 2026-11-10 meeting; it had four steps since 2026-11-09). The study name and research goal are required,
 * the audience profile and a file to import are optional. The button always reads Create study and stays disabled until the name and goal are filled in, also with a file
 * (Tamy, 2026-11-12). With a file, clicking it analyzes the file (`analyzeImport`, Tamy 2026-11-12: on Create study, not when it is attached): the audience fills the field if it was
 * left empty, and the builder opens with the file's questions and the learning objectives the AI read from it. The research method is Custom, picked later in Settings.
 */
export function ScratchSetup({ onCreate, onBack, studyNames }: Props) {
  const [plan, setPlan] = useState<ScratchPlan>(EMPTY_SCRATCH_PLAN)
  const [fileNote, setFileNote] = useState<string | undefined>()
  const [reading, setReading] = useState(false)
  const [analysis, setAnalysis] = useState<'running' | ImportReading | undefined>()

  const problems = detailsProblems(plan)
  // An empty required field only keeps Create study disabled; a problem with what was typed (too short, too long) shows under its field.
  const shown = (key: keyof typeof problems) => (plan[key].trim() ? problems[key] : undefined)
  const analyzed = analysis && analysis !== 'running' ? analysis : undefined
  const update = (changes: Partial<ScratchPlan>) => setPlan((p) => ({ ...p, ...changes }))

  const importFile = async (picked: File) => {
    setReading(true)
    setFileNote(undefined)
    setAnalysis(undefined)
    try {
      const read = await readIntakeFile(picked)
      const kept = withFile(undefined, read)[0]
      if (kept) update({ file: kept })
      else setFileNote(`I couldn’t read any text in ${picked.name}. Try a .docx, .txt or a PDF with selectable text.`)
    } finally {
      setReading(false)
    }
  }
  const removeFile = () => {
    setAnalysis(undefined)
    update({ file: undefined, questions: undefined, objectives: EMPTY_SCRATCH_PLAN.objectives })
  }

  const create = async () => {
    if (!planReady(plan)) return
    if (!plan.file) return onCreate({ ...plan, researchType: undefined })
    // With a file: read it now (once per file) and open the builder with its questions and objectives; the name and goal are the researcher's, the audience comes from it only if left empty.
    let read = analyzed
    if (!read) {
      setAnalysis('running')
      read = await analyzeImport(plan.file, undefined, studyNames)
      setAnalysis(read)
    }
    onCreate({ ...plan, audience: plan.audience.trim() ? plan.audience : read.audience, objectives: read.objectives, questions: read.questions, researchType: undefined })
  }

  return (
    <main className="flex min-h-0 flex-1 items-center justify-center px-6 py-4">
      <form
        className="flex max-h-full min-h-0 w-full max-w-150 flex-col gap-10"
        onSubmit={(e) => {
          e.preventDefault()
          void create()
        }}
      >
        {/* The title alone, aligned with the fields (Tamy, 2026-11-12: no support text, left-aligned). */}
        <h1 className="text-heading-h1 text-surface-foreground">Create from scratch</h1>
        {/* A page taller than the screen scrolls its fields and keeps the buttons in view; the scroll area has room around the fields for their focus outline (Tamy, 2026-11-09). */}
        <div className="-m-1 flex min-h-0 flex-col gap-8 overflow-y-auto p-1">
          <Field label={<Required>Study name</Required>} status={shown('name') ? 'error' : undefined} message={shown('name')}>
            {(control) => <Input {...control} aria-required autoFocus value={plan.name} maxLength={NAME_LENGTH.max} onChange={(e) => update({ name: e.target.value })} placeholder="For example “Checkout feedback”" />}
          </Field>
          <Textarea
            label={<Required>Research goal</Required>}
            aria-required
            rows={3}
            value={plan.goal}
            onChange={(e) => update({ goal: e.target.value })}
            placeholder="For example “Understand why customers abandon the checkout on mobile, so we can decide what to fix first.”"
            status={shown('goal') ? 'error' : undefined}
            message={shown('goal')}
          />
          {/* Optional (Zolin, 2026-11-10: only the name and goal are required). */}
          <Textarea
            label="Audience profile"
            rows={3}
            value={plan.audience}
            onChange={(e) => update({ audience: e.target.value })}
            placeholder="For example “Adults in the United States who shopped online in the last month”"
            status={shown('audience') ? 'error' : undefined}
            message={shown('audience')}
          />
          {/* The file to import, below the name, goal and audience (Tamy and Zolin, 2026-11-16; it came first since 2026-11-12), with no label above it; its title says it can be dragged in. */}
          <div className="flex flex-col gap-3">
            {plan.file ? (
              <FileUploadItem name={plan.file.name} status="complete" icon={<FileText size={24} aria-hidden />} onRemove={analysis === 'running' ? undefined : removeFile} removeLabel={`Remove ${plan.file.name}`} />
            ) : (
              <FileUploadZone
                title={
                  reading ? (
                    'Reading the file…'
                  ) : (
                    <>
                      {/* "click to upload" in the ghost button's label style, accent on hover (Tamy, 2026-11-12). */}
                      Drag a brief or discussion guide here, or <span className="text-ui-label text-surface-foreground transition-colors hover:text-accent-foreground">click to upload</span>
                    </>
                  )
                }
                hint="PDF, DOCX or TXT"
                icon={<FileText size={24} aria-hidden />}
                accept=".pdf,.docx,.txt,.md"
                disabled={reading}
                onFiles={([file]) => file && void importFile(file)}
              />
            )}
            {fileNote && <p className="text-body-small text-destructive-foreground">{fileNote}</p>}
            {analysis === 'running' && <AIMiniAvatar status="thinking" label="Analyzing your file…" />}
            {analyzed?.rulesOnly && <p className="text-body-small text-secondary-muted-foreground">No AI model answered, so only what could be read straight from the file is filled in.</p>}
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button type="button" variant="outline" onClick={onBack}>
            <ArrowLeft size={16} aria-hidden /> Back
          </Button>
          <Button type="submit" disabled={!planReady(plan) || reading || analysis === 'running'}>
            {analysis === 'running' ? 'Creating…' : 'Create study'}
          </Button>
        </div>
      </form>
    </main>
  )
}
