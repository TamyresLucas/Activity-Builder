import { Button, ToastInline } from '@discuss-ds/ui'
import { Translate } from '@phosphor-icons/react'
import type { TranslateScope } from '../ai/translate'
import { scopeId, useTranslationSync } from '../translationSync'

/** The strip on a card whose text changed in the written language after it was translated: one click translates just that card. */
export function TranslateNotice({ scope }: { scope: TranslateScope }) {
  const sync = useTranslationSync()
  const translating = sync.busy === scopeId(scope)
  return (
    <ToastInline
      variant="warning"
      actions={
        <Button size="sm" variant="outline" disabled={sync.busy !== null} aria-busy={translating} onClick={() => sync.translate(scope)}>
          <Translate size={16} aria-hidden />
          {translating ? 'Translating…' : 'Translate'}
        </Button>
      }
    >
      <span className="text-ui-label text-surface-foreground">Out of sync with the {sync.defaultName} version. </span>
      {sync.error}
    </ToastInline>
  )
}
