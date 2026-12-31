import { useConfirmDelete } from './ConfirmDelete'
import { FEATURES } from '../features'
import { useState, type ComponentPropsWithRef } from 'react'
import { ArrowDown, ArrowUp, ChatCircle, Clock, Copy, Eye, Trash, VideoCamera, WarningCircle } from '@phosphor-icons/react'
import { AddBelowButton, AskAiToggle, Button, QuestionEditorCard, StimulusCard, Tag, DiffText, InlineNumberEdit } from '@discuss-ds/ui'
import { CardMoreMenu } from './CardMoreMenu'
import { tapInside } from './CardAskAi'
import type { SettingsSection } from './EditQuestionPanel'
import { IconTip } from './IconTip'
import { InferredRow, InferredTag } from './InferredTag'
import { QuestionTypeMenu } from './QuestionTypeMenu'
import { improvedFor, useImprovements } from '../improvements'
import { useQuality } from '../quality/QualityContext'
import { withoutAiNotes } from '../quality/aiNotes'
import { useHover } from '../hover'
import { isPhone, isTablet, useWindowWidth } from '../narrowPanels'
import { markProps, useProofread } from '../proofread'
import { useTranslationSync } from '../translationSync'
import { TranslateNotice } from './TranslateNotice'
import { QuestionBody } from './questions/QuestionBody'
import { Stimulus } from './questions/Stimulus'
import { MAX_CAPTION_LENGTH, MAX_CHOICES, MAX_QUESTION_LENGTH, MIN_QUESTION_LENGTH, QUESTION_KIND_LABELS, RECOMMENDED_QUESTION_LENGTH, type Question, type QuestionKind } from '../types'
import { METHODS, builderKinds, hasFollowUps } from '../methods'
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
  /** Adds a new question right below this one. No Add question button without it. */
  onAddBelow?: (index: number) => void
  /** Makes the "Question N" tag a drag handle (see the design system's QuestionHeader). */
  dragHandleProps?: ComponentPropsWithRef<'span'>
  /** Rendered inside the drag preview: same card, not interactive, no duplicate id. */
  overlay?: boolean
  /** How many questions the activity has (the last one can't move down). */
  count: number
  /** A translation is being edited: only text can change. No reordering, duplicating, deleting, adding, or question settings. */
  locked?: boolean
  /** Small windows: opens the question's settings, as selecting the card doesn't there. */
  onOpenSettings?: (id: string) => void
  /** Opens the question's settings at one of their sections: from the follow-ups badge, or Add stimulus. */
  onOpenSection?: (id: string, section: SettingsSection) => void
  /** New wording a review step proposes: the title shows crossed out in the secondary foreground with this under it in the foreground, until Apply (Tamy, 2026-12-01). */
  proposedText?: string
  /** New answer options a review step proposes: the ones dropped are crossed out, the ones added shown in green, until Apply. */
  proposedOptions?: string[]
  /** The question a review step is about: highlighted, with its text editor left in its default state (Tamy, 2026-12-01). */
  reviewFocused?: boolean
  /** A review step removes the question (out of scope): all of it shows crossed out in the destructive color until the review ends (Tamy, 2026-12-01). */
  proposedRemoval?: boolean
  /** Fewer follow-ups a review step proposes: the tag shows the current number crossed out and the new one in green (Tamy, 2026-12-01). */
  proposedFollowUps?: number
}

/** A finger's grab area around the 24px "Question N" tag, 44px tall as the design system's icon buttons have. */
const DRAG_TARGET = 'relative pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2.5 pointer-coarse:after:-inset-x-1'

