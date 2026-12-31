import { useState, type ReactNode } from 'react'
import { Button, Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle, Textarea } from '@discuss-ds/ui'
import { Check, PaperPlaneTilt, Plus, ThumbsDown, ThumbsUp } from '@phosphor-icons/react'
import { FEEDBACK_REASONS, sendVote, type FeedbackSurface } from '../ai/votes'

type Rated = { rating: 'up' | 'down'; sent?: boolean }

/**
 * Thumbs up and down on the assistant's replies, for one chat (decided with Zolin, 2026-11-05). A reply written by a model call carries its Braintrust log id: a thumbs up is posted at once
 * (user_rating 1); a thumbs down opens a pop-up with reasons to pick and a box for the researcher's words, posted with Send (user_rating 0); it opened under the reply until 2026-11-20, when
 * Zolin and Melanie had to scroll to reach it. A reply with no log id (written by rules) keeps the thumbs as a local mark only.
 */
export function useReplyVotes(surface: FeedbackSurface) {
  const [rated, setRated] = useState<Record<string, Rated>>({})
  const [open, setOpen] = useState<string | null>(null)
  const [reasons, setReasons] = useState<string[]>([])
  const [comment, setComment] = useState('')

  const up = (id: string, logId?: string) => {
    if (rated[id]?.rating === 'up') return
    setRated((r) => ({ ...r, [id]: { rating: 'up', sent: !!logId } }))
    setOpen(null)
    if (logId) void sendVote({ logId, rating: 1, surface })
  }
  const down = (id: string) => {
    if (rated[id]?.sent) return
    setRated((r) => ({ ...r, [id]: { rating: 'down' } }))
    setReasons([])
    setComment('')
    setOpen(id)
  }
  const submit = (id: string, logId?: string) => {
    setRated((r) => ({ ...r, [id]: { rating: 'down', sent: true } }))
    setOpen(null)
    if (logId) void sendVote({ logId, rating: 0, surface, reasons, comment: comment.trim().slice(0, 1000) })
  }

  const cancel = (id: string) => {
    setRated(({ [id]: _dropped, ...rest }) => rest)
    setOpen(null)
  }

  /** The two thumbs, for the reply's actions row. */
  const buttons = (id: string, logId?: string): ReactNode => {
    const r = rated[id]
    return (
      <>
        <Button variant="ghost" size="icon-sm" aria-label="Good reply" aria-pressed={r?.rating === 'up'} disabled={r?.sent && r.rating === 'down'} onClick={() => up(id, logId)}>
          <ThumbsUp size={14} weight={r?.rating === 'up' ? 'fill' : 'regular'} />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Bad reply" aria-pressed={r?.rating === 'down'} aria-expanded={open === id} disabled={r?.sent && r.rating === 'up'} onClick={() => down(id)}>
          <ThumbsDown size={14} weight={r?.rating === 'down' ? 'fill' : 'regular'} />
        </Button>
      </>
    )
  }

  /** For the reply: the pop-up asking what went wrong (after a thumbs down), or a thank-you under it once a vote was sent. */
  const panel = (id: string, logId?: string): ReactNode => {
    if (open === id)
      return (
        <Dialog open onOpenChange={(now) => !now && cancel(id)}>
          <DialogContent closeLabel="Cancel">
            <DialogHeader>
              <DialogTitle>What went wrong?</DialogTitle>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2" role="group" aria-label="What went wrong">
                {FEEDBACK_REASONS.map((reason) => {
                  const on = reasons.includes(reason)
                  return (
                    <Button key={reason} size="sm" variant={on ? 'secondary' : 'outline'} aria-pressed={on} onClick={() => setReasons((rs) => (on ? rs.filter((x) => x !== reason) : [...rs, reason]))}>
                      {on ? <Check size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
                      {reason}
                    </Button>
                  )
                })}
              </div>
              <Textarea aria-label="Tell us more (optional)" placeholder="Tell us more (optional)" value={comment} maxLength={1000} rows={3} onChange={(e) => setComment(e.target.value)} />
            </DialogBody>
            <DialogFooter>
              <Button variant="ghost" onClick={() => cancel(id)}>
                Cancel
              </Button>
              <Button onClick={() => submit(id, logId)}><PaperPlaneTilt size={16} aria-hidden /> Send</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )
    return rated[id]?.sent && logId ? <p className="text-body-small text-muted-foreground">Thanks for the feedback.</p> : null
  }

  return { buttons, panel }
}
