
-- Allow group creators to delete members (reject/remove) and members to delete themselves (leave)
CREATE POLICY "Members can leave and creators can remove members"
ON public.group_members
FOR DELETE
TO authenticated
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM public.groups
    WHERE groups.id = group_members.group_id
    AND groups.creator_id = auth.uid()
  )
);
