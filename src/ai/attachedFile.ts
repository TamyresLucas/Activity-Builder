/** A file attached in the chat, as the prompts see it: its name and the text read from it. */
export interface AttachedFile {
  name: string
  text: string
}

/** The longest file text sent with a call (as research-type-ranking). */
export const ATTACHED_FILE_MAX = 20000

/** The section the prompts know an attached file by (intake-agent, intake-conversation, chat-assistant). */
export const attachedFileSection = (file: AttachedFile, max = ATTACHED_FILE_MAX) => `Attached file "${file.name}":\n${file.text.slice(0, max)}`
