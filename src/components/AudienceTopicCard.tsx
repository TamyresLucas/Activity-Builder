import { TopicCard } from '@discuss-ds/ui'
import { Users } from '@phosphor-icons/react'
import { selectedProfiles } from '../projectAudiences'
import { withSupport } from './CardSupport'


/** The audience profile as a card in a chat message, beside the research goal and the learning objectives: each profile the researcher chose (all of them, one, or several). */
export function AudienceTopicCard({ text, selection, badge, className, support }: { text: string; selection?: string; badge?: React.ReactNode; className?: string; support?: string }) {
  return <TopicCard icon={<Users size={24} aria-hidden />} title="Audience Profile" badge={badge} className={className} description={withSupport(support, <AudienceText text={text} selection={selection} />)} />
}

/** The audience's words: each profile the researcher chose, one line each. */
export function AudienceText({ text, selection }: { text: string; selection?: string }) {
  const chosen = selectedProfiles(selection).map((p) => p.text)
  const lines = chosen.length ? chosen : [text]
  return (
    <span className="flex flex-col gap-1">
      {lines.map((t) => (
        <span key={t} className="flex gap-2">
          {lines.length > 1 && <span aria-hidden>•</span>}
          <span className="min-w-0 flex-1">{t}</span>
        </span>
      ))}
    </span>
  )
}
