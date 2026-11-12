import { useState } from 'react'
import { AIMiniAvatar, Badge, Button, Field, FileUploadItem, FileUploadZone, Input, StatCard, Stepper, Textarea, TopicCard } from '@discuss-ds/ui'
import { ArrowLeft, ArrowRight, FileText, Flask, Plus, Sparkle, Trash } from '@phosphor-icons/react'
import { readIntakeFile } from '../lib'
import { withFile } from '../ai/attachedFile'
import { researchTypeInfo, type ResearchTypeId } from '../researchTypes'
import { blankActivity } from '../blankActivity'
import { estimateMinutes } from '../methods'
import { analyzeImport, draftObjectives, rankMethods, type ImportReading, type MethodPicks } from '../scratchImport'
import { detailsProblems, EMPTY_SCRATCH_PLAN, planReady, SCRATCH_STEPS, stepProblem, type ScratchPlan, type ScratchStep } from '../scratchPlan'
import { MAX_OBJECTIVE_LENGTH, MAX_OBJECTIVES, NAME_LENGTH } from '../types'

interface Props {
  onCreate: (plan: ScratchPlan) => void
  /** Back from the first step: to the ways to create a study. */
  onBack: () => void
  /** The names of the project's studies: the name the AI reads from a file differs from them. */
  studyNames?: string[]
}

const STEP_INTROS: Record<ScratchStep, string> = {
  details: 'Name your study and say what it should learn, then create it and add your questions in the builder. Have a brief or a discussion guide? Import it and I’ll analyze it to fill in your study plan.',
  objectives: 'What the interview should cover, in the order it covers it. You can skip this and add them later.',
  method: 'These research methods fit your study best. Pick one: it sets the study’s settings and its welcome and goodbye messages. You can skip this and pick one later in Settings.',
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
 * Create from scratch (Tamy, 2026-11-09; one first page since 2026-11-12, from Zolin's feedback in the 2026-11-10 meeting). Step 1 takes the study name and research goal (required), the
 * audience profile (optional) and a file to import (optional). Its button reads Create study with no file, which opens the builder straight away (Custom method, no objectives); Analyze
 * once a file is attached, which fills in the empty fields and shows the number of questions found in the builder's stat cards; then Next. Next drafts the learning objectives for step 2
 * from the confirmed goal and audience and the file (`draftObjectives`); its button reads Skip while they are all empty. Its Next ranks the research methods for step 3 (`rankMethods`),
 * shown as at most three cards, the first Recommended and chosen; Skip creates the study with Custom. Create study opens the builder with all of it, and the file's questions.
 */
/** A research method as a selectable card (the design system's topic card, reachable by keyboard): its name, what it is about, and Recommended with the AI's reason on the first. */
function MethodCard({ id, selected, recommended, reason, onSelect }: { id: ResearchTypeId; selected: boolean; recommended: boolean; reason?: string; onSelect: () => void }) {
  const info = researchTypeInfo(id)
  return (
    <TopicCard
      icon={<Flask size={24} aria-hidden />}
      title={info.label}
      badge={recommended ? <Badge type="secondary" className="bg-accent-soft bg-none text-accent-soft-foreground">Recommended</Badge> : undefined}
      description={
        <span className="flex flex-col gap-2">
          {reason && <span className="text-surface-foreground">{reason}</span>}
          <span>{info.description ?? 'A general open-ended interview about your research goal.'}</span>
        </span>
      }
      role="radio"
      aria-checked={selected}
      tabIndex={0}
      className={`cursor-pointer transition-shadow [&>div:first-child]:flex-wrap [&>div:first-child]:gap-y-2 focus-visible:outline-2 focus-visible:outline-primary ${selected ? 'border-accent shadow-md' : 'hover:border-accent hover:shadow-md'}`}
      onClick={onSelect}
      onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect()
        }
      }}
    />
  )
}

/** The goal and audience as one key, to tell whether the objectives were drafted for them. */
const briefKey = (goal: string, audience: string) => `${goal.trim()}\n${audience.trim()}`

