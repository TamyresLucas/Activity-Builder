import { useState } from 'react'
import { Button, Field, FileUploadItem, FileUploadZone, Input, Progress, RadioGroup, RadioGroupFieldItem, Textarea, TopicCard } from '@discuss-ds/ui'
import { FileText, Flask, ListChecks, Plus, Target, Trash, Users } from '@phosphor-icons/react'
import { readIntakeFile } from '../lib'
import { withFile } from '../ai/attachedFile'
import { methodSettingLines, researchTypeChoices, researchTypeInfo } from '../researchTypes'
import { PROJECT_AUDIENCE_PROFILES } from '../projectAudiences'
import { EMPTY_SCRATCH_PLAN, filledObjectives, planReady, SCRATCH_STEPS, stepEmpty, stepProblem, type ScratchPlan, type ScratchStep } from '../scratchPlan'
import { MAX_OBJECTIVE_LENGTH, MAX_OBJECTIVES, NAME_LENGTH } from '../types'
import { AudienceTopicCard } from './AudienceTopicCard'
import { ObjectivesTopicCard } from './ObjectivesTopicCard'

interface Props {
  onCreate: (plan: ScratchPlan) => void
  /** Back to the ways to create a study. */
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

/** A card's header wraps when the card is narrow, as in the Study Plan. */
const WRAP_HEADER = '[&>div:first-child]:flex-wrap [&>div:first-child]:gap-y-2'

const notYet = (what: string) => <span className="text-secondary-muted-foreground">{what}</span>

/**
 * Create from scratch (Tamy, 2026-11-09): the parts of the AI-guided setup's Study Plan, filled in by the researcher one step at a time: the study name (with an optional file to import),
 * the research goal, the learning objectives, the audience profile and the research method. The plan beside the steps fills in as they go, laid out like the Study Plan. The goal, objectives and
 * audience can be skipped; the name and the method cannot.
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
    if (at === 0) onBack()
    else setAt(at - 1)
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
          <div className="flex flex-col gap-3">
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
          <div className="flex flex-col gap-3">
            {PROJECT_AUDIENCE_PROFILES.length > 0 && (
              <RadioGroup
                aria-label="Audience profile"
                className="flex flex-col gap-2"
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
          <RadioGroup aria-label="Research method" className="flex flex-col gap-3" value={plan.researchType ?? ''} onValueChange={(v) => update({ researchType: v as ScratchPlan['researchType'] })}>
            {researchTypeChoices([], 'ai-interview').map((t) => (
              <RadioGroupFieldItem key={t.id} value={t.id} label={t.label} description={t.description} />
            ))}
            {tried && problem && <p className="text-body-small text-destructive-foreground">{problem}</p>}
          </RadioGroup>
        )
    }
  })()

  const primary = last ? 'Create study' : stepEmpty(step.id, plan) ? 'Skip for now' : 'Next'
  const objectivesShown = filledObjectives(plan)
  const audienceShown = plan.audienceSelection || plan.audience.trim()

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pb-4 pl-6 pr-4 lg:flex-row lg:overflow-hidden">
      <form
        className="flex min-w-0 flex-none flex-col gap-6 px-6 py-4 lg:min-h-0 lg:shrink lg:basis-150"
        onSubmit={(e) => {
          e.preventDefault()
          next()
        }}
      >
        <div className="flex flex-col gap-2">
          <h1 className="text-heading-h1 text-surface-foreground">Create from scratch</h1>
          <Progress aria-label="Steps done" value={((at + 1) / SCRATCH_STEPS.length) * 100} label={`Step ${at + 1} of ${SCRATCH_STEPS.length}: ${step.title}${step.optional ? ' (optional)' : ''}`} />
          <p className="text-body-base text-secondary-muted-foreground">{STEP_INTROS[step.id]}</p>
        </div>
        {/* The step's fields scroll (the research methods are a long list); the buttons stay in view under them. */}
        <div className="flex min-h-0 flex-col gap-6 lg:flex-1 lg:overflow-y-auto">{body}</div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={back}>
            Back
          </Button>
          <Button type="submit" disabled={reading}>
            {primary}
          </Button>
        </div>
      </form>
      {/* The plan fills in as the steps are done, laid out like the Study Plan of the AI-guided setup. */}
      <aside aria-label="Study plan" className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-surface lg:mt-4 lg:ml-20 lg:flex-1">
        <header className="flex flex-col gap-1 border-b border-border px-5 py-4">
          <h2 className="text-heading-h3 text-foreground">{plan.name.trim() || 'Study Plan'}</h2>
          <p className="text-body-small text-surface-foreground">Your study plan fills in as you go. You can change any of it later in the builder.</p>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5 [&>*]:shrink-0">
          <TopicCard icon={<Target size={24} aria-hidden />} title="Research Goal" className={WRAP_HEADER} description={plan.goal.trim() || notYet('Not added yet')} />
          {objectivesShown.length ? (
            <ObjectivesTopicCard className={WRAP_HEADER} objectives={objectivesShown} />
          ) : (
            <TopicCard icon={<ListChecks size={24} aria-hidden />} title="Learning Objectives" className={WRAP_HEADER} description={notYet('Not added yet')} />
          )}
          {audienceShown ? <AudienceTopicCard className={WRAP_HEADER} text={plan.audience.trim()} selection={plan.audienceSelection} /> : <TopicCard icon={<Users size={24} aria-hidden />} title="Audience Profile" className={WRAP_HEADER} description={notYet('Not added yet')} />}
          <TopicCard
            icon={<Flask size={24} aria-hidden />}
            title={plan.researchType ? researchTypeInfo(plan.researchType).label : 'Research Method'}
            className={WRAP_HEADER}
            description={
              plan.researchType ? (
                <span className="flex flex-col gap-4">
                  <span>{researchTypeInfo(plan.researchType).description ?? 'A study you defined.'}</span>
                  {methodSettingLines(plan.researchType, 'ai-interview').length > 0 && (
                    <span className="flex flex-col gap-1">
                      <span className="text-ui-label text-surface-foreground">Settings it sets automatically</span>
                      {methodSettingLines(plan.researchType, 'ai-interview').map((line) => (
                        <span key={line} className="flex gap-2">
                          <span aria-hidden>•</span>
                          <span>{line}</span>
                        </span>
                      ))}
                    </span>
                  )}
                </span>
              ) : (
                notYet('Not chosen yet')
              )
            }
          />
          {plan.file && <TopicCard icon={<FileText size={24} aria-hidden />} title="Imported file" className={WRAP_HEADER} description={plan.file.name} />}
        </div>
      </aside>
    </main>
  )
}
