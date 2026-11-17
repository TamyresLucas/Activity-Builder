/**
 * The note under every chat box that the AI can be wrong (Zolin, 2026-11-17: required by law, as Discuss Intelligence shows it). One place for the wording, so the three chat boxes
 * (the first prompt of Start from an idea, the New study chat and the builder's chat) say the same thing.
 */
export function AiDisclaimer() {
  return <p className="text-center text-body-small text-secondary-muted-foreground">AI can make mistakes. Check its answers before you accept them.</p>
}
