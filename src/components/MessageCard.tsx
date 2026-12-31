import { Clock, Eye } from '@phosphor-icons/react'
import { CardMoreMenu } from './CardMoreMenu'
import { tapInside } from './CardAskAi'
import { IconTip } from './IconTip'
import { InferredRow, InferredTag } from './InferredTag'
import { improvedFor, useImprovements } from '../improvements'
import { useHover } from '../hover'
import { isPhone, isTablet, useWindowWidth } from '../narrowPanels'
import { keepEditing } from '../keepEditing'
import { markProps, useProofread } from '../proofread'
import { useTranslationSync } from '../translationSync'
import { TranslateNotice } from './TranslateNotice'
import { useProposal } from '../reviewProposal'
import { AddBelowButton, AskAiToggle, Badge, Button, Card, InlineEdit, DiffText, InlineNumberEdit } from '@discuss-ds/ui'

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
  /** The study's column is narrow: the card takes all of it and its buttons always show. */
  narrow?: boolean
  /** Small windows: opens the message's settings, as selecting the card doesn't there. */
  onOpenSettings?: () => void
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
  /** Imported from a file: the message was written from the template, not taken from the file (the Inferred tag; confirming it keeps the message as it is). */
  onConfirmInferred?: () => void
  /** A thumbs down on the Inferred tag: what the researcher wants instead goes to the AI chat (Tamy, 2026-12-01). */
  onRejectInferred?: (wanted: string) => void
}

/** The welcome and goodbye cards: a tagged, editable header (the question-text style) over an editable paragraph that can be selected like a question. */
export function MessageCard({ id, label, title, titlePlaceholder, value, placeholder, selected, askAiPressed, onSelect, onPreview, narrow, onOpenSettings, onToggleAskAi, onAddBelow, note, minutes, onMinutesChange, onTitleChange, onChange, minLength, maxLength, titleMaxLength, proofread: proofreadOn = true, onConfirmInferred, onRejectInferred }: Props) {
  const { hovered, hoverProps } = useHover(id)
  /** Tablets and phones: the card's actions are in a More menu, as a question card's (Tamy, 2026-12-31). */
  const windowWidth = useWindowWidth()
  const inMenu = isPhone(windowWidth) || isTablet(windowWidth)
  const proofread = useProofread()
  // In a translation, a message whose header or paragraph changed in the written language since it was translated says so, with a button to translate it.
  const stale = useTranslationSync().stale?.meta
  const outOfSync = (['Title', ''] as const).map((part) => `${id}${part}` as 'welcome' | 'welcomeTitle' | 'goodbye' | 'goodbyeTitle').filter((k) => stale?.has(k))
  const { improvements, revert, keep, reject } = useImprovements()
  const improved = proofreadOn ? improvedFor(improvements, id, value) : undefined
  const bodyProps = markProps(proofread, id, value, onChange, proofreadOn)
  const proposed = useProposal(id, value)
  return (
    <section
      id={id}
      data-hovered={hovered ? '' : undefined}
      {...hoverProps}
      // Clickable: it opens the message's settings, so it shows the pointer (Tamy, 2026-11-05).
      className={`group/ask group/editor relative cursor-pointer ${narrow ? '' : 'pr-10 max-lg:pr-0'}`}
      onMouseDown={keepEditing}
      {...(inMenu ? tapInside(onSelect) : {})}
      onClick={(e) => {
        e.stopPropagation()
        if (!inMenu) onSelect()
      }}
    >
      {/* No padding on the card itself (it has its own): the body has it, so the feedback strip below can run edge to edge like a question card's. */}
      <Card tone={selected ? 'selected' : 'default'}>
        <div className={`flex flex-col gap-4 ${narrow ? 'p-4' : 'p-6'}`}>
        {/* Tag row and header sit 8px apart, like a question card's tag row and question text. */}
        <div className="flex flex-col gap-2">
        <div className="group/header flex flex-wrap items-center justify-between gap-2">
          {/* The tag takes the same accent look as a selected question's number tag. */}
          <div className="flex items-center gap-2">
            <Badge type="secondary" className={selected ? 'bg-accent-soft bg-none text-accent-soft-foreground' : undefined}>
              {label}
            </Badge>
            {minutes !== undefined && onMinutesChange && (
              <InlineNumberEdit
                size="sm"
                icon={<Clock size={14} aria-hidden />}
                aria-label={label}
                value={minutes}
                min={1}
                max={120}
                unit={minutes === 1 ? 'minute' : 'minutes'}
                readUnit="min"
                onValueChange={onMinutesChange}
                onClick={(e) => e.stopPropagation()}
              />
            )}
          </div>
          {/* Same reveal as a question's header actions; no duplicate or delete here. Ask AI sits in the card's top-right corner, as on the
              question cards (Tamy, 2026-12-18; it was beside the card); while it is on, the actions stay showing. */}
          <div className="flex items-center gap-1">
            {inMenu ? (
              <CardMoreMenu name={label.toLowerCase()} askAi={{ label: `Edit the ${label.toLowerCase()} with AI`, pressed: askAiPressed, onPress: () => onToggleAskAi(true) }} onSettings={onOpenSettings} onAddBelow={onAddBelow} />
            ) : (
              <>
                <IconTip label={`Preview ${label.toLowerCase()} (coming soon)`}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Preview ${label.toLowerCase()} (coming soon)`}
                    onClick={onPreview}
                    className={askAiPressed ? undefined : 'opacity-0 transition-opacity group-focus-within/header:opacity-100 group-hover/header:opacity-100 group-data-[hovered]/ask:opacity-100'}
                  >
                    <Eye size={16} aria-hidden />
                  </Button>
                </IconTip>
                <IconTip label="Edit with AI" wrap>
                  <AskAiToggle
                    aria-label={`Edit the ${label.toLowerCase()} with AI`}
                    type="action"
                    pressed={askAiPressed}
                    onPressedChange={onToggleAskAi}
                    onClick={(e) => e.stopPropagation()}
                    className={'opacity-0 transition-opacity group-focus-within/header:opacity-100 group-hover/header:opacity-100 group-data-[hovered]/ask:opacity-100 focus-visible:opacity-100 data-[state=on]:opacity-100'}
                  />
                </IconTip>
              </>
            )}
          </div>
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
        <div data-rewording-text={proposed ? '' : undefined} className="flex flex-col gap-2">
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
        {/* A review step's proposed rewording, read inline in the text's place (reviewProposal.ts). */}
        {proposed && <DiffText before={value} after={proposed} className="text-body-base text-surface-foreground" />}
        </div>
        {(improved || onConfirmInferred) && (
          <InferredRow>
            {improved ? <InferredTag improved={[improved]} onConfirm={() => keep(id)} onReject={(wanted) => reject(id, wanted)} onRevert={() => revert(id)} /> : <InferredTag onConfirm={onConfirmInferred} onReject={onRejectInferred} />}
          </InferredRow>
        )}
        {note && <p className="text-ui-caption text-secondary-muted-foreground">{note}</p>}
        </div>
        {/* The same bottom strip a question card has for its errors, content mistakes and suggestions. */}
        {/* The notes and the Quality check bar are only in the Optimize tab (Tamy, 2026-11-06). */}
        {outOfSync.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-border px-2 py-2 text-body-small text-surface-foreground">
            <div className="px-2">
              <TranslateNotice scope={{ meta: outOfSync }} />
            </div>
          </div>
        )}
      </Card>
      {!inMenu && onAddBelow && <AddBelowButton label={`Add question below ${label.toLowerCase()}`} onAdd={onAddBelow} className="right-10">
          Add question
        </AddBelowButton>}
    </section>
  )
}
