import type { Activity } from '../types'
import { hash } from './rules/helpers'

/**
 * A short fingerprint of what the researcher wrote and set: the goal, audience, messages, settings and each question's own fields. The AI's notes and
 * suggestions stored on the questions are left out, so a full check finishing doesn't change the revision it was run on. Two activities with the same
 * revision read the same to respondents and the moderator.
 */
export const revisionOf = (a: Activity): string =>
  hash(
    JSON.stringify([
      a.method,
      a.goal,
      a.audienceDescription,
      a.welcomeTitle,
      a.welcome,
      a.goodbyeTitle,
      a.goodbye,
      a.options,
      a.questions.map((q) => [q.id, q.kind, q.text, q.options, q.rating, q.followUps, q.aiContext, q.minutes, q.url, q.stimulus?.name]),
    ]),
  )
