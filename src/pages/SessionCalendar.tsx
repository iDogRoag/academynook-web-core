import { useEffect, useState, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Calendar } from '@/components/ui/calendar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { CalendarDays, Clock, Plus, Trash2, CheckCircle2, CreditCard } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface BookingWithName {
  id: string;
  subject: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  status: string;
  notes: string | null;
  other_name: string;
  parent_id: string;
  tutor_id: string;
}

interface AvailabilitySlot {
  id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  is_recurring: boolean;
  specific_date: string | null;
}

interface TutorInfo {
  user_id: string;
  full_name: string;
  subjects: string[] | null;
  hourly_rate: number | null;
}

const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const statusColors: Record<string, string> = {
  pending: 'bg-yellow-500',
  confirmed: 'bg-primary',
  completed: 'bg-muted-foreground',
  cancelled: 'bg-destructive',
};

export default function SessionCalendar() {
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const viewTutorId = searchParams.get('tutor'); // Parent viewing a specific tutor's availability

  const isTutor = profile?.user_type === 'tutor';
  const isViewingTutor = !!viewTutorId && !isTutor;

  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [bookings, setBookings] = useState<BookingWithName[]>([]);
  const [availability, setAvailability] = useState<AvailabilitySlot[]>([]);
  const [tutorInfo, setTutorInfo] = useState<TutorInfo | null>(null);
  const [loading, setLoading] = useState(true);

  // Availability dialog (tutor only)
  const [showAvailDialog, setShowAvailDialog] = useState(false);
  const [newDayOfWeek, setNewDayOfWeek] = useState('1');
  const [newStartTime, setNewStartTime] = useState('09:00');
  const [newEndTime, setNewEndTime] = useState('17:00');

  // Booking dialog (parent booking from slot)
  const [showBookingDialog, setShowBookingDialog] = useState(false);
  const [bookingSlot, setBookingSlot] = useState<{ start: string; end: string } | null>(null);
  const [bookingSubject, setBookingSubject] = useState('');
  const [bookingNotes, setBookingNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchData = async () => {
    if (!user) return;
    setLoading(true);

    if (isViewingTutor) {
      // Parent viewing a tutor's availability
      const [{ data: avail }, { data: tutorProfile }] = await Promise.all([
        supabase.from('tutor_availability').select('*').eq('tutor_id', viewTutorId),
        supabase.from('profiles').select('user_id, full_name, subjects, hourly_rate').eq('user_id', viewTutorId).single(),
      ]);
      setAvailability((avail as any) ?? []);
      setTutorInfo(tutorProfile as TutorInfo | null);

      // Also fetch parent's bookings with this tutor
      const { data: bookingData } = await supabase
        .from('bookings')
        .select('*')
        .eq('parent_id', user.id)
        .eq('tutor_id', viewTutorId)
        .order('booking_date', { ascending: true });

      if (bookingData && bookingData.length > 0) {
        setBookings(bookingData.map(b => ({ ...b, other_name: tutorProfile?.full_name ?? 'Unknown' })));
      } else {
        setBookings([]);
      }
    } else {
      // Own calendar view
      const col = isTutor ? 'tutor_id' : 'parent_id';
      const otherCol = isTutor ? 'parent_id' : 'tutor_id';

      const { data: bookingData } = await supabase
        .from('bookings')
        .select('*')
        .eq(col, user.id)
        .order('booking_date', { ascending: true });

      if (bookingData && bookingData.length > 0) {
        const otherIds = [...new Set(bookingData.map(b => (b as any)[otherCol]))];
        const { data: profiles } = await supabase
          .from('profiles')
          .select('user_id, full_name')
          .in('user_id', otherIds);
        const nameMap = new Map((profiles ?? []).map(p => [p.user_id, p.full_name]));
        setBookings(bookingData.map(b => ({ ...b, other_name: nameMap.get((b as any)[otherCol]) ?? 'Unknown' })));
      } else {
        setBookings([]);
      }

      if (isTutor) {
        const { data: avail } = await supabase
          .from('tutor_availability')
          .select('*')
          .eq('tutor_id', user.id);
        setAvailability((avail as any) ?? []);
      }
    }

    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [user, isTutor, viewTutorId]);

  // Dates that have bookings
  const bookedDates = useMemo(() => {
    const dates = new Map<string, string[]>();
    bookings.forEach(b => {
      const key = b.booking_date;
      if (!dates.has(key)) dates.set(key, []);
      dates.get(key)!.push(b.status);
    });
    return dates;
  }, [bookings]);

  // Bookings for selected date
  const selectedBookings = useMemo(() => {
    const dateStr = format(selectedDate, 'yyyy-MM-dd');
    return bookings.filter(b => b.booking_date === dateStr);
  }, [bookings, selectedDate]);

  // Availability for selected date's day of week
  const selectedAvailability = useMemo(() => {
    const dow = selectedDate.getDay();
    return availability.filter(a => a.day_of_week === dow);
  }, [availability, selectedDate]);

  // Generate bookable 1-hour slots from availability ranges
  const bookableSlots = useMemo(() => {
    if (!isViewingTutor) return [];
    const slots: { start: string; end: string }[] = [];
    const dateStr = format(selectedDate, 'yyyy-MM-dd');
    const existingBookings = bookings.filter(b => b.booking_date === dateStr && b.status !== 'cancelled');

    selectedAvailability.forEach(a => {
      const startHour = parseInt(a.start_time.split(':')[0]);
      const endHour = parseInt(a.end_time.split(':')[0]);
      for (let h = startHour; h < endHour; h++) {
        const slotStart = `${String(h).padStart(2, '0')}:00`;
        const slotEnd = `${String(h + 1).padStart(2, '0')}:00`;
        // Check if already booked
        const isBooked = existingBookings.some(
          b => b.start_time.slice(0, 5) === slotStart
        );
        if (!isBooked) {
          slots.push({ start: slotStart, end: slotEnd });
        }
      }
    });
    return slots;
  }, [selectedAvailability, selectedDate, bookings, isViewingTutor]);

  const addAvailability = async () => {
    if (!user) return;
    const { error } = await supabase.from('tutor_availability').insert({
      tutor_id: user.id,
      day_of_week: parseInt(newDayOfWeek),
      start_time: newStartTime,
      end_time: newEndTime,
    } as any);
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Availability added' });
      setShowAvailDialog(false);
      fetchData();
    }
  };

  const removeAvailability = async (id: string) => {
    await supabase.from('tutor_availability').delete().eq('id', id);
    fetchData();
  };

  const openBookingDialog = (slot: { start: string; end: string }) => {
    if (!user) {
      navigate('/login');
      return;
    }
    setBookingSlot(slot);
    setBookingSubject('');
    setBookingNotes('');
    setShowBookingDialog(true);
  };

  const handleBookSlot = async () => {
    if (!user || !bookingSlot || !bookingSubject || !viewTutorId) return;
    setSubmitting(true);

    const bookingDate = format(selectedDate, 'yyyy-MM-dd');

    const { data: booking, error } = await supabase.from('bookings').insert({
      parent_id: user.id,
      tutor_id: viewTutorId,
      subject: bookingSubject,
      booking_date: bookingDate,
      start_time: bookingSlot.start,
      end_time: bookingSlot.end,
      notes: bookingNotes.trim() || null,
    }).select('id').single();

    if (error || !booking) {
      setSubmitting(false);
      toast({ title: 'Booking failed', description: error?.message ?? 'Unknown error', variant: 'destructive' });
      return;
    }

    // If tutor has an hourly rate, redirect to Stripe Checkout
    if (tutorInfo?.hourly_rate != null && tutorInfo.hourly_rate > 0) {
      const { data: checkoutData, error: checkoutError } = await supabase.functions.invoke(
        'create-booking-checkout',
        {
          body: {
            bookingId: booking.id,
            tutorName: tutorInfo.full_name,
            subject: bookingSubject,
            bookingDate,
            startTime: bookingSlot.start,
            endTime: bookingSlot.end,
            hourlyRate: tutorInfo.hourly_rate,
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
        setShowBookingDialog(false);
        fetchData();
        return;
      }

      window.location.href = checkoutData.url;
      return;
    }

    setSubmitting(false);
    toast({ title: 'Session requested!', description: `Your session with ${tutorInfo?.full_name} is pending confirmation.` });
    setShowBookingDialog(false);
    fetchData();
  };

  const showAvailability = isTutor || isViewingTutor;
  const pageTitle = isViewingTutor
    ? `${tutorInfo?.full_name ?? 'Tutor'}'s Availability`
    : 'Session Calendar';
  const pageDescription = isViewingTutor
    ? 'Click an available time slot to book a session'
    : isTutor
      ? 'Manage your availability and view booked sessions'
      : 'View your upcoming and past sessions';

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="py-10">
        <div className="container max-w-5xl space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-serif font-bold">{pageTitle}</h1>
              <p className="text-muted-foreground text-sm">{pageDescription}</p>
            </div>
            {isTutor && !isViewingTutor && (
              <Button onClick={() => setShowAvailDialog(true)} className="gap-2">
                <Plus className="h-4 w-4" /> Set Availability
              </Button>
            )}
          </div>

          <div className="grid md:grid-cols-[auto_1fr] gap-6">
            {/* Calendar */}
            <Card>
              <CardContent className="p-3">
                <Calendar
                  mode="single"
                  selected={selectedDate}
                  onSelect={(d) => d && setSelectedDate(d)}
                  className="pointer-events-auto"
                  disabled={isViewingTutor ? (d) => d < new Date(new Date().setHours(0, 0, 0, 0)) : undefined}
                  modifiers={{
                    booked: (date) => bookedDates.has(format(date, 'yyyy-MM-dd')),
                    hasAvailability: (date) => {
                      if (!showAvailability) return false;
                      const dow = date.getDay();
                      return availability.some(a => a.day_of_week === dow);
                    },
                  }}
                  modifiersClassNames={{
                    booked: 'font-bold',
                    hasAvailability: '',
                  }}
                  components={{
                    DayContent: ({ date }) => {
                      const dateStr = format(date, 'yyyy-MM-dd');
                      const statuses = bookedDates.get(dateStr);
                      const dow = date.getDay();
                      const hasAvail = showAvailability && availability.some(a => a.day_of_week === dow);
                      return (
                        <div className="relative flex items-center justify-center">
                          {date.getDate()}
                          <div className="absolute -bottom-1 flex gap-0.5">
                            {hasAvail && !statuses && (
                              <div className="h-1 w-1 rounded-full bg-primary/40" />
                            )}
                            {statuses && [...new Set(statuses)].slice(0, 3).map((s, i) => (
                              <div key={i} className={cn('h-1 w-1 rounded-full', statusColors[s] ?? 'bg-primary')} />
                            ))}
                          </div>
                        </div>
                      );
                    },
                  }}
                />
              </CardContent>
            </Card>

            {/* Day detail */}
            <div className="space-y-4">
              <h2 className="text-lg font-serif font-semibold">
                {format(selectedDate, 'EEEE, MMMM d, yyyy')}
              </h2>

              {/* Available slots for parents to book */}
              {isViewingTutor && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">Available Slots</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {bookableSlots.length === 0 ? (
                      <p className="text-sm text-muted-foreground py-2">No available slots on this day.</p>
                    ) : (
                      bookableSlots.map(slot => (
                        <Button
                          key={slot.start}
                          variant="outline"
                          className="w-full justify-between hover:border-primary hover:bg-primary/5"
                          onClick={() => openBookingDialog(slot)}
                        >
                          <span className="flex items-center gap-2">
                            <Clock className="h-3.5 w-3.5 text-primary" />
                            {slot.start} – {slot.end}
                          </span>
                          <Badge variant="secondary" className="text-xs">Book</Badge>
                        </Button>
                      ))
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Tutor's own availability display */}
              {isTutor && selectedAvailability.length > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">Your Availability</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {selectedAvailability.map(a => (
                      <div key={a.id} className="flex items-center justify-between bg-primary/10 rounded-lg px-3 py-2">
                        <span className="text-sm flex items-center gap-2">
                          <Clock className="h-3.5 w-3.5 text-primary" />
                          {a.start_time.slice(0, 5)} – {a.end_time.slice(0, 5)}
                        </span>
                        <Button variant="ghost" size="sm" onClick={() => removeAvailability(a.id)}>
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {/* Sessions */}
              {loading ? (
                <p className="text-sm text-muted-foreground">Loading…</p>
              ) : selectedBookings.length === 0 && !isViewingTutor ? (
                <p className="text-sm text-muted-foreground py-8 text-center">No sessions on this day.</p>
              ) : (
                selectedBookings.map(b => (
                  <Card key={b.id}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="font-semibold">{b.subject}</p>
                          <p className="text-sm text-muted-foreground">with {b.other_name}</p>
                        </div>
                        <Badge variant="outline" className={cn(
                          'capitalize',
                          b.status === 'confirmed' && 'border-primary text-primary',
                          b.status === 'pending' && 'border-yellow-500 text-yellow-700',
                          b.status === 'completed' && 'border-muted-foreground text-muted-foreground',
                          b.status === 'cancelled' && 'border-destructive text-destructive',
                        )}>
                          {b.status}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Clock className="h-3.5 w-3.5" />
                        {b.start_time.slice(0, 5)} – {b.end_time.slice(0, 5)}
                      </div>
                      {b.notes && <p className="text-sm italic text-muted-foreground">"{b.notes}"</p>}
                      {b.status === 'completed' && (
                        <div className="flex items-center gap-1.5 text-xs text-primary">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Attended
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </div>

          {/* Tutor: weekly availability overview */}
          {isTutor && availability.length > 0 && !isViewingTutor && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Weekly Availability</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {dayNames.map((name, i) => {
                    const slots = availability.filter(a => a.day_of_week === i);
                    return (
                      <div key={i} className="space-y-1">
                        <p className="text-sm font-medium">{name}</p>
                        {slots.length === 0 ? (
                          <p className="text-xs text-muted-foreground">Not available</p>
                        ) : slots.map(s => (
                          <p key={s.id} className="text-xs text-primary">
                            {s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)}
                          </p>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
      <Footer />

      {/* Add Availability Dialog (Tutor) */}
      <Dialog open={showAvailDialog} onOpenChange={setShowAvailDialog}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif">Set Availability</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Day of Week</Label>
              <Select value={newDayOfWeek} onValueChange={setNewDayOfWeek}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {dayNames.map((name, i) => (
                    <SelectItem key={i} value={String(i)}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Start Time</Label>
                <Input type="time" value={newStartTime} onChange={e => setNewStartTime(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>End Time</Label>
                <Input type="time" value={newEndTime} onChange={e => setNewEndTime(e.target.value)} />
              </div>
            </div>
            <Button className="w-full" onClick={addAvailability}>Save Availability</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Book Slot Dialog (Parent) */}
      <Dialog open={showBookingDialog} onOpenChange={setShowBookingDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">
              Book Session with {tutorInfo?.full_name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="flex items-center gap-2 text-sm bg-primary/10 rounded-lg px-3 py-2">
              <CalendarDays className="h-4 w-4 text-primary" />
              <span>{format(selectedDate, 'EEEE, MMMM d, yyyy')}</span>
              <span className="mx-1">·</span>
              <Clock className="h-4 w-4 text-primary" />
              <span>{bookingSlot?.start} – {bookingSlot?.end}</span>
            </div>

            <div className="space-y-2">
              <Label>Subject</Label>
              <Select value={bookingSubject} onValueChange={setBookingSubject}>
                <SelectTrigger><SelectValue placeholder="Select a subject" /></SelectTrigger>
                <SelectContent>
                  {(tutorInfo?.subjects ?? ['General']).map(s => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Notes <span className="text-muted-foreground font-normal">(optional)</span></Label>
              <Textarea
                placeholder="What would you like to focus on?"
                value={bookingNotes}
                onChange={e => setBookingNotes(e.target.value)}
                rows={3}
                maxLength={500}
              />
            </div>

            {tutorInfo?.hourly_rate != null && tutorInfo.hourly_rate > 0 && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 rounded-lg p-3">
                <CreditCard className="h-4 w-4 shrink-0" />
                <span>
                  Session rate: <span className="font-semibold text-foreground">${tutorInfo.hourly_rate}/hr</span>
                  {' · '}You'll be redirected to secure checkout
                </span>
              </div>
            )}

            <Button
              className="w-full"
              onClick={handleBookSlot}
              disabled={!bookingSubject || submitting}
            >
              {submitting
                ? 'Processing…'
                : tutorInfo?.hourly_rate
                  ? `Book & Pay £${tutorInfo.hourly_rate}`
                  : 'Request Session'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
