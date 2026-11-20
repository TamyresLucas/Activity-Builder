import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle, QuestionHeader } from '@discuss-ds/ui'
import { QuestionBody } from './questions/QuestionBody'
import { Stimulus } from './questions/Stimulus'
import { useMemo } from 'react'
import type { Activity } from '../types'
import { shuffledFor } from '../shuffleChoices'

interface Props {
  activity: Activity
  open: boolean
  onOpenChange: (open: boolean) => void
}

const noop = () => undefined


/** What a respondent sees: the welcome message, each question, then the goodbye message. Answers are not saved. */
export function PreviewDialog({ activity, open, onOpenChange }: Props) {
  // Shuffled again each time the preview opens, as for a new respondent.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const questions = useMemo(() => activity.questions.map((q) => shuffledFor(q)), [activity.questions, open])
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-200">
        <DialogHeader>
          <DialogTitle>{activity.name || 'Untitled study'}</DialogTitle>
          <DialogDescription>Preview as a respondent. Nothing you enter here is saved.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-8">
          {(activity.welcomeTitle || activity.welcome) && (
            <section className="flex flex-col gap-2" aria-label="Welcome">
              {activity.welcomeTitle && <h3 className="text-heading-h4 text-surface-foreground">{activity.welcomeTitle}</h3>}
              {activity.welcome && <p className="whitespace-pre-line text-body-base text-surface-foreground">{activity.welcome}</p>}
            </section>
          )}
          {activity.questions.map((question, index) => (
            <section key={question.id} className="flex flex-col gap-4" aria-label={`Question ${index + 1}`}>
              <QuestionHeader number={index + 1} title={question.text || 'Untitled question'} />
              {question.stimulus && (
                <>
                  {question.stimulus.caption && <p className="text-body-base text-surface-foreground">{question.stimulus.caption}</p>}
                  <Stimulus stimulus={question.stimulus} />
                </>
              )}
              <QuestionBody question={questions[index] ?? question} method={activity.method} onChange={noop} preview />
            </section>
          ))}
          {(activity.goodbyeTitle || activity.goodbye) && (
            <section className="flex flex-col gap-2" aria-label="Goodbye">
              {activity.goodbyeTitle && <h3 className="text-heading-h4 text-surface-foreground">{activity.goodbyeTitle}</h3>}
              {activity.goodbye && <p className="whitespace-pre-line text-body-base text-surface-foreground">{activity.goodbye}</p>}
            </section>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
