import { Button, TopicCard } from '@discuss-ds/ui'
import { Flask, Target } from '@phosphor-icons/react'
import { PlanQuestionsCard } from './PlanQuestionsCard'
import { AudienceTopicCard } from './AudienceTopicCard'
import { ObjectivesTopicCard } from './ObjectivesTopicCard'
import { briefTag } from './BriefTag'
import { InferredTag } from './InferredTag'
import type { ConfirmedSettings, Proposal, ProposedQuestion } from '../ai/intake'
import { methodSettingLines, researchTypeInfo, type ResearchTypeId } from '../researchTypes'
import { FEATURES } from '../features'
import { QUESTION_KIND_LABELS, type QuestionKind, type ResearchMethod } from '../types'
import { METHODS } from '../methods'

interface Props {
  proposal: Proposal
  /** The method picked so far, if any. */
  method: ResearchMethod | null
  /** What was confirmed in the settings steps so far. */
  confirmed: Partial<ConfirmedSettings>
  /** The goal and the objectives the researcher kept (thumbs up), by text: their Inferred tag is gone. */
  kept: string[]
  onKeep: (key: string) => void
  /** What the researcher asks to change about the goal or the objectives (thumbs down): sent to the chat as their message. */
  onAdjust: (request: string) => void
  building: boolean
  /** Drops the unfinished plan and returns to the initial intake screen. */
  onCancel: () => void
  /** Builds the study; set once everything is collected (the button sits right of Cancel, Tamy 2026-11-05). */
  onBuild?: () => void
  /** The researcher asked the AI to improve what they brought (Improve it): the questions are tagged Inferred, as they are when the assistant wrote them. */
  improved?: boolean
  /** The research method the AI set itself (it plainly fits), until the researcher keeps it or chooses another: marked Inferred in Setup. */
  inferredType?: ResearchTypeId
  /** The researcher kept the method (thumbs up): it is no longer marked Inferred. */
  typeKept?: boolean
  onKeepType?: () => void
  /** Thumbs down on the method the AI set: the chat lists the methods again. */
  onChangeType?: () => void
  /** The questions are being drafted for the plan (the researcher brought none): Build study waits for them. */
  drafting?: boolean
  /** The questions the AI drafted for the plan once the method was settled (Tamy, 2026-11-12). */
  draftedQuestions?: ProposedQuestion[]
}

/** A card's header wraps when the card is narrow, so the title, the Inferred tag and its thumbs are never cut off. */
const WRAP_HEADER = '[&>div:first-child]:flex-wrap [&>div:first-child]:gap-y-2'

/**
 * The study plan beside the chat, like a document that fills in as the chat collects it: the research goal, the audience profile and the learning objectives, and the research method (what it is about and the settings it sets) once one is chosen or inferred. Building the study is an option in the chat (`IntakeChat`), once everything is collected; Cancel goes back to the first intake screen.
 */
