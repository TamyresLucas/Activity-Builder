import { useState } from 'react'
import { AIMiniAvatar, Button, Field, FileUploadItem, FileUploadZone, Input, Progress, RadioGroup, RadioGroupFieldItem, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, StatCard, Textarea } from '@discuss-ds/ui'
import { ArrowLeft, ArrowRight, FileText, Plus, Sparkle, Trash } from '@phosphor-icons/react'
import { readIntakeFile } from '../lib'
import { withFile } from '../ai/attachedFile'
import { researchTypeChoices, researchTypeInfo, type ResearchTypeId } from '../researchTypes'
import { PROJECT_AUDIENCE_PROFILES } from '../projectAudiences'
import { blankActivity } from '../blankActivity'
import { estimateMinutes } from '../methods'
import { analyzeImport, type ImportReading } from '../scratchImport'
import { detailsProblems, EMPTY_SCRATCH_PLAN, planReady, SCRATCH_STEPS, type ScratchPlan, type ScratchStep } from '../scratchPlan'
import { MAX_OBJECTIVE_LENGTH, MAX_OBJECTIVES, NAME_LENGTH } from '../types'

interface Props {
  onCreate: (plan: ScratchPlan) => void
  /** Back from the first step: to the ways to create a study. */
  onBack: () => void
  /** The names of the project's studies: the name the AI reads from a file differs from them. */
  studyNames?: string[]
}

/** A new audience described in the researcher's words, rather than a profile of the project. */
const NEW_AUDIENCE = 'new'

const AUDIENCE_EXAMPLE = 'For example “Adults in the United States who shopped online in the last month”'

const STEP_INTROS: Record<ScratchStep, string> = {
  import: 'Have a brief or a discussion guide? Import it and I’ll analyze it to fill in the next steps for you. You can also skip this and start blank.',
  details: 'Name your study, say what it should learn and who will take part.',
  method: 'Pick the kind of study.',
}

