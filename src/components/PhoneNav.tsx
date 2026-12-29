import { NavRailItem, TabItem, TabNavigation, Tabs } from '@discuss-ds/ui'
import { PencilSimpleLine, RocketLaunch } from '@phosphor-icons/react'
import type { Stage } from './TopBar'

/** Design's views on a phone, one filling the screen at a time. 'details' (the study's Summary, Settings and AI Moderator) has no tab: the top bar's settings button opens it, and no tab is selected meanwhile. */
export type PhoneView = 'questions' | 'chat' | 'details'

/**
 * The builder's navigation on a phone has two levels (Tamy, 2026-12-29: "mobile first patterns only for mobile"; Outline, Ask AI and Details "are not in the same level of navigation as design and
 * launch"). This is the first: the study's stages, in a bar at the bottom, in the thumb's reach, made of the design system's NavRailItem; the selected
 * one's icon is filled. Design's own views are in PhoneTabs.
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

/** The second level: what Design shows, in tabs under the top bar that share the width. They stand in for the left rail and the top bar's panel buttons. No Outline on a phone (Tamy, 2026-12-29): the
 * cards' own buttons move and add questions there. */
export function PhoneTabs({ view, onChange }: { view: PhoneView; onChange: (view: PhoneView) => void }) {
  return (
    <Tabs value={view} onValueChange={(v) => onChange(v as PhoneView)} className="relative z-20 shrink-0 border-b border-border bg-surface px-2">
      <TabNavigation variant="underline" aria-label="Design views" className="flex h-12 w-full">
        <TabItem value="questions" className="min-w-0 flex-1 px-1">Questions</TabItem>
        <TabItem value="chat" className="min-w-0 flex-1 px-1">Ask AI</TabItem>
      </TabNavigation>
    </Tabs>
  )
}