export function StudyPlanPanel({ proposal, method, confirmed, kept, onKeep, onAdjust, building, onCancel, onBuild, improved, inferredType, typeKept, onKeepType, onChangeType, drafting, draftedQuestions }: Props) {
  // Improve it sets the research method itself (nothing is asked), so it is on the proposal and not among the confirmed settings: it is shown, marked Inferred, once the method is known.
  const aiType = !confirmed.researchType && method && proposal.researchType ? proposal.researchType : undefined
  const type = confirmed.researchType ?? aiType
  // The researcher's questions, or the ones the AI drafted for the plan when they brought none.
  const questions = proposal.questions.length ? proposal.questions : (draftedQuestions ?? [])
  // Each question the AI wrote carries its own Inferred tag (Tamy, 2026-11-12: see which ones were written, or that all were); a thumbs up keeps it, a thumbs down says what to change.
  // With none written by the AI, the whole list is tagged when the AI is to improve what the researcher brought (Improve it).
  const written = questions.some((q) => q.byAssistant || q.improvedFrom)
  // Improve it improved the questions in the plan (`improvedInPlan`): only the reworded ones are tagged; a list-level tag stands only before that, or without it.
  const questionsInferred = !written && questions.length > 0 && !!improved && !proposal.improvedInPlan && !kept.includes('questions')
  const questionsBadge = questionsInferred ? <InferredTag onConfirm={() => onKeep('questions')} onReject={(wanted) => onAdjust(`Change the questions: ${wanted}`)} /> : undefined
  const questionTag = (q: ProposedQuestion, i: number) =>
    (q.byAssistant || q.improvedFrom) && !kept.includes(`question:${q.text}`) ? <InferredTag onConfirm={() => onKeep(`question:${q.text}`)} onReject={(wanted) => onAdjust(`Change question ${i + 1} (“${q.text}”): ${wanted}`)} /> : undefined
  const kindLabel = (k: QuestionKind) => (method ? METHODS[method].labels[k] : undefined) ?? QUESTION_KIND_LABELS[k]
  const tag = (field: 'goal' | 'audience' | 'objectives', text: string, name: string) => briefTag(proposal, field, text, name, kept, onKeep, onAdjust)
  return (
    <aside aria-label="Study plan" className="@container mt-4 ml-20 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface">
      <header className="flex flex-col gap-1 border-b border-border px-5 py-4">
        <h2 className="text-heading-h3 text-foreground">Study Plan</h2>
        <p className="text-body-small text-surface-foreground">Review your study plan and keep refining it with the AI in the chat. When you’re happy with it, click Build study to keep refining your study in the builder.</p>
      </header>
      {/* Two columns only when the panel is wide enough: on a narrower screen the second column was about 165px and cut off its cards' headers (feedback, 2026-11-05), so
          the cards stack in one column, the research goal, objectives, audience and setup first and the questions after them. */}
      <div className="grid min-h-0 flex-1 grid-cols-1 items-start gap-4 overflow-y-auto p-5 @min-[760px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="order-last flex flex-col gap-4 @min-[760px]:order-none">
          {/* The questions so far, as the chat adds them; with none, the AI drafts them once the research method is settled (Tamy, 2026-11-12). */}
          {/* Each question's type is a dropdown, as on the builder's card; a change goes to the chat, which also writes the answer options a choice question needs (Tamy, 2026-11-12). */}
          <PlanQuestionsCard
            title="Question list"
            questions={questions}
            badge={questionsBadge}
            questionBadge={questionTag}
            kinds={method ? METHODS[method].kinds : []}
            kindLabel={kindLabel}
            onChangeKind={building || drafting ? undefined : (i, k) => onAdjust(`Change question ${i + 1} (“${questions[i].text}”) to a ${kindLabel(k).toLowerCase()} question.`)}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <TopicCard icon={<Target size={24} aria-hidden />} title="Research Goal" className={WRAP_HEADER} badge={tag('goal', proposal.goal, 'research goal')} description={proposal.goal} />
          {/* The learning objectives sit under the research goal they break down (user, 2026-11-05). */}
          <ObjectivesTopicCard className={WRAP_HEADER} objectives={proposal.objectives} badge={tag('objectives', (proposal.objectives ?? []).join('\n'), 'learning objectives')} />
          <AudienceTopicCard className={WRAP_HEADER} text={proposal.audience} selection={proposal.audienceSelection} badge={tag('audience', proposal.audience, 'audience profile')} />
          {/* The Research method card (Tamy, 2026-11-06; it replaces Setup), titled with the method's name: what the method is about and the settings choosing it sets by itself. Shown only once a method is chosen or the AI set one (Not sure is no method). */}
          {FEATURES.researchMethod && type && type !== 'unknown' && (
            <TopicCard
              icon={<Flask size={24} aria-hidden />}
              title={researchTypeInfo(type).label}
              className={WRAP_HEADER}
              // Inferred when the AI chose the method rather than the researcher.
              badge={type === inferredType || (aiType && !typeKept) ? <InferredTag onConfirm={onKeepType} onRejectNow={onChangeType} /> : undefined}
              description={
                <span className="flex flex-col gap-4">
                  <span className="text-body-base text-surface-foreground">{researchTypeInfo(type).description ?? 'A study you defined.'}</span>
                  {method && methodSettingLines(type, method).length > 0 && (
                    <div className="flex flex-col gap-1">
                      <span className="text-ui-label text-surface-foreground">Settings it sets automatically</span>
                      <ul className="list-disc ps-5 text-body-base text-surface-foreground">
                        {methodSettingLines(type, method).map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </span>
              }
            />
          )}
        </div>
      </div>
      <footer className="flex items-center justify-end gap-2 border-t border-border px-5 py-4">
        <Button variant="ghost" disabled={building} onClick={onCancel}>
          Cancel
        </Button>
        {onBuild && (
          <Button disabled={building || drafting} onClick={onBuild}>
            Build study
          </Button>
        )}
      </footer>
    </aside>
  )
}
