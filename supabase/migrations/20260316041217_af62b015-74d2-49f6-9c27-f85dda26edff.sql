
-- Add group_id column to bookings so we can link sessions to groups
ALTER TABLE public.bookings ADD COLUMN group_id UUID REFERENCES public.groups(id) ON DELETE SET NULL;

-- Function to auto-generate ledger entries when a group booking is created
CREATE OR REPLACE FUNCTION public.handle_group_booking_ledger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  member RECORD;
  member_count INT;
  tutor_rate NUMERIC;
  session_hours NUMERIC;
  total_cost NUMERIC;
  split_amount NUMERIC;
BEGIN
  -- Only process if this booking is linked to a group
  IF NEW.group_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Count accepted parent members in the group
  SELECT COUNT(*) INTO member_count
  FROM group_members gm
  JOIN profiles p ON p.user_id = gm.user_id
  WHERE gm.group_id = NEW.group_id
    AND gm.status = 'accepted'
    AND p.user_type = 'parent';

  IF member_count = 0 THEN
    RETURN NEW;
  END IF;

  -- Get tutor hourly rate
  SELECT COALESCE(hourly_rate, 0) INTO tutor_rate
  FROM profiles WHERE user_id = NEW.tutor_id LIMIT 1;

  -- Calculate session duration in hours
  session_hours := EXTRACT(EPOCH FROM (NEW.end_time::time - NEW.start_time::time)) / 3600.0;
  IF session_hours <= 0 THEN
    session_hours := 1;
  END IF;

  total_cost := tutor_rate * session_hours;
  split_amount := ROUND(total_cost / member_count, 2);

  -- Create a ledger entry for each parent member
  FOR member IN
    SELECT gm.user_id
    FROM group_members gm
    JOIN profiles p ON p.user_id = gm.user_id
    WHERE gm.group_id = NEW.group_id
      AND gm.status = 'accepted'
      AND p.user_type = 'parent'
  LOOP
    INSERT INTO public.ledger_entries (session_id, group_id, parent_id, amount_due, payment_status)
    VALUES (NEW.id, NEW.group_id, member.user_id, split_amount, 'pending');
  END LOOP;

  RETURN NEW;
END;
$$;

-- Trigger on booking insert
CREATE TRIGGER on_group_booking_create_ledger
  AFTER INSERT ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_group_booking_ledger();
