import { flushSync } from 'react-dom'

/** What scrolls the study, from a button in it. */
const scrollerOf = (el: HTMLElement) => {
  let box = el.parentElement
  while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement
  return box
}

/** Moves the item a menu's button is in, and scrolls with it, so the button and its open menu stay where they are for the next tap. */
export function moveInPlace(button: HTMLElement | null, move: () => void) {
  const top = button?.getBoundingClientRect().top
  flushSync(move)
  const box = button && scrollerOf(button)
  if (box && top !== undefined) box.scrollTop += button.getBoundingClientRect().top - top
}
