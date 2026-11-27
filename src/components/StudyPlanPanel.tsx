import { useState, type ReactNode } from 'react'
import { Button } from '@discuss-ds/ui'
import { CaretDown, CaretUp, CheckCircle, Circle } from '@phosphor-icons/react'
import { AudienceText } from './AudienceTopicCard'
import { briefTag } from './BriefTag'
import { GradientSpinner } from './BuildSteps'
import type { Proposal } from '../ai/intake'
import { studyDetailLines } from '../types'
import type { PlanCards } from '../intake/planCards'

interface Props {
  proposal: Proposal
  /** Which items have what they need (`planCards`): those are checked and can be opened; the others wait, empty. */
  cards: PlanCards
  /** The chat is working on a turn: the first item still to collect shows the spinner, as the building screen's current step does. */
  working?: boolean
  /** The goal and the objectives the researcher kept (thumbs up), by text: their Inferred tag is gone. */
  kept: string[]
  onKeep: (key: string) => void
  /** What the researcher asks to change about the goal or the objectives (thumbs down): sent to the chat as their message. */
  onAdjust: (request: string) => void
  /** Builds the study, once the plan is ready and the researcher brought nothing to improve (Tamy, 2026-11-18): the plan's footer shows Build study. */
  onBuild?: () => void
  /** The plan is complete: Build study is the primary button. Before that it is an outline button, and clicking it asks the AI to fill in the rest, then builds (Tamy, 2026-11-27). */
  buildReady?: boolean
  /** Build study shows from the first item on (Tamy, 2026-11-27); not when the chat's Build with improvements / Build it as written builds instead. */
  showBuild?: boolean
  building?: boolean
  /** The width the researcher dragged the plan to (px), or undefined for the default widths by screen size. */
  width?: number
}

interface Item {
  key: 'goal' | 'audience' | 'objectives' | 'details'
  label: string
  /** What the item holds, in the chat's plain words (Tamy, 2026-11-17). */
  support: string
  done: boolean
  body: ReactNode
  badge?: ReactNode
}

