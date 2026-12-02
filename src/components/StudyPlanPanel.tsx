import { useState, type ReactNode } from 'react'
import { Button, Switch } from '@discuss-ds/ui'
import { CaretDown, CaretUp, CheckCircle, Circle } from '@phosphor-icons/react'
import { AudienceText } from './AudienceTopicCard'
import { GradientSpinner } from './BuildSteps'
import { CardAskAi } from './CardAskAi'
import type { Proposal } from '../ai/intake'
import { STUDY_DETAILS_SUPPORT, StudyDetailsList } from './StudyDetailsList'
import type { PlanCards } from '../intake/planCards'

interface Props {
  proposal: Proposal
  /** Which items have what they need (`planCards`): those are checked and can be opened; the others wait, empty. */
  cards: PlanCards
  /** The chat is working on a turn: the first item still to collect shows the spinner, as the building screen's current step does. */
  working?: boolean
  /** Builds the study, once the plan is ready and the researcher brought nothing to improve (Tamy, 2026-11-18): the plan's footer shows Build study. */
  onBuild?: () => void
  /** Build study shows from the first item on (Tamy, 2026-11-27); not when the chat's Build with improvements / Build it as written builds instead. */
  showBuild?: boolean
  /** The researcher brought questions: Improve my questions, beside Build study, says whether to build them with the review's improvements or as written (Tamy, 2026-11-28; it replaces the
   *  chat's Build with improvements / Build it as written). */
  improve?: { on: boolean; onChange: (on: boolean) => void }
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
  /** Not needed to build (the study details): Build study turns primary without it. */
  optional?: boolean
  body: ReactNode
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
 * of them while the chat works). No Inferred tags here (Tamy, 2026-11-27): they are only in the builder, for a study imported from a file. No questions (Jilleun, after talking with Zolin and Amy, 2026-11-17) and no research method (Tamy): the questions are written when the study is built.
 * Build study is in the footer when the researcher brought nothing to improve (Tamy, 2026-11-18).
 */
export function StudyPlanPanel({ proposal, cards, working, onBuild, showBuild, improve, building, width }: Props) {
  const [open, setOpen] = useState<Item['key'][]>([])
  const toggle = (key: Item['key']) => setOpen((o) => (o.includes(key) ? o.filter((k) => k !== key) : [...o, key]))
  const items: Item[] = [
    { key: 'goal', label: 'Research goal', support: 'What you want to learn, and why', done: cards.goal, body: proposal.goal },
    { key: 'audience', label: 'Audience profile', support: 'Who you want to interview', done: cards.audience, body: <AudienceText text={proposal.audience} selection={proposal.audienceSelection} /> },
    // The learning objectives sit under the audience profile (Tamy, 2026-11-27; under the goal before, user 2026-11-05).
    {
      key: 'objectives',
      label: 'Learning objectives',
      support: 'The topics you want to find out about',
      done: cards.objectives,
      body: <Bullets lines={proposal.objectives ?? []} />,
    },
    // Optional (Zolin's item 3, 2026-11-16), but always listed, as the opening message names four things: an empty circle until there are some, so the count is always "N of 4" and
    // the step never appears from nowhere (Kirsten's walkthrough, Tamy 2026-12-02). Each detail says how it is used.
    { key: 'details', label: 'Study details', support: STUDY_DETAILS_SUPPORT, done: cards.details, optional: true, body: <StudyDetailsList details={proposal.details} /> },
  ]
  // The item just filled in opens by itself, so the researcher sees what the chat wrote without clicking (Tamy, 2026-11-30), and the ones before it close, so the plan stays short
  // (Kirsten's walkthrough, Tamy 2026-12-02: with every step open it was too tall to scroll back). Any of them opens again with its caret.
  const [seen, setSeen] = useState<Item['key'][]>([])
  const newlyDone = items.filter((i) => i.done && !seen.includes(i.key)).map((i) => i.key)
  if (newlyDone.length) {
    setSeen((s) => [...s, ...newlyDone.filter((k) => !s.includes(k))])
    setOpen(newlyDone.slice(-1))
  }
  const current = working ? items.findIndex((i) => !i.done) : -1
  const allDone = items.every((i) => i.done || i.optional)
  return (
    // The chat keeps at least 400px whatever width the plan was dragged to (the divider beside it is 24px). The plan is as tall as what it shows, up to the chat's height, and grows and
    // shrinks as steps open and close (Tamy, 2026-11-27); past that its steps scroll.
    <aside
      aria-label="Study plan"
      className={`mt-4 flex max-h-[calc(100%-1rem)] min-h-0 shrink-0 flex-col self-start overflow-hidden rounded-2xl border border-border bg-surface ${width ? '' : 'w-88 lg:w-100 xl:w-120'}`}
      style={width ? { width, maxWidth: 'calc(100% - 424px)' } : undefined}
    >
      <header className="flex flex-col gap-1 border-b border-border px-5 py-4">
        <h2 className="text-heading-h3 text-foreground">Study Plan</h2>
        <p className="text-body-small text-surface-foreground">Here’s what I’ll need to build your study. You can keep refining it in the chat.</p>
      </header>
      <div className="min-h-0 overflow-y-auto p-5">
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
                    </span>
                    {item.done && (
                      <Button type="button" variant="ghost" size="icon-sm" className="-my-1" aria-expanded={expanded} aria-controls={bodyId} aria-label={`${expanded ? 'Hide' : 'Show'} the ${item.label.toLowerCase()}`} onClick={() => toggle(item.key)}>
                        {expanded ? <CaretUp size={16} aria-hidden /> : <CaretDown size={16} aria-hidden />}
                      </Button>
                    )}
                  </div>
                  {expanded && (
                    <div id={bodyId} className="group/ask chat-enter flex flex-col gap-2 rounded-xl border border-border p-4">
                      {/* Ask AI inside the open card, on its support line, as on the builder's cards (Tamy, 2026-11-28): shown while the card is hovered or focused, or while it is on; it puts
                          the step's name in front of the chat message. */}
                      <span className="flex min-h-5 items-center gap-2">
                        <span className="min-w-0 flex-1 text-body-small text-secondary-muted-foreground">{item.support}</span>
                        <span className="-my-1.5 flex">
                          <CardAskAi id={item.key} label={item.label.toLowerCase()} />
                        </span>
                      </span>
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
      {/* From the research goal on, Build study is an outline button (Tamy, 2026-11-27): clicking it before the plan is ready has the AI fill in the rest, then builds. Once every
          step is checked it is the primary button (Tamy, 2026-11-27). It waits (disabled) while the chat works. */}
      {(onBuild || showBuild) && (
        <footer className="flex items-center justify-end gap-4 border-t border-border px-5 py-4">
          {improve && (
            <span className="mr-auto flex items-center gap-2">
              <Switch id="improve-questions" checked={improve.on} onCheckedChange={improve.onChange} disabled={building} />
              <label htmlFor="improve-questions" className="text-ui-label text-surface-foreground">
                Improve my questions
              </label>
            </span>
          )}
          <Button variant={allDone ? 'default' : 'outline'} disabled={!onBuild || building} onClick={onBuild}>
            Build study
          </Button>
        </footer>
      )}
    </aside>
  )
}
