
-- Tutor availability slots
CREATE TABLE public.tutor_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tutor_id UUID NOT NULL,
  day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  is_recurring BOOLEAN NOT NULL DEFAULT true,
  specific_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.tutor_availability ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Availability viewable by everyone" ON public.tutor_availability FOR SELECT USING (true);
CREATE POLICY "Tutors manage own availability" ON public.tutor_availability FOR INSERT TO authenticated WITH CHECK (auth.uid() = tutor_id);
CREATE POLICY "Tutors update own availability" ON public.tutor_availability FOR UPDATE TO authenticated USING (auth.uid() = tutor_id);
CREATE POLICY "Tutors delete own availability" ON public.tutor_availability FOR DELETE TO authenticated USING (auth.uid() = tutor_id);

-- Session notes
CREATE TABLE public.session_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  tutor_id UUID NOT NULL,
  content TEXT NOT NULL,
  is_private BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.session_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tutors can manage own notes" ON public.session_notes FOR ALL TO authenticated USING (auth.uid() = tutor_id) WITH CHECK (auth.uid() = tutor_id);
CREATE POLICY "Parents can view shared notes" ON public.session_notes FOR SELECT TO authenticated USING (
  is_private = false AND EXISTS (
    SELECT 1 FROM public.bookings WHERE bookings.id = session_notes.booking_id AND bookings.parent_id = auth.uid()
  )
);

-- Attendance records (auto-tracked)
CREATE TABLE public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE UNIQUE,
  status TEXT NOT NULL DEFAULT 'attended',
  marked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  marked_by UUID NOT NULL
);

ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Attendance viewable by booking parties" ON public.attendance FOR SELECT TO authenticated USING (
  EXISTS (
    SELECT 1 FROM public.bookings WHERE bookings.id = attendance.booking_id AND (bookings.parent_id = auth.uid() OR bookings.tutor_id = auth.uid())
  ) OR has_role(auth.uid(), 'admin'::app_role)
);
CREATE POLICY "Tutors can insert attendance" ON public.attendance FOR INSERT TO authenticated WITH CHECK (auth.uid() = marked_by);
CREATE POLICY "Tutors can update attendance" ON public.attendance FOR UPDATE TO authenticated USING (auth.uid() = marked_by);

-- Auto-create attendance when booking is completed
CREATE OR REPLACE FUNCTION public.handle_booking_completion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    INSERT INTO public.attendance (booking_id, status, marked_by)
    VALUES (NEW.id, 'attended', auth.uid())
    ON CONFLICT (booking_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_booking_completed
  AFTER UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_booking_completion();

-- Enable realtime for session_notes
ALTER PUBLICATION supabase_realtime ADD TABLE public.session_notes;
