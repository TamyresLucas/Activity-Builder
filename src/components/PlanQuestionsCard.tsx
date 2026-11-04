import { useState } from 'react'
import { Badge, Button, StatCard } from '@discuss-ds/ui'
import { CaretDown } from '@phosphor-icons/react'
import type { ProposedQuestion } from '../ai/intake'
import { answersOf } from '../intake/agent'
import { QUESTION_KIND_LABELS } from '../types'

/** One question as the Study Plan shows it: its type, its wording, its answers, and under a rule what the AI moderator is told to listen for (Inferred when the AI wrote it). */
function PlanQuestion({ q }: { q: ProposedQuestion }) {
  const answers = answersOf(q)
  const inferredContext = !!q.context && !q.stated?.includes('aiContext')
  return (
    <div className="flex flex-col rounded-lg border border-border bg-surface">
      <div className="flex flex-col gap-4 p-4">
        <div className="flex flex-col gap-2">
          <span className="flex h-7 items-center">
            <Badge type="primary">{QUESTION_KIND_LABELS[q.kind]}</Badge>
          </span>
          <p className="text-heading-h4 text-card-foreground">{q.text}</p>
        </div>
        {q.kind === 'rating' && q.scale ? (
          // The points of the scale as boxes, with the labels at its ends under them.
          <div className="flex flex-col gap-2">
            <ul className="flex flex-wrap gap-2">
              {Array.from({ length: q.scale.max }, (_, i) => (
                <li key={i} className="rounded-sm border border-border px-2.5 py-1.5 text-ui-label text-card-foreground">
                  {i + 1}
                </li>
              ))}
            </ul>
            {(q.scale.lowLabel || q.scale.highLabel) && (
              <p className="flex justify-between gap-4 text-body-small text-muted-foreground">
                <span>{q.scale.lowLabel}</span>
                <span className="text-right">{q.scale.highLabel}</span>
              </p>
            )}
          </div>
        ) : (
          answers.length > 0 && (
            <ul className="list-disc ps-6 text-body-base text-card-foreground">
              {answers.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          )
        )}
      </div>
      <div className="flex min-h-12 flex-col justify-center gap-1 border-t border-border px-4 py-2">
        {q.context ? (
          <>
            {inferredContext && (
              <span className="flex">
                <Badge type="secondary">Inferred</Badge>
              </span>
            )}
            <p className="text-body-small text-card-foreground">{q.context}</p>
          </>
        ) : (
          <p className="text-ui-caption text-muted-foreground">No added context</p>
        )}
      </div>
    </div>
  )
}

/**
 * The questions of the plan, as in the design review: a card titled with the data collection mode and the number of questions, that collapses, holding the open and closed counts and one card per
 * question. With none yet, they are drafted from the research method when the study is built.
 */
export function PlanQuestionsCard({ title, questions }: { title: string; questions: ProposedQuestion[] }) {
  const [open, setOpen] = useState(true)
  const openEnds = questions.filter((q) => q.kind === 'open-end').length
  return (
    <section aria-label="Questions" className="flex flex-col rounded-2xl border border-border bg-surface">
      <header className={`flex items-center gap-2.5 p-4 ${open ? 'border-b border-border' : ''}`}>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-2">
          <h3 className="text-heading-h4 text-foreground">{title}</h3>
          <Badge type="secondary">{questions.length} {questions.length === 1 ? 'Question' : 'Questions'}</Badge>
        </div>
        <Button type="button" variant="ghost" size="icon-sm" aria-expanded={open} aria-label={open ? 'Collapse the questions' : 'Expand the questions'} onClick={() => setOpen((v) => !v)}>
          <CaretDown size={16} className={open ? 'rotate-180' : ''} aria-hidden />
        </Button>
      </header>
      {open && (
        <div className="flex flex-col gap-4 p-4">
          {questions.length ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <StatCard label="Open-ends" value={openEnds} />
                <StatCard label="Close-ends" value={questions.length - openEnds} />
              </div>
              {questions.map((q, i) => (
                <PlanQuestion key={`${i}-${q.text}`} q={q} />
              ))}
            </>
          ) : (
            <p className="text-body-small text-muted-foreground">None yet: they are drafted from the research method when the study is built, or ask the AI for them now.</p>
          )}
        </div>
      )}
    </section>
  )
}
