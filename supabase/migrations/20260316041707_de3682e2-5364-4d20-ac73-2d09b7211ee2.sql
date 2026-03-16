
-- Add escrow columns to ledger_entries
ALTER TABLE public.ledger_entries 
  ADD COLUMN escrow_status TEXT NOT NULL DEFAULT 'held',
  ADD COLUMN tutor_confirmed BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN tutor_confirmed_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN parent_confirmed BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN parent_confirmed_at TIMESTAMP WITH TIME ZONE;

-- Function to auto-release escrow when both parties confirm
CREATE OR REPLACE FUNCTION public.handle_escrow_release()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- When both tutor and parent have confirmed, release escrow
  IF NEW.tutor_confirmed = true AND NEW.parent_confirmed = true 
     AND OLD.escrow_status = 'held' THEN
    NEW.escrow_status := 'released';
    NEW.payment_status := 'released';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_ledger_escrow_release
  BEFORE UPDATE ON public.ledger_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_escrow_release();

-- When tutor marks booking completed, auto-confirm tutor side on all ledger entries for that session
CREATE OR REPLACE FUNCTION public.handle_tutor_escrow_confirm()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    UPDATE public.ledger_entries
    SET tutor_confirmed = true, tutor_confirmed_at = now()
    WHERE session_id = NEW.id AND tutor_confirmed = false;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_booking_complete_confirm_escrow
  AFTER UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_tutor_escrow_confirm();
