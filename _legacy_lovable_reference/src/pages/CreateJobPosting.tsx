import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
  title: z.string().trim().min(3, 'Title is required').max(120),
  subject: z.string().trim().min(2, 'Subject is required').max(100),
  description: z.string().trim().max(1000).optional().or(z.literal('')),
  location: z.string().trim().max(200).optional().or(z.literal('')),
  desired_rate: z.coerce.number().min(0).optional().or(z.literal(0)),
  group_size: z.coerce.number().min(1).max(50),
});

type FormData = z.infer<typeof schema>;

export default function CreateJobPosting() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const groupId = searchParams.get('groupId');
  const [saving, setSaving] = useState(false);
  const [groupSubject, setGroupSubject] = useState('');

  useEffect(() => {
    if (!groupId) return;
    supabase.from('groups').select('subject, max_members').eq('id', groupId).single()
      .then(({ data }) => {
        if (data) {
          setGroupSubject(data.subject);
        }
      });
  }, [groupId]);

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { title: '', subject: '', description: '', location: '', desired_rate: 0, group_size: 1 },
  });

  const onSubmit = async (data: FormData) => {
    if (!user || !groupId) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('job_postings').insert({
        group_id: groupId,
        posted_by: user.id,
        title: data.title,
        subject: data.subject || groupSubject,
        description: data.description || null,
        location: data.location || null,
        desired_rate: data.desired_rate || null,
        group_size: data.group_size,
      });
      if (error) throw error;
      toast({ title: 'Job posted!', description: 'Tutors can now apply.' });
      navigate(`/groups/${groupId}`);
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err as Error).message, variant: 'destructive' });
    } finally { setSaving(false); }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="py-10">
        <div className="container max-w-lg space-y-8">
          <button onClick={() => navigate(-1)} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="h-4 w-4" /> Back
          </button>

          <div>
            <h1 className="text-3xl font-serif font-bold">Post a Tutoring Job</h1>
            <p className="text-muted-foreground mt-1">Find the right tutor for your study group{groupSubject && ` — ${groupSubject}`}.</p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="bg-card border rounded-2xl p-6 space-y-5">
              <div className="space-y-2">
                <Label htmlFor="title">Job Title *</Label>
                <Input id="title" {...register('title')} placeholder="e.g. Math Tutor for Grade 6 Group" />
                {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="subject">Subject *</Label>
                <Input id="subject" {...register('subject')} placeholder="e.g. Mathematics" defaultValue={groupSubject} />
                {errors.subject && <p className="text-xs text-destructive">{errors.subject.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea id="description" {...register('description')} placeholder="Describe what the tutor will teach, expectations, etc." rows={4} className="resize-none" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="location">Location</Label>
                  <Input id="location" {...register('location')} placeholder="e.g. Sandton" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="desired_rate">Rate (R/hr)</Label>
                  <Input id="desired_rate" type="number" {...register('desired_rate')} placeholder="250" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="group_size">Group Size</Label>
                  <Input id="group_size" type="number" min={1} max={50} {...register('group_size')} />
                  {errors.group_size && <p className="text-xs text-destructive">{errors.group_size.message}</p>}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <Button type="button" variant="ghost" onClick={() => navigate(-1)}>Cancel</Button>
              <Button type="submit" disabled={saving} className="min-w-[140px] gap-2">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                {saving ? 'Posting…' : 'Post Job'}
              </Button>
            </div>
          </form>
        </div>
      </main>
      <Footer />
    </div>
  );
}
