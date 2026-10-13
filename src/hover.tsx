import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'

interface HoverState {
  /** The outline row, question card or message card the pointer is over (by its id), shown as hovered in both views. */
  hoveredId: string | null
  setHoveredId: (id: string | null) => void
}

const HoverContext = createContext<HoverState>({ hoveredId: null, setHoveredId: () => undefined })

/** Hover is shared between the outline and the canvas the same way selection is: hovering either one shows the other as hovered. */
export function HoverProvider({ children }: { children: ReactNode }) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const value = useMemo(() => ({ hoveredId, setHoveredId }), [hoveredId])
  return <HoverContext.Provider value={value}>{children}</HoverContext.Provider>
}

export const useHoverState = () => useContext(HoverContext)

/** Whether this item counts as hovered, and the handlers that make the pointer over it count for the other view too. */
export function useHover(id: string) {
  const { hoveredId, setHoveredId } = useHoverState()
  return {
    hovered: hoveredId === id,
    hoverProps: { onMouseEnter: () => setHoveredId(id), onMouseLeave: () => setHoveredId(null) },
  }
}
