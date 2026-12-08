import { pasteAsFile } from './pasteAsFile'
import { useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { Badge, Button, ChatInput, FileAttachment, ToastInline, TopicCard } from '@discuss-ds/ui'
import { ArrowLeft, ClipboardText, CopySimple, FileArrowUp, Lightbulb, PencilSimpleLine, Sparkle, User } from '@phosphor-icons/react'
import { withFile } from '../ai/attachedFile'
import { analyzeImport } from '../scratchImport'
import { EMPTY_SCRATCH_PLAN } from '../scratchPlan'
import { fitName } from '../types'
import type { ScratchPlan } from '../scratchPlan'
import { readIntakeFile } from '../lib'
import type { IntakeFile, IntakeMode } from '../ai/intake'
import { AutoManualSelect, type AutoManual } from './AutoManualSelect'
import { ScratchSetup } from './ScratchSetup'
import { AiDisclaimer } from './AiDisclaimer'
import { BuildSteps } from './BuildSteps'
import { buildSteps, currentStep, type BuildStage } from '../intake/buildSteps'

const FILE_STEPS = buildSteps({ kind: 'file' })

interface Props {
  /** The researcher sent their message (and file), and chose how the AI treats their wording. */
  onStart: (text: string, file: IntakeFile | null, mode: IntakeMode) => void
  /** Create from scratch: a study with what the researcher filled in the steps (name, goal, objectives, audience, method, file) opens in the builder. */
  onCreateBlank: (plan: ScratchPlan) => void
  /** The names of the project's studies, so a name read from an imported file differs from them. */
  studyNames?: string[]
  /** Share brief or idea: the chat opens with its opening message, in place of the screen with the big chat box (Tamy, 2026-11-25). */
  onOpenChat?: () => void
}

/** What each data collection mode is called in the second step: in full in the heading, and short in the cards' text (Tamy, 2026-11-23). */
const MODE_NOUNS = {
  'ai-interview': { full: 'AI interview', short: 'interview' },
  'live-interview': { full: 'live interview', short: 'interview' },
  survey: { full: 'survey', short: 'survey' },
} as const

/**
 * A card that starts one way of creating a study: the design system's topic card, clickable and reachable by keyboard; a card for what is not available yet is shown but does nothing. When
 * each one fits ("Best for…", was a semibold "Best if…" in the paragraph) sits under the paragraph, inside the card, in a persistent inline toast like the recommendations', with no close button
 * and no icon (Tamy, 2026-11-25; the design system wraps the icon in a span), so the cards can be compared at a glance.
 */
function StartCard({ icon, title, description, bestFor, tag, disabled, onSelect }: { icon: React.ReactNode; title: string; description: string; bestFor?: string; tag?: string; disabled?: boolean; onSelect?: () => void }) {
  const choose = () => !disabled && onSelect?.()
  return (
    <TopicCard
      icon={icon}
      title={title}
      // Not available yet: the card keeps its default look (readable, so people can see what is coming) with a Coming soon badge in the Inferred tag's style, top right, and can't be picked
      // (Tamy, 2026-11-23; it was greyed out at 60% opacity, below the AA contrast for its text).
      // A card can also carry a tag in the same place, in the primary (purple) badge: the guide card's ".docx" says which files it takes (Tamy, 2026-11-25).
      badge={disabled ? <Badge type="secondary" className="absolute top-4 right-4">Coming soon</Badge> : tag ? <Badge type="primary" className="absolute top-4 right-4">{tag}</Badge> : undefined}
      description={description}
      tags={
        bestFor && (
          <ToastInline variant="neutral" className="w-full [&>span:first-child]:hidden">
            <span className="text-ui-label text-surface-foreground">Best for</span> {bestFor}
          </ToastInline>
        )
      }
      role="button"
      // A card that isn't available yet stays in the Tab order, so a keyboard or screen reader user also learns it is coming: it is announced as unavailable, with its Coming soon
      // badge in its name, and Enter or Space do nothing (Tamy, 2026-12-08, in the design handoff; it was skipped by Tab).
      tabIndex={0}
      aria-disabled={disabled || undefined}
      // The icon sits above the heading (Tamy, 2026-11-06): the DS card puts them in a row, so its inner row is turned into a column; a badge is pinned to the card's top-right corner, level with the icon (Tamy, 2026-11-23), so a long title on a narrow card can't push it out. A card that can be picked lifts 4px on hover (not with reduced motion).
      className={`relative [&>p+div]:mt-auto [&_h3]:whitespace-normal [&>div:first-child>div]:flex-col [&>div:first-child>div]:items-start [&>div:first-child>div]:gap-3 focus-visible:outline-2 focus-visible:outline-primary ${disabled ? 'cursor-default' : 'cursor-pointer transition duration-200 ease-out hover:-translate-y-1 hover:border-accent hover:shadow-md motion-reduce:hover:translate-y-0'}`}
      onClick={choose}
      onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          choose()
        }
      }}
    />
  )
}

