import { BRIEF_SUPPORT, BriefBullets, BriefCard } from './BriefCard'

/** The learning objectives as a card in a chat message, beside the research goal and the audience profile: one line each, in the order the interview covers them. */
export function ObjectivesTopicCard({ objectives, badge, className, support }: { objectives?: string[]; badge?: React.ReactNode; className?: string; support?: string }) {
  if (!objectives?.length) return null
  return (
    <BriefCard title="Learning objectives" support={support ?? BRIEF_SUPPORT.objectives} badge={badge} className={className}>
      <BriefBullets lines={objectives} />
    </BriefCard>
  )
}
