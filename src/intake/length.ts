/**
 * The interview length the researcher states in their own words ("a 20-minute interview", "about half an hour"): minutes, or undefined when they gave none. Only a length that is about the
 * interview itself counts (a sentence that also says interview, study, session, long, length, duration or take), so "in the last 30 minutes" in a question is not read as one. A range ("15 to 20
 * minutes") is read as its lower end, so the interview does not run over what was asked.
 */
export function statedMinutes(text: string): number | undefined {
  const about = /\b(interview|study|session|activity|long|length|duration|conversation|takes?)\b/i
  const num = (v: string) => parseFloat(v.replace(',', '.'))
  for (const sentence of text.split(/(?<=[.!?\n])\s+/)) {
    if (!about.test(sentence)) continue
    const half = /\bhalf (?:an |a )?hour\b/i.test(sentence) ? 30 : undefined
    const hours = /(\d+(?:[.,]\d+)?)\s*(?:-\s*)?(?:hours?|hrs?)\b/i.exec(sentence)
    const anHour = /\b(?:an|one) hour\b/i.test(sentence) ? 60 : undefined
    const range = /(\d+(?:[.,]\d+)?)\s*(?:-|–|to)\s*(\d+(?:[.,]\d+)?)\s*(?:-\s*)?(?:minutes?|mins?)\b/i.exec(sentence)
    const single = /(\d+(?:[.,]\d+)?)\s*(?:-\s*)?(?:minutes?|mins?)\b/i.exec(sentence)
    const minutes = range ? num(range[1]) : single ? num(single[1]) : hours ? num(hours[1]) * 60 : (half ?? anHour)
    if (minutes && minutes >= 1 && minutes <= 300) return minutes
  }
  return undefined
}
