import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { Button, CheckboxField, Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@discuss-ds/ui'

/** What the confirmation says: the title names the action ("Delete the consent form?"), the body says exactly what is deleted, and the button repeats the verb. */
export interface DeleteRequest {
  title: string
  /** What is deleted and what that means, in one or two sentences: the body of the dialog. "This can't be undone." follows it. */
  body: ReactNode
  confirmLabel?: string
  onConfirm: () => void
}

type Confirm = (request: DeleteRequest) => void

/** With no provider (a test rendering one component) the delete happens at once, as before. */
const ConfirmDeleteContext = createContext<Confirm>((request) => request.onConfirm())

/**
 * Asks before deleting what cannot be put back: the consent form, a background document, a question's image or video (questions and descriptions are deleted at once, with Undo; Tamy,
 * 2026-11-16). One dialog for the whole app, from the design system's Dialog at its own width (it has no alert dialog yet). The header is the title alone, with no support text; the body
 * says what is deleted and that it can't be undone, and the researcher ticks that they understand before Delete is enabled (Tamy, 2026-11-16). Cancel is focused first so Enter never
 * deletes by accident.
 */
export function ConfirmDeleteProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<DeleteRequest | null>(null)
  const [understood, setUnderstood] = useState(false)
  const confirm = useCallback<Confirm>((r) => {
    setUnderstood(false)
    setRequest(r)
  }, [])
  const close = () => setRequest(null)
  return (
    <ConfirmDeleteContext.Provider value={confirm}>
      {children}
      <Dialog open={!!request} onOpenChange={(open) => !open && close()}>
        <DialogContent closeLabel="Cancel">
          <DialogHeader>
            <DialogTitle>{request?.title}</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <p className="text-body-base text-surface-foreground">
              {request?.body} This can’t be undone.
            </p>
            <CheckboxField label="I understand this can’t be undone" checked={understood} onCheckedChange={(v) => setUnderstood(v === true)} />
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={close} autoFocus>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!understood}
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
