import { Button, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@discuss-ds/ui'
import { PaperPlaneTilt } from '@phosphor-icons/react'
import type { ActivityListItem } from '../state/useActivity'

/**
 * Asks before publishing a study (Tamy, 2026-12-14), from the top bar's Publish or the Overview's Publish study: a first publish lets respondents take it, a later one sends them the
 * edits made since. Cancel leaves it as it was.
 */
export function PublishDialog({ study, onPublish, onCancel }: { study: Pick<ActivityListItem, 'name' | 'draftVersion'> | null; onPublish: () => void; onCancel: () => void }) {
  const name = study?.name || 'this study'
  return (
    <Dialog open={!!study} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent closeLabel="Cancel">
        <DialogHeader>
          <DialogTitle>Publish study?</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription>
            {study?.draftVersion
              ? `Version ${study.draftVersion} of “${name}” will be published. Respondents get your changes from now on.`
              : `“${name}” will be published, and respondents with its link can take it.`}
          </DialogDescription>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onPublish}><PaperPlaneTilt size={16} aria-hidden /> Publish</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
