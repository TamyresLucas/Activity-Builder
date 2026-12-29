import { NavRailItem } from '@discuss-ds/ui'
import { PencilSimpleLine, RocketLaunch } from '@phosphor-icons/react'
import type { Stage } from './TopBar'

/**
 * The builder's navigation on a phone (Tamy, 2026-12-29: "mobile first patterns only for mobile"): the study's stages, in a bar at the bottom, in the thumb's reach, made of the design system's
 * NavRailItem; the selected one's icon is filled. Only the stages: Ask AI is the chat box above it (PhoneAskAi), the study's details are the top bar's settings button, and there is no Outline.
 */
export function PhoneNav({ stage, onChange }: { stage: Stage; onChange: (stage: Stage) => void }) {
  return (
    <nav aria-label="Study stages" className="relative z-20 shrink-0 border-t border-border bg-surface px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
      <ul className="flex">
        <NavRailItem icon={<PencilSimpleLine weight={stage === 'design' ? 'fill' : 'regular'} />} label="Design" selected={stage === 'design'} onClick={() => onChange('design')} />
        <NavRailItem icon={<RocketLaunch weight={stage === 'launch' ? 'fill' : 'regular'} />} label="Launch" selected={stage === 'launch'} onClick={() => onChange('launch')} />
      </ul>
    </nav>
  )
}
