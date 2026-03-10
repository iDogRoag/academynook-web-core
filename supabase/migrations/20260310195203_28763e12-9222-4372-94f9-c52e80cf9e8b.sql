
-- Create notifications table
CREATE TABLE public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info',
  read BOOLEAN NOT NULL DEFAULT false,
  link TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Users can only see their own notifications
CREATE POLICY "Users can view their own notifications"
  ON public.notifications FOR SELECT
  USING (auth.uid() = user_id);

-- Users can update (mark as read) their own notifications
CREATE POLICY "Users can update their own notifications"
  ON public.notifications FOR UPDATE
  USING (auth.uid() = user_id);

-- Users can delete their own notifications
CREATE POLICY "Users can delete their own notifications"
  ON public.notifications FOR DELETE
  USING (auth.uid() = user_id);

-- System can insert notifications (via trigger with SECURITY DEFINER)
CREATE POLICY "System can insert notifications"
  ON public.notifications FOR INSERT
  WITH CHECK (true);

-- Enable realtime for notifications
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- Create function to generate booking notifications
CREATE OR REPLACE FUNCTION public.handle_booking_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tutor_name TEXT;
  parent_name TEXT;
BEGIN
  -- Get names
  SELECT full_name INTO tutor_name FROM profiles WHERE user_id = NEW.tutor_id LIMIT 1;
  SELECT full_name INTO parent_name FROM profiles WHERE user_id = NEW.parent_id LIMIT 1;

  IF TG_OP = 'INSERT' THEN
    -- Notify tutor about new booking request
    INSERT INTO notifications (user_id, title, message, type, link)
    VALUES (
      NEW.tutor_id,
      'New Booking Request',
      parent_name || ' requested a ' || NEW.subject || ' session on ' || NEW.booking_date || ' at ' || NEW.start_time,
      'booking',
      '/bookings'
    );
  ELSIF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
    IF NEW.status = 'confirmed' THEN
      -- Notify parent that booking is confirmed
      INSERT INTO notifications (user_id, title, message, type, link)
      VALUES (
        NEW.parent_id,
        'Session Confirmed!',
        tutor_name || ' confirmed your ' || NEW.subject || ' session on ' || NEW.booking_date || ' at ' || NEW.start_time,
        'booking',
        '/bookings'
      );
    ELSIF NEW.status = 'cancelled' THEN
      -- Notify the other party about cancellation
      IF auth.uid() = NEW.parent_id THEN
        INSERT INTO notifications (user_id, title, message, type, link)
        VALUES (
          NEW.tutor_id,
          'Session Cancelled',
          parent_name || ' cancelled the ' || NEW.subject || ' session on ' || NEW.booking_date,
          'booking',
          '/bookings'
        );
      ELSE
        INSERT INTO notifications (user_id, title, message, type, link)
        VALUES (
          NEW.parent_id,
          'Session Cancelled',
          tutor_name || ' cancelled the ' || NEW.subject || ' session on ' || NEW.booking_date,
          'booking',
          '/bookings'
        );
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Attach trigger to bookings table
CREATE TRIGGER on_booking_change
  AFTER INSERT OR UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_booking_notification();
