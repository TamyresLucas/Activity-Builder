import type { ClipboardEvent } from 'react'
import type { IntakeFile } from '../ai/intake'
import { PASTED_NAME, PASTED_TYPE, looksPasted } from '../intake/modeAsk'

/**
 * The New study chat box's paste handler: a pasted block that is content to build from (`looksPasted`: three or more lines, or two or more questions) becomes a "Pasted text" attachment
 * instead of text in the box, as Claude does for a long paste (Tamy, 2026-11-18), so the chat knows the researcher brought it. A sentence stays in the box, and so does any paste while a
 * file is already attached (the chat takes one attachment per message).
 */
export function pasteAsFile(e: ClipboardEvent, attached: IntakeFile | null, attach: (file: IntakeFile) => void): void {
  if (attached) return
  const text = e.clipboardData.getData('text/plain')
  if (!text.trim() || !looksPasted(text)) return
  e.preventDefault()
  attach({ name: PASTED_NAME, type: PASTED_TYPE, text: text.trim() })
}
