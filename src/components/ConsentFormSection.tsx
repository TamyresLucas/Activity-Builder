import { useConfirmDelete } from './ConfirmDelete'
import { useRef } from 'react'
import { Badge, Button, QuestionCard, StimulusCard } from '@discuss-ds/ui'
import { FileText, Plus } from '@phosphor-icons/react'
import { readConsentForm } from '../lib'
import { useHover } from '../hover'
import type { ConsentForm } from '../types'

interface Props {
  consentForm: ConsentForm | undefined
  selected: boolean
  onSelect: () => void
  onChange: (consentForm: ConsentForm | undefined) => void
}

/**
 * The consent form, above the welcome message. Without one it is just an "Add consent form" button; once a file is chosen it
 * becomes a card with the form's name and image, whose delete button turns it back into the button. It is not part of the
 * question order, so it can't be moved.
 */
export function ConsentFormSection({ consentForm, selected, onSelect, onChange }: Props) {
  const confirmDelete = useConfirmDelete()
  const { hoverProps } = useHover('consent')
  const input = useRef<HTMLInputElement>(null)

  if (!consentForm) {
    return (
      <div onClick={(e) => e.stopPropagation()}>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,application/pdf"
          className="sr-only"
          tabIndex={-1}
          aria-label="Consent form file"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void readConsentForm(file).then(onChange)
          }}
        />
        <Button variant="outline" onClick={() => input.current?.click()}>
          <Plus size={16} aria-hidden /> Add consent form
        </Button>
      </div>
    )
  }

  return (
    <section
      id="consent"
      {...hoverProps}
      onClick={(e) => {
        e.stopPropagation()
        onSelect()
      }}
      className="pr-10"
    >
      <QuestionCard className={`flex w-full flex-col gap-4 rounded-xl border p-6 ${selected ? 'border-accent' : 'border-border'}`}>
        <div>
          <Badge type="secondary" className={selected ? 'bg-accent-soft bg-none text-accent-soft-foreground' : undefined}>
            Consent Form
          </Badge>
        </div>
        {/* The stimulus card without its caption or counter: just the file's name and image. The hidden caption line is empty. */}
        <StimulusCard
          className="[&_p:empty]:hidden"
          label={consentForm.name}
          thumbnail={consentForm.url}
          thumbnailAlt=""
          icon={<FileText size={24} aria-hidden />}
          onRemove={() => confirmDelete({ title: 'Delete the consent form?', body: <>The consent form <strong>{consentForm.name}</strong> will be deleted from this study, and respondents will no longer be asked to agree to it.</>, onConfirm: () => onChange(undefined) })}
          removeLabel="Remove consent form"
        />
      </QuestionCard>
    </section>
  )
}
