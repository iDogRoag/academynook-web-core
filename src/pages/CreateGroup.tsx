import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { ArrowLeft, Loader2, CheckCircle } from 'lucide-react';

const schema = z.object({
  subject: z.string().trim().min(2, 'Subject is required').max(100),
  description: z.string().trim().max(500).optional().or(z.literal('')),
  schedule: z.string().trim().max(200).optional().or(z.literal('')),
  max_members: z.coerce.number().min(2, 'At least 2 members').max(50, 'Max 50 members'),
});

type FormData = z.infer<typeof schema>;

export default function CreateGroup() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { subject: '', description: '', schedule: '', max_members: 5 },
  });

  const onSubmit = async (data: FormData) => {
    if (!user) return;
    setSaving(true);

    try {
      // Create the group
      const { data: group, error: groupError } = await supabase
        .from('groups')
        .insert({
          creator_id: user.id,
          leader_id: user.id,
          subject: data.subject,
          description: data.description || null,
          schedule: data.schedule || null,
          max_members: data.max_members,
        })
        .select('id')
        .single();

      if (groupError) throw groupError;

      // Auto-join the creator as accepted member
      const { error: memberError } = await supabase
        .from('group_members')
        .insert({
          group_id: group.id,
          user_id: user.id,
          status: 'accepted',
        });

      if (memberError) throw memberError;

      toast({ title: 'Group created!', description: `"${data.subject}" is ready for members.` });
      navigate(`/groups/${group.id}`);
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="py-10">
        <div className="container max-w-lg space-y-8">
          <button onClick={() => navigate('/groups')} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="h-4 w-4" /> Back to groups
          </button>

          <div>
            <h1 className="text-3xl font-serif font-bold">Create Study Group</h1>
            <p className="text-muted-foreground mt-1">Set up a new group for collaborative learning.</p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="bg-card border rounded-2xl p-6 space-y-5">
              <div className="space-y-2">
                <Label htmlFor="subject">Subject *</Label>
                <Input id="subject" {...register('subject')} placeholder="e.g. GCSE Mathematics" />
                {errors.subject && <p className="text-xs text-destructive">{errors.subject.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  {...register('description')}
                  placeholder="What will this group focus on?"
                  rows={3}
                  className="resize-none"
                />
                {errors.description && <p className="text-xs text-destructive">{errors.description.message}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="schedule">Schedule</Label>
                  <Input id="schedule" {...register('schedule')} placeholder="e.g. Tuesdays at 6pm" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="max_members">Max members</Label>
                  <Input id="max_members" type="number" min={2} max={50} {...register('max_members')} />
                  {errors.max_members && <p className="text-xs text-destructive">{errors.max_members.message}</p>}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <Button type="button" variant="ghost" onClick={() => navigate('/groups')}>Cancel</Button>
              <Button type="submit" disabled={saving} className="min-w-[140px] gap-2">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                {saving ? 'Creating…' : 'Create Group'}
              </Button>
            </div>
          </form>
        </div>
      </main>
      <Footer />
    </div>
  );
}
