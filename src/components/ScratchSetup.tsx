import { useState } from 'react'
import { AIMiniAvatar, Button, Field, FileUploadItem, FileUploadZone, Input, StatCard, Textarea } from '@discuss-ds/ui'
import { ArrowLeft, FileText } from '@phosphor-icons/react'
import { readIntakeFile } from '../lib'
import { withFile } from '../ai/attachedFile'
import { blankActivity } from '../blankActivity'
import { estimateMinutes } from '../methods'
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

/** The numbers of a file's questions, as the builder's Summary shows a study's. */
function ImportStats({ reading }: { reading: ImportReading }) {
  const preview = blankActivity('Preview', 'unknown', '', { questions: reading.questions })
  const open = preview.questions.filter((q) => q.kind === 'open-end').length
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <StatCard variant="default" label="Questions" value={preview.questions.length} />
        <StatCard variant="default" label="Expected completion time" value={`${estimateMinutes(preview)} minutes`} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <StatCard variant="default" label="Open-ends" value={open} />
        <StatCard variant="default" label="Closed-ends" value={preview.questions.length - open} />
      </div>
    </div>
  )
}

/**
 * Create from scratch: one page (Tamy, 2026-11-12, from Zolin's feedback in the 2026-11-10 meeting; it had four steps since 2026-11-09). The study name and research goal are required,
 * the audience profile and a file to import are optional. A file is analyzed as soon as it is attached (`analyzeImport`): the name, goal and audience fill the fields the researcher left
 * empty, and the questions found show in the builder's stat cards. The button always reads Create study (Tamy, 2026-11-12) and opens the builder: with a file, its questions and the
 * learning objectives the AI read from it are already in the study. The research method is Custom, picked later in Settings.
 */
export function ScratchSetup({ onCreate, onBack, studyNames }: Props) {
  const [plan, setPlan] = useState<ScratchPlan>(EMPTY_SCRATCH_PLAN)
  // A problem is shown once the researcher tried to go on with it, not while they type.
  const [tried, setTried] = useState(false)
  const [fileNote, setFileNote] = useState<string | undefined>()
  const [reading, setReading] = useState(false)
  const [analysis, setAnalysis] = useState<'running' | ImportReading | undefined>()

  const problems = detailsProblems(plan)
  const shown = (key: keyof typeof problems) => (tried ? problems[key] : undefined)
  const analyzed = analysis && analysis !== 'running' ? analysis : undefined
  const update = (changes: Partial<ScratchPlan>) => setPlan((p) => ({ ...p, ...changes }))

  const analyze = async (file: NonNullable<ScratchPlan['file']>) => {
    setAnalysis('running')
    const read = await analyzeImport(file, undefined, studyNames)
    setAnalysis(read)
    // What the file says fills in what the researcher left empty (what they typed while it was read is kept); the objectives and questions go into the study.
    setPlan((p) =>
      p.file !== file
        ? p
        : {
            ...p,
            name: p.name.trim() ? p.name : read.name,
            goal: p.goal.trim() ? p.goal : read.goal,
            audience: p.audience.trim() ? p.audience : read.audience,
            objectives: read.objectives,
            questions: read.questions,
          },
    )
  }

  const importFile = async (picked: File) => {
    setReading(true)
    setFileNote(undefined)
    setAnalysis(undefined)
    try {
      const read = await readIntakeFile(picked)
      const kept = withFile(undefined, read)[0]
      if (kept) {
        update({ file: kept })
        void analyze(kept)
      } else setFileNote(`I couldn’t read any text in ${picked.name}. Try a .docx, .txt or a PDF with selectable text.`)
    } finally {
      setReading(false)
    }
  }
  const removeFile = () => {
    setAnalysis(undefined)
    update({ file: undefined, questions: undefined, objectives: EMPTY_SCRATCH_PLAN.objectives })
  }

  const create = () => {
    if (!planReady(plan)) return setTried(true)
    onCreate({ ...plan, researchType: undefined })
  }

  return (
    <main className="flex min-h-0 flex-1 items-center justify-center px-6 py-4">
      <form
        className="flex max-h-full min-h-0 w-full max-w-150 flex-col gap-10"
        onSubmit={(e) => {
          e.preventDefault()
          create()
        }}
      >
        <div className="flex flex-col gap-4">
          <h1 className="text-center text-heading-h1 text-surface-foreground">Create from scratch</h1>
          <p className="text-center text-body-base text-secondary-muted-foreground">
            Name your study and say what it should learn, then add your questions in the builder. Have a brief or a discussion guide? Import it and I’ll fill in the rest for you.
          </p>
        </div>
        {/* A page taller than the screen scrolls its fields and keeps the buttons in view; the scroll area has room around the fields for their focus outline (Tamy, 2026-11-09). */}
        <div className="-m-1 flex min-h-0 flex-col gap-8 overflow-y-auto p-1">
          <Field label="Study name" status={shown('name') ? 'error' : undefined} message={shown('name')}>
            {(control) => <Input {...control} autoFocus value={plan.name} maxLength={NAME_LENGTH.max} onChange={(e) => update({ name: e.target.value })} placeholder="For example “Checkout feedback”" />}
          </Field>
          <Textarea
            label="Research goal"
            rows={3}
            value={plan.goal}
            onChange={(e) => update({ goal: e.target.value })}
            placeholder="For example “Understand why customers abandon the checkout on mobile, so we can decide what to fix first.”"
            status={shown('goal') ? 'error' : undefined}
            message={shown('goal')}
          />
          {/* Optional (Zolin, 2026-11-10: only the name and goal are required). */}
          <Textarea
            label="Audience profile (optional)"
            rows={3}
            value={plan.audience}
            onChange={(e) => update({ audience: e.target.value })}
            placeholder="For example “Adults in the United States who shopped online in the last month”"
            status={shown('audience') ? 'error' : undefined}
            message={shown('audience')}
          />
          <div className="flex flex-col gap-3">
            <p className="text-body-base text-surface-foreground">Import a file (optional)</p>
            {plan.file ? (
              <FileUploadItem name={plan.file.name} status="complete" icon={<FileText size={24} aria-hidden />} onRemove={analysis === 'running' ? undefined : removeFile} removeLabel={`Remove ${plan.file.name}`} />
            ) : (
              <FileUploadZone
                title={reading ? 'Reading the file…' : 'Upload a brief or a discussion guide'}
                hint="PDF, DOCX or TXT"
                icon={<FileText size={24} aria-hidden />}
                accept=".pdf,.docx,.txt,.md"
                disabled={reading}
                onFiles={([file]) => file && void importFile(file)}
              />
            )}
            {fileNote && <p className="text-body-small text-destructive-foreground">{fileNote}</p>}
            {analysis === 'running' && <AIMiniAvatar status="thinking" label="Analyzing your file…" />}
            {analyzed && (
              <div className="flex flex-col gap-3">
                <ImportStats reading={analyzed} />
                {analyzed.rulesOnly && <p className="text-body-small text-secondary-muted-foreground">No AI model answered, so only what could be read straight from the file is filled in.</p>}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button type="button" variant="outline" onClick={onBack}>
            <ArrowLeft size={16} aria-hidden /> Back
          </Button>
          <Button type="submit" disabled={reading || analysis === 'running'}>
            Create study
          </Button>
        </div>
      </form>
    </main>
  )
}