export function ScratchSetup({ onCreate, onBack, studyNames }: Props) {
  const [plan, setPlan] = useState<ScratchPlan>(EMPTY_SCRATCH_PLAN)
  const [at, setAt] = useState(0)
  // A problem is shown once the researcher tried to go on with it, not while they type.
  const [tried, setTried] = useState(false)
  const [fileNote, setFileNote] = useState<string | undefined>()
  const [reading, setReading] = useState(false)
  const [analysis, setAnalysis] = useState<'running' | ImportReading | undefined>()
  // The goal and audience the objectives were drafted for: they are drafted again only when either changed.
  const [draftedFor, setDraftedFor] = useState<string | undefined>()
  const [drafting, setDrafting] = useState(false)
  const [draftNote, setDraftNote] = useState<string | undefined>()
  // The methods offered for what the researcher confirmed, ranked again only when that changed.
  const [picks, setPicks] = useState<MethodPicks | undefined>()
  const [rankedFor, setRankedFor] = useState<string | undefined>()
  const [ranking, setRanking] = useState(false)

  const step = SCRATCH_STEPS[at]
  const stepIssue = stepProblem(step.id, plan)
  const problems: Partial<Record<'name' | 'goal' | 'audience' | 'objectives' | 'method', string>> = step.id === 'details' ? detailsProblems(plan) : stepIssue ? { [step.id]: stepIssue } : {}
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
    // What the file says fills in what the researcher left empty on this page and the next steps; what they typed is kept, and they can change all of it.
    const objectives = read.objectives.length ? [...read.objectives, ...Array(Math.max(0, 2 - read.objectives.length)).fill('')] : plan.objectives
    const goal = plan.goal.trim() ? plan.goal : read.goal
    const audience = plan.audience.trim() ? plan.audience : read.audience
    update({ name: plan.name.trim() ? plan.name : read.name, goal, audience, objectives, questions: read.questions })
    // The objectives the file reading wrote are already for this goal and audience: kept unless the researcher changes either.
    setDraftedFor(read.objectives.length ? briefKey(goal, audience) : undefined)
  }

  /** Once the goal and audience are confirmed, the AI drafts the objectives from them and the file (only when they changed since the last draft). */
  /** Once the objectives are confirmed, the top research methods are ranked from everything confirmed so far; the first is chosen unless the researcher already chose one of them. */
  const rank = async () => {
    const key = `${plan.name.trim()}\n${briefKey(plan.goal, plan.audience)}\n${plan.objectives.map((o) => o.trim()).filter(Boolean).join('\n')}`
    if (key === rankedFor) return
    setRanking(true)
    const ranked = await rankMethods(plan)
    setRanking(false)
    setPicks(ranked)
    setRankedFor(key)
    setPlan((p) => (p.researchType && ranked.ids.includes(p.researchType) ? p : { ...p, researchType: ranked.ids[0] }))
  }

  const draft = async () => {
    const key = briefKey(plan.goal, plan.audience)
    if (key === draftedFor) return
    setDrafting(true)
    setDraftNote(undefined)
    const drafted = await draftObjectives(plan)
    setDrafting(false)
    if (drafted.objectives.length) {
      update({ objectives: [...drafted.objectives, ...Array(Math.max(0, 2 - drafted.objectives.length)).fill('')] })
      setDraftedFor(key)
    } else setDraftNote('No AI model answered, so write the learning objectives yourself, or leave them for later.')
  }

  const next = () => {
    if (step.id === 'details' && plan.file && !analyzed) return void analyze()
    if (blocked) return setTried(true)
    setTried(false)
    // No file: nothing to pre-fill the next steps with, so the study opens in the builder straight away (Zolin, 2026-11-10).
    if (step.id === 'details' && !plan.file) return onCreate(plan)
    if (step.id === 'details') void draft()
    if (step.id === 'objectives') void rank()
    if (last) {
      if (planReady(plan)) onCreate(plan)
      return
    }
    setAt(at + 1)
  }
  /** Skip the research method: the study is a general open-ended interview (Custom), and the method can be picked later in Settings. */
  const skipMethod = () => {
    if (planReady(plan)) onCreate({ ...plan, researchType: undefined })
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
      case 'details':
        return (
          <>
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
            {/* The audience is a text box under the research goal, optional (Zolin, 2026-11-10: only the name and goal are required). */}
            <Textarea
              label="Audience profile (optional)"
              rows={3}
              value={plan.audience}
              onChange={(e) => update({ audience: e.target.value })}
              placeholder="For example “Adults in the United States who shopped online in the last month”"
              status={shown('audience') ? 'error' : undefined}
              message={shown('audience')}
            />
            {/* The file to import is on the same page (Zolin, 2026-11-10), optional: attaching one turns Create study into Analyze. */}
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
          </>
        )
      case 'objectives':
        if (drafting) return <AIMiniAvatar status="thinking" label="Drafting your learning objectives…" />
        return (
          <div className="flex flex-col gap-3">
            {objectives.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input aria-label={`Objective ${i + 1}`} autoFocus={i === 0} className="min-w-0 flex-1" value={o} maxLength={MAX_OBJECTIVE_LENGTH} onChange={(e) => setObjective(i, e.target.value)} placeholder={i === 0 ? 'For example “Identify where customers hesitate at checkout”' : 'Another thing the interview should cover'} />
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
            {draftNote && <p className="text-body-small text-secondary-muted-foreground">{draftNote}</p>}
            {shown('objectives') && <p className="text-body-small text-destructive-foreground">{shown('objectives')}</p>}
          </div>
        )
      case 'method':
        if (ranking || !picks) return <AIMiniAvatar status="thinking" label="Finding the research methods that fit your study…" />
        return (
          // The top methods for this study as cards (Tamy, 2026-11-09: at most three), the first marked Recommended with the AI's reason; one is chosen.
          <div role="radiogroup" aria-label="Research method" className="flex flex-col gap-3">
            {picks.ids.map((id, i) => (
              <MethodCard
                key={id}
                id={id}
                selected={plan.researchType === id}
                recommended={i === 0 && picks.recommended}
                reason={i === 0 ? picks.reason : undefined}
                onSelect={() => update({ researchType: id })}
              />
            ))}
            {picks.rulesOnly && <p className="text-body-small text-secondary-muted-foreground">No AI model answered, so these are ranked by matching words in your study.</p>}
            {shown('method') && <p className="text-body-small text-destructive-foreground">{shown('method')}</p>}
          </div>
        )
    }
  })()

  // Step 1: Create study with no file, Analyze once one is attached, Next once it is analyzed (Zolin, 2026-11-10). The objectives step reads Skip while they are all empty.
  const noObjectives = step.id === 'objectives' && !objectives.some((o) => o.trim())
  const primary = step.id === 'details' ? (!plan.file ? 'Create study' : analyzed ? 'Next' : analysis === 'running' ? 'Analyzing…' : 'Analyze') : last ? 'Create study' : noObjectives ? 'Skip' : 'Next'
  const primaryIcon = primary === 'Analyze' ? <Sparkle size={16} aria-hidden /> : primary === 'Create study' || primary === 'Analyzing…' ? null : <ArrowRight size={16} aria-hidden />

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
          <h1 className="text-center text-heading-h1 text-surface-foreground">Create from scratch</h1>
          {/* The design system's Stepper (Figma 785:557; it replaced the Progress bar, Tamy 2026-11-09): the steps done, the one the researcher is on, and the ones ahead. */}
          <Stepper aria-label="Steps" steps={SCRATCH_STEPS.map((s) => ({ label: s.title }))} current={at} />
          <p className="text-center text-body-base text-secondary-muted-foreground">
            {STEP_INTROS[step.id]}
            {/* Said only when the AI drafted them for this goal and audience. */}
            {step.id === 'objectives' && !drafting && draftedFor === briefKey(plan.goal, plan.audience) ? ' I drafted them from your research goal and audience profile; change them as you need.' : ''}
          </p>
        </div>
        {/* The step sits in the middle of the screen with its buttons right under the fields (Tamy, 2026-11-09); a step taller than the screen scrolls its fields and keeps the buttons in view.
            The scroll area clips what is drawn outside it, so it has room around the fields for their focus state (Tamy, 2026-11-09: the selected name field was cropped). */}
        <div className="-m-1 flex min-h-0 flex-col gap-8 overflow-y-auto p-1">{body}</div>
        {/* Back on the left (outline; on the first step it goes back to the ways to create a study), the step's button on the right: Skip is outline, Analyze, Next and Create study are primary (Tamy, 2026-11-09; no Cancel). */}
        <div className="flex items-center justify-between gap-2">
          <Button type="button" variant="outline" onClick={back}>
            <ArrowLeft size={16} aria-hidden /> Back
          </Button>
          <div className="flex items-center gap-2">
            {/* The research method can be skipped (Zolin, 2026-11-10): the study is then Custom, a general open-ended interview. */}
            {step.id === 'method' && (
              <Button type="button" variant="outline" disabled={ranking} onClick={skipMethod}>
                Skip
              </Button>
            )}
            <Button type="submit" variant={primary === 'Skip' ? 'outline' : 'default'} disabled={reading || analysis === 'running' || drafting || ranking}>
              {primary}
              {primaryIcon}
            </Button>
          </div>
        </div>
      </form>
    </main>
  )
}
