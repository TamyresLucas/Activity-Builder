/**
 * The message the New study chat opens with when the researcher picks "Share your brief or idea" (Tamy, 2026-11-25, after Jilleun's design feedback: the chat jumped straight into
 * follow-up questions, and not knowing what the AI needs is frustrating). Fixed text written here, not a model call: it says what the AI needs before it asks anything. The labels
 * match the plan checklist (Goal, Objectives, Audience, Details). The study plan assistant's prompt in Braintrust knows this was said, so its first reply doesn't list the four again.
 */
export const OPENING = {
  intro: 'Let’s plan your interview. Before I build it, I need to understand four things:',
  needs: [
    { label: 'Goal', text: 'what you want to learn, and why' },
    { label: 'Learning objectives', text: 'the topics to cover' },
    { label: 'Audience', text: 'who you want to interview' },
    { label: 'Details', text: 'anything else that matters, like your brand or materials you’ll show' },
  ],
  outro: 'Tell me what you have so far, or attach a brief. I’ll ask about anything that’s missing.',
  question: 'What do you want to learn?',
} as const

/**
 * The greeting on the opening message's first line (Tamy, 2026-11-25): with the researcher's first name when the app knows it. It has no sign-in yet, so there is no name for now
 * and the greeting is "Hello 👋"; pass the name here once there is one.
 */
export const openingGreeting = (firstName?: string): string => (firstName?.trim() ? `Hello, ${firstName.trim()} 👋` : 'Hello 👋')

/** The same message as plain text, for the conversation kept with the study. */
export const openingText = (firstName?: string): string =>
  [openingGreeting(firstName), OPENING.intro, OPENING.needs.map((n) => `• ${n.label}: ${n.text}`).join('\n'), OPENING.outro, OPENING.question].join('\n\n')

/** The chat box's placeholder before the first message: an example answer to the message's last line ("What do you want to learn?"), at the level of detail that helps (Tamy, 2026-11-25). */
export const OPENING_PLACEHOLDER = 'For example: I want to learn why customers order less after their first few deliveries'

/** The pause before the opening message slides in, so it reads as a message just sent rather than text that was already there; short enough to need no loading animation (Tamy, 2026-11-25). */
export const OPENING_DELAY_MS = 400
