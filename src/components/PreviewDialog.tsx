import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle, QuestionHeader } from '@discuss-ds/ui'
import { QuestionBody } from './questions/QuestionBody'
import type { Activity } from '../types'

interface Props {
  activity: Activity
  open: boolean
  onOpenChange: (open: boolean) => void
}

const noop = () => undefined

/** What a respondent sees: the welcome message, each question, then the goodbye message. Answers are not saved. */
export function PreviewDialog({ activity, open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-200">
        <DialogHeader>
          <DialogTitle>{activity.name || 'Untitled activity'}</DialogTitle>
          <DialogDescription>Preview as a respondent. Nothing you enter here is saved.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-8">
          {activity.welcome && <p className="whitespace-pre-line text-body-base text-surface-foreground">{activity.welcome}</p>}
          {activity.questions.map((question, index) => (
            <section key={question.id} className="flex flex-col gap-4" aria-label={`Question ${index + 1}`}>
              <QuestionHeader number={index + 1} title={question.text || 'Untitled question'} />
              <QuestionBody question={question} active={false} onChange={noop} preview />
            </section>
          ))}
          {activity.goodbye && <p className="whitespace-pre-line text-body-base text-surface-foreground">{activity.goodbye}</p>}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
