/// <reference types="vite/client" />

/** The reading-grade formulas of text-readability, which ships without types: only what the quality checks use. */
declare module 'text-readability' {
  const readability: { fleschKincaidGrade(text: string): number; fleschReadingEase(text: string): number }
  export default readability
}
