import type { ComponentPropsWithRef } from 'react'
import { ArrowDown, ArrowUp, CaretDown, Copy, Eye, Plus, Trash, VideoCamera } from '@phosphor-icons/react'
import { AskAiToggle, Button, DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger, QuestionEditorCard, QuestionTypeIcon, StimulusCard, Tag } from '@discuss-ds/ui'
import { MinutesEdit } from './MinutesEdit'
import { IconTip } from './IconTip'
import { InferredTag } from './InferredTag'
import { improvedFor, useImprovements } from '../improvements'
import { FeedbackList } from './FeedbackList'
import { worstOf } from '../quality/evaluate'
import { useQuality } from '../quality/QualityContext'
import { withoutAiNotes } from '../quality/aiNotes'
import { inlineFindings } from '../quality/inline'
import { QualityCheckBar, noteUnits } from './QualityCheckBar'
import { useHover } from '../hover'
import { markProps, useProofread } from '../proofread'
import { useTranslationSync } from '../translationSync'
import { TranslateNotice } from './TranslateNotice'
import { QuestionBody } from './questions/QuestionBody'
import { Stimulus } from './questions/Stimulus'
import { MAX_CAPTION_LENGTH, MAX_CHOICES, MAX_QUESTION_LENGTH, MIN_QUESTION_LENGTH, QUESTION_KIND_LABELS, RECOMMENDED_QUESTION_LENGTH, iconType, type Question, type QuestionKind } from '../types'
import { METHODS, hasFollowUps, isKindAvailable } from '../methods'
import type { ActivityAction } from '../state/activityReducer'
import type { ResearchMethod } from '../types'

interface Props {
  question: Question
  method: ResearchMethod
  /** 0-based position, shown as the question number. */
  index: number
  active: boolean
  askAiPressed: boolean
  dispatch: (a: ActivityAction) => void
  onSelect: (id: string | null) => void
  onToggleAskAi: (question: Question, index: number, pressed: boolean) => void
  /** Adds a new question right below this one. */
  onAddBelow: (index: number) => void
  /** Makes the "Question N" tag a drag handle (see the design system's QuestionHeader). */
  dragHandleProps?: ComponentPropsWithRef<'span'>
  /** Rendered inside the drag preview: same card, not interactive, no duplicate id. */
  overlay?: boolean
  /** How many questions the activity has (the last one can't move down). */
  count: number
  /** A translation is being edited: only text can change. No reordering, duplicating, deleting, adding, or question settings. */
  locked?: boolean
}

