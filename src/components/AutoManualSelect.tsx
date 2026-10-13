import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@discuss-ds/ui'
import { CaretDown } from '@phosphor-icons/react'

export type AutoManual = 'manual' | 'auto'

/** The pill beside the send button: whether the AI fills in what the researcher left out (Auto) or asks them to define it (Manual). */
export function AutoManualSelect({ value, onChange, descriptions }: { value: AutoManual; onChange: (v: AutoManual) => void; descriptions: Record<AutoManual, string> }) {
  const options: { value: AutoManual; label: string }[] = [
    { value: 'manual', label: 'Manual' },
    { value: 'auto', label: 'Auto' },
  ]
  const current = options.find((o) => o.value === value) ?? options[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="rounded-full" aria-label={`Missing inputs: ${current.label}`}>
          {current.label} <CaretDown size={16} aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="end" className="w-80">
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(v as AutoManual)}>
          {options.map((o) => (
            <DropdownMenuRadioItem key={o.value} value={o.value}>
              <span className="flex flex-col">
                <span>{o.label}</span>
                <span className="text-ui-caption text-secondary-muted-foreground">{descriptions[o.value]}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
