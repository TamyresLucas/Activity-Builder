import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { Button, CheckboxField, Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@discuss-ds/ui'
import { Trash } from '@phosphor-icons/react'

/** What the confirmation says: the title names the action ("Delete the consent form?"), the body says exactly what is deleted, and the button repeats the verb. */
export interface DeleteRequest {
  title: string
  /** What is deleted and what that means, in one or two sentences: the body of the dialog. "This can't be undone." follows it. */
  body: ReactNode
  confirmLabel?: string
  /** The delete can be undone from the toast after it (a question, Tamy 2026-12-02): the dialog doesn't say it can't. */
  undoable?: boolean
  /** False leaves out the "I understand this can't be undone" checkbox, for a delete the researcher makes often (a question). */
  acknowledge?: boolean
  onConfirm: () => void
}

type Confirm = (request: DeleteRequest) => void

/** With no provider (a test rendering one component) the delete happens at once, as before. */
const ConfirmDeleteContext = createContext<Confirm>((request) => request.onConfirm())

/**
 * Asks before deleting what cannot be put back: the consent form, a background document, a question's image or video, and a question or description that has text (Zolin, 2026-11-17:
 * undo needs saved versions of the study, which the first release won't have, so a delete is confirmed instead; a question's dialog has no checkbox). One dialog for the whole app, from the design system's Dialog at its own width (it has no alert dialog yet). The header is the title alone, with no support text; the body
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
              {request?.body}{request?.undoable ? '' : ' This can’t be undone.'}
            </p>
            {request?.acknowledge !== false && <CheckboxField label="I understand this can’t be undone" checked={understood} onCheckedChange={(v) => setUnderstood(v === true)} />}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={close} autoFocus>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={request?.acknowledge !== false && !understood}
              onClick={() => {
                request?.onConfirm()
                close()
              }}
            >
              <Trash size={16} aria-hidden />
              {request?.confirmLabel ?? 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ConfirmDeleteContext.Provider>
  )
}

export const useConfirmDelete = (): Confirm => useContext(ConfirmDeleteContext)
