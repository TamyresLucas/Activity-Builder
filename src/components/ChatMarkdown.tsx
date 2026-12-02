import Markdown, { type Components } from 'react-markdown'

/**
 * A chat reply with real structure: short headings, bullets, numbered steps and bold names, so a long reply has a visual hierarchy instead of one block of text (Kirsten's walkthrough,
 * Tamy 2026-12-02). Only these elements render; raw HTML and images never do, and links open in a new tab. Styled with the design system's type tokens.
 */
const ALLOWED = ['h1', 'h2', 'h3', 'h4', 'p', 'strong', 'em', 'ul', 'ol', 'li', 'code', 'a', 'br']

const components: Components = {
  // Every heading level the model writes is a chat heading: one size, semibold, a little room above.
  h1: ({ children }) => <p className="mt-2 text-body-base font-semibold first:mt-0">{children}</p>,
  h2: ({ children }) => <p className="mt-2 text-body-base font-semibold first:mt-0">{children}</p>,
  h3: ({ children }) => <p className="mt-2 text-body-base font-semibold first:mt-0">{children}</p>,
  h4: ({ children }) => <p className="mt-1 text-body-base font-semibold first:mt-0">{children}</p>,
  p: ({ children }) => <p className="whitespace-pre-line">{children}</p>,
  ul: ({ children }) => <ul className="flex list-disc flex-col gap-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="flex list-decimal flex-col gap-1 pl-5">{children}</ol>,
  li: ({ children }) => <li className="pl-1">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  code: ({ children }) => <code className="rounded-sm bg-muted px-1 text-body-small">{children}</code>,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer" className="text-primary underline">
      {children}
    </a>
  ),
}

export function ChatMarkdown({ text, className = '' }: { text: string; className?: string }) {
  return (
    <div className={`flex flex-col gap-3 text-body-base text-surface-foreground ${className}`}>
      <Markdown allowedElements={ALLOWED} unwrapDisallowed skipHtml components={components}>
        {text}
      </Markdown>
    </div>
  )
}
