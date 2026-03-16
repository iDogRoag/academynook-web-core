import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { Star, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ReviewDialogProps {
  tutorId: string;
  tutorName: string;
  bookingId: string;
  existingReview?: { id: string; rating: number; comment: string | null } | null;
  onReviewSubmitted?: () => void;
  children: React.ReactNode;
}

export default function ReviewDialog({
  tutorId, tutorName, bookingId, existingReview, onReviewSubmitted, children,
}: ReviewDialogProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(existingReview?.rating ?? 0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [comment, setComment] = useState(existingReview?.comment ?? '');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!user || rating === 0) return;

    const trimmedComment = comment.trim().slice(0, 1000);
    setSubmitting(true);

    if (existingReview) {
      const { error } = await supabase
        .from('reviews')
        .update({ rating, comment: trimmedComment || null })
        .eq('id', existingReview.id);

      if (error) {
        toast({ title: 'Update failed', description: error.message, variant: 'destructive' });
      } else {
        toast({ title: 'Review updated!' });
        setOpen(false);
        onReviewSubmitted?.();
      }
    } else {
      const { error } = await supabase
        .from('reviews')
        .insert({ tutor_id: tutorId, reviewer_id: user.id, rating, comment: trimmedComment || null });

      if (error) {
        if (error.code === '23505') {
          toast({ title: 'Already reviewed', description: 'You have already reviewed this tutor.', variant: 'destructive' });
        } else {
          toast({ title: 'Failed to submit', description: error.message, variant: 'destructive' });
        }
      } else {
        toast({ title: 'Review submitted!', description: `Thank you for rating ${tutorName}.` });
        setOpen(false);
        onReviewSubmitted?.();
      }
    }

    setSubmitting(false);
  };

  const displayRating = hoveredRating || rating;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif">
            {existingReview ? 'Edit Your Review' : 'Rate Your Session'}
          </DialogTitle>
          <DialogDescription>
            How was your experience with {tutorName}?
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          {/* Star Rating */}
          <div className="space-y-2">
            <p className="text-sm font-medium">Rating</p>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map(n => (
                <button
                  key={n}
                  type="button"
                  className="p-1 rounded-md hover:bg-muted transition-colors"
                  onMouseEnter={() => setHoveredRating(n)}
                  onMouseLeave={() => setHoveredRating(0)}
                  onClick={() => setRating(n)}
                >
                  <Star
                    className={cn(
                      'h-7 w-7 transition-colors',
                      n <= displayRating ? 'fill-accent text-accent' : 'text-muted-foreground/30'
                    )}
                  />
                </button>
              ))}
            </div>
            {displayRating > 0 && (
              <p className="text-xs text-muted-foreground">
                {['', 'Poor', 'Fair', 'Good', 'Very Good', 'Excellent'][displayRating]}
              </p>
            )}
          </div>

          {/* Comment */}
          <div className="space-y-2">
            <p className="text-sm font-medium">Comment <span className="text-muted-foreground font-normal">(optional)</span></p>
            <Textarea
              placeholder="Share your experience…"
              value={comment}
              onChange={e => setComment(e.target.value)}
              maxLength={1000}
              rows={4}
            />
            <p className="text-xs text-muted-foreground text-right">{comment.length}/1000</p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={rating === 0 || submitting}>
            {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            {existingReview ? 'Update Review' : 'Submit Review'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
