import type { Activity, Question } from '../types'

/**
 * What changed between two versions of an activity, in a sentence for the chat's reply after an action the researcher asked for ("Run quality check", "Shorten the interview" …): the questions
 * removed, added, reworded or given other options, and the parts of the brief and the messages that were rewritten. Numbers are the questions' places in the earlier version.
 */
export function describeChange(before: Activity, after: Activity): string {
  const sentence = changeSentence(before, after)
  if (!sentence) return 'Nothing needed changing.'
  return `Done. I ${sentence}. You can restore the version from before this with the button on my request above.`
}

/** The same changes as one short line for the toast that offers Undo ("Reworded question 4."), or null when nothing changed. */
export function changeHeadline(before: Activity, after: Activity): string | null {
  const sentence = changeSentence(before, after)
  return sentence ? `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.` : null
}

function changeSentence(before: Activity, after: Activity): string | null {
  const list = (nums: number[]) => (nums.length === 1 ? `${nums[0]}` : `${nums.slice(0, -1).join(', ')} and ${nums[nums.length - 1]}`)
  const byId = new Map(after.questions.map((q) => [q.id, q]))
  const placeOf = (q: Question) => before.questions.indexOf(q) + 1
  const removed = before.questions.filter((q) => !byId.has(q.id)).map(placeOf)
  const kept = before.questions.filter((q) => byId.has(q.id))
  const reworded = kept.filter((q) => byId.get(q.id)!.text !== q.text).map(placeOf)
  const options = kept.filter((q) => JSON.stringify(byId.get(q.id)!.options) !== JSON.stringify(q.options)).map(placeOf)
  const context = kept.filter((q) => byId.get(q.id)!.aiContext !== q.aiContext).map(placeOf)
  const probes = kept.filter((q) => byId.get(q.id)!.followUps !== q.followUps).length
  const added = after.questions.filter((q) => !before.questions.some((b) => b.id === q.id)).length
  const parts: string[] = []
  if (removed.length) parts.push(`removed question${removed.length > 1 ? 's' : ''} ${list(removed)}`)
  if (reworded.length) parts.push(`reworded question${reworded.length > 1 ? 's' : ''} ${list(reworded)}`)
  if (options.length) parts.push(`changed the answer options of question${options.length > 1 ? 's' : ''} ${list(options)}`)
  if (context.length) parts.push(`rewrote the guidance for the AI moderator of question${context.length > 1 ? 's' : ''} ${list(context)}`)
  if (probes) parts.push(`changed the probe depth of ${probes} question${probes > 1 ? 's' : ''}`)
  if (added) parts.push(`added ${added} question${added > 1 ? 's' : ''}`)
  if (before.goal !== after.goal) parts.push('rewrote the research goal')
  if (before.audienceDescription !== after.audienceDescription) parts.push('changed the audience profile')
  if (JSON.stringify(before.learningObjectives) !== JSON.stringify(after.learningObjectives)) parts.push('updated the learning objectives')
  if (before.welcomeTitle !== after.welcomeTitle || before.welcome !== after.welcome) parts.push('rewrote the welcome screen')
  if (before.goodbyeTitle !== after.goodbyeTitle || before.goodbye !== after.goodbye) parts.push('rewrote the goodbye message')
  const links = after.questions.filter((q) => before.questions.find((b) => b.id === q.id && !b.objectiveId && q.objectiveId)).length
  if (links) parts.push(`linked ${links} question${links > 1 ? 's' : ''} to a learning objective`)
  if (!parts.length) return null
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}