/** One question card on the canvas, with its Ask AI toggle in the column the card reserves beside it. */
export function QuestionItem({ question, method, index, active, askAiPressed, dispatch, onSelect, onToggleAskAi, onAddBelow, dragHandleProps, overlay, locked, onOpenSettings, onOpenSection, count, proposedText, proposedOptions, reviewFocused, proposedRemoval, proposedFollowUps }: Props) {
  const proposing = !!proposedText && proposedText.trim() !== question.text.trim()
  const { hovered, hoverProps } = useHover(question.id)
  const confirmDelete = useConfirmDelete()
  const removeStimulus = () =>
    confirmDelete({
      title: `Delete the ${question.stimulus?.kind === 'video' ? 'video' : 'image'}?`,
      body: <>The {question.stimulus?.kind === 'video' ? 'video' : 'image'} <strong>{question.stimulus?.name}</strong> will be deleted from question {index + 1}, and respondents will no longer see it.</>,
      onConfirm: () => dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { stimulus: undefined } }),
    })
  /** Tablets and phones: Settings (phones only), Move up, Move down, Preview, Add stimulus, Add question below, Duplicate and Delete are in a More menu (Tamy, 2026-12-31: "just for tablet and mobile"). */
  const windowWidth = useWindowWidth()
  const inMenu = isPhone(windowWidth) || isTablet(windowWidth)
  const duplicate = () => dispatch({ type: 'DUPLICATE_QUESTION', id: question.id })
  // Every delete asks first, a blank question too, and the toast after it offers Undo (Kirsten's walkthrough, Tamy 2026-12-02; a blank one was deleted at once with no undo since Zolin, 2026-11-17).
  const askDelete = () => {
    const remove = () => {
      dispatch({ type: 'DELETE_QUESTION', id: question.id })
      if (active) onSelect(null)
    }
    confirmDelete({ title: `Delete question ${index + 1}?`, body: <>The question and its settings will be deleted. You can undo it right after.</>, acknowledge: false, undoable: true, onConfirm: remove })
  }
  const quality = useQuality()
  const findings = withoutAiNotes(quality.report.byTarget[question.id] ?? [])
  const errors = findings.filter((f) => f.severity === 'blocking')
  const kindLabel = (k: QuestionKind) => METHODS[method].labels[k] ?? QUESTION_KIND_LABELS[k]
  // In a translation, a question that changed in the written language since it was translated says so, with a button to translate just it.
  const sync = useTranslationSync()
  const outOfSync = !!locked && !!sync.stale?.questions.has(question.id)
  // Only the types answered by picking have a choice list: a screen recording, an open end or an upload shows no count and no Add choice, even with options kept from an earlier type (Tamy, 2026-11-25).
  const choices = ['select-one', 'select-multiple', 'rating'].includes(question.kind) ? question.options.length : 0
  const proofread = useProofread()
  // Typos, repeated punctuation, placeholders and sentence case are underlined in the saved text; Apply writes the correction, Dismiss keeps the word from being marked again.
  const spellProps = markProps(proofread, `q:${question.id}`, question.text, (text) => dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { text } }), !locked)
  const titleProps = spellProps
  const canAddChoice = choices > 0 && question.kind !== 'rating' && !locked
  // What the AI improved in Auto mode, while the text is still the AI's: the tag opens the researcher's original with the reason.
  const { improvements, revert, keep, reject, keepWritten, rejectWritten } = useImprovements()
  const textKey = `q:${question.id}:text`
  const optionsKey = `q:${question.id}:options`
  const textImp = locked ? undefined : improvedFor(improvements, textKey, question.text)
  const optionsImp = locked ? undefined : improvedFor(improvements, optionsKey, question.options.join('\n'))
  const improvedKeys = [...(textImp ? [textKey] : []), ...(optionsImp ? [optionsKey] : [])]
  // The AI wrote this question's wording (it drafted the study's questions, or added this one): the Inferred tag shows it, with no original to go back to (Tamy, 2026-11-12).
  const written = !locked && !textImp && !!question.inferred?.includes('text')
  // Selecting a card with a click puts its question text in edit mode too, so it is clear which question is selected (Megan's test 2026-11-18; Tamy 2026-11-23). Only a click on the card
  // itself: not one on its buttons, fields, menus or drag handle, not a selection from the Outline or the chat, not the chat review's highlight. Asked again after the card is deselected.
  const [openTitle, setOpenTitle] = useState(false)
  if (!active && openTitle) setOpenTitle(false)
  const followUpsBadge = (
    <Tag variant="default" className={onOpenSection ? 'cursor-pointer' : undefined}>
      <ChatCircle size={14} aria-hidden />
      {proposedFollowUps !== undefined && proposedFollowUps !== question.followUps ? (
        <span>
          <del className="text-destructive-foreground">{question.followUps}</del> <ins className="text-success-foreground no-underline">{proposedFollowUps}</ins> {proposedFollowUps === 1 ? 'follow-up' : 'follow-ups'}
        </span>
      ) : question.followUps === 0 ? (
        'No follow-ups'
      ) : (
        `${question.followUps} ${question.followUps === 1 ? 'follow-up' : 'follow-ups'}`
      )}
    </Tag>
  )
  /** A click or tap on the badge opens the question's settings at their Follow-ups section (Tamy, 2026-12-31). Only a badge while a translation is edited or a review is open. */
  const followUpsTag = onOpenSection && !overlay ? (
    <button
      type="button"
      aria-label={`${question.followUps === 0 ? 'No' : question.followUps} ${question.followUps === 1 ? 'follow-up' : 'follow-ups'}. Open the follow-up settings of question ${index + 1}`}
      className="relative rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2.5 pointer-coarse:after:inset-x-0"
      data-follow-ups=""
      onClick={() => onOpenSection(question.id, 'followUps')}
    >
      {followUpsBadge}
    </button>
  ) : followUpsBadge
  /** At the bottom of the card, at the right of the follow-ups and Guidance missing badges when they show (Tamy, 2026-12-31). */
  const inferredTag = !FEATURES.builderInferredTags ? null : improvedKeys.length > 0 ? (
    <InferredTag
      improved={[...(textImp ? [{ label: 'question', ...textImp }] : []), ...(optionsImp ? [{ label: 'answer options', ...optionsImp }] : [])]}
      onConfirm={() => keep(improvedKeys)}
      onReject={(wanted) => reject(improvedKeys, wanted)}
      onRevert={() => revert(improvedKeys)}
    />
  ) : written ? (
    <InferredTag onConfirm={keepWritten && (() => keepWritten(question))} onReject={rejectWritten && ((wanted) => rejectWritten(question, wanted))} />
  ) : null
  /** One place up or down, beside the card on desktop; tablets and phones have them in the More menu (Tamy, 2026-12-31). */
  const moveButtons = ([-1, 1] as const).map((direction) => {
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
                  className={'opacity-0 transition-opacity group-hover/ask:opacity-100 group-data-[hovered]/ask:opacity-100 group-focus-within/ask:opacity-100 focus-visible:opacity-100 disabled:opacity-0 group-hover/ask:disabled:opacity-50 group-data-[hovered]/ask:disabled:opacity-50 group-focus-within/ask:disabled:opacity-50'}
                >
                  <Arrow size={16} aria-hidden />
                </Button>
              </IconTip>
            )
          })
  return (
    <section
      id={overlay ? undefined : `question-${question.id}`}
      // At least as tall as the controls beside it (Ask AI, move up and down, add below: 152px), so they never spill out of a short card.
      data-hovered={hovered && !overlay ? '' : undefined}
      data-active={active ? '' : undefined}
      data-rewording={proposing ? '' : undefined}
      data-review-focused={reviewFocused ? '' : undefined}
      data-review-remove={proposedRemoval ? '' : undefined}
      {...(overlay ? {} : hoverProps)}
      // The whole card is clickable (it opens the question's settings), so it shows the pointer; the text keeps its text cursor.
      className={`group/ask group/editor relative flex items-stretch ${inMenu ? '' : 'pr-10'} ${locked || inMenu ? '' : 'min-h-38'} ${overlay ? 'pointer-events-none cursor-grabbing' : 'cursor-pointer'}`}
      // On tablets and phones a tap on anything in the card selects it, its buttons and menus included (Tamy, 2026-12-31).
      {...(inMenu && !overlay ? tapInside(() => onSelect(question.id)) : {})}
      onClick={(e) => {
        e.stopPropagation()
        if (inMenu) return
        const onControl = (e.target as Element).closest('button, a, input, textarea, select, [role="button"], [role="menuitem"], [role="checkbox"], [role="radio"], [role="switch"], [contenteditable="true"]')
        // Not on tablets and phones (above): the on-screen keyboard would cover the Ask AI box, where the tap has just tagged the question. A tap on the text itself edits it.
        if (!active && !locked && !overlay && !onControl) setOpenTitle(true)
        onSelect(question.id)
      }}
    >
      <QuestionEditorCard
        // Stretches to the height of the section, which is never shorter than the controls beside it.
        className="items-stretch"
        number={index + 1}
        // No type icon in the "Question N" tag: the grip is shown there all the time instead of only on hover (Tamy, 2026-11-05); the type and its icon are the tag beside it.
        title={question.text}
        // A proposed rewording reads inline in the title's place (removed words crossed out, added ones in green; Tamy, 2026-12-01): the design system's slot under a long title, opened
        // with a limit of 0, while the editable title is hidden (index.css, [data-rewording]).
        {...(proposing ? { titleRecommendedNote: <DiffText before={question.text} after={proposedText!} className="text-heading-h4 text-surface-foreground" /> } : {})}
        titleMarks={titleProps.marks}
        onTitleMarkApply={titleProps.onMarkApply}
        onTitleMarkDismiss={titleProps.onMarkDismiss}
        onTitleChange={(text) => dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { text } })}
        active={active}
        titleEditing={openTitle && active}
        hovered={hovered && !overlay}
        titlePlaceholder="Type your question"
        titlePlaceholderTone="muted"
        note={
          // The notes and the Quality check bar are no longer on the card: they are only in the Optimize tab (Tamy, 2026-11-06).
          outOfSync ? (
            <div className="px-2">
              <TranslateNotice scope={{ question: question.id }} />
            </div>
          ) : undefined
        }
        // Duplicate, delete and preview, each with a tooltip (Tamy, 2026-11-05). Preview does nothing yet (the Preview button is off for the first release), so its tooltip says so;
        // it was briefly removed because it read as show or hide. A question deleted by mistake comes back with the Undo on the toast that follows.
        actions={
          <>
            {inMenu ? (
              <CardMoreMenu
                name={`question ${index + 1}`}
                askAi={overlay ? undefined : { label: 'Edit question with AI', pressed: askAiPressed, onPress: () => onToggleAskAi(question, index, true) }}
                onSettings={onOpenSettings && (() => onOpenSettings(question.id))}
                // One stimulus a question; a screen recording's site is its material.
                onAddStimulus={onOpenSection && !question.stimulus && question.kind !== 'screen-recording' ? () => onOpenSection(question.id, 'stimulus') : undefined}
                // Nothing moves, and nothing is added or deleted, while a translation is being edited.
                {...(locked ? {} : { order: { index, count, onMove: (toIndex) => dispatch({ type: 'MOVE_QUESTION', id: question.id, toIndex }) }, onAddBelow: onAddBelow && (() => onAddBelow(index)), onDuplicate: duplicate, onDelete: askDelete })}
              />
            ) : !locked && (
              <>
                <IconTip label="Duplicate">
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Duplicate question ${index + 1}`} onClick={duplicate}>
                    <Copy size={16} aria-hidden />
                  </Button>
                </IconTip>
                <IconTip label="Delete">
                  <Button type="button" variant="destructive" size="icon-sm" aria-label={`Delete question ${index + 1}`} onClick={askDelete}>
                    <Trash size={16} aria-hidden />
                  </Button>
                </IconTip>
              </>
            )}
            {!inMenu && <IconTip label="Preview (coming soon)">
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Preview question ${index + 1} (coming soon)`}>
                <Eye size={16} aria-hidden />
              </Button>
            </IconTip>}
            {/* Ask AI in the card's top-right corner, as on the other cards (Tamy, 2026-12-04; it was beside the card). The header keeps the actions showing while it is on. */}
            {!overlay && !inMenu && (
              <IconTip label="Edit with AI" wrap>
                <AskAiToggle aria-label="Edit question with AI" type="action" pressed={askAiPressed} onPressedChange={(pressed) => onToggleAskAi(question, index, pressed)} onClick={(e) => e.stopPropagation()} />
              </IconTip>
            )}
          </>
        }
        meta={
          <>
            {/* The type, readable without opening the question's settings (feedback, 2026-11-05), and changed from here with its down chevron (Tamy, 2026-11-12; it only informed since 2026-11-06). */}
            <QuestionTypeMenu
              kind={question.kind}
              kinds={builderKinds(method).includes(question.kind) ? builderKinds(method) : [question.kind, ...builderKinds(method)]}
              label={kindLabel}
              name={`Question ${index + 1} type`}
              onChange={locked ? undefined : (kind) => dispatch({ type: 'CHANGE_KIND', id: question.id, kind })}
            />
            {METHODS[method].perQuestionTime && !locked && (
              <InlineNumberEdit
                size="sm"
                icon={<Clock size={14} aria-hidden />}
                aria-label={`Question ${index + 1}`}
                value={question.minutes}
                min={1}
                max={120}
                unit={question.minutes === 1 ? 'minute' : 'minutes'}
                readUnit="min"
                onValueChange={(minutes) => dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { minutes } })}
                onClick={(e) => e.stopPropagation()}
              />
            )}
          </>
        }
        maxLength={MAX_QUESTION_LENGTH}
        // Guardrail: while the text is being edited a line shows the range and the count; a title that is too short is not saved.
        titleMinLength={MIN_QUESTION_LENGTH}
        // Past the recommended length the text drops to the 16px regular style; the recommendation itself is a message under the card.
        // While a rewording shows, -1 opens the slot it reads in even for a blank question (0 characters is not over 0; Tamy, 2026-12-04).
        titleRecommendedMax={proposing ? -1 : RECOMMENDED_QUESTION_LENGTH}
        // The design system shows the grip only on hover when there is no type icon; `[&>svg]:block` keeps it shown and `pl-1` gives it the room the hover would.
        dragHandleProps={!locked && (dragHandleProps || overlay) ? { ...dragHandleProps, className: `pl-1 [&>svg]:block ${DRAG_TARGET}` } : dragHandleProps}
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
            onRemove={removeStimulus}
          />
        )}
        {question.stimulus && METHODS[method].aiModerator && (
          <StimulusCard
            thumbnail={question.stimulus.kind === 'image' || question.stimulus.youtube ? question.stimulus.url : undefined}
            thumbnailAlt={question.stimulus.name}
            icon={question.stimulus.kind === 'video' ? <VideoCamera size={24} aria-hidden /> : undefined}
            caption={question.stimulus.caption}
            maxLength={MAX_CAPTION_LENGTH}
            showCounter={active}
            onCaptionChange={locked ? undefined : (caption) => question.stimulus && dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { stimulus: { ...question.stimulus, caption } } })}
            onRemove={locked ? undefined : removeStimulus}
          />
        )}
        <QuestionBody
          question={question}
          proposedOptions={proposedOptions}
          method={method}
          onChange={(updates) => dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates })}
          locked={locked}
        />
        {/* Where the AI moderator probes the question, how many probes: at the bottom of the card, on the left (Tamy, 2026-11-05). */}
        {(hasFollowUps(method, question.kind) || inferredTag) && (
          // The follow-ups and, when they can't be asked, a Guidance missing badge beside them (Tamy, 2026-11-25; it was a red message under them, Tamy, 2026-11-16).
          <InferredRow>
            {/* Called follow-ups, with a speech bubble on the left (Tamy, 2026-11-25). */}
            {hasFollowUps(method, question.kind) && followUpsTag}
            {/* The one error a question can have: follow-ups on with no guidance for the AI moderator. The researcher adds it in the question's settings, or accepts the one the chat review recommends. */}
            {hasFollowUps(method, question.kind) && errors.some((f) => f.rule === 'ERR-7') && (
              <Tag variant="destructive" role="status">
                <WarningCircle size={14} aria-hidden />
                Guidance missing
                <span className="sr-only">: the AI moderator needs guidance to know what to listen for before it can ask follow-ups.</span>
              </Tag>
            )}
            {inferredTag}
          </InferredRow>
        )}
      </QuestionEditorCard>
      {/* Move the question up or down one place: up at the top of the column beside the card, down at the bottom (Tamy, 2026-12-04). */}
      {!overlay && !locked && !inMenu && (
        <div className="absolute inset-y-0 right-0 flex flex-col justify-between">
          {moveButtons}
        </div>
      )}
      {/* On tablets and phones it is in the More menu (Tamy, 2026-12-31). */}
      {!locked && !overlay && !inMenu && onAddBelow && <AddBelowButton label={`Add question below question ${index + 1}`} onAdd={() => onAddBelow(index)} className="right-10">
          Add question
        </AddBelowButton>}
    </section>
  )
}
