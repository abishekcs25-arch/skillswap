'use client'

import { useState } from 'react'
import { Star } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { ReviewRow } from '@/lib/data/directory'
import { actions } from '@/lib/data/store'
import { cn } from '@/lib/utils'

const LABELS = ['', 'Poor', 'Fair', 'Good', 'Great', 'Excellent']
const MAX_COMMENT = 1000

interface ReviewDialogProps {
  exchangeId: string
  partnerName: string
  existing?: ReviewRow
  onClose: () => void
}

/** Star rating plus an optional written review for a completed exchange. */
export function ReviewDialog({ exchangeId, partnerName, existing, onClose }: ReviewDialogProps) {
  const [rating, setRating] = useState(existing?.rating ?? 0)
  const [hover, setHover] = useState(0)
  const [comment, setComment] = useState(existing?.comment ?? '')
  const [error, setError] = useState<string | null>(null)
  const shown = hover || rating

  const submit = () => {
    if (rating === 0) {
      setError('Choose a star rating first.')
      return
    }
    const result = actions.submitReview({ exchangeId, rating, comment })
    if (!result.ok) {
      setError(result.error)
      return
    }
    toast.success(existing ? 'Review updated' : 'Review posted', { description: `Thanks for rating ${partnerName}.` })
    onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{existing ? 'Edit your review' : `Rate ${partnerName}`}</DialogTitle>
          <DialogDescription>Your rating appears on their profile and helps other students choose a partner.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium" id="rating-label">How was the exchange?</span>
            <div className="flex items-center gap-3">
              <div role="radiogroup" aria-labelledby="rating-label" className="flex gap-1" onMouseLeave={() => setHover(0)}>
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={rating === value}
                    aria-label={`${value} star${value === 1 ? '' : 's'}, ${LABELS[value]}`}
                    onMouseEnter={() => setHover(value)}
                    onClick={() => { setRating(value); setError(null) }}
                    className="rounded-md p-1 outline-none transition-transform hover:scale-110 focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <Star className={cn('size-7 transition-colors', value <= shown ? 'fill-warning text-warning' : 'text-muted-foreground/40')} aria-hidden="true" />
                  </button>
                ))}
              </div>
              <span className="text-sm text-muted-foreground" aria-live="polite">{LABELS[shown]}</span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="review-comment">What stood out? (optional)</Label>
            <Textarea
              id="review-comment"
              value={comment}
              maxLength={MAX_COMMENT}
              onChange={(event) => { setComment(event.target.value); setError(null) }}
              placeholder="Clear explanations, came prepared, patient with questions…"
              rows={4}
            />
            <span className="self-end text-xs text-muted-foreground">{comment.length}/{MAX_COMMENT}</span>
          </div>

          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit}>{existing ? 'Save review' : 'Post review'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
