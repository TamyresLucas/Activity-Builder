/**
 * A text field that opens with its whole text selected gets the cursor at the end of the text instead (Zolin, 2026-11-20: a researcher who clicks into a question and types would write over
 * it instead of editing it). The design system's InlineEdit, also inside QuestionEditorCard, selects everything when editing starts and has no option to turn that off, so this listens for
 * any field getting focus and, a tick later (after that select), collapses a selection of the whole text to its end. A cursor the researcher placed, or part of the text they selected,
 * is left as it is. Remove once the design system offers the option. Returns the function that stops listening.
 */
export function keepCaretOnFocus(doc: Document = document): () => void {
  const onFocus = (e: FocusEvent) => {
    const field = e.target
    if (!(field instanceof HTMLTextAreaElement || (field instanceof HTMLInputElement && field.type === 'text'))) return
    setTimeout(() => {
      const end = field.value.length
      if (doc.activeElement === field && end > 0 && field.selectionStart === 0 && field.selectionEnd === end) field.setSelectionRange(end, end)
    }, 0)
  }
  doc.addEventListener('focusin', onFocus)
  return () => doc.removeEventListener('focusin', onFocus)
}
