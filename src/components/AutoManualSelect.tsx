import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger, TabItem, TabNavigation, Tabs } from '@discuss-ds/ui'

export type AutoManual = 'manual' | 'auto'

/** The tab-item tag beside the send button (like Claude's mode picker): whether the AI fills in what the researcher left out (Auto) or asks them to define it (Manual). */
export function AutoManualSelect({ value, onChange, descriptions }: { value: AutoManual; onChange: (v: AutoManual) => void; descriptions: Record<AutoManual, string> }) {
  const options: { value: AutoManual; label: string }[] = [
    { value: 'manual', label: 'Manual' },
    { value: 'auto', label: 'Auto' },
  ]
  const current = options.find((o) => o.value === value) ?? options[0]
  return (
    <DropdownMenu>
      {/* The design system's selected tab item as the trigger (its own tabs wrapper, without the pill border). */}
      <Tabs value="mode">
        <TabNavigation aria-label="Mode" className="border-0 bg-transparent p-0">
          <DropdownMenuTrigger asChild>
            {/* The dropdown trigger replaces the tab's data-state, so the selected look is set here. */}
            <TabItem value="mode" aria-label={`Mode: ${current.label}`} className="bg-secondary bg-linear-to-r from-overlay-dark-5 to-overlay-dark-5 hover:bg-accent-soft hover:bg-none hover:text-accent-soft-foreground">
              {current.label}
            </TabItem>
          </DropdownMenuTrigger>
        </TabNavigation>
      </Tabs>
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