const MODE_DESCRIPTIONS: Record<AutoManual, string> = {
  manual: 'Builds your questions as written and asks about gaps',
  auto: 'Fills in gaps and suggests better wording',
}

/** Manual = program as written and ask; Auto = infer and review. Approved wording is only ever changed with the researcher's say-so. */
export function ModeSelect({ value, onChange }: { value: IntakeMode; onChange: (mode: IntakeMode) => void }) {
  return <AutoManualSelect value={value === 'review' ? 'auto' : 'manual'} onChange={(v) => onChange(v === 'auto' ? 'review' : 'as-written')} descriptions={MODE_DESCRIPTIONS} />
}

/**
 * The New study screen. It opens on four ways to create a study (Tamy, 2026-11-16; three since 2026-11-05): from an idea (the AI-guided setup: describe what you want to learn, or attach a file),
 * from scratch and from a file (`ScratchSetup`, then the study in the builder), and from a copy of another project's study (not available yet).
 */
/** The "What do you want to create?" step (data collection mode) is hidden for now (Tamy, 2026-11-25): the screen opens on the ways to create an AI interview. Set to true to bring it back. */
const SHOW_MODE_STEP = false
/** The screen with the big chat box ("Let’s turn your questions into insights") is hidden for now (Tamy, 2026-11-25): Share brief or idea opens the chat with its opening message. Set to true to bring it back. */
const SHOW_IDEA_STEP = false

