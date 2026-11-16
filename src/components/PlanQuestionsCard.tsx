import { Badge, QuestionNumberTag, StatCard } from '@discuss-ds/ui'
import { FEATURES } from '../features'
import { QuestionTypeMenu } from './QuestionTypeMenu'
import type { ProposedQuestion } from '../ai/intake'
import { answersOf } from '../intake/agent'
import { QUESTION_KIND_LABELS, asked, type QuestionKind } from '../types'

/**
 * One question as the Study Plan shows it: a row with its type (a dropdown to change it, as on the builder's card) and, beside it, the Inferred tag when the AI wrote it (Tamy, 2026-11-12); then
 * the wording and its answers.
 */
function PlanQuestion({ q, number, badge, kinds, kindLabel, onChangeKind }: { q: ProposedQuestion; number: number; /** The Inferred tag, on a question the AI wrote. */ badge?: React.ReactNode; kinds: QuestionKind[]; kindLabel: (k: QuestionKind) => string; onChangeKind?: (k: QuestionKind) => void }) {
  const answers = answersOf(q)
  return (
    <div className="flex flex-col rounded-sm border border-border bg-surface">
      <div className="flex flex-col gap-2 p-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* The builder's own "Question N" tag, so the plan and the builder number questions the same way and the chat can be told "question 3" (Lev, 2026-11-13). */}
          <QuestionNumberTag number={number} showDragHandle={false} />
          <QuestionTypeMenu kind={q.kind} kinds={kinds.includes(q.kind) ? kinds : [q.kind, ...kinds]} label={kindLabel} name={`Question ${number} type`} onChange={onChangeKind} />
          {badge}
        </div>
        <p className="text-body-base text-card-foreground">{q.text}</p>
        {/* A screen recording question's link, in its own field (Zolin's item 4, 2026-11-16). */}
        {q.kind === 'screen-recording' && q.url && <p className="text-body-small break-words text-secondary-muted-foreground">Link: {q.url}</p>}
        {q.kind === 'rating' && q.scale ? (
          // The points of the scale as boxes, with the labels at its ends under them.
          <div className="flex flex-col gap-2">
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
            <ul className="list-disc ps-4 text-body-small text-secondary-muted-foreground">
              {answers.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          )
        )}
      </div>
    </div>
  )
}

/**
 * The questions of the plan, as in the design review: a card titled Question list, with the question count or the Inferred tag, holding the open and closed counts and, on request, one card
 * per question, each with its Inferred tag when the AI wrote it. With none yet, the AI drafts them once the research method is settled (Tamy, 2026-11-12).
 * The questions are always shown, with no button to hide them (Tamy, 2026-11-06; they were behind "Show the questions" since 2026-11-05) and a line saying they are edited in the builder.
 */
export function PlanQuestionsCard({ title, questions, badge, questionBadge, kinds = [], kindLabel = (k) => QUESTION_KIND_LABELS[k], onChangeKind }: { title: string; questions: ProposedQuestion[]; /** Replaces the question count (the Inferred tag, when the AI is to improve the questions). */ badge?: React.ReactNode; /** A question's own tag (Inferred, when the AI wrote it). */ questionBadge?: (q: ProposedQuestion, i: number) => React.ReactNode; /** The types a question can take in this data collection mode. */ kinds?: QuestionKind[]; kindLabel?: (k: QuestionKind) => string; /** Changes a question's type (the chat does it, so choice options are written too). */ onChangeKind?: (i: number, k: QuestionKind) => void }) {
  // A description is not a question: it is listed, but not counted (Tamy, 2026-11-16).
  const counted = asked(questions)
  const openEnds = counted.filter((q) => q.kind === 'open-end').length
  return (
    <section aria-label="Questions" className="flex flex-col rounded-2xl border border-border bg-surface">
      <header className="flex items-center gap-2.5 border-b border-border p-4">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-2">
          <h3 className="text-heading-h4 text-foreground">{title}</h3>
          {badge ?? <Badge type="secondary">{counted.length} {counted.length === 1 ? 'Question' : 'Questions'}</Badge>}
        </div>
      </header>
      <div className="flex flex-col gap-2 p-4">
        {questions.length ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <StatCard label="Open-ends" value={openEnds} />
              <StatCard label="Closed-ends" value={counted.length - openEnds} />
            </div>
            {questions.map((q, i) => (
              <PlanQuestion key={`${i}-${q.text}`} q={q} number={i + 1} badge={questionBadge?.(q, i)} kinds={kinds} kindLabel={kindLabel} onChangeKind={onChangeKind && ((k) => onChangeKind(i, k))} />
            ))}
          </>
        ) : (
          <p className="text-body-small text-muted-foreground">{FEATURES.researchMethod ? 'None yet: the AI drafts them once the research method is settled, or ask the AI for them now.' : 'None yet: the AI drafts them from your research goal, or ask the AI for them now.'}</p>
        )}
      </div>
    </section>
  )
}
