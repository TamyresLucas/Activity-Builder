import { TopicCard } from '@discuss-ds/ui'
import { ListChecks } from '@phosphor-icons/react'
import { withSupport } from './CardSupport'

/** The learning objectives as a card in a chat message, beside the research goal and the audience profile: one numbered line each, in the order the interview covers them. */
export function ObjectivesTopicCard({ objectives, badge, className, support }: { objectives?: string[]; badge?: React.ReactNode; className?: string; support?: string }) {
  if (!objectives?.length) return null
  return (
    <TopicCard
      icon={<ListChecks size={24} aria-hidden />}
      title="Learning Objectives"
      badge={badge}
      className={className}
      // The card wraps its description in a paragraph, so the list is made of spans.
      description={withSupport(
        support,
        <span className="flex flex-col gap-1">
          {objectives.map((o, i) => (
            <span key={`${i}-${o}`} className="flex gap-2">
              <span aria-hidden>•</span>
              <span>{o}</span>
            </span>
          ))}
        </span>,
      )}
    />
  )
}
