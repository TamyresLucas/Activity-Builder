import { Eye, Plus } from '@phosphor-icons/react'
import { IconTip } from './IconTip'
import { MinutesEdit } from './MinutesEdit'
import { InferredTag } from './InferredTag'
import { improvedFor, useImprovements } from '../improvements'
import { FeedbackList } from './FeedbackList'
import { useQuality } from '../quality/QualityContext'
import { withoutAiNotes } from '../quality/aiNotes'
import { shownOnText } from '../quality/inline'
import { useHover } from '../hover'
import { keepEditing } from '../keepEditing'
import { markProps, useProofread } from '../proofread'
import { useTranslationSync } from '../translationSync'
import { QualityCheckBar, noteUnits } from './QualityCheckBar'
import { TranslateNotice } from './TranslateNotice'
import { AskAiToggle, Badge, Button, InlineEdit, QuestionCard } from '@discuss-ds/ui'

interface Props {
  /** Anchor id, also used to scroll to the card. */
  id: 'welcome' | 'goodbye'
  label: string
  title: string
  titlePlaceholder: string
  value: string
  placeholder: string
  selected: boolean
  askAiPressed: boolean
  onSelect: () => void
  onPreview: () => void
  onToggleAskAi: (pressed: boolean) => void
  /** Shows a plus button under the Ask AI toggle that adds a question right below this card. */
  onAddBelow?: () => void
  /** Live interview: minutes allotted to this message, shown beside the tag. */
  minutes?: number
  /** Muted line at the bottom of the card, e.g. to say the message isn't shown. */
  note?: string
  onMinutesChange?: (minutes: number) => void
  onTitleChange: (title: string) => void
  onChange: (value: string) => void
  /** Fewest and most characters the paragraph may have; the editor refuses to save outside them and counts the characters only while it is too short or too long. */
  minLength?: number
  maxLength?: number
  /** Most characters the header may have. */
  titleMaxLength?: number
  /** Underlines mistakes in the paragraph (off while a translation is shown). Default on. */
  proofread?: boolean
}

