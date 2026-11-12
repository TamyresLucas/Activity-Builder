import { useRef, useState, type DragEvent, type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Button, ChatInput, FileAttachment, Tooltip, TooltipContent, TooltipTrigger, TopicCard } from '@discuss-ds/ui'
import { ArrowLeft, DownloadSimple, PencilSimpleLine, Sparkle } from '@phosphor-icons/react'
import type { ScratchPlan } from '../scratchPlan'
import { readIntakeFile } from '../lib'
import type { IntakeFile, IntakeMode } from '../ai/intake'
import { AutoManualSelect, type AutoManual } from './AutoManualSelect'
import { ScratchSetup } from './ScratchSetup'

interface Props {
  /** The researcher sent their message (and file), and chose how the AI treats their wording. */
  onStart: (text: string, file: IntakeFile | null, mode: IntakeMode) => void
  /** Create from scratch: a study with what the researcher filled in the steps (name, goal, objectives, audience, method, file) opens in the builder. */
  onCreateBlank: (plan: ScratchPlan) => void
  /** The names of the project's studies, so a name read from an imported file differs from them. */
  studyNames?: string[]
}

/** A card that starts one way of creating a study: the design system's topic card, clickable and reachable by keyboard; a card for what is not available yet is shown but does nothing. */
function StartCard({ icon, title, description, disabled, onSelect }: { icon: React.ReactNode; title: string; description: string; disabled?: boolean; onSelect?: () => void }) {
  const choose = () => !disabled && onSelect?.()
  return (
    <TopicCard
      icon={icon}
      title={title}
      description={description}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      // The icon sits above the heading (Tamy, 2026-11-06): the DS card puts them in a row, so its inner row is turned into a column.
      className={`[&>div:first-child>div]:flex-col [&>div:first-child>div]:items-start [&>div:first-child>div]:gap-3 ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer transition-shadow hover:border-accent hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary'}`}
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

/** The label of ChatInput's + button, shown as its tooltip. */
const ADD_LABEL = 'Add'

/**
 * A tooltip on ChatInput's + button (Tamy, 2026-11-12: "when I hover the plus, show the tooltip Add"). Workaround: the design system's ChatInput (0.37.0) gives the button no tooltip and no
 * way to wrap it, so the tooltip is anchored to an invisible box placed over the button while it is hovered or focused. Remove it once ChatInput shows its add label as a tooltip.
 */
function AddButtonTooltip({ children }: { children: ReactNode }) {
  const wrapper = useRef<HTMLDivElement>(null)
  const [anchor, setAnchor] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const addButton = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>(`button[aria-label="${ADD_LABEL}"]`) : null)
  const show = (e: PointerEvent | FocusEvent) => {
    const button = addButton(e.target)
    if (!button || !wrapper.current) return
    const b = button.getBoundingClientRect()
    const w = wrapper.current.getBoundingClientRect()
    setAnchor({ left: b.left - w.left, top: b.top - w.top, width: b.width, height: b.height })
  }
  const hide = (e: PointerEvent | FocusEvent) => {
    const button = addButton(e.target)
    if (button && !button.contains(e.relatedTarget as Node | null)) setAnchor(null)
  }
  return (
    <div ref={wrapper} className="relative" onPointerOver={show} onPointerOut={hide} onFocus={show} onBlur={hide} onPointerDown={() => setAnchor(null)}>
      {children}
      <Tooltip open={!!anchor}>
        <TooltipTrigger asChild>
          <span aria-hidden className="pointer-events-none absolute" style={anchor ?? { left: 0, top: 0, width: 0, height: 0 }} />
        </TooltipTrigger>
        <TooltipContent>{ADD_LABEL}</TooltipContent>
      </Tooltip>
    </div>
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
 * The New study screen. It opens on three ways to create a study (Tamy and Zolin, 2026-11-05): from scratch (the study plan's parts in steps, `ScratchSetup`, then the study in the builder), from another project
 * (not available yet) or with the AI-guided setup (describe what you want to learn, or attach a file).
 */
export function NewActivityScreen({ onStart, onCreateBlank, studyNames }: Props) {
  const [step, setStep] = useState<'choose' | 'scratch' | 'guided'>('choose')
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

  if (step === 'choose')
    return (
      <main className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-6 py-4">
        <div className="flex w-full max-w-188 flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h1 className="text-heading-h1 text-surface-foreground">How do you want to create your study?</h1>
            <p className="text-body-base text-secondary-muted-foreground">Start from a blank study, or let the AI guide you through the setup.</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StartCard icon={<PencilSimpleLine size={24} aria-hidden />} title="Create from scratch" description="Name your study and say what it should learn, then write the questions yourself." onSelect={() => setStep('scratch')} />
            <StartCard icon={<DownloadSimple size={24} aria-hidden />} title="Import from project" description="Coming soon: reuse a study from another project." disabled />
            <StartCard icon={<Sparkle size={24} aria-hidden />} title="AI-guided setup" description="Describe what you want to learn, or attach a file, and the AI drafts the study with you." onSelect={() => setStep('guided')} />
          </div>
        </div>
      </main>
    )

  if (step === 'scratch') return <ScratchSetup onCreate={onCreateBlank} onBack={() => setStep('choose')} studyNames={studyNames} />

  return (
    <main className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-6 py-4">
      <div className="flex w-full max-w-188 flex-col gap-4">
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
        <AddButtonTooltip>
        <ChatInput
          value={text}
          onValueChange={setText}
          placeholder="For example: Why do customers order less after their first few deliveries?"
          aria-label="What are you trying to learn?"
          addLabel={ADD_LABEL}
          onAdd={() => picker.current?.click()}
          onSubmit={(value) => onStart(value, file, mode)}
          attachments={file && <FileAttachment name={file.name} type={file.type} onRemove={() => setFile(null)} removeLabel={`Remove ${file.name}`} />}
        />
        </AddButtonTooltip>
        </div>
        {dropNote && <p className="text-body-small text-destructive-foreground">{dropNote}</p>}
        <div>
          {/* The same Back as Create from scratch: outline, default size, "Back" (Tamy, 2026-11-12). */}
          <Button type="button" variant="outline" onClick={() => setStep('choose')}>
            <ArrowLeft size={16} aria-hidden /> Back
          </Button>
        </div>
      </div>
    </main>
  )
}
