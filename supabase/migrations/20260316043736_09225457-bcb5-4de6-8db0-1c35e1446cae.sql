
-- Enable realtime on bookings and ledger_entries (messages + notifications already enabled)
ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;
ALTER PUBLICATION supabase_realtime ADD TABLE public.ledger_entries;

-- ============================================================
-- Trigger: Booking changes → notify tutor + parent
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_on_booking_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tutor_name text;
  v_parent_name text;
  v_subject text := NEW.subject;
BEGIN
  SELECT full_name INTO v_tutor_name FROM profiles WHERE user_id = NEW.tutor_id LIMIT 1;
  SELECT full_name INTO v_parent_name FROM profiles WHERE user_id = NEW.parent_id LIMIT 1;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO notifications (user_id, title, message, type, link) VALUES
      (NEW.tutor_id, 'New Booking Request', coalesce(v_parent_name,'A parent') || ' requested a ' || v_subject || ' session on ' || NEW.booking_date || '.', 'booking', '/bookings'),
      (NEW.parent_id, 'Booking Submitted', 'Your ' || v_subject || ' session request with ' || coalesce(v_tutor_name,'a tutor') || ' has been submitted.', 'booking', '/bookings');
  ELSIF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
    IF NEW.status = 'confirmed' THEN
      INSERT INTO notifications (user_id, title, message, type, link)
      VALUES (NEW.parent_id, 'Booking Confirmed', coalesce(v_tutor_name,'Your tutor') || ' confirmed your ' || v_subject || ' session on ' || NEW.booking_date || '.', 'booking', '/bookings');
    ELSIF NEW.status = 'cancelled' THEN
      INSERT INTO notifications (user_id, title, message, type, link) VALUES
        (NEW.parent_id, 'Booking Cancelled', 'Your ' || v_subject || ' session on ' || NEW.booking_date || ' has been cancelled.', 'booking', '/bookings'),
        (NEW.tutor_id, 'Booking Cancelled', coalesce(v_parent_name,'A parent') || '''s ' || v_subject || ' session on ' || NEW.booking_date || ' has been cancelled.', 'booking', '/bookings');
    ELSIF NEW.status = 'completed' THEN
      INSERT INTO notifications (user_id, title, message, type, link)
      VALUES (NEW.parent_id, 'Session Completed', 'Your ' || v_subject || ' session has been marked as completed. Please confirm to release payment.', 'payment', '/groups');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_booking ON bookings;
CREATE TRIGGER trg_notify_booking AFTER INSERT OR UPDATE ON bookings FOR EACH ROW EXECUTE FUNCTION notify_on_booking_change();

-- ============================================================
-- Trigger: New message → notify receiver / group members
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_on_new_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sender_name text;
BEGIN
  SELECT full_name INTO v_sender_name FROM profiles WHERE user_id = NEW.sender_id LIMIT 1;

  IF NEW.receiver_id IS NOT NULL THEN
    INSERT INTO notifications (user_id, title, message, type, link)
    VALUES (NEW.receiver_id, 'New Message', coalesce(v_sender_name,'Someone') || ' sent you a message.', 'message', '/messages');
  END IF;

  IF NEW.group_id IS NOT NULL THEN
    INSERT INTO notifications (user_id, title, message, type, link)
    SELECT gm.user_id, 'New Group Message', coalesce(v_sender_name,'Someone') || ' posted in your study group.', 'group', '/groups/' || NEW.group_id
    FROM group_members gm
    WHERE gm.group_id = NEW.group_id AND gm.user_id != NEW.sender_id AND gm.status = 'accepted';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_message ON messages;
CREATE TRIGGER trg_notify_message AFTER INSERT ON messages FOR EACH ROW EXECUTE FUNCTION notify_on_new_message();

-- ============================================================
-- Trigger: Escrow change → notify parent
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_on_escrow_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.tutor_confirmed = false AND NEW.tutor_confirmed = true AND NEW.parent_confirmed = false THEN
    INSERT INTO notifications (user_id, title, message, type, link)
    VALUES (NEW.parent_id, 'Confirm Session Completion', 'The tutor has confirmed. Please review and confirm to release $' || NEW.amount_due || '.', 'payment', '/groups');
  END IF;

  IF OLD.escrow_status IS DISTINCT FROM NEW.escrow_status AND NEW.escrow_status = 'released' THEN
    INSERT INTO notifications (user_id, title, message, type, link)
    VALUES (NEW.parent_id, 'Payment Released', '$' || NEW.amount_due || ' has been released to the tutor.', 'payment', '/groups');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_escrow ON ledger_entries;
CREATE TRIGGER trg_notify_escrow AFTER UPDATE ON ledger_entries FOR EACH ROW EXECUTE FUNCTION notify_on_escrow_change();
