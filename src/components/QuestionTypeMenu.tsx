import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger, QuestionTypeIcon, Tag } from '@discuss-ds/ui'
import { CaretDown, TextAlignLeft } from '@phosphor-icons/react'
import { iconType, type QuestionKind } from '../types'

interface Props {
  kind: QuestionKind
  /** The types this question can take (the data collection mode's, plus its own when the mode does not offer it). */
  kinds: QuestionKind[]
  label: (kind: QuestionKind) => string
  /** Picks another type; without it the badge only shows the type. */
  onChange?: (kind: QuestionKind) => void
  /** What a screen reader says for the menu, for example "Question 3 type". */
  name: string
}

/**
 * A question's type as the design system's tag, with a down chevron that opens the types to change it (Tamy, 2026-11-12: on the builder's question card and in the Study Plan's question list).
 * With no `onChange` (a locked study) it is the plain tag.
 */
export function QuestionTypeMenu({ kind, kinds, label, onChange, name }: Props) {
  const tag = (chevron: boolean) => (
    <Tag variant="default" className={chevron ? 'cursor-pointer' : 'cursor-default'}>
      <KindIcon kind={kind} size={14} />
      {label(kind)}
      {chevron && <CaretDown size={12} aria-hidden />}
    </Tag>
  )
  if (!onChange || kinds.length < 2) return tag(false)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={`${name}: ${label(kind)}. Change the type`} className="rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          {tag(true)}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup value={kind} onValueChange={(v) => v !== kind && onChange(v as QuestionKind)}>
          {kinds.map((k) => (
            <DropdownMenuRadioItem key={k} value={k}>
              <span className="flex items-center gap-2">
                <KindIcon kind={k} size={16} />
                {label(k)}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * The type's icon: the design system's, and for a description (which the design system has no icon for) Phosphor's left-aligned text lines, read as "text to read", in the same
 * duotone style and accent colour as the design system's type icons (`QuestionTypeIcon` defaults to text-accent-foreground; Tamy, 2026-11-23).
 */
export function KindIcon({ kind, size }: { kind: QuestionKind; size: number }) {
  return kind === 'description' ? <TextAlignLeft size={size} weight="duotone" aria-hidden className="text-accent-foreground" /> : <QuestionTypeIcon type={iconType(kind)} size={size} aria-hidden />
}
