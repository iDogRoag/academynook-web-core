-- Create bookings table
CREATE TABLE public.bookings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  parent_id UUID NOT NULL,
  tutor_id UUID NOT NULL,
  subject TEXT NOT NULL,
  booking_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

-- Parents can view their own bookings
CREATE POLICY "Parents can view their bookings"
ON public.bookings FOR SELECT
USING (auth.uid() = parent_id);

-- Tutors can view bookings assigned to them
CREATE POLICY "Tutors can view their bookings"
ON public.bookings FOR SELECT
USING (auth.uid() = tutor_id);

-- Parents can create bookings
CREATE POLICY "Parents can create bookings"
ON public.bookings FOR INSERT
WITH CHECK (auth.uid() = parent_id);

-- Tutors can update booking status (confirm/decline)
CREATE POLICY "Tutors can update their bookings"
ON public.bookings FOR UPDATE
USING (auth.uid() = tutor_id);

-- Parents can cancel their bookings
CREATE POLICY "Parents can update their bookings"
ON public.bookings FOR UPDATE
USING (auth.uid() = parent_id);

-- Parents can delete their pending bookings
CREATE POLICY "Parents can delete pending bookings"
ON public.bookings FOR DELETE
USING (auth.uid() = parent_id AND status = 'pending');

-- Add trigger for updated_at
CREATE TRIGGER update_bookings_updated_at
BEFORE UPDATE ON public.bookings
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();