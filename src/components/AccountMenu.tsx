import type { ReactNode } from 'react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@discuss-ds/ui'
import { setTheme, useTheme, type Theme } from '../theme'

/** The user's own settings, opened from their picture on the project page (Tamy, 2026-12-30): light or dark, for the whole app, the builder included. `children` is the button. */
export function AccountMenu({ side, children }: { side: 'right' | 'top'; children: ReactNode }) {
  const theme = useTheme()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent side={side} align={side === 'right' ? 'end' : 'start'} className="min-w-40">
        <DropdownMenuLabel>Appearance</DropdownMenuLabel>
        <DropdownMenuRadioGroup aria-label="Appearance" value={theme} onValueChange={(value) => setTheme(value as Theme)}>
          <DropdownMenuRadioItem value="light">Light</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">Dark</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