export function NewActivityScreen({ onStart, onCreateBlank, studyNames, onOpenChat }: Props) {
  const [step, setStep] = useState<'mode' | 'choose' | 'scratch' | 'guided'>(SHOW_MODE_STEP ? 'mode' : 'choose')
  // The data collection mode picked in the first step names what is created in the second ("How do you want to create the AI interview?"), instead of "study" (Tamy, 2026-11-23).
  // Only AI interviews can be picked for now; the others are here for when they open.
  const [collection, setCollection] = useState<keyof typeof MODE_NOUNS>('ai-interview')
  const noun = MODE_NOUNS[collection]
  // Which way the last move went, so the step slides in from the right (next) or the left (Back) (Tamy, 2026-11-23; `.step-enter` in index.css).
  const [stepDir, setStepDir] = useState<'forward' | 'back'>('forward')
  const goTo = (next: typeof step, dir: 'forward' | 'back' = 'forward') => {
    setStepDir(dir)
    setStep(next)
  }
  // Each step's screen has its own key, so it remounts and the enter animation plays on every move.
  /**
   * Start from a file (Tamy, 2026-11-16): the card opens the file picker at once, with no page of its own. Once a file is picked, a screen says "Building your study" while it is read (the same
   * reading Create from scratch used for its upload: `analyzeImport`), then the builder opens with its name, goal, audience, objectives and questions. A file with no readable text returns here
   * with a note under the cards.
   */
  const filePicker = useRef<HTMLInputElement>(null)
  const [buildingFromFile, setBuildingFromFile] = useState(false)
  /** The step of reading the file the screen shows as under way (Tamy, 2026-11-17). */
  const [fileStage, setFileStage] = useState<BuildStage | null>(null)
  const [fileNote, setFileNote] = useState<string | undefined>()
  const startFromFile = async (picked: File) => {
    setFileNote(undefined)
    // The picker shows Word files only, but a browser can still let another one through.
    if (!/\.docx$/i.test(picked.name)) return setFileNote(`${picked.name} isn’t a Word (.docx) file. Save your discussion guide as .docx and try again.`)
    setFileStage('read')
    setBuildingFromFile(true)
    try {
      const kept = withFile(undefined, await readIntakeFile(picked))[0]
      if (!kept) {
        setBuildingFromFile(false)
        return setFileNote(`I couldn’t read any text in ${picked.name}. Check that it’s a Word (.docx) file with text in it.`)
      }
      setFileStage('find')
      const read = await analyzeImport(kept, undefined, studyNames)
      setFileStage('open')
      // A file that gives no name is named after itself, so the study is never untitled.
      const name = read.name || fitName(picked.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')) || 'New research study'
      onCreateBlank({ ...EMPTY_SCRATCH_PLAN, name, goal: read.goal, audience: read.audience, objectives: read.objectives, questions: read.questions, file: kept, researchType: undefined, inferred: read.written, importNotes: read.notes, welcome: read.welcome, goodbye: read.goodbye })
    } catch {
      setBuildingFromFile(false)
      setFileNote(`Something went wrong reading ${picked.name}. Try again, or start another way.`)
    }
  }
  // A blank slate: nothing is typed or attached until the researcher does it.
  const [text, setText] = useState('')
  const [file, setFile] = useState<IntakeFile | null>(null)
  // Safe by default: wording only changes when the researcher picks review and improve, and then approves a suggestion.
  // The Manual / Auto switch is hidden for now (2026-11-02), so the mode stays Manual.
  const mode: IntakeMode = 'as-written'
  const picker = useRef<HTMLInputElement>(null)
  // A file dragged over the chat box: the box shows its focus border, and dropping attaches the file as the + button does (Tamy, 2026-11-12, after the usability test with Felipe).
  const [dragging, setDragging] = useState(false)
  const [dropNote, setDropNote] = useState<string | undefined>()
  const dragDepth = useRef(0)
  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes('Files')
  const attach = (picked: File) => {
    setDropNote(undefined)
    void readIntakeFile(picked).then(setFile)
  }
  const onDrop = (e: DragEvent) => {
    if (!hasFiles(e)) return
    e.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    const dropped = e.dataTransfer.files[0]
    if (!dropped) return
    if (/\.(pdf|docx?|txt)$/i.test(dropped.name)) attach(dropped)
    else setDropNote(`${dropped.name} can’t be attached. Use a PDF, DOCX or TXT file.`)
  }

  // A screen of its own while the file is read, so picking a file visibly did something (no AI mark: this path does not lead with AI).
  if (buildingFromFile)
    return (
      <main role="status" aria-live="polite" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-6 py-4 text-center">
        <p className="text-heading-h3 text-surface-foreground">Building your study…</p>
        {/* A checklist of the steps, one done at a time (Tamy, 2026-11-17), as the New study chat's building screen. */}
        <BuildSteps steps={FILE_STEPS} current={currentStep(FILE_STEPS, fileStage)} />
      </main>
    )

  // The first step: the data collection mode (Tamy, 2026-11-20). Same pattern as "How do you want to create your study?": a question, one line under it, and a card for each choice with
  // what it is and a "Best for…" toast. Each description answers "Choose how participants take part": participants are the subject, in the same shape on every card; "Best for…" says in plain words when each fits: depth, scale and time (Tamy, 2026-11-23; no qual/quant jargon, since not everyone who creates studies is a researcher). Only AI interviews can be set up here for now, so the other two have a Coming soon badge and can't be picked.
  if (step === 'mode')
    return (
      <main key="mode" data-step-dir={stepDir} className="step-enter flex min-h-0 flex-1 justify-center overflow-y-auto px-6 py-4">
        <div className="my-auto flex w-full max-w-280 flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h1 className="text-heading-h1 text-surface-foreground">What do you want to create?</h1>
            <p className="text-body-base text-secondary-muted-foreground">Choose how participants take part.</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StartCard icon={<Sparkle size={24} aria-hidden />} title="AI interview" description="Participants choose when to talk one on one with an AI moderator, who follows up to dig deeper into each answer." bestFor="in-depth answers from many people on a short deadline." onSelect={() => { setCollection('ai-interview'); goTo('choose') }} />
            <StartCard icon={<User size={24} aria-hidden />} title="Live interview" description="Participants talk with a moderator in real time, one on one or in a group." bestFor="in-depth answers on sensitive or complex topics." disabled />
            <StartCard icon={<ClipboardText size={24} aria-hidden />} title="Survey" description="Participants answer a set of questions on their own, with no moderator." bestFor="measuring and comparing how people think and behave." disabled />
          </div>
        </div>
      </main>
    )

  if (step === 'choose')
    return (
      <main key="choose" data-step-dir={stepDir} className="step-enter flex min-h-0 flex-1 justify-center overflow-y-auto px-6 py-4">
        <div className="my-auto flex w-full max-w-280 flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h1 className="text-heading-h1 text-surface-foreground">How do you want to create the {noun.full}?</h1>
            <p className="text-body-base text-secondary-muted-foreground">Choose what to start from.</p>
          </div>
          {/* Copy (Tamy, 2026-11-25): card 1 plans first (goal, audience, topics) and then builds; card 2 builds right away and suggests improvements in the builder. Each "Best for" says
              who the card is for ("when you…"), not what it does; "study plan" isn't named, since nobody has seen that panel yet. The first two titles name the action (Share, Upload), so the
              descriptions don't repeat it; the copy card is "Copy past interview" (Tamy, 2026-12-07; it was "Copy an interview"). The brief or idea card has a light bulb, not the AI sparkle, since the upload uses AI too; the guide card keeps its upload icon and says it builds "as written" (Tamy, 2026-11-25). */}
          {/* "Start from a file" says it imports what is already written, in Word only (Jilleun and Zolin, design review 2026-11-20 and 2026-11-18). */}
          {/* Four ways in, each named for what you start from (Tamy, 2026-11-16, as SurveyMonkey, Qualtrics and Typeform separate them: scratch is a blank start, a file and an idea are their own
              ways). An idea is the AI path, and its description says so plainly for researchers who would rather not use AI; "Best for…" closes each card so people can pick by need. All four
              in one row on a wide screen, in a wider column so each title stays on one line (Tamy, 2026-11-16); two columns, then one, on narrower screens. Ordered idea, file, scratch, copy
              (Zolin, 2026-11-17): the AI path first, then a file, then the blank start. */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StartCard icon={<Lightbulb size={24} aria-hidden />} title="Share brief or idea" description={`AI helps figure out the research goal, audience profile, and learning objectives to cover before it builds the ${noun.short}.`} bestFor="when you want help figuring out the details." onSelect={() => (SHOW_IDEA_STEP || !onOpenChat ? goTo('guided') : onOpenChat())} />
            <StartCard icon={<FileArrowUp size={24} aria-hidden />} title="Upload discussion guide" description={`AI builds the ${noun.short} as written and fills in what might be missing from the guide, to review later.`} tag=".docx" bestFor="when you know exactly what to ask." onSelect={() => filePicker.current?.click()} />
            <StartCard icon={<PencilSimpleLine size={24} aria-hidden />} title="Start from scratch" description={`Name the ${noun.short} and write the questions in the builder.`} bestFor={`when you want to create the ${noun.short} yourself.`} onSelect={() => goTo('scratch')} />
            {/* The cards name things without "your" (Tamy, 2026-12-04). */}
            {/* Start from a file says it uses AI (Tamy, 2026-11-16): the questions are read by rules, but document-read writes the name, goal, audience and objectives the file does not state. */}
            {/* "Import" and a download tray read as uploading a file (Tamy, 2026-11-16): named for what you start from, with a copy icon. */}
            <StartCard icon={<CopySimple size={24} aria-hidden />} title={`Copy past ${noun.short}`} description="Pick one from another project and edit it in the builder." bestFor={`when you’re repeating a past ${noun.short}.`} disabled />
          </div>
          {fileNote && <p className="text-body-small text-destructive-foreground">{fileNote}</p>}
          {SHOW_MODE_STEP && (
            <div>
              {/* Back to the data collection mode, the same Back as the other steps. */}
              <Button type="button" variant="outline" onClick={() => goTo('mode', 'back')}>
                <ArrowLeft size={16} aria-hidden /> Back
              </Button>
            </div>
          )}
          <input
            ref={filePicker}
            type="file"
            // A Word document only, as Quick Composer takes (Zolin, 2026-11-18): other files are greyed out in the picker.
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="sr-only"
            tabIndex={-1}
            aria-label="Choose a discussion guide"
            onChange={(e) => {
              const picked = e.target.files?.[0]
              e.target.value = ''
              if (picked) void startFromFile(picked)
            }}
          />
        </div>
      </main>
    )

  if (step === 'scratch')
    return (
      <div key="scratch" data-step-dir={stepDir} className="step-enter flex min-h-0 flex-1 flex-col">
        <ScratchSetup onCreate={onCreateBlank} onBack={() => goTo('choose', 'back')} />
      </div>
    )

  return (
    <main key="guided" data-step-dir={stepDir} className="step-enter flex min-h-0 flex-1 justify-center overflow-y-auto px-6 py-4">
      <div className="my-auto flex w-full max-w-188 flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-heading-h1 text-surface-foreground">Let’s turn your questions into insights</h1>
          {/* The only instruction, file first; the placeholder is an example, not a second instruction (Tamy, 2026-11-12, after the usability test with Felipe: he did not notice he could attach a file). */}
          <p className="text-body-base text-secondary-muted-foreground">Get started by attaching a discussion guide, or by describing what you want to learn.</p>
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
            if (picked) attach(picked)
          }}
        />
        {/* The disclaimer sits 4px under the chat box (Tamy, 2026-11-17). */}
        <div className="flex flex-col gap-1">
        <div
          className={dragging ? '[&>div]:border-input-accent [&>div]:bg-accent-soft' : undefined}
          onDragEnter={(e) => {
            if (!hasFiles(e)) return
            e.preventDefault()
            dragDepth.current += 1
            setDragging(true)
          }}
          onDragOver={(e) => {
            if (!hasFiles(e)) return
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
          }}
          onDragLeave={(e) => {
            if (!hasFiles(e)) return
            dragDepth.current = Math.max(0, dragDepth.current - 1)
            if (dragDepth.current === 0) setDragging(false)
          }}
          onDrop={onDrop}
        >
        <ChatInput
          value={text}
          onValueChange={setText}
          onPaste={(e) => pasteAsFile(e, file, setFile)}
          // The example stays with a file attached, until something is typed (Tamy, 2026-12-02).
          placeholder="For example: Why do customers order less after their first few deliveries?"
          aria-label="What are you trying to learn?"
          onAttach={() => picker.current?.click()}
          attachAriaLabel="Attach a file"
          onSubmit={(value) => onStart(value, file, mode)}
          attachments={file && <FileAttachment name={file.name} type={file.type} onRemove={() => setFile(null)} removeLabel={`Remove ${file.name}`} />}
        />
        </div>
        <AiDisclaimer />
        </div>
        {dropNote && <p className="text-body-small text-destructive-foreground">{dropNote}</p>}
        <div>
          {/* The same Back as Create from scratch: outline, default size, "Back" (Tamy, 2026-11-12). */}
          <Button type="button" variant="outline" onClick={() => goTo('choose', 'back')}>
            <ArrowLeft size={16} aria-hidden /> Back
          </Button>
        </div>
      </div>
    </main>
  )
}