/** The welcome and goodbye cards: a tagged, editable header (the question-text style) over an editable paragraph that can be selected like a question. */
export function MessageCard({ id, label, title, titlePlaceholder, value, placeholder, selected, askAiPressed, onSelect, onPreview, onToggleAskAi, onAddBelow, note, minutes, onMinutesChange, onTitleChange, onChange, minLength, maxLength, titleMaxLength, proofread: proofreadOn = true }: Props) {
  const { hovered, hoverProps } = useHover(id)
  const proofread = useProofread()
  // In a translation, a message whose header or paragraph changed in the written language since it was translated says so, with a button to translate it.
  const stale = useTranslationSync().stale?.meta
  const outOfSync = (['Title', ''] as const).map((part) => `${id}${part}` as 'welcome' | 'welcomeTitle' | 'goodbye' | 'goodbyeTitle').filter((k) => stale?.has(k))
  const quality = useQuality()
  const { improvements, revert, keep, reject } = useImprovements()
  const improved = proofreadOn ? improvedFor(improvements, id, value) : undefined
  const findings = withoutAiNotes(quality.report.byTarget[id] ?? [])
  // The AI's rewrite of the paragraph sits on the paragraph (a warning mark with its card on it), so it is not also listed under the card; in a translation it stays a card.
  const onText = !proofreadOn || quality.readOnly ? new Set<(typeof findings)[number]>() : shownOnText(findings, value, (f) => f.part === 'body')
  const listed = findings.filter((f) => !onText.has(f))
  const units = !proofreadOn || quality.readOnly ? findings.length : noteUnits(listed, findings, [{ text: value, pick: (f) => f.part === 'body' }])
  const bodyProps = markProps(proofread, id, value, onChange, proofreadOn)
  return (
    <section
      id={id}
      data-hovered={hovered ? '' : undefined}
      {...hoverProps}
      // Clickable: it opens the message's settings, so it shows the pointer (Tamy, 2026-11-05).
      className="group/ask relative cursor-pointer pr-10"
      onMouseDown={keepEditing}
      onClick={(e) => {
        e.stopPropagation()
        onSelect()
      }}
    >
      {/* No padding on the card itself (it has its own): the body has it, so the feedback strip below can run edge to edge like a question card's. */}
      <QuestionCard className={`flex w-full flex-col gap-0 rounded-xl border p-0 ${selected ? 'border-accent' : 'border-border'}`}>
        <div className="flex flex-col gap-4 p-6">
        {/* Tag row and header sit 8px apart, like a question card's tag row and question text. */}
        <div className="flex flex-col gap-2">
        <div className="group/header flex items-center justify-between">
          {/* The tag takes the same accent look as a selected question's number tag. */}
          <div className="flex items-center gap-2">
            <Badge type="secondary" className={selected ? 'bg-accent-soft bg-none text-accent-soft-foreground' : undefined}>
              {label}
            </Badge>
            {minutes !== undefined && onMinutesChange && <MinutesEdit value={minutes} onChange={onMinutesChange} label={label} />}
            {improved && <InferredTag improved={[improved]} onConfirm={() => keep(id)} onReject={(wanted) => reject(id, wanted)} onRevert={() => revert(id)} />}
          </div>
          {/* Same reveal as a question's header actions; no duplicate or delete here. */}
          <IconTip label={`Preview ${label.toLowerCase()} (coming soon)`}>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Preview ${label.toLowerCase()} (coming soon)`}
              onClick={onPreview}
              className="opacity-0 transition-opacity group-focus-within/header:opacity-100 group-hover/header:opacity-100 group-data-[hovered]/ask:opacity-100"
            >
              <Eye size={16} aria-hidden />
            </Button>
          </IconTip>
        </div>
        {/* The header is the same editable text the question cards use for their question. */}
        <InlineEdit
          variant="question"
          multiline
          selected={selected}
          className="-mx-3 w-auto"
          aria-label={`${label} header`}
          value={title}
          placeholder={titlePlaceholder}
          maxLength={titleMaxLength}
          showLimits={titleMaxLength !== undefined}
          onValueChange={onTitleChange}
          textClassName="text-heading-h4"
          {...markProps(proofread, `${id}Title`, title, onTitleChange, proofreadOn)}
        />
        </div>
        <InlineEdit
          multiline
          className="-mx-3 w-auto"
          aria-label={label}
          value={value}
          placeholder={placeholder}
          minLength={minLength}
          maxLength={maxLength}
          showLimits={minLength !== undefined || maxLength !== undefined}
          onValueChange={onChange}
          textClassName="whitespace-pre-line"
          {...bodyProps}
        />
        {note && <p className="text-ui-caption text-secondary-muted-foreground">{note}</p>}
        </div>
        {/* The same bottom strip a question card has for its errors, content mistakes and suggestions. */}
        {(listed.length > 0 || units > 1 || outOfSync.length > 0) && (
          <div className="flex flex-col gap-2 border-t border-border px-2 py-2 text-body-small text-surface-foreground">
            {outOfSync.length > 0 && (
              <div className="px-2">
                <TranslateNotice scope={{ meta: outOfSync }} />
              </div>
            )}
            {(listed.length > 0 || units > 1) && (
              <>
                <QualityCheckBar findings={findings} units={units} />
                {listed.length > 0 && <FeedbackList findings={listed} />}
              </>
            )}
          </div>
        )}
      </QuestionCard>
      <div className="absolute inset-y-0 right-0 flex flex-col justify-between gap-2">
        <IconTip label={`Ask AI about the ${label.toLowerCase()}`}>
          <AskAiToggle
            type="action"
            pressed={askAiPressed}
            onPressedChange={onToggleAskAi}
            onClick={(e) => e.stopPropagation()}
            className="opacity-0 transition-opacity group-hover/ask:opacity-100 group-data-[hovered]/ask:opacity-100 group-focus-within/ask:opacity-100 focus-visible:opacity-100 data-[state=on]:opacity-100"
          />
        </IconTip>
        {onAddBelow && (
          <IconTip label="Add a question below">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Add question below ${label.toLowerCase()}`}
            onClick={(e) => {
              e.stopPropagation()
              onAddBelow()
            }}
            className="opacity-0 transition-opacity group-hover/ask:opacity-100 group-data-[hovered]/ask:opacity-100 group-focus-within/ask:opacity-100 focus-visible:opacity-100"
          >
            <Plus size={16} aria-hidden />
          </Button>
          </IconTip>
        )}
      </div>
    </section>
  )
}
