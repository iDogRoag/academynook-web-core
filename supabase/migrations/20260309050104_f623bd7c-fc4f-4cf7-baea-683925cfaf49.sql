-- Add last_read_at column to track when members last viewed group chat
ALTER TABLE public.group_members 
ADD COLUMN last_read_at TIMESTAMP WITH TIME ZONE DEFAULT now();