/** A bulleted list, as the cards showed the objectives and the study details. */
function Bullets({ lines }: { lines: string[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {lines.map((line, i) => (
        <li key={`${i}-${line}`} className="flex gap-2 break-words">
          <span aria-hidden>•</span>
          <span className="min-w-0 flex-1">{line}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * The study plan beside the chat as a checklist (Tamy, 2026-11-27), in the building screen's step pattern (`BuildSteps`): the research goal, the audience profile, the learning objectives
 * and, when there are any, the study details. An item the chat has collected is checked and opens to show what it holds; one still to collect is an empty circle (the spinner on the first
 * of them while the chat works). No questions (Jilleun, after talking with Zolin and Amy, 2026-11-17) and no research method (Tamy): the questions are written when the study is built.
 * Build study is in the footer when the researcher brought nothing to improve (Tamy, 2026-11-18).
 */
export function StudyPlanPanel({ proposal, cards, working, kept, onKeep, onAdjust, onBuild, buildReady, showBuild, building, width }: Props) {
  const tag = (field: 'goal' | 'audience' | 'objectives', text: string, name: string) => briefTag(proposal, field, text, name, kept, onKeep, onAdjust)
  const [open, setOpen] = useState<Item['key'][]>([])
  const toggle = (key: Item['key']) => setOpen((o) => (o.includes(key) ? o.filter((k) => k !== key) : [...o, key]))
  const items: Item[] = [
    { key: 'goal', label: 'Research Goal', support: 'What you want to learn, and why', done: cards.goal, body: proposal.goal },
    { key: 'audience', label: 'Audience Profile', support: 'Who you want to interview', done: cards.audience, body: <AudienceText text={proposal.audience} selection={proposal.audienceSelection} /> },
    // The learning objectives sit under the audience profile (Tamy, 2026-11-27; under the goal before, user 2026-11-05).
    {
      key: 'objectives',
      label: 'Learning Objectives',
      support: 'The topics you want to find out about',
      done: cards.objectives,
      body: <Bullets lines={proposal.objectives ?? []} />,
      badge: tag('objectives', (proposal.objectives ?? []).join('\n'), 'learning objectives'),
    },
    // What the questions depend on (Zolin's item 3, 2026-11-16): optional, so listed only when there are some.
    ...(cards.details ? [{ key: 'details' as const, label: 'Study details', support: 'What your questions depend on', done: true, body: <Bullets lines={studyDetailLines(proposal.details)} /> }] : []),
  ]
  const current = working ? items.findIndex((i) => !i.done) : -1
  return (
    // The chat keeps at least 400px whatever width the plan was dragged to (the divider beside it is 24px).
    <aside
      aria-label="Study plan"
      className={`mt-4 flex min-h-0 shrink-0 flex-col overflow-hidden rounded-2xl border border-border bg-surface ${width ? '' : 'w-88 lg:w-100 xl:w-120'}`}
      style={width ? { width, maxWidth: 'calc(100% - 424px)' } : undefined}
    >
      <header className="flex flex-col gap-1 border-b border-border px-5 py-4">
        <h2 className="text-heading-h3 text-foreground">Study Plan</h2>
        <p className="text-body-small text-surface-foreground">Here’s what I’ll need to build your study. You can keep refining it in the chat.</p>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {/* How far the plan is, above the steps (Tamy, 2026-11-27): "1 of 3 ready", counting the study details only when they are listed. Announced as it changes. */}
        <p className="mb-3 text-body-small text-secondary-muted-foreground" aria-live="polite">
          {items.filter((i) => i.done).length} of {items.length} ready
        </p>
        <ol aria-label="What I need" className="flex min-w-0 flex-col">
          {items.map((item, i) => {
            const now = i === current
            const expanded = item.done && open.includes(item.key)
            const bodyId = `plan-item-${item.key}`
            const last = i === items.length - 1
            // The line to the next step is in the accent when both steps are done, as the design system's StepPath turns green between two completed steps.
            const joined = item.done && !!items[i + 1]?.done
            return (
              <li key={item.key} className="flex gap-2.5" aria-current={now ? 'step' : undefined}>
                {/* The step's icon and, under it, the straight line to the next step (Tamy, 2026-11-27), running past what an open step shows. */}
                <span className="flex w-6 shrink-0 flex-col items-center" aria-hidden>
                  <span className="flex h-7 w-6 shrink-0 items-center justify-center">
                    {item.done ? <CheckCircle size={20} weight="fill" className="block text-accent-foreground" /> : now ? <GradientSpinner /> : <Circle size={20} className="block text-muted-foreground" />}
                  </span>
                  {!last && <span className={`my-1 w-0.5 flex-1 rounded-full ${joined ? 'bg-accent-foreground' : 'bg-border'}`} />}
                </span>
                <div className={`flex min-w-0 flex-1 flex-col gap-2 ${last ? '' : 'pb-4'}`}>
                  <div className="flex min-h-7 items-center gap-2">
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                      <span className={`text-body-base ${item.done || now ? 'text-surface-foreground' : 'text-secondary-muted-foreground'}`}>
                        {item.label}
                        <span className="sr-only">{item.done ? ' (done)' : now ? ' (in progress)' : ' (not yet)'}</span>
                      </span>
                      {item.done && item.badge}
                    </span>
                    {item.done && (
                      <Button type="button" variant="ghost" size="icon-sm" className="-my-1" aria-expanded={expanded} aria-controls={bodyId} aria-label={`${expanded ? 'Hide' : 'Show'} the ${item.label.toLowerCase()}`} onClick={() => toggle(item.key)}>
                        {expanded ? <CaretUp size={16} aria-hidden /> : <CaretDown size={16} aria-hidden />}
                      </Button>
                    )}
                  </div>
                  {expanded && (
                    <div id={bodyId} className="chat-enter flex flex-col gap-2 rounded-xl border border-border p-4">
                      <span className="text-body-small text-secondary-muted-foreground">{item.support}</span>
                      <div className="text-body-base text-surface-foreground break-words">{item.body}</div>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      </div>
      {/* Build study is a button on the plan again when the researcher started from an idea (Tamy, 2026-11-18), not an option in the chat box; with a file or questions brought, the
          chat's "Build with improvements / Build it as written" builds it instead. */}
      {/* From the research goal on, Build study is an outline button (Tamy, 2026-11-27): clicking it before the plan is ready has the AI fill in the rest, then builds. Once the whole
          plan is ready it is the primary button. It waits (disabled) while the chat works. */}
      {(onBuild || showBuild) && (
        <footer className="flex items-center justify-end gap-2 border-t border-border px-5 py-4">
          <Button variant={buildReady ? 'default' : 'outline'} disabled={!onBuild || building} onClick={onBuild}>
            Build study
          </Button>
        </footer>
      )}
    </aside>
  )
}
