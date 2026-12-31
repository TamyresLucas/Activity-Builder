import { useEffect, useRef, useState } from 'react'
import { InlineEdit } from '@discuss-ds/ui'
import { CheckCircle } from '@phosphor-icons/react'
import { markProps, useProofread } from '../proofread'

/**
 * A local component (the design system has none like it): a list written as one line per item in the same inline editor the goal and the audience profile use, which reads as a list.
 * Each item shows a check mark when it is done and a bullet when it is not. Clicking the list (or anywhere on the card around it, which the parent forwards by setting `open`) edits it as plain
 * text, one item per line, with a line of support text above; leaving the editor puts the lines back as items. Candidate for the design system once the pattern settles.
 */
export interface LineListItem {
  key: string
  text: string
  /** Shown with a check mark instead of a bullet. */
  checked: boolean
}

interface Props {
  items: LineListItem[]
  /** Called with the lines the researcher wrote (list markers and blank lines removed) when an edit is saved. */
  onCommit: (lines: string[]) => void
  /** Names the list for assistive technology and for finding it in the page. */
  label: string
  /** What the researcher is told above the text while editing. */
  support: string
  /** Shown when there are no items. */
  placeholder: string
  /** The length range of the whole text, as for the other editors. */
  minLength: number
  maxLength: number
  /** Refuses an edit with a message: given the lines, return why not (or null). */
  validate?: (lines: string[]) => string | null
  /** The key spellcheck marks are kept under. */
  proofreadKey: string
  /** Extra classes for the items' text. */
  textClassName?: string
  /** Set by the parent to start editing (a click on the card around the list). */
  open?: boolean
  onEditingChange?: (editing: boolean) => void
}

/** The lines of a text: list markers (bullets, numbers) and blank lines are left out. */
const linesOf = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:\d{1,2}[.)]|[-*•–·])\s+/, '').trim())
    .filter(Boolean)

export function LineListEdit({ items, onCommit, label, support, placeholder, minLength, maxLength, validate, proofreadKey, textClassName = '', open, onEditingChange }: Props) {
  const proofread = useProofread()
  const [editing, setEditing] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const text = items.map((i) => i.text).join('\n')
  const commit = (value: string) => onCommit(linesOf(value))
  const start = () => setEditing(true)
  useEffect(() => {
    if (open) setEditing(true)
  }, [open])
  useEffect(() => {
    onEditingChange?.(editing)
    // The editor is mounted in its own reading state, so it is asked to open.
    if (editing) box.current?.querySelector<HTMLButtonElement>('button[aria-label$=". Edit"]')?.click()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing])

  return (
    <div ref={box} className="flex flex-col gap-2">
      {editing ? (
        <>
          <p className="text-ui-caption text-secondary-foreground">{support}</p>
          <InlineEdit
            multiline
            minLength={minLength}
            maxLength={maxLength}
            showLimits
            className="-mx-3 w-auto"
            aria-label={label}
            value={text}
            placeholder={placeholder}
            validate={validate ? (value) => validate(linesOf(value)) : undefined}
            onValueChange={commit}
            onEditingChange={(now) => !now && setEditing(false)}
            textClassName="whitespace-pre-line"
            {...markProps(proofread, proofreadKey, text, commit)}
          />
        </>
      ) : items.length === 0 ? (
        // Nothing yet: the placeholder, in the design system's placeholder colour (as an empty inline editor shows it; Tamy, 2026-12-02).
        <button type="button" className="-mx-3 rounded-md border border-transparent px-3 py-1 text-left outline-none enabled:cursor-text enabled:hover:bg-secondary enabled:focus-visible:border-input-accent text-body-base text-muted-foreground" aria-label={`${label}: none yet. Edit`} onClick={start}>
          {placeholder}
        </button>
      ) : (
        <button type="button" className="-mx-3 flex flex-col gap-2 rounded-md border border-transparent px-3 py-1 text-left outline-none enabled:cursor-text enabled:hover:bg-secondary enabled:focus-visible:border-input-accent" aria-label={`${label}: ${items.map((i) => i.text).join(' ')}. Edit`} onClick={start}>
          {items.map((i) => (
            <span key={i.key} className={`flex items-start gap-2 text-body-base text-surface-foreground ${textClassName}`}>
              {i.checked ? <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-success-foreground" aria-label="Done" /> : <span className="w-[18px] shrink-0 text-center" aria-hidden>•</span>}
              <span className="min-w-0 flex-1">{i.text}</span>
            </span>
          ))}
        </button>
      )}
    </div>
  )
}
