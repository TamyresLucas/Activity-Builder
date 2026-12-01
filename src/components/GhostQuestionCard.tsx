import { QuestionCard, Tag } from '@discuss-ds/ui'
import { blankQuestion } from '../data/seed'
import { METHODS } from '../methods'
import { QUESTION_KIND_LABELS, type QuestionKind, type ResearchMethod } from '../types'
import { QuestionBody } from './questions/QuestionBody'
import { QuestionTypeMenu } from './QuestionTypeMenu'
import { WordDiff } from './WordDiff'

/**
 * A question the review recommends adding, shown on the canvas where Apply adds it while its step is open (Tamy, 2026-12-01: the "ghost" variant of the question card). It is not a
 * question yet: no hover, only its default state; "New question" in place of the number; the page's background; and the accent border of the cards the review has selected. The design
 * system has no such variant yet, so it is made here from its QuestionCard and Tag.
 */
export function GhostQuestionCard({ kind, text, options, method, tag = 'New question', before, id = 'question-ghost' }: { kind: QuestionKind; text: string; options?: string[]; method: ResearchMethod; /** The tag in place of the number (a changed question keeps its "Question N"). */ tag?: string; /** The question's current text: the new one reads as a diff from it. */ before?: string; id?: string }) {
  const question = { ...blankQuestion(kind), text, ...(options?.length ? { options } : {}) }
  return (
    <section id={id} aria-label={`${tag}: ${text}`} className="relative flex items-stretch pr-10">
      <QuestionCard className="pointer-events-none w-full max-w-200 gap-4 rounded-xl border border-accent bg-background">
        <div className="flex items-center gap-2">
          <Tag variant="neutral">{tag}</Tag>
          <QuestionTypeMenu kind={kind} kinds={[kind]} label={(k) => METHODS[method].labels[k] ?? QUESTION_KIND_LABELS[k]} name="New question" />
        </div>
        {before !== undefined && before.trim() !== text.trim() ? <WordDiff before={before} after={text} className="text-heading-h4 text-surface-foreground" /> : <p className="text-heading-h4 text-surface-foreground">{text}</p>}
        <QuestionBody question={question} method={method} onChange={() => undefined} locked />
      </QuestionCard>
    </section>
  )
}
