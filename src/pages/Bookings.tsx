import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CalendarDays, Clock, CheckCircle2, XCircle, Loader2, Star } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import SessionNotes from '@/components/SessionNotes';
import ReviewDialog from '@/components/ReviewDialog';

interface Booking {
  id: string;
  parent_id: string;
  tutor_id: string;
  subject: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  status: string;
  notes: string | null;
  created_at: string;
  other_name: string;
}

const statusColors: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  confirmed: 'bg-green-100 text-green-800 border-green-200',
  cancelled: 'bg-red-100 text-red-800 border-red-200',
  completed: 'bg-muted text-muted-foreground border-border',
};

export default function Bookings() {
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [reviews, setReviews] = useState<Record<string, { id: string; rating: number; comment: string | null }>>({});
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<string | null>(null);

  const isTutor = profile?.user_type === 'tutor';

  const fetchBookings = async () => {
    if (!user) return;
    setLoading(true);

    const col = isTutor ? 'tutor_id' : 'parent_id';
    const otherCol = isTutor ? 'parent_id' : 'tutor_id';

    const { data } = await supabase
      .from('bookings')
      .select('*')
      .eq(col, user.id)
      .order('booking_date', { ascending: true });

    if (data && data.length > 0) {
      const otherIds = [...new Set(data.map(b => (b as any)[otherCol]))];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, full_name')
        .in('user_id', otherIds);

      const nameMap = new Map((profiles ?? []).map(p => [p.user_id, p.full_name]));

      setBookings(
        data.map(b => ({
          ...b,
          other_name: nameMap.get((b as any)[otherCol]) ?? 'Unknown',
        }))
      );

      // Fetch existing reviews by this parent for tutors in completed bookings
      if (!isTutor) {
        const completedTutorIds = [...new Set(data.filter(b => b.status === 'completed').map(b => b.tutor_id))];
        if (completedTutorIds.length > 0) {
          const { data: existingReviews } = await supabase
            .from('reviews')
            .select('id, rating, comment, tutor_id')
            .eq('reviewer_id', user.id)
            .in('tutor_id', completedTutorIds);

          const reviewMap: Record<string, { id: string; rating: number; comment: string | null }> = {};
          (existingReviews ?? []).forEach(r => {
            reviewMap[r.tutor_id] = { id: r.id, rating: r.rating, comment: r.comment };
          });
          setReviews(reviewMap);
        }
      }
    } else {
      setBookings([]);
    }

    setLoading(false);
  };

  useEffect(() => {
    fetchBookings();
  }, [user, isTutor]);

  const updateStatus = async (id: string, status: string) => {
    setUpdating(id);
    const { error } = await supabase.from('bookings').update({ status }).eq('id', id);
    if (error) {
      toast({ title: 'Update failed', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: `Booking ${status}` });
      fetchBookings();
    }
    setUpdating(null);
  };

  const upcoming = bookings.filter(b => b.status === 'pending' || b.status === 'confirmed');
  const past = bookings.filter(b => b.status === 'completed' || b.status === 'cancelled');

  const BookingCard = ({ b }: { b: Booking }) => (
    <div className="bg-card border rounded-xl p-5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{b.subject}</p>
          <p className="text-sm text-muted-foreground">
            with {b.other_name}
          </p>
        </div>
        <Badge variant="outline" className={statusColors[b.status] ?? ''}>
          {b.status}
        </Badge>
      </div>

      <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <CalendarDays className="h-4 w-4" />
          {new Date(b.booking_date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
        </span>
        <span className="flex items-center gap-1.5">
          <Clock className="h-4 w-4" />
          {b.start_time.slice(0, 5)} – {b.end_time.slice(0, 5)}
        </span>
      </div>

      {b.notes && <p className="text-sm text-muted-foreground italic">"{b.notes}"</p>}

      {/* Session Notes */}
      {(b.status === 'confirmed' || b.status === 'completed') && (
        <SessionNotes bookingId={b.id} bookingStatus={b.status} />
      )}

      {/* Actions */}
      {b.status === 'pending' && (
        <div className="flex gap-2 pt-1">
          {isTutor ? (
            <>
              <Button
                size="sm"
                className="gap-1.5"
                disabled={updating === b.id}
                onClick={() => updateStatus(b.id, 'confirmed')}
              >
                {updating === b.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                Confirm
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5"
                disabled={updating === b.id}
                onClick={() => updateStatus(b.id, 'cancelled')}
              >
                <XCircle className="h-3.5 w-3.5" /> Decline
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              disabled={updating === b.id}
              onClick={() => updateStatus(b.id, 'cancelled')}
            >
              <XCircle className="h-3.5 w-3.5" /> Cancel
            </Button>
          )}
        </div>
      )}
      {b.status === 'confirmed' && (
        <div className="flex gap-2 pt-1">
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            disabled={updating === b.id}
            onClick={() => updateStatus(b.id, 'cancelled')}
          >
            <XCircle className="h-3.5 w-3.5" /> Cancel
          </Button>
          {isTutor && (
            <Button
              size="sm"
              className="gap-1.5"
              disabled={updating === b.id}
              onClick={() => updateStatus(b.id, 'completed')}
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Mark Complete
            </Button>
          )}
        </div>
      )}
      {/* Review button for parents on completed sessions */}
      {b.status === 'completed' && !isTutor && (
        <div className="flex items-center gap-3 pt-1">
          <ReviewDialog
            tutorId={b.tutor_id}
            tutorName={b.other_name}
            bookingId={b.id}
            existingReview={reviews[b.tutor_id] ?? null}
            onReviewSubmitted={fetchBookings}
          >
            <Button size="sm" variant={reviews[b.tutor_id] ? 'outline' : 'default'} className="gap-1.5">
              <Star className="h-3.5 w-3.5" />
              {reviews[b.tutor_id] ? 'Edit Review' : 'Leave a Review'}
            </Button>
          </ReviewDialog>
          {reviews[b.tutor_id] && (
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map(n => (
                <Star
                  key={n}
                  className={`h-3.5 w-3.5 ${n <= reviews[b.tutor_id].rating ? 'fill-accent text-accent' : 'text-muted-foreground/30'}`}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="py-10">
        <div className="container max-w-3xl space-y-6">
          <div>
            <h1 className="text-2xl font-serif font-bold">My Sessions</h1>
            <p className="text-muted-foreground text-sm">
              {isTutor ? 'Manage your tutoring sessions' : 'View and manage your booked sessions'}
            </p>
          </div>

          <Tabs defaultValue="upcoming">
            <TabsList>
              <TabsTrigger value="upcoming">Upcoming ({upcoming.length})</TabsTrigger>
              <TabsTrigger value="past">Past ({past.length})</TabsTrigger>
            </TabsList>
            <TabsContent value="upcoming" className="space-y-4 pt-4">
              {loading ? (
                <p className="text-sm text-muted-foreground">Loading…</p>
              ) : upcoming.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">No upcoming sessions.</p>
              ) : (
                upcoming.map(b => <BookingCard key={b.id} b={b} />)
              )}
            </TabsContent>
            <TabsContent value="past" className="space-y-4 pt-4">
              {loading ? (
                <p className="text-sm text-muted-foreground">Loading…</p>
              ) : past.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">No past sessions.</p>
              ) : (
                past.map(b => <BookingCard key={b.id} b={b} />)
              )}
            </TabsContent>
          </Tabs>
        </div>
      </main>
      <Footer />
    </div>
  );
}
