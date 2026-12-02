import { TopicCard } from '@discuss-ds/ui'
import { Users } from '@phosphor-icons/react'
import { selectedProfiles } from '../projectAudiences'
import { withSupport } from './CardSupport'


/** The audience profile as a card in a chat message, beside the research goal and the learning objectives: each profile the researcher chose (all of them, one, or several). */
export function AudienceTopicCard({ text, selection, badge, className, support }: { text: string; selection?: string; badge?: React.ReactNode; className?: string; support?: string }) {
  return <TopicCard icon={<Users size={24} aria-hidden />} title="Audience profile" badge={badge} className={className} description={withSupport(support, <AudienceText text={text} selection={selection} />)} />
}

const EXCLUDES = /^(?:please\s+)?(?:exclude|excluding|excludes|do not include|don[’']t include)\s+/i

/**
 * An audience text split into who takes part and who doesn't: a sentence such as "Exclude employees, competitors, and agencies." read like a warning in the plan (Kirsten's
 * walkthrough, Tamy 2026-12-02), so it shows as a plain "Not included: employees, competitors, and agencies" line under the profile. The text itself is unchanged.
 */
export function splitExclusions(text: string): { who: string; excluded: string[] } {
  const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.trim())
  const excluded = sentences.filter((s) => EXCLUDES.test(s.trim())).map((s) => s.trim().replace(EXCLUDES, '').replace(/[.!]+$/, ''))
  return { who: sentences.filter((s) => !EXCLUDES.test(s.trim())).join(' '), excluded }
}

/** The audience's words: each profile the researcher chose, one line each, with who is not included on a line of its own. */
export function AudienceText({ text, selection }: { text: string; selection?: string }) {
  const chosen = selectedProfiles(selection).map((p) => p.text)
  const lines = chosen.length ? chosen : [text]
  return (
    <span className="flex flex-col gap-1">
      {lines.map((t) => {
        const { who, excluded } = splitExclusions(t)
        return (
          <span key={t} className="flex gap-2">
            {lines.length > 1 && <span aria-hidden>•</span>}
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span>{who || t}</span>
              {who && excluded.length > 0 && <span className="text-body-small text-secondary-muted-foreground">Not included: {excluded.join('; ')}</span>}
            </span>
          </span>
        )
      })}
    </span>
  )
}