/** The numbers of a file's questions, as the builder's Summary shows a study's. */
function ImportStats({ reading }: { reading: ImportReading }) {
  const preview = blankActivity('Preview', reading.researchType ?? 'unknown', '', { questions: reading.questions })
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
 * Create from scratch (Tamy, 2026-11-09). Step 1 only imports a file (optional): its button reads Skip with no file, Analyze once a file is attached, and Next once the file is analyzed, which
 * shows the number of questions found in the builder's stat cards. Step 2 takes the study name, research goal, audience profile and learning objectives, pre-filled from the file;
 * step 3 the research method (a dropdown), pre-selected from the file. No Study Plan is shown: Create study opens the builder with all of it, and the file's questions, already in the study.
 */
export function ScratchSetup({ onCreate, onBack, studyNames }: Props) {
  const [plan, setPlan] = useState<ScratchPlan>(EMPTY_SCRATCH_PLAN)
  const [at, setAt] = useState(0)
  // A problem is shown once the researcher tried to go on with it, not while they type.
  const [tried, setTried] = useState(false)
  const [fileNote, setFileNote] = useState<string | undefined>()
  const [reading, setReading] = useState(false)
  const [analysis, setAnalysis] = useState<'running' | ImportReading | undefined>()
  const [audienceChoice, setAudienceChoice] = useState<string>(PROJECT_AUDIENCE_PROFILES.length ? '' : NEW_AUDIENCE)

  const step = SCRATCH_STEPS[at]
  const problems: Partial<Record<'name' | 'goal' | 'objectives' | 'method', string>> = step.id === 'details' ? detailsProblems(plan) : step.id === 'method' && !plan.researchType ? { method: 'Choose a research method.' } : {}
  const blocked = Object.keys(problems).length > 0
  const last = at === SCRATCH_STEPS.length - 1
  const analyzed = analysis && analysis !== 'running' ? analysis : undefined
  const update = (changes: Partial<ScratchPlan>) => setPlan((p) => ({ ...p, ...changes }))
  const shown = (key: keyof typeof problems) => (tried ? problems[key] : undefined)

  const analyze = async () => {
    if (!plan.file) return
    setAnalysis('running')
    const read = await analyzeImport(plan.file, undefined, studyNames)
    setAnalysis(read)
    // What the file says fills in the next steps; the researcher can change all of it there.
    const objectives = read.objectives.length ? [...read.objectives, ...Array(Math.max(0, 2 - read.objectives.length)).fill('')] : plan.objectives
    update({ name: read.name || plan.name, goal: read.goal || plan.goal, objectives, researchType: read.researchType ?? plan.researchType, questions: read.questions, ...(read.audience ? { audience: read.audience, audienceSelection: undefined } : {}) })
    if (read.audience) setAudienceChoice(NEW_AUDIENCE)
  }

  const next = () => {
    if (step.id === 'import' && plan.file && !analyzed) return void analyze()
    if (blocked) return setTried(true)
    setTried(false)
    if (last) {
      if (planReady(plan)) onCreate(plan)
      return
    }
    setAt(at + 1)
  }
  const back = () => {
    setTried(false)
    if (at === 0) onBack()
    else setAt(at - 1)
  }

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
    update({ file: undefined, questions: undefined })
  }

  const objectives = plan.objectives
  const setObjective = (i: number, text: string) => update({ objectives: objectives.map((o, j) => (j === i ? text : o)) })

  const body = (() => {
    switch (step.id) {
      case 'import':
        return (
          <div className="flex flex-col gap-6">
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
        )
      case 'details':
        return (
          <>
            <Field label="Study name" status={shown('name') ? 'error' : undefined} message={shown('name')}>
              {(control) => <Input {...control} autoFocus value={plan.name} maxLength={NAME_LENGTH.max} onChange={(e) => update({ name: e.target.value })} placeholder="For example “Checkout feedback”" />}
            </Field>
            <Textarea
              label="Research goal (optional)"
              rows={3}
              value={plan.goal}
              onChange={(e) => update({ goal: e.target.value })}
              placeholder="For example “Understand why customers abandon the checkout on mobile, so we can decide what to fix first.”"
              status={shown('goal') ? 'error' : undefined}
              message={shown('goal')}
            />
            {/* The audience sits under the research goal (Tamy, 2026-11-09): a profile of the project, or a new one described in the researcher's words. */}
            {PROJECT_AUDIENCE_PROFILES.length > 0 ? (
              <div className="flex flex-col gap-3">
                <span className="text-ui-label text-surface-foreground">Audience profile (optional)</span>
                <RadioGroup
                  aria-label="Audience profile"
                  className="flex flex-col gap-3"
                  value={audienceChoice}
                  onValueChange={(v) => {
                    setAudienceChoice(v)
                    update(v === NEW_AUDIENCE ? { audienceSelection: undefined } : { audienceSelection: v })
                  }}
                >
                  {PROJECT_AUDIENCE_PROFILES.map((p) => (
                    <RadioGroupFieldItem key={p.id} value={p.id} label={p.name} description={p.text} />
                  ))}
                  <RadioGroupFieldItem value={NEW_AUDIENCE} label="Describe a new audience" />
                </RadioGroup>
                {audienceChoice === NEW_AUDIENCE && <Textarea aria-label="New audience profile" rows={3} value={plan.audience} onChange={(e) => update({ audience: e.target.value })} placeholder={AUDIENCE_EXAMPLE} />}
              </div>
            ) : (
              <Textarea label="Audience profile (optional)" rows={3} value={plan.audience} onChange={(e) => update({ audience: e.target.value })} placeholder={AUDIENCE_EXAMPLE} />
            )}
            <div className="flex flex-col gap-3">
              <span className="text-ui-label text-surface-foreground">Learning objectives (optional)</span>
              {objectives.map((o, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input aria-label={`Objective ${i + 1}`} className="min-w-0 flex-1" value={o} maxLength={MAX_OBJECTIVE_LENGTH} onChange={(e) => setObjective(i, e.target.value)} placeholder={i === 0 ? 'For example “Identify where customers hesitate at checkout”' : 'Another thing the interview should cover'} />
                  {objectives.length > 2 && (
                    // Removing an objective is destructive: the design system's destructive icon button tints the glyph (Tamy, 2026-11-09).
                    <Button type="button" variant="destructive" size="icon" aria-label={`Remove objective ${i + 1}`} onClick={() => update({ objectives: objectives.filter((_, j) => j !== i) })}>
                      <Trash size={16} aria-hidden />
                    </Button>
                  )}
                </div>
              ))}
              {objectives.length < MAX_OBJECTIVES && (
                <div>
                  <Button type="button" variant="ghost" size="sm" onClick={() => update({ objectives: [...objectives, ''] })}>
                    <Plus size={16} aria-hidden /> Add an objective
                  </Button>
                </div>
              )}
              {shown('objectives') && <p className="text-body-small text-destructive-foreground">{shown('objectives')}</p>}
            </div>
          </>
        )
      case 'method':
        return (
          <Field label="Research method" status={shown('method') ? 'error' : undefined} message={shown('method')} description="It sets the study’s settings and its welcome and goodbye messages.">
            {(control) => (
              <Select value={plan.researchType ?? ''} onValueChange={(v) => update({ researchType: v as ResearchTypeId })}>
                <SelectTrigger {...control} autoFocus aria-label="Research method">
                  <SelectValue placeholder="Choose the kind of study">{plan.researchType ? researchTypeInfo(plan.researchType).label : undefined}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {researchTypeChoices([], 'ai-interview').map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
        )
    }
  })()

  // Step 1: Skip with no file, Analyze once one is attached, Next once it is analyzed (Tamy, 2026-11-09).
  const primary = step.id === 'import' ? (!plan.file ? 'Skip' : analyzed ? 'Next' : analysis === 'running' ? 'Analyzing…' : 'Analyze') : last ? 'Create study' : 'Next'
  const primaryIcon = primary === 'Analyze' ? <Sparkle size={16} aria-hidden /> : last || primary === 'Analyzing…' ? null : <ArrowRight size={16} aria-hidden />

  return (
    <main className="flex min-h-0 flex-1 items-center justify-center px-6 py-4">
      <form
        className="flex max-h-full min-h-0 w-full max-w-150 flex-col gap-10"
        onSubmit={(e) => {
          e.preventDefault()
          next()
        }}
      >
        <div className="flex flex-col gap-4">
          <h1 className="text-heading-h1 text-surface-foreground">Create from scratch</h1>
          <Progress aria-label="Steps done" value={((at + 1) / SCRATCH_STEPS.length) * 100} label={`Step ${at + 1} of ${SCRATCH_STEPS.length}: ${step.title}${step.optional ? ' (optional)' : ''}`} />
          <p className="text-body-base text-secondary-muted-foreground">{STEP_INTROS[step.id]}</p>
        </div>
        {/* The step sits in the middle of the screen with its buttons right under the fields (Tamy, 2026-11-09); a step taller than the screen scrolls its fields and keeps the buttons in view.
            The scroll area clips what is drawn outside it, so it has room around the fields for their focus state (Tamy, 2026-11-09: the selected name field was cropped). */}
        <div className="-m-1 flex min-h-0 flex-col gap-8 overflow-y-auto p-1">{body}</div>
        {/* Back on the left (outline; on the first step it goes back to the ways to create a study), the step's button on the right: Skip is outline, Analyze, Next and Create study are primary (Tamy, 2026-11-09; no Cancel). */}
        <div className="flex items-center justify-between gap-2">
          <Button type="button" variant="outline" onClick={back}>
            <ArrowLeft size={16} aria-hidden /> Back
          </Button>
          <Button type="submit" variant={primary === 'Skip' ? 'outline' : 'default'} disabled={reading || analysis === 'running'}>
            {primary}
            {primaryIcon}
          </Button>
        </div>
      </form>
    </main>
  )
}
