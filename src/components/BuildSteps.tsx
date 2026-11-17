import { CheckCircle, Circle, CircleNotch } from '@phosphor-icons/react'
import type { BuildStep } from '../intake/buildSteps'

/**
 * The building screen's checklist (Tamy, 2026-11-17): every step before the current one is done (a filled check in the orchid accent, text-accent-foreground), the current one spins, the rest wait (an empty circle). It replaces the
 * paragraph that said what was happening, so the researcher sees the build move.
 */
export function BuildSteps({ steps, current }: { steps: BuildStep[]; current: number }) {
  return (
    <ol aria-label="Steps" className="flex w-full max-w-110 flex-col gap-3 rounded-2xl border border-border bg-surface p-5 text-start">
      {steps.map((s, i) => {
        const done = i < current
        const now = i === current
        return (
          <li key={s.stage} className="flex items-start gap-2.5" aria-current={now ? 'step' : undefined}>
            <span className="flex size-6 shrink-0 items-center justify-center" aria-hidden>
              {done ? <CheckCircle size={20} weight="fill" className="block text-accent-foreground" /> : now ? <CircleNotch size={20} className="block animate-spin text-primary" /> : <Circle size={20} className="block text-muted-foreground" />}
            </span>
            <span className={`text-body-base ${done || now ? 'text-surface-foreground' : 'text-secondary-muted-foreground'}`}>
              {s.label}
              <span className="sr-only">{done ? ' (done)' : now ? ' (in progress)' : ''}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
