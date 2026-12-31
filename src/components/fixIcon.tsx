import { ArrowsMerge, Check, Plus, Scissors, Trash } from '@phosphor-icons/react'

/** The icon of a button that fixes a note, by what its label says it does ("Remove", "Combining…"); anything else is applied. */
export function FixIcon({ label }: { label: string }) {
  const Icon = /^Remov/.test(label) ? Trash : /^Combin/.test(label) ? ArrowsMerge : /^Shorten/.test(label) ? Scissors : /^(Add|Creat)/.test(label) ? Plus : Check
  return <Icon size={16} aria-hidden />
}
