import { useState } from 'react'
import { Button, Field, Input, Textarea } from '@discuss-ds/ui'
import { ArrowLeft, Plus } from '@phosphor-icons/react'
import { detailsProblems, EMPTY_SCRATCH_PLAN, planReady, type ScratchPlan } from '../scratchPlan'
import { NAME_LENGTH } from '../types'

interface Props {
  onCreate: (plan: ScratchPlan) => void
  /** Back: to the ways to create a study. */
  onBack: () => void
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
 * Start from scratch: one page with the study name and research goal (required) and the audience profile (optional; Zolin, 2026-11-10), then a blank builder. The button reads Create study
 * and stays disabled until the name and goal are filled in. The study type is Custom, picked later in Settings.
 * No upload since 2026-11-16 (Tamy, after comparing SurveyMonkey, Qualtrics and Typeform: "from scratch" is a blank start): a file is its own way in, Start from a file, which opens the file
 * picker straight from its card (`NewActivityScreen`).
 */
export function ScratchSetup({ onCreate, onBack }: Props) {
  const [plan, setPlan] = useState<ScratchPlan>(EMPTY_SCRATCH_PLAN)

  const problems = detailsProblems(plan)
  // An empty required field only keeps Create study disabled; a problem with what was typed (too short, too long) shows under its field.
  const shown = (key: keyof typeof problems) => (plan[key].trim() ? problems[key] : undefined)
  const update = (changes: Partial<ScratchPlan>) => setPlan((p) => ({ ...p, ...changes }))
  const ready = planReady(plan)

  return (
    <main className="flex min-h-0 flex-1 items-center justify-center px-6 py-4">
      <form
        className="flex max-h-full min-h-0 w-full max-w-150 flex-col gap-10"
        onSubmit={(e) => {
          e.preventDefault()
          if (ready) onCreate({ ...plan, researchType: undefined })
        }}
      >
        {/* The title alone, aligned with the fields (Tamy, 2026-11-12: no support text, left-aligned). */}
        <h1 className="text-heading-h1 text-surface-foreground">Start from scratch</h1>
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
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button type="button" variant="outline" onClick={onBack}>
            <ArrowLeft size={16} aria-hidden /> Back
          </Button>
          <Button type="submit" disabled={!ready}>
            <Plus size={16} aria-hidden />
            Create study
          </Button>
        </div>
      </form>
    </main>
  )
}
