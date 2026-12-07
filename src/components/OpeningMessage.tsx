import { OPENING, openingGreeting, openingText } from '../intake/opening'

/**
 * The New study chat's opening message (`OPENING`), drawn the same way in the New study chat and in the builder's AI assistant once the conversation moves there (Tamy, 2026-12-04:
 * the assistant showed it as plain text with "•" bullets and no bold labels): the greeting in the H3 style, then the three needs as a list with their labels in bold.
 * `large`: the greeting in the H1 style, for the full-page New study chat (Tamy, 2026-12-07; H2 was tried first); the builder's narrow panel keeps H3.
 */
export function OpeningMessage({ className = '', large = false }: { className?: string; large?: boolean }) {
  return (
    <div className={`flex flex-col gap-4 text-body-base text-surface-foreground ${className}`}>
      <p className={large ? 'text-heading-h1' : 'text-heading-h3'}>{openingGreeting()}</p>
      <p>{OPENING.intro}</p>
      <ul className="flex list-disc flex-col gap-1 pl-6">
        {OPENING.needs.map((n) => (
          <li key={n.label}>
            <span className="font-semibold">{n.label}:</span> {n.text}
          </li>
        ))}
      </ul>
      <p>{OPENING.outro}</p>
      <p>{OPENING.question}</p>
    </div>
  )
}

/** Whether a kept chat message is the opening message, so the assistant draws it with `OpeningMessage`. */
export const isOpeningText = (text: string): boolean => text === openingText()
