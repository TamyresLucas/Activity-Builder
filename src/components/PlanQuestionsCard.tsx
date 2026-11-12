import { AIMiniAvatar, Badge, QuestionTypeIcon, StatCard, Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'
import type { ProposedQuestion } from '../ai/intake'
import { answersOf } from '../intake/agent'
import { iconType, QUESTION_KIND_LABELS } from '../types'

/** One question as the Study Plan shows it: its type icon and wording on one line, and its answers. */
function PlanQuestion({ q, badge }: { q: ProposedQuestion; /** The Inferred tag, on a question the AI wrote. */ badge?: React.ReactNode }) {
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
            {badge && <div className="ms-6">{badge}</div>}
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
 * per question, each with its Inferred tag when the AI wrote it. With none yet, the AI drafts them once the research method is settled (Tamy, 2026-11-12).
 * The questions are always shown, with no button to hide them (Tamy, 2026-11-06; they were behind "Show the questions" since 2026-11-05) and a line saying they are edited in the builder.
 */
export function PlanQuestionsCard({ title, questions, badge, questionBadge, drafting }: { title: string; questions: ProposedQuestion[]; /** Replaces the question count (the Inferred tag, when the AI is to improve the questions). */ badge?: React.ReactNode; /** A question's own tag (Inferred, when the AI wrote it). */ questionBadge?: (q: ProposedQuestion, i: number) => React.ReactNode; /** The AI is drafting the questions. */ drafting?: boolean }) {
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
        {drafting && !questions.length ? (
          <AIMiniAvatar status="thinking" label="Drafting the questions…" />
        ) : questions.length ? (
          <>
            {/* Written, and now reviewed against best practices before the study can be built (Tamy, 2026-11-12). */}
            {drafting && <AIMiniAvatar status="thinking" label="Checking the questions against best practices…" />}
            <div className="grid grid-cols-2 gap-2">
              <StatCard label="Open-ends" value={openEnds} />
              <StatCard label="Closed-ends" value={questions.length - openEnds} />
            </div>
            {questions.map((q, i) => (
              <PlanQuestion key={`${i}-${q.text}`} q={q} badge={questionBadge?.(q, i)} />
            ))}
          </>
        ) : (
          <p className="text-body-small text-muted-foreground">None yet: the AI drafts them once the research method is settled, or ask the AI for them now.</p>
        )}
      </div>
    </section>
  )
}
