import { createContext, useContext } from 'react'

/** Whether the study's column is narrow (Canvas measures it), for what sits deep in a card: an answer option wraps there. False outside the canvas. */
export const NarrowContext = createContext(false)
export const useNarrowCard = () => useContext(NarrowContext)
