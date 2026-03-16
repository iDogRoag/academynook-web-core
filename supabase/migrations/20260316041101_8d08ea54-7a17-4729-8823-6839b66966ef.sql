
-- Fix overly permissive insert policy
DROP POLICY "Authenticated users can insert ledger entries" ON public.ledger_entries;

-- Only allow inserts where parent_id matches a group member or the inserting user is involved
CREATE POLICY "Users can insert ledger entries for group sessions"
  ON public.ledger_entries FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = ledger_entries.group_id
      AND gm.user_id = ledger_entries.parent_id
      AND gm.status = 'accepted'
    )
  );
