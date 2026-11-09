import { useState } from 'react'
import { Button, Field, FileUploadItem, FileUploadZone, Input, Progress, RadioGroup, RadioGroupFieldItem, Textarea } from '@discuss-ds/ui'
import { ArrowLeft, ArrowRight, FileText, Plus, Trash } from '@phosphor-icons/react'
import { readIntakeFile } from '../lib'
import { withFile } from '../ai/attachedFile'
import { researchTypeChoices } from '../researchTypes'
import { PROJECT_AUDIENCE_PROFILES } from '../projectAudiences'
import { EMPTY_SCRATCH_PLAN, planReady, SCRATCH_STEPS, stepEmpty, stepProblem, type ScratchPlan, type ScratchStep } from '../scratchPlan'
import { MAX_OBJECTIVE_LENGTH, MAX_OBJECTIVES, NAME_LENGTH } from '../types'

interface Props {
  onCreate: (plan: ScratchPlan) => void
  /** Cancel: back to the ways to create a study. */
  onBack: () => void
}

/** A new audience described in the researcher's words, rather than a profile of the project. */
const NEW_AUDIENCE = 'new'

const STEP_INTROS: Record<ScratchStep, string> = {
  start: 'Name your study. If you have a brief or a discussion guide, import it: the AI assistant reads it while you build the study.',
  goal: 'What should this study help you learn or decide? One or two sentences.',
  objectives: 'Break the research goal into what the interview should cover, in the order it should cover it. Start each one with a verb.',
  audience: 'Who will take part in this study?',
  method: 'Pick the kind of study. It sets the study’s settings and the welcome and goodbye messages, which you can change later in Settings.',
}

/**
 * Create from scratch (Tamy, 2026-11-09): the parts of the AI-guided setup's Study Plan, filled in by the researcher one step at a time: the study name (with an optional file to import),
 * the research goal, the learning objectives, the audience profile and the research method. No Study Plan is shown (Tamy, 2026-11-09): Create study opens the builder with all of it already
 * in the study. The goal, objectives and audience can be skipped; the name and the method cannot.
 */
