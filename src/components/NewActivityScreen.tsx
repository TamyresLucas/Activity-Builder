import { useRef, useState, type KeyboardEvent } from 'react'
import { Button, ChatInput, Field, FileAttachment, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, TopicCard } from '@discuss-ds/ui'
import { ArrowLeft, DownloadSimple, PencilSimpleLine, Sparkle } from '@phosphor-icons/react'
import { researchTypeChoices, researchTypeInfo, type ResearchTypeId } from '../researchTypes'
import { NAME_LENGTH } from '../types'
import { readIntakeFile } from '../lib'
import type { IntakeFile, IntakeMode } from '../ai/intake'
import { AutoManualSelect, type AutoManual } from './AutoManualSelect'

interface Props {
  /** The researcher sent their message (and file), and chose how the AI treats their wording. */
  onStart: (text: string, file: IntakeFile | null, mode: IntakeMode) => void
  /** Create from scratch: a blank study with this name and research method opens in the builder. */
  onCreateBlank: (name: string, researchType: ResearchTypeId) => void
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

const MODE_DESCRIPTIONS: Record<AutoManual, string> = {
  manual: 'Builds your questions as written and asks about gaps',
  auto: 'Fills in gaps and suggests better wording',
}

/** Manual = program as written and ask; Auto = infer and review. Approved wording is only ever changed with the researcher's say-so. */
export function ModeSelect({ value, onChange }: { value: IntakeMode; onChange: (mode: IntakeMode) => void }) {
  return <AutoManualSelect value={value === 'review' ? 'auto' : 'manual'} onChange={(v) => onChange(v === 'auto' ? 'review' : 'as-written')} descriptions={MODE_DESCRIPTIONS} />
}

/**
 * The New study screen. It opens on three ways to create a study (Tamy and Zolin, 2026-11-05): from scratch (a name and a research method, then a blank study in the builder), from another project
 * (not available yet) or with the AI-guided setup (describe what you want to learn, or attach a file).
 */
export function NewActivityScreen({ onStart, onCreateBlank }: Props) {
  const [step, setStep] = useState<'choose' | 'scratch' | 'guided'>('choose')
  // A blank slate: nothing is typed or attached until the researcher does it.
  const [text, setText] = useState('')
  const [file, setFile] = useState<IntakeFile | null>(null)
  const [name, setName] = useState('')
  const [researchType, setResearchType] = useState<ResearchTypeId | undefined>()
  // Safe by default: wording only changes when the researcher picks review and improve, and then approves a suggestion.
  // The Manual / Auto switch is hidden for now (2026-11-02), so the mode stays Manual.
  const mode: IntakeMode = 'as-written'
  const picker = useRef<HTMLInputElement>(null)
  const nameOk = name.trim().length >= NAME_LENGTH.min && name.trim().length <= NAME_LENGTH.max

  if (step === 'choose')
    return (
      <main className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-6 py-4">
        <div className="flex w-full max-w-188 flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h1 className="text-heading-h1 text-surface-foreground">How do you want to create your study?</h1>
            <p className="text-body-base text-secondary-muted-foreground">Start from a blank study, or let the AI guide you through the setup.</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StartCard icon={<PencilSimpleLine size={24} aria-hidden />} title="Create from scratch" description="Name your study, pick a research method and write the questions yourself." onSelect={() => setStep('scratch')} />
            <StartCard icon={<DownloadSimple size={24} aria-hidden />} title="Import from project" description="Coming soon: reuse a study from another project." disabled />
            <StartCard icon={<Sparkle size={24} aria-hidden />} title="AI-guided setup" description="Describe what you want to learn, or attach a file, and the AI drafts the study with you." onSelect={() => setStep('guided')} />
          </div>
        </div>
      </main>
    )

  if (step === 'scratch')
    return (
      <main className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-6 py-4">
        <form
          className="flex w-full max-w-125 flex-col gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            if (nameOk && researchType) onCreateBlank(name.trim(), researchType)
          }}
        >
          <div className="flex flex-col gap-2">
            <h1 className="text-heading-h1 text-surface-foreground">Create from scratch</h1>
            <p className="text-body-base text-secondary-muted-foreground">Give your study a name and pick its research method. You can change both later in Settings.</p>
          </div>
          <Field label="Study name">{(control) => <Input {...control} value={name} maxLength={NAME_LENGTH.max} onChange={(e) => setName(e.target.value)} placeholder="For example “Checkout feedback”" />}</Field>
          <Field label="Research method">
            {(control) => (
              <Select value={researchType} onValueChange={(v) => setResearchType(v as ResearchTypeId)}>
                <SelectTrigger {...control} aria-label="Research method">
                  <SelectValue placeholder="Choose the kind of study">{researchType ? researchTypeInfo(researchType).label : undefined}</SelectValue>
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
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setStep('choose')}>
              Back
            </Button>
            <Button type="submit" disabled={!nameOk || !researchType}>
              Create study
            </Button>
          </div>
        </form>
      </main>
    )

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
        <ChatInput
          value={text}
          onValueChange={setText}
          placeholder="Describe what you are trying to learn, or ask me anything…"
          aria-label="What are you trying to learn?"
          addLabel="Attach a file"
          onAdd={() => picker.current?.click()}
          onSubmit={(value) => onStart(value, file, mode)}
          attachments={file && <FileAttachment name={file.name} type={file.type} onRemove={() => setFile(null)} removeLabel={`Remove ${file.name}`} />}
        />
        <div>
          <Button type="button" variant="ghost" size="sm" onClick={() => setStep('choose')}>
            <ArrowLeft size={16} aria-hidden /> Back to the ways to start
          </Button>
        </div>
      </div>
    </main>
  )
}