/** One question card on the canvas, with its Ask AI toggle in the column the card reserves beside it. */
export function QuestionItem({ question, method, index, active, askAiPressed, dispatch, onSelect, onToggleAskAi, onAddBelow, dragHandleProps, overlay, locked, count }: Props) {
  const { hovered, hoverProps } = useHover(question.id)
  const quality = useQuality()
  const findings = withoutAiNotes(quality.report.byTarget[question.id] ?? [])
  const blocked = worstOf(findings) === 'error'
  const kindLabel = (k: QuestionKind) => METHODS[method].labels[k] ?? QUESTION_KIND_LABELS[k]
  // A recommendation about specific words sits on those words (a warning underline with its card), so it is not also listed under the question; in a translation it stays a card.
  const onText = locked ? new Set<(typeof findings)[number]>() : inlineFindings(findings, question)
  const cardFindings = findings.filter((f) => !onText.has(f))
  const units = locked ? findings.length : noteUnits(cardFindings, findings, [{ text: question.text, pick: (f) => f.option === undefined }, ...question.options.map((o, i) => ({ text: o, pick: (f: (typeof findings)[number]) => f.option === i }))])
  // In a translation, a question that changed in the written language since it was translated says so, with a button to translate just it.
  const sync = useTranslationSync()
  const outOfSync = !!locked && !!sync.stale?.questions.has(question.id)
  const choices = question.options.length
  const proofread = useProofread()
  // Typos, repeated punctuation, placeholders and sentence case are underlined in the saved text; Apply writes the correction, Dismiss keeps the word from being marked again.
  const spellProps = markProps(proofread, `q:${question.id}`, question.text, (text) => dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { text } }), !locked)
  const titleProps = spellProps
  const canAddChoice = choices > 0 && question.kind !== 'rating' && !locked
  // What the AI improved in Auto mode, while the text is still the AI's: the tag opens the researcher's original with the reason.
  const { improvements, revert, keep, reject } = useImprovements()
  const textKey = `q:${question.id}:text`
  const optionsKey = `q:${question.id}:options`
  const textImp = locked ? undefined : improvedFor(improvements, textKey, question.text)
  const optionsImp = locked ? undefined : improvedFor(improvements, optionsKey, question.options.join('\n'))
  const improvedKeys = [...(textImp ? [textKey] : []), ...(optionsImp ? [optionsKey] : [])]
  return (
    <section
      id={overlay ? undefined : `question-${question.id}`}
      // At least as tall as the controls beside it (Ask AI, move up and down, add below: 152px), so they never spill out of a short card.
      data-hovered={hovered && !overlay ? '' : undefined}
      {...(overlay ? {} : hoverProps)}
      // The whole card is clickable (it opens the question's settings), so it shows the pointer; the text keeps its text cursor.
      className={`group/ask relative flex items-stretch pr-10 ${locked ? '' : 'min-h-38'} ${overlay ? 'pointer-events-none cursor-grabbing' : 'cursor-pointer'}`}
      onClick={(e) => {
        e.stopPropagation()
        onSelect(question.id)
      }}
    >
      <QuestionEditorCard
        // Stretches to the height of the section, which is never shorter than the controls beside it.
        className="items-stretch"
        number={index + 1}
        // No type icon in the "Question N" tag: the grip is shown there all the time instead of only on hover (Tamy, 2026-11-05); the type and its icon are the tag beside it.
        title={question.text}
        titleMarks={titleProps.marks}
        onTitleMarkApply={titleProps.onMarkApply}
        onTitleMarkDismiss={titleProps.onMarkDismiss}
        onTitleChange={(text) => dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { text } })}
        active={active}
        hovered={hovered && !overlay}
        titlePlaceholder="Type your question"
        titlePlaceholderTone="muted"
        note={
          outOfSync || cardFindings.length || units > 1 ? (
            <>
              {outOfSync && (
                <div className="px-2">
                  <TranslateNotice scope={{ question: question.id }} />
                </div>
              )}
              {/* The AI notes count as the researcher sees them: each card in the list and each highlight on the text (notes on the same words are one). */}
              <QualityCheckBar findings={findings} units={units} />
              {cardFindings.length > 0 && <FeedbackList findings={cardFindings} />}
            </>
          ) : undefined
        }
        // Duplicate, delete and preview, each with a tooltip (Tamy, 2026-11-05). Preview does nothing yet (the Preview button is off for the first release), so its tooltip says so;
        // it was briefly removed because it read as show or hide. A question deleted by mistake comes back with the Undo on the toast that follows.
        actions={
          <>
            {!locked && (
              <>
                <IconTip label="Duplicate question">
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Duplicate question ${index + 1}`} onClick={() => dispatch({ type: 'DUPLICATE_QUESTION', id: question.id })}>
                    <Copy size={16} aria-hidden />
                  </Button>
                </IconTip>
                <IconTip label="Delete question">
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon-sm"
                    aria-label={`Delete question ${index + 1}`}
                    onClick={() => {
                      dispatch({ type: 'DELETE_QUESTION', id: question.id })
                      if (active) onSelect(null)
                    }}
                  >
                    <Trash size={16} aria-hidden />
                  </Button>
                </IconTip>
              </>
            )}
            <IconTip label="Preview question (coming soon)">
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Preview question ${index + 1} (coming soon)`}>
                <Eye size={16} aria-hidden />
              </Button>
            </IconTip>
          </>
        }
        meta={
          <>
            {/* The type, readable without opening the question's settings (feedback, 2026-11-05); the number of probes is at the bottom of the card. Changing them stays in the settings. */}
            {/* The same icon and name as the Question type selector in the question's settings; its caret opens the same choice of types on the card (Tamy, 2026-11-05). */}
            {locked ? (
              <Tag variant="default">
                <QuestionTypeIcon type={iconType(question.kind)} size={14} aria-hidden />
                {kindLabel(question.kind)}
              </Tag>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Tag variant="default" role="button" tabIndex={0} aria-label={`Question type: ${kindLabel(question.kind)}. Change`} className="cursor-pointer hover:bg-accent-soft" onClick={(e) => e.stopPropagation()}>
                    <QuestionTypeIcon type={iconType(question.kind)} size={14} aria-hidden />
                    {kindLabel(question.kind)}
                    <CaretDown size={12} aria-hidden />
                  </Tag>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" onClick={(e) => e.stopPropagation()}>
                  <DropdownMenuRadioGroup value={question.kind} onValueChange={(kind) => kind !== question.kind && dispatch({ type: 'CHANGE_KIND', id: question.id, kind: kind as QuestionKind })}>
                    {(isKindAvailable(method, question.kind) ? METHODS[method].kinds : [question.kind, ...METHODS[method].kinds]).map((k) => (
                      <DropdownMenuRadioItem key={k} value={k} disabled={!isKindAvailable(method, k)}>
                        <span className="flex items-center gap-2">
                          <QuestionTypeIcon type={iconType(k)} size={16} aria-hidden />
                          {kindLabel(k)}
                        </span>
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {METHODS[method].perQuestionTime && !locked && (
              <MinutesEdit
                value={question.minutes}
                label={`Question ${index + 1}`}
                onChange={(minutes) => dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { minutes } })}
              />
            )}
            {improvedKeys.length > 0 && (
              <InferredTag
                improved={[...(textImp ? [{ label: 'question', ...textImp }] : []), ...(optionsImp ? [{ label: 'answer options', ...optionsImp }] : [])]}
                onConfirm={() => keep(improvedKeys)}
                onReject={(wanted) => reject(improvedKeys, wanted)}
                onRevert={() => revert(improvedKeys)}
              />
            )}
          </>
        }
        maxLength={MAX_QUESTION_LENGTH}
        // Guardrail: while the text is being edited a line shows the range and the count; a title that is too short is not saved.
        titleMinLength={MIN_QUESTION_LENGTH}
        // Past the recommended length the text drops to the 16px regular style; the recommendation itself is a message under the card.
        titleRecommendedMax={RECOMMENDED_QUESTION_LENGTH}
        // The design system shows the grip only on hover when there is no type icon; `[&>svg]:block` keeps it shown and `pl-1` gives it the room the hover would.
        // With a Blocking finding the tag takes the destructive tokens of the design system's tags and shows the error icon in place of the grip, which comes back on hover to drag
        // (`.question-tag-error` in index.css); the Must fix tag is gone (Tamy, 2026-11-05).
        dragHandleProps={!locked && (dragHandleProps || overlay) ? { ...dragHandleProps, className: blocked ? 'pl-1 bg-destructive-soft bg-none text-destructive-soft-foreground question-tag-error' : 'pl-1 [&>svg]:block' } : dragHandleProps}
        // Nothing can be dragged in a translation, so the card doesn't show the grip on hover either.
        showDragHandle={!locked}
        countLabel={choices ? `${choices}/${MAX_CHOICES} choices` : undefined}
        onAdd={
          canAddChoice && choices < MAX_CHOICES
            ? () => dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { options: [...question.options, `Option ${choices + 1}`] } })
            : undefined
        }
      >
        {/* Without an AI moderator there is nothing for it to say about the stimulus, so show the media itself. */}
        {question.stimulus && !METHODS[method].aiModerator && (
          <Stimulus
            stimulus={question.stimulus}
            onRemove={() => dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { stimulus: undefined } })}
          />
        )}
        {question.stimulus && METHODS[method].aiModerator && (
          <StimulusCard
            thumbnail={question.stimulus.kind === 'image' ? question.stimulus.url : undefined}
            thumbnailAlt={question.stimulus.name}
            icon={question.stimulus.kind === 'video' ? <VideoCamera size={24} aria-hidden /> : undefined}
            caption={question.stimulus.caption}
            maxLength={MAX_CAPTION_LENGTH}
            showCounter={active}
            onCaptionChange={locked ? undefined : (caption) => question.stimulus && dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { stimulus: { ...question.stimulus, caption } } })}
            onRemove={locked ? undefined : () => dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { stimulus: undefined } })}
          />
        )}
        <QuestionBody
          question={question}
          method={method}
          onChange={(updates) => dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates })}
          locked={locked}
        />
        {/* Where the AI moderator probes the question, how many probes: at the bottom of the card, on the left (Tamy, 2026-11-05). */}
        {hasFollowUps(method, question.kind) && (
          <div className="flex justify-start">
            <Tag variant="default">{question.followUps === 0 ? 'No probes' : `${question.followUps} ${question.followUps === 1 ? 'probe' : 'probes'}`}</Tag>
          </div>
        )}
      </QuestionEditorCard>
      {!overlay && (
        <div className="absolute inset-y-0 right-0 flex flex-col justify-between gap-2">
          <IconTip label="Ask AI about this question">
            <AskAiToggle
              type="action"
              pressed={askAiPressed}
              onPressedChange={(pressed) => onToggleAskAi(question, index, pressed)}
              onClick={(e) => e.stopPropagation()}
              className="opacity-0 transition-opacity group-hover/ask:opacity-100 group-data-[hovered]/ask:opacity-100 group-focus-within/ask:opacity-100 focus-visible:opacity-100 data-[state=on]:opacity-100"
            />
          </IconTip>
          {/* Move the question up or down one place; the pair sits at the column's vertical centre. */}
          {!locked && (
            <div className="flex flex-col gap-2">
              {([-1, 1] as const).map((direction) => {
                const disabled = direction === -1 ? index === 0 : index === count - 1
                const Arrow = direction === -1 ? ArrowUp : ArrowDown
                return (
                  <IconTip key={direction} label={direction === -1 ? 'Move up' : 'Move down'}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={disabled}
                    aria-label={`Move question ${index + 1} ${direction === -1 ? 'up' : 'down'}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      dispatch({ type: 'MOVE_QUESTION', id: question.id, toIndex: index + direction })
                    }}
                    // A disabled arrow (the first question's up, the last one's down) is only visible, dimmed, while the card is hovered.
                    className="opacity-0 transition-opacity group-hover/ask:opacity-100 group-data-[hovered]/ask:opacity-100 group-focus-within/ask:opacity-100 focus-visible:opacity-100 disabled:opacity-0 group-hover/ask:disabled:opacity-50 group-data-[hovered]/ask:disabled:opacity-50 group-focus-within/ask:disabled:opacity-50"
                  >
                    <Arrow size={16} aria-hidden />
                  </Button>
                  </IconTip>
                )
              })}
            </div>
          )}
          {!locked && (
          <IconTip label="Add a question below">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Add question below question ${index + 1}`}
            onClick={(e) => {
              e.stopPropagation()
              onAddBelow(index)
            }}
            className="opacity-0 transition-opacity group-hover/ask:opacity-100 group-data-[hovered]/ask:opacity-100 group-focus-within/ask:opacity-100 focus-visible:opacity-100"
          >
            <Plus size={16} aria-hidden />
          </Button>
          </IconTip>
          )}
        </div>
      )}
    </section>
  )
}
