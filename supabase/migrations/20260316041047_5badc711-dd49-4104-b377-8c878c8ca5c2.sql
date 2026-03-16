
-- Create ledger_entries table for auto-split payment tracking
CREATE TABLE public.ledger_entries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id UUID REFERENCES public.bookings(id) ON DELETE CASCADE NOT NULL,
  group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE NOT NULL,
  parent_id UUID NOT NULL,
  amount_due NUMERIC NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'pending',
  paid_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;

-- Parents can view their own ledger entries
CREATE POLICY "Parents can view own ledger entries"
  ON public.ledger_entries FOR SELECT
  TO authenticated
  USING (auth.uid() = parent_id);

-- Group leaders/creators can view all entries for their groups
CREATE POLICY "Group leaders can view group ledger"
  ON public.ledger_entries FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.groups
    WHERE groups.id = ledger_entries.group_id
    AND (groups.leader_id = auth.uid() OR groups.creator_id = auth.uid())
  ));

-- Tutors can view ledger for their sessions
CREATE POLICY "Tutors can view session ledger"
  ON public.ledger_entries FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.bookings
    WHERE bookings.id = ledger_entries.session_id
    AND bookings.tutor_id = auth.uid()
  ));

-- System inserts (via authenticated users creating bookings)
CREATE POLICY "Authenticated users can insert ledger entries"
  ON public.ledger_entries FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Parents can update their own entries (for payment confirmation)
CREATE POLICY "Parents can update own ledger entries"
  ON public.ledger_entries FOR UPDATE
  TO authenticated
  USING (auth.uid() = parent_id);

-- Admins can manage all
CREATE POLICY "Admins can manage all ledger entries"
  ON public.ledger_entries FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Add updated_at trigger
CREATE TRIGGER handle_ledger_updated_at
  BEFORE UPDATE ON public.ledger_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();