export function ScratchSetup({ onCreate, onBack }: Props) {
  const [plan, setPlan] = useState<ScratchPlan>(EMPTY_SCRATCH_PLAN)
  const [at, setAt] = useState(0)
  // A problem is shown once the researcher tried to go on with it, not while they type.
  const [tried, setTried] = useState(false)
  const [fileNote, setFileNote] = useState<string | undefined>()
  const [reading, setReading] = useState(false)
  const [audienceChoice, setAudienceChoice] = useState<string>(PROJECT_AUDIENCE_PROFILES.length ? '' : NEW_AUDIENCE)

  const step = SCRATCH_STEPS[at]
  const problem = stepProblem(step.id, plan)
  const last = at === SCRATCH_STEPS.length - 1
  const update = (changes: Partial<ScratchPlan>) => setPlan((p) => ({ ...p, ...changes }))

  const next = () => {
    if (problem) return setTried(true)
    setTried(false)
    if (last) {
      if (planReady(plan)) onCreate(plan)
      return
    }
    setAt(at + 1)
  }
  const back = () => {
    setTried(false)
    setAt(Math.max(0, at - 1))
  }

  const importFile = async (picked: File) => {
    setReading(true)
    setFileNote(undefined)
    try {
      const read = await readIntakeFile(picked)
      const kept = withFile(undefined, read)[0]
      if (kept) update({ file: kept })
      else setFileNote(`I couldn’t read any text in ${picked.name}. Try a .docx, .txt or a PDF with selectable text.`)
    } finally {
      setReading(false)
    }
  }

  const objectives = plan.objectives
  const setObjective = (i: number, text: string) => update({ objectives: objectives.map((o, j) => (j === i ? text : o)) })

  const body = (() => {
    switch (step.id) {
      case 'start':
        return (
          <>
            <Field label="Study name" status={tried && problem ? 'error' : undefined} message={tried ? problem : undefined}>
              {(control) => <Input {...control} autoFocus value={plan.name} maxLength={NAME_LENGTH.max} onChange={(e) => update({ name: e.target.value })} placeholder="For example “Checkout feedback”" />}
            </Field>
            <div className="flex flex-col gap-2">
              <span className="text-ui-label text-surface-foreground">Import a file (optional)</span>
              {plan.file ? (
                <FileUploadItem name={plan.file.name} status="complete" icon={<FileText size={24} aria-hidden />} onRemove={() => update({ file: undefined })} removeLabel={`Remove ${plan.file.name}`} />
              ) : (
                <FileUploadZone
                  title={reading ? 'Reading the file…' : 'Upload a brief or a discussion guide'}
                  hint="PDF, DOCX or TXT. The AI assistant reads it when you build your study in the builder."
                  icon={<FileText size={24} aria-hidden />}
                  accept=".pdf,.docx,.txt,.md"
                  disabled={reading}
                  onFiles={([file]) => file && void importFile(file)}
                />
              )}
              {fileNote && <p className="text-body-small text-destructive-foreground">{fileNote}</p>}
            </div>
          </>
        )
      case 'goal':
        return (
          <Textarea
            label="Research goal"
            autoFocus
            rows={4}
            value={plan.goal}
            onChange={(e) => update({ goal: e.target.value })}
            placeholder="For example “Understand why customers abandon the checkout on mobile, so we can decide what to fix first.”"
            status={tried && problem ? 'error' : undefined}
            message={tried ? problem : undefined}
          />
        )
      case 'objectives':
        return (
          <div className="flex flex-col gap-4">
            {objectives.map((o, i) => (
              <div key={i} className="flex items-end gap-2">
                <Field label={`Objective ${i + 1}`} className="min-w-0 flex-1">
                  {(control) => <Input {...control} autoFocus={i === 0} value={o} maxLength={MAX_OBJECTIVE_LENGTH} onChange={(e) => setObjective(i, e.target.value)} placeholder={i === 0 ? 'For example “Identify where customers hesitate at checkout”' : 'Another thing the interview should cover'} />}
                </Field>
                {objectives.length > 2 && (
                  <Button type="button" variant="ghost" size="icon" aria-label={`Remove objective ${i + 1}`} onClick={() => update({ objectives: objectives.filter((_, j) => j !== i) })}>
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
            {tried && problem && <p className="text-body-small text-destructive-foreground">{problem}</p>}
          </div>
        )
      case 'audience':
        return (
          <div className="flex flex-col gap-6">
            {PROJECT_AUDIENCE_PROFILES.length > 0 && (
              <RadioGroup
                aria-label="Audience profile"
                className="flex flex-col gap-3"
                value={audienceChoice}
                onValueChange={(v) => {
                  setAudienceChoice(v)
                  update(v === NEW_AUDIENCE ? { audienceSelection: undefined } : { audienceSelection: v, audience: '' })
                }}
              >
                {PROJECT_AUDIENCE_PROFILES.map((p) => (
                  <RadioGroupFieldItem key={p.id} value={p.id} label={p.name} description={p.text} />
                ))}
                <RadioGroupFieldItem value={NEW_AUDIENCE} label="Describe a new audience" />
              </RadioGroup>
            )}
            {audienceChoice === NEW_AUDIENCE && (
              <Textarea
                label="Audience profile"
                autoFocus
                rows={3}
                value={plan.audience}
                onChange={(e) => update({ audience: e.target.value })}
                placeholder="For example “Adults in the United States who shopped online in the last month”"
              />
            )}
          </div>
        )
      case 'method':
        return (
          <RadioGroup aria-label="Research method" className="flex flex-col gap-4" value={plan.researchType ?? ''} onValueChange={(v) => update({ researchType: v as ScratchPlan['researchType'] })}>
            {researchTypeChoices([], 'ai-interview').map((t) => (
              <RadioGroupFieldItem key={t.id} value={t.id} label={t.label} description={t.description} />
            ))}
            {tried && problem && <p className="text-body-small text-destructive-foreground">{problem}</p>}
          </RadioGroup>
        )
    }
  })()

  const primary = last ? 'Create study' : stepEmpty(step.id, plan) ? 'Skip for now' : 'Next'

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
        {/* The step sits in the middle of the screen with its buttons right under the fields (Tamy, 2026-11-09); a step taller than the screen (the research methods) scrolls its fields and keeps the buttons in view. */}
        {/* The scroll area clips what is drawn outside it, so it has room around the fields for their focus state (Tamy, 2026-11-09: the selected name field was cropped). */}
        <div className="-m-1 flex min-h-0 flex-col gap-8 overflow-y-auto p-1">{body}</div>
        {/* Back on the left (outline, from the second step), Cancel in the middle (back to the ways to create a study, nothing kept), Next on the right (Tamy, 2026-11-09). */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div>
            {at > 0 && (
              <Button type="button" variant="outline" onClick={back}>
                <ArrowLeft size={16} aria-hidden /> Back
              </Button>
            )}
          </div>
          <Button type="button" variant="ghost" onClick={onBack}>
            Cancel
          </Button>
          <div className="flex justify-end">
            <Button type="submit" disabled={reading}>
              {primary}
              {!last && <ArrowRight size={16} aria-hidden />}
            </Button>
          </div>
        </div>
      </form>
    </main>
  )
}
