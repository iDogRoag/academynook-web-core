
-- Create tutor_verifications table
CREATE TABLE public.tutor_verifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tutor_id UUID NOT NULL,
  document_type TEXT NOT NULL DEFAULT 'degree',
  document_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  submitted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMP WITH TIME ZONE,
  reviewed_by UUID,
  rejection_reason TEXT,
  UNIQUE (tutor_id, document_type)
);

ALTER TABLE public.tutor_verifications ENABLE ROW LEVEL SECURITY;

-- Tutors can view their own verifications
CREATE POLICY "Tutors can view own verifications"
  ON public.tutor_verifications FOR SELECT
  TO authenticated
  USING (auth.uid() = tutor_id);

-- Tutors can submit verifications
CREATE POLICY "Tutors can insert own verifications"
  ON public.tutor_verifications FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = tutor_id);

-- Tutors can update their own pending verifications (resubmit)
CREATE POLICY "Tutors can update own pending verifications"
  ON public.tutor_verifications FOR UPDATE
  TO authenticated
  USING (auth.uid() = tutor_id AND status = 'pending');

-- Admins can view all
CREATE POLICY "Admins can view all verifications"
  ON public.tutor_verifications FOR SELECT
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Admins can update (approve/reject)
CREATE POLICY "Admins can update verifications"
  ON public.tutor_verifications FOR UPDATE
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Create a storage bucket for verification documents
INSERT INTO storage.buckets (id, name, public) VALUES ('verifications', 'verifications', false);

-- Storage policies for verification documents
CREATE POLICY "Tutors can upload verification docs"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'verifications' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Tutors can view own verification docs"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'verifications' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Admins can view all verification docs"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'verifications' AND has_role(auth.uid(), 'admin'::app_role));
