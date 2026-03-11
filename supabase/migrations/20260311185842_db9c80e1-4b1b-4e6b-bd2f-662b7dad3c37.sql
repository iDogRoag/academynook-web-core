
-- Notify group creator when someone requests to join
CREATE OR REPLACE FUNCTION public.handle_group_member_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  member_name TEXT;
  group_subject TEXT;
  group_creator_id UUID;
BEGIN
  SELECT subject, creator_id INTO group_subject, group_creator_id FROM groups WHERE id = NEW.group_id LIMIT 1;
  SELECT full_name INTO member_name FROM profiles WHERE user_id = NEW.user_id LIMIT 1;

  IF TG_OP = 'INSERT' THEN
    -- Notify group creator about join request
    IF NEW.user_id != group_creator_id THEN
      INSERT INTO notifications (user_id, title, message, type, link)
      VALUES (
        group_creator_id,
        'New Join Request',
        member_name || ' wants to join your ' || group_subject || ' study group',
        'group',
        '/groups/' || NEW.group_id
      );
    END IF;
  ELSIF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
    IF NEW.status = 'accepted' THEN
      -- Notify member they were accepted
      INSERT INTO notifications (user_id, title, message, type, link)
      VALUES (
        NEW.user_id,
        'Join Request Accepted!',
        'You have been accepted into the ' || group_subject || ' study group',
        'group',
        '/groups/' || NEW.group_id
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_group_member_change
  AFTER INSERT OR UPDATE ON public.group_members
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_group_member_notification();

-- Notify group members on new messages
CREATE OR REPLACE FUNCTION public.handle_group_message_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  sender_name TEXT;
  group_subject TEXT;
  member RECORD;
BEGIN
  IF NEW.group_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT full_name INTO sender_name FROM profiles WHERE user_id = NEW.sender_id LIMIT 1;
  SELECT subject INTO group_subject FROM groups WHERE id = NEW.group_id LIMIT 1;

  FOR member IN
    SELECT user_id FROM group_members
    WHERE group_id = NEW.group_id AND status = 'accepted' AND user_id != NEW.sender_id
  LOOP
    INSERT INTO notifications (user_id, title, message, type, link)
    VALUES (
      member.user_id,
      'New Group Message',
      sender_name || ' sent a message in ' || group_subject,
      'group',
      '/groups/' || NEW.group_id
    );
  END LOOP;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_group_message
  AFTER INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_group_message_notification();

-- Notify group members on schedule changes
CREATE OR REPLACE FUNCTION public.handle_group_update_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  member RECORD;
BEGIN
  IF OLD.schedule IS DISTINCT FROM NEW.schedule THEN
    FOR member IN
      SELECT user_id FROM group_members
      WHERE group_id = NEW.id AND status = 'accepted' AND user_id != NEW.creator_id
    LOOP
      INSERT INTO notifications (user_id, title, message, type, link)
      VALUES (
        member.user_id,
        'Schedule Updated',
        'The schedule for ' || NEW.subject || ' study group has been updated',
        'group',
        '/groups/' || NEW.id
      );
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_group_update
  AFTER UPDATE ON public.groups
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_group_update_notification();
