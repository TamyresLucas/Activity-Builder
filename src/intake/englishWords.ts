/**
 * English function words that are not also common words in the languages the detector names (no "a", "on", "me", "in", "is", "was", "will", "to", "for", "die"), so a sentence full of them is
 * English. The letter-pattern detector (franc-min) misreads short English sentences: "I want to learn why coffee subscribers cancel" scores French 1.0 and English 0.83 (Tamy, 2026-11-13).
 */
const ENGLISH = new Set(['the', 'you', 'your', 'we', 'our', 'are', 'were', 'did', 'does', 'would', 'could', 'should', 'what', 'why', 'how', 'which', 'when', 'where', 'who', 'and', 'of', 'with', 'about', 'my', 'it', 'this', 'that', 'have', 'has', 'had', 'been', 'not', 'any', 'if', 'they', 'their', 'there'])

/** Whether a sentence reads as English by its function words: at least two of them, making up at least a quarter of its words. "I" counts only as a capital (Italian "i" is an article). */
export function readsAsEnglish(sentence: string): boolean {
  const words = sentence.match(/[\p{L}’']+/gu) ?? []
  if (!words.length) return false
  const hits = words.filter((w) => w === 'I' || ENGLISH.has(w.toLowerCase())).length
  return hits >= 2 && hits / words.length >= 0.25
}
