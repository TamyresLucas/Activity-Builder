import { TopicCard } from '@discuss-ds/ui'
import { Users } from '@phosphor-icons/react'
import { ALL_PROFILES, PROJECT_AUDIENCE_PROFILES } from '../projectAudiences'

/** The audience profile as a card in a chat message, beside the research goal and the learning objectives: the profile the researcher chose, or each of the project's profiles when they chose all. */
export function AudienceTopicCard({ text, selection }: { text: string; selection?: string }) {
  const lines = selection === ALL_PROFILES ? PROJECT_AUDIENCE_PROFILES.map((p) => p.text) : [text]
  return (
    <TopicCard
      icon={<Users size={24} aria-hidden />}
      title="Audience Profile"
      description={
        <span className="flex flex-col gap-1">
          {lines.map((t) => (
            <span key={t} className="flex gap-2">
              {lines.length > 1 && <span aria-hidden>•</span>}
              <span className="min-w-0 flex-1">{t}</span>
            </span>
          ))}
        </span>
      }
    />
  )
}
