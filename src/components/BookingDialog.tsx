import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { CalendarIcon, Clock, CreditCard } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';

interface BookingDialogProps {
  tutorUserId: string;
  tutorName: string;
  subjects: string[] | null;
  hourlyRate: number | null;
  children: React.ReactNode;
}

const timeSlots = Array.from({ length: 24 }, (_, h) => {
  const start = `${String(h).padStart(2, '0')}:00`;
  const end = `${String(h + 1).padStart(2, '0')}:00`;
  return { value: start, label: `${start} – ${end}` };
}).filter((_, i) => i >= 8 && i <= 20); // 08:00 to 20:00

export default function BookingDialog({ tutorUserId, tutorName, subjects, hourlyRate, children }: BookingDialogProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [open, setOpen] = useState(false);
  const [date, setDate] = useState<Date>();
  const [startTime, setStartTime] = useState('');
  const [subject, setSubject] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const endTime = startTime ? `${String(Number(startTime.split(':')[0]) + 1).padStart(2, '0')}:00` : '';

  const handleBook = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (!date || !startTime || !subject) return;

    setSubmitting(true);

    const bookingDate = format(date, 'yyyy-MM-dd');

    // 1. Create the booking in the database
    const { data: booking, error } = await supabase.from('bookings').insert({
      parent_id: user.id,
      tutor_id: tutorUserId,
      subject,
      booking_date: bookingDate,
      start_time: startTime,
      end_time: endTime,
      notes: notes.trim() || null,
    }).select('id').single();

    if (error || !booking) {
      setSubmitting(false);
      toast({ title: 'Booking failed', description: error?.message ?? 'Unknown error', variant: 'destructive' });
      return;
    }

    // 2. If tutor has an hourly rate, redirect to Stripe Checkout
    if (hourlyRate != null && hourlyRate > 0) {
      const { data: checkoutData, error: checkoutError } = await supabase.functions.invoke(
        'create-booking-checkout',
        {
          body: {
            bookingId: booking.id,
            tutorName,
            subject,
            bookingDate,
            startTime,
            endTime,
            hourlyRate,
          },
        }
      );

      setSubmitting(false);

      if (checkoutError || !checkoutData?.url) {
        toast({
          title: 'Payment setup failed',
          description: 'Your session was booked but payment could not be processed. You can pay later.',
          variant: 'destructive',
        });
        setOpen(false);
        return;
      }

      // Redirect to Stripe Checkout
      window.location.href = checkoutData.url;
      return;
    }

    // 3. No payment needed (free / no rate set)
    setSubmitting(false);
    toast({ title: 'Session requested!', description: `Your session with ${tutorName} is pending confirmation.` });
    setOpen(false);
    setDate(undefined);
    setStartTime('');
    setSubject('');
    setNotes('');
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif">Book a Session with {tutorName}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* Subject */}
          <div className="space-y-2">
            <Label>Subject</Label>
            <Select value={subject} onValueChange={setSubject}>
              <SelectTrigger><SelectValue placeholder="Select a subject" /></SelectTrigger>
              <SelectContent>
                {(subjects ?? ['General']).map(s => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Date */}
          <div className="space-y-2">
            <Label>Date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn('w-full justify-start text-left font-normal', !date && 'text-muted-foreground')}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {date ? format(date, 'PPP') : 'Pick a date'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={date}
                  onSelect={setDate}
                  disabled={(d) => d < new Date(new Date().setHours(0, 0, 0, 0))}
                  initialFocus
                  className={cn('p-3 pointer-events-auto')}
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Time slot */}
          <div className="space-y-2">
            <Label>Time Slot</Label>
            <Select value={startTime} onValueChange={setStartTime}>
              <SelectTrigger>
                <SelectValue placeholder="Select a time">
                  {startTime && (
                    <span className="flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5" /> {startTime} – {endTime}
                    </span>
                  )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {timeSlots.map(t => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label>Notes <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <Textarea
              placeholder="What would you like to focus on?"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={3}
              maxLength={500}
            />
          </div>

          {/* Rate info */}
          {hourlyRate != null && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 rounded-lg p-3">
              <CreditCard className="h-4 w-4 shrink-0" />
              <span>
                Session rate: <span className="font-semibold text-foreground">£{hourlyRate}/hr</span>
                {' · '}You'll be redirected to secure checkout
              </span>
            </div>
          )}

          <Button
            className="w-full"
            onClick={handleBook}
            disabled={!date || !startTime || !subject || submitting}
          >
            {submitting ? 'Processing…' : hourlyRate ? `Book & Pay £${hourlyRate}` : 'Request Session'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
