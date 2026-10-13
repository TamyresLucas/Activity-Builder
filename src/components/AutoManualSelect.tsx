import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger, Tag } from '@discuss-ds/ui'

export type AutoManual = 'manual' | 'auto'

/** The tag beside the send button (like Claude's mode picker): whether the AI fills in what the researcher left out (Auto) or asks them to define it (Manual). */
export function AutoManualSelect({ value, onChange, descriptions }: { value: AutoManual; onChange: (v: AutoManual) => void; descriptions: Record<AutoManual, string> }) {
  const options: { value: AutoManual; label: string }[] = [
    { value: 'manual', label: 'Manual' },
    { value: 'auto', label: 'Auto' },
  ]
  const current = options.find((o) => o.value === value) ?? options[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="rounded-sm outline-offset-2 hover:opacity-80" aria-label={`Mode: ${current.label}`}>
          <Tag>{current.label}</Tag>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="end" className="w-80">
        <DropdownMenuLabel>Mode</DropdownMenuLabel>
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
