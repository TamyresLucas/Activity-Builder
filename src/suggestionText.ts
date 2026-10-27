import { GOAL_LENGTH } from './quality/brief'
import { MAX_OBJECTIVE_LENGTH, MAX_CONTEXT_LENGTH, MAX_EXIT_LENGTH, MAX_INTRODUCTION_LENGTH, MAX_LABEL_LENGTH, MAX_OPTION_LENGTH, MAX_QUESTION_LENGTH } from './types'

/**
 * Text the AI (or a rule) offers to put in a field is clean before it is offered: runs of spaces become one, there is no space before a full stop, comma or other closing punctuation,
 * lines have no spaces at their ends, and a repeated comma or full stop collapses (an ellipsis stays). A model that was told to drop a placeholder often leaves such gaps ("experience with .").
 */
export function tidy(text: string): string {
  return text
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/ +([.,;:!?])/g, '$1')
    .replace(/,{2,}/g, ',')
    .replace(/(?<!\.)\.\.(?!\.)/g, '.')
    .trim()
}

/** The most characters each field takes (the same limits the quality check enforces on what the researcher types). */
export const FIELD_MAX = {
  welcome: MAX_INTRODUCTION_LENGTH,
  goodbye: MAX_EXIT_LENGTH,
  welcomeTitle: MAX_LABEL_LENGTH,
  goodbyeTitle: MAX_LABEL_LENGTH,
  text: MAX_QUESTION_LENGTH,
  option: MAX_OPTION_LENGTH,
  context: MAX_CONTEXT_LENGTH,
  goal: GOAL_LENGTH.max,
  objective: MAX_OBJECTIVE_LENGTH,
} as const

/** A suggestion for `field`, tidied, or undefined when it would not fit the field (a recommendation must respect the character limit, so one that is too long is not offered). */
export function usable(field: string, value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  const clean = tidy(value)
  const max = (FIELD_MAX as Record<string, number>)[field]
  return clean && (max === undefined || clean.length <= max) ? clean : undefined
}
