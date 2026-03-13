
-- Add leader_id to groups (defaults to creator_id)
ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS leader_id uuid;
UPDATE public.groups SET leader_id = creator_id WHERE leader_id IS NULL;
ALTER TABLE public.groups ALTER COLUMN leader_id SET NOT NULL;
ALTER TABLE public.groups ALTER COLUMN leader_id SET DEFAULT NULL;

-- Job postings table
CREATE TABLE public.job_postings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  posted_by uuid NOT NULL,
  title text NOT NULL,
  subject text NOT NULL,
  description text,
  location text,
  desired_rate numeric,
  group_size integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.job_postings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Job postings are viewable by everyone"
  ON public.job_postings FOR SELECT USING (true);

CREATE POLICY "Group leaders can create job postings"
  ON public.job_postings FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = posted_by
    AND EXISTS (
      SELECT 1 FROM public.groups
      WHERE groups.id = job_postings.group_id
        AND groups.leader_id = auth.uid()
    )
  );

CREATE POLICY "Group leaders can update their job postings"
  ON public.job_postings FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.groups
      WHERE groups.id = job_postings.group_id
        AND groups.leader_id = auth.uid()
    )
  );

CREATE POLICY "Group leaders can delete their job postings"
  ON public.job_postings FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.groups
      WHERE groups.id = job_postings.group_id
        AND groups.leader_id = auth.uid()
    )
  );

-- Job applications table
CREATE TABLE public.job_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.job_postings(id) ON DELETE CASCADE,
  tutor_id uuid NOT NULL,
  proposal text NOT NULL,
  availability text,
  proposed_rate numeric,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(job_id, tutor_id)
);

ALTER TABLE public.job_applications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tutors can view their own applications"
  ON public.job_applications FOR SELECT
  TO authenticated
  USING (
    auth.uid() = tutor_id
    OR EXISTS (
      SELECT 1 FROM public.job_postings jp
      JOIN public.groups g ON g.id = jp.group_id
      WHERE jp.id = job_applications.job_id
        AND g.leader_id = auth.uid()
    )
  );

CREATE POLICY "Tutors can create applications"
  ON public.job_applications FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = tutor_id);

CREATE POLICY "Tutors can update their own applications"
  ON public.job_applications FOR UPDATE
  TO authenticated
  USING (auth.uid() = tutor_id);

CREATE POLICY "Group leaders can update application status"
  ON public.job_applications FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.job_postings jp
      JOIN public.groups g ON g.id = jp.group_id
      WHERE jp.id = job_applications.job_id
        AND g.leader_id = auth.uid()
    )
  );

-- Trigger for updated_at
CREATE TRIGGER set_job_postings_updated_at
  BEFORE UPDATE ON public.job_postings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_job_applications_updated_at
  BEFORE UPDATE ON public.job_applications
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Notification trigger for new job applications
CREATE OR REPLACE FUNCTION public.handle_job_application_notification()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $$
DECLARE
  tutor_name TEXT;
  job_title TEXT;
  group_leader UUID;
  v_group_id UUID;
BEGIN
  SELECT full_name INTO tutor_name FROM profiles WHERE user_id = NEW.tutor_id LIMIT 1;
  SELECT jp.title, jp.group_id INTO job_title, v_group_id FROM job_postings jp WHERE jp.id = NEW.job_id LIMIT 1;
  SELECT g.leader_id INTO group_leader FROM groups g WHERE g.id = v_group_id LIMIT 1;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO notifications (user_id, title, message, type, link)
    VALUES (
      group_leader,
      'New Job Application',
      tutor_name || ' applied for "' || job_title || '"',
      'group',
      '/groups/' || v_group_id || '/jobs'
    );
  ELSIF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
    IF NEW.status = 'accepted' THEN
      INSERT INTO notifications (user_id, title, message, type, link)
      VALUES (
        NEW.tutor_id,
        'Application Accepted!',
        'Your application for "' || job_title || '" has been accepted',
        'booking',
        '/jobs'
      );
    ELSIF NEW.status = 'rejected' THEN
      INSERT INTO notifications (user_id, title, message, type, link)
      VALUES (
        NEW.tutor_id,
        'Application Update',
        'Your application for "' || job_title || '" was not selected',
        'booking',
        '/jobs'
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_job_application_change
  AFTER INSERT OR UPDATE ON public.job_applications
  FOR EACH ROW EXECUTE FUNCTION public.handle_job_application_notification();
