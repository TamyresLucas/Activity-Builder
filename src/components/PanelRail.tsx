import { Button } from '@discuss-ds/ui'
import { Sidebar } from '@phosphor-icons/react'

interface Props {
  /** Which edge of the screen the collapsed panel sits on. */
  side: 'left' | 'right'
  /** Opens the panel again. */
  onExpand: () => void
  label: string
}

/** What is left of a collapsed side panel: a thin strip with the button that opens it again. */
export function PanelRail({ side, onExpand, label }: Props) {
  return (
    <aside className={`flex w-14 shrink-0 flex-col items-center bg-surface pt-4 ${side === 'left' ? 'border-r' : 'border-l'} border-border`} aria-label={`${label} (collapsed)`}>
      <Button variant="ghost" size="icon" aria-label={`Show ${label.toLowerCase()}`} onClick={onExpand}>
        <Sidebar size={20} mirrored={side === 'right'} aria-hidden />
      </Button>
    </aside>
  )
}
