import { Button, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@discuss-ds/ui'
import { Plus } from '@phosphor-icons/react'

/** Launch tab (placeholder): an empty table of distributions, where email invitations and screeners will be created. Nothing on it works yet. */
export function LaunchPanel() {
  return (
    <main className="min-h-0 flex-1 overflow-y-auto" aria-label="Launch">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-6 py-8">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-heading-lg text-foreground">Distributions</h1>
            <p className="text-body-base text-secondary-muted-foreground">How people reach this study: email invitations and screeners.</p>
          </div>
          <Button disabled aria-label="Create distribution">
            <Plus size={16} /> Create
          </Button>
        </div>
        <Table aria-label="Distributions">
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead align="right">Sent</TableHead>
              <TableHead align="right">Completes</TableHead>
              <TableHead>Updated</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell colSpan={6} muted className="py-10 text-center">
                No distributions yet. Email invitations and screeners will be created here.
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </main>
  )
}
