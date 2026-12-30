/** How long the prototype shows the placeholders: it has no server, so this stands in for the study's request. */
export const LOADING_MS = 800

const Bar = ({ className }: { className: string }) => <div className={`rounded-md bg-muted ${className}`} />

function PanelPlaceholder({ side, floating }: { side: 'left' | 'right'; floating: boolean }) {
  return (
    <div className={`flex h-full flex-col gap-6 overflow-hidden bg-surface p-6 ${floating ? 'rounded-lg border' : side === 'left' ? 'border-r' : 'border-l'} border-border`}>
      <Bar className="h-6 w-1/2" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex flex-col gap-3">
          <Bar className="h-4 w-1/3" />
          <Bar className="h-4 w-full" />
          <Bar className="h-4 w-4/5" />
        </div>
      ))}
    </div>
  )
}

/**
 * Loading placeholders in place of the builder's panels while a study opens from its project (Tamy, 2026-12-29; QUAL-2894). They take the panels' own places and widths, so nothing moves when
 * the study arrives. The shapes are hidden from screen readers, which hear "Loading study" once.
 */
export function BuilderLoading({ left, right, floating }: { /** The side panels' widths, px; 0 when hidden or a drawer. */ left: number; right: number; /** They are floating cards (tablet widths); the widths count their gap to the window's edge. */ floating: boolean }) {
  return (
    <>
      <p role="status" className="sr-only">Loading study</p>
      <div aria-hidden className="builder-loading flex min-w-0 flex-1">
        {left > 0 && <div className={`shrink-0 ${floating ? 'py-6 pl-4' : ''}`} style={{ width: left }}><PanelPlaceholder side="left" floating={floating} /></div>}
        <div className="flex min-w-0 flex-1 flex-col gap-8 overflow-hidden px-8 pt-16 max-md:px-4 max-md:pt-8">
          {[0, 1, 2].map((i) => (
            <div key={i} className="mx-auto flex w-full max-w-3xl shrink-0 md:min-w-110 flex-col gap-4 rounded-lg border border-border bg-card p-6">
              <Bar className="h-5 w-32 max-w-full" />
              <Bar className="h-6 w-4/5" />
              <Bar className="h-4 w-full" />
              <Bar className="h-4 w-2/3" />
            </div>
          ))}
        </div>
        {right > 0 && <div className={`shrink-0 ${floating ? 'py-6 pr-4' : ''}`} style={{ width: right }}><PanelPlaceholder side="right" floating={floating} /></div>}
      </div>
    </>
  )
}
