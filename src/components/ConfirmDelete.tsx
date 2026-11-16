import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@discuss-ds/ui'

/** What the confirmation says: the title names the thing ("Delete question 3?"), the description what happens, and the button repeats the verb. */
export interface DeleteRequest {
  title: string
  description?: string
  confirmLabel?: string
  onConfirm: () => void
}

type Confirm = (request: DeleteRequest) => void

/** With no provider (a test rendering one component) the delete happens at once, as before. */
const ConfirmDeleteContext = createContext<Confirm>((request) => request.onConfirm())

/**
 * Every delete the researcher starts asks first (Zolin and Tamy, 2026-11-16: deleting a question only showed a message after the fact). One dialog for the whole app, from the design
 * system's Dialog; Cancel is focused first so Enter never deletes by accident.
 */
export function ConfirmDeleteProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<DeleteRequest | null>(null)
  const confirm = useCallback<Confirm>((r) => setRequest(r), [])
  const close = () => setRequest(null)
  return (
    <ConfirmDeleteContext.Provider value={confirm}>
      {children}
      <Dialog open={!!request} onOpenChange={(open) => !open && close()}>
        {/* The design system's own width and layout (Tamy, 2026-11-16: a narrower override did not match); it has no alert dialog yet, so this is its Dialog with header and footer. */}
        <DialogContent closeLabel="Cancel">
          <DialogHeader>
            <DialogTitle>{request?.title}</DialogTitle>
            {request?.description && <DialogDescription>{request.description}</DialogDescription>}
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={close} autoFocus>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                request?.onConfirm()
                close()
              }}
            >
              {request?.confirmLabel ?? 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ConfirmDeleteContext.Provider>
  )
}

export const useConfirmDelete = (): Confirm => useContext(ConfirmDeleteContext)
