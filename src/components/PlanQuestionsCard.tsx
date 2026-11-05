import { useState } from 'react'
import { Badge, Button, QuestionTypeIcon, StatCard, Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'
import type { ProposedQuestion } from '../ai/intake'
import { answersOf } from '../intake/agent'
import { iconType, QUESTION_KIND_LABELS } from '../types'

/** One question as the Study Plan shows it: its type icon and wording on one line, and its answers. */
function PlanQuestion({ q }: { q: ProposedQuestion }) {
  const answers = answersOf(q)
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex flex-col rounded-sm border border-border bg-surface">
          <div className="flex flex-col gap-2 p-2">
            {/* The type's icon and the wording in one line, as a question is in the outline (its corner radius and 8px padding too); the type's name is the card's tooltip on hover and a label for a screen reader. */}
            <p className="flex items-start gap-2 text-body-base text-card-foreground">
              <span className="flex h-7 shrink-0 items-center text-muted-foreground">
                <QuestionTypeIcon type={iconType(q.kind)} size={16} aria-hidden />
                <span className="sr-only">{QUESTION_KIND_LABELS[q.kind]}: </span>
              </span>
              <span className="min-w-0 flex-1">{q.text}</span>
            </p>
            {q.kind === 'rating' && q.scale ? (
              // The points of the scale as boxes, with the labels at its ends under them; answers are indented by the icon and its gap (ms-6) to line up with the wording.
              <div className="ms-6 flex flex-col gap-2">
                <ul className="flex flex-wrap gap-2">
                  {Array.from({ length: q.scale.max }, (_, i) => (
                    <li key={i} className="rounded-sm border border-border px-2.5 py-1.5 text-ui-label text-secondary-muted-foreground">
                      {i + 1}
                    </li>
                  ))}
                </ul>
                {(q.scale.lowLabel || q.scale.highLabel) && (
                  <p className="flex justify-between gap-4 text-body-small text-secondary-muted-foreground">
                    <span>{q.scale.lowLabel}</span>
                    <span className="text-right">{q.scale.highLabel}</span>
                  </p>
                )}
              </div>
            ) : (
              answers.length > 0 && (
                <ul className="ms-6 list-disc ps-4 text-body-small text-secondary-muted-foreground">
                  {answers.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              )
            )}
          </div>
        </div>
      </TooltipTrigger>
      <TooltipContent side="top" align="start">
        {QUESTION_KIND_LABELS[q.kind]}
      </TooltipContent>
    </Tooltip>
  )
}

/**
 * The questions of the plan, as in the design review: a card titled Question list, with the question count or the Inferred tag, holding the open and closed counts and, on request, one card
 * per question. With none yet, they are drafted from the research method when the study is built.
 * The list starts hidden behind "Show the questions" with a line saying they are edited in the builder (Tamy, 2026-11-05, from Kirsten Nantz's feedback: seeing every question here made her
 * think she had to finish editing them before building). This replaces "always open" from earlier the same day.
 */
export function PlanQuestionsCard({ title, questions, badge }: { title: string; questions: ProposedQuestion[]; /** Replaces the question count (the Inferred tag, when the AI improved or wrote the questions). */ badge?: React.ReactNode }) {
  const [shown, setShown] = useState(false)
  const openEnds = questions.filter((q) => q.kind === 'open-end').length
  return (
    <section aria-label="Questions" className="flex flex-col rounded-2xl border border-border bg-surface">
      <header className="flex items-center gap-2.5 border-b border-border p-4">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-2">
          <h3 className="text-heading-h4 text-foreground">{title}</h3>
          {badge ?? <Badge type="secondary">{questions.length} {questions.length === 1 ? 'Question' : 'Questions'}</Badge>}
        </div>
      </header>
      <div className="flex flex-col gap-2 p-4">
        {questions.length ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <StatCard label="Open-ends" value={openEnds} />
              <StatCard label="Closed-ends" value={questions.length - openEnds} />
            </div>
            <p className="text-body-small text-muted-foreground">You’ll edit the questions in the builder once the study is built. To change them now, ask in the chat.</p>
            <Button type="button" variant="ghost" size="sm" className="self-start" aria-expanded={shown} onClick={() => setShown((v) => !v)}>
              {shown ? 'Hide the questions' : `Show the ${questions.length === 1 ? 'question' : `${questions.length} questions`}`}
            </Button>
            {shown &&
              questions.map((q, i) => (
                <PlanQuestion key={`${i}-${q.text}`} q={q} />
              ))}
          </>
        ) : (
          <p className="text-body-small text-muted-foreground">None yet: they are drafted from the research method when the study is built, or ask the AI for them now.</p>
        )}
      </div>
    </section>
  )
}
