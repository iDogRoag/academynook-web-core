import { useEffect, useRef, useState } from 'react';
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
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Camera, Loader2, Plus, X, CheckCircle, Upload, ExternalLink, Trash2 } from 'lucide-react';

// ── Schemas ────────────────────────────────────────────────────────────────
const baseSchema = z.object({
  full_name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
  address: z.string().trim().max(200).optional().or(z.literal('')),
  bio: z.string().trim().max(1000).optional().or(z.literal('')),
});

const parentSchema = baseSchema.extend({
  number_of_children: z.coerce.number().min(0).max(20).optional(),
});

const tutorSchema = baseSchema.extend({
  hourly_rate: z.coerce.number().min(0).max(10000).optional(),
  experience_years: z.coerce.number().min(0).max(60).optional(),
});

type ParentForm = z.infer<typeof parentSchema>;
type TutorForm = z.infer<typeof tutorSchema>;

// ── Common subjects ────────────────────────────────────────────────────────
const COMMON_SUBJECTS = [
  'Mathematics', 'English', 'Science', 'Physics', 'Chemistry', 'Biology',
  'History', 'Geography', 'French', 'Spanish', 'Art', 'Music', 'Computer Science',
];

const sanitizeFileName = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, '_');

const toCertificationPreviewUrl = (pathOrUrl: string) => {
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) return pathOrUrl;
  const { data } = supabase.storage.from('certifications').getPublicUrl(pathOrUrl);
  return data.publicUrl;
};

export default function EditProfile() {
  const { profile, user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const certificationInputRef = useRef<HTMLInputElement>(null);

  const isParent = profile?.user_type === 'parent';

  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile?.avatar_url ?? null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCertification, setUploadingCertification] = useState(false);
  const [subjects, setSubjects] = useState<string[]>(profile?.subjects ?? []);
  const [certifications, setCertifications] = useState<string[]>(profile?.certifications ?? []);
  const [subjectInput, setSubjectInput] = useState('');
  const [saving, setSaving] = useState(false);

  const initials = profile?.full_name
    ? profile.full_name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : '??';

  // ── Form setup ─────────────────────────────────────────────────────────
  const parentForm = useForm<ParentForm>({
    resolver: zodResolver(parentSchema),
    defaultValues: {
      full_name: profile?.full_name ?? '',
      phone: profile?.phone ?? '',
      address: profile?.address ?? '',
      bio: profile?.bio ?? '',
      number_of_children: profile?.number_of_children ?? undefined,
    },
  });

  const tutorForm = useForm<TutorForm>({
    resolver: zodResolver(tutorSchema),
    defaultValues: {
      full_name: profile?.full_name ?? '',
      phone: profile?.phone ?? '',
      address: profile?.address ?? '',
      bio: profile?.bio ?? '',
      hourly_rate: profile?.hourly_rate ?? undefined,
      experience_years: profile?.experience_years ?? undefined,
    },
  });

  // Sync defaults once profile loads
  useEffect(() => {
    if (!profile) return;
    const base = {
      full_name: profile.full_name ?? '',
      phone: profile.phone ?? '',
      address: profile.address ?? '',
      bio: profile.bio ?? '',
    };
    if (isParent) {
      parentForm.reset({ ...base, number_of_children: profile.number_of_children ?? undefined });
    } else {
      tutorForm.reset({ ...base, hourly_rate: profile.hourly_rate ?? undefined, experience_years: profile.experience_years ?? undefined });
    }
    setAvatarUrl(profile.avatar_url ?? null);
    setSubjects(profile.subjects ?? []);
    setCertifications(profile.certifications ?? []);
  }, [profile]);

  // ── Avatar upload ──────────────────────────────────────────────────────
  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      toast({ title: 'File too large', description: 'Avatar must be under 5 MB.', variant: 'destructive' });
      return;
    }

    setUploadingAvatar(true);
    try {
      const ext = file.name.split('.').pop();
      const path = `${user.id}/avatar.${ext}`;
      const { error: uploadError } = await supabase.storage.from('avatars').upload(path, file, { upsert: true });
      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from('avatars').getPublicUrl(path);
      setAvatarUrl(`${data.publicUrl}?t=${Date.now()}`);
    } catch (err: unknown) {
      toast({ title: 'Upload failed', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  // ── Certifications upload ──────────────────────────────────────────────
  const handleCertificationUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      toast({ title: 'Invalid file type', description: 'Use PDF, JPG, PNG, or WebP files.', variant: 'destructive' });
      return;
    }

    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      toast({ title: 'File too large', description: 'Certification files must be under 10 MB.', variant: 'destructive' });
      return;
    }

    setUploadingCertification(true);
    try {
      const safeName = sanitizeFileName(file.name);
      const path = `${user.id}/certifications/${Date.now()}-${safeName}`;
      const { error } = await supabase.storage.from('certifications').upload(path, file, { upsert: false });
      if (error) throw error;

      setCertifications(prev => [path, ...prev]);
      toast({ title: 'Certification uploaded', description: 'Save changes to keep it on your profile.' });
    } catch (err: unknown) {
      toast({ title: 'Upload failed', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setUploadingCertification(false);
      if (certificationInputRef.current) certificationInputRef.current.value = '';
    }
  };

  const removeCertification = async (pathOrUrl: string) => {
    const shouldDeleteFromBucket = !pathOrUrl.startsWith('http://') && !pathOrUrl.startsWith('https://');

    if (shouldDeleteFromBucket) {
      const { error } = await supabase.storage.from('certifications').remove([pathOrUrl]);
      if (error) {
        toast({ title: 'Could not remove file', description: error.message, variant: 'destructive' });
        return;
      }
    }

    setCertifications(prev => prev.filter(item => item !== pathOrUrl));
  };

  // ── Subject management ─────────────────────────────────────────────────
  const addSubject = (subject: string) => {
    const s = subject.trim();
    if (s && !subjects.includes(s)) setSubjects(prev => [...prev, s]);
    setSubjectInput('');
  };

  const removeSubject = (subject: string) => setSubjects(prev => prev.filter(s => s !== subject));

  // ── Save ───────────────────────────────────────────────────────────────
  const save = async (data: ParentForm | TutorForm) => {
    if (!profile?.user_id) return;
    setSaving(true);
    try {
      const updates: Record<string, unknown> = {
        full_name: data.full_name,
        phone: data.phone || null,
        address: data.address || null,
        bio: data.bio || null,
        avatar_url: avatarUrl,
        updated_at: new Date().toISOString(),
      };

      if (isParent) {
        updates.number_of_children = (data as ParentForm).number_of_children ?? null;
      } else {
        const tutorData = data as TutorForm;
        updates.hourly_rate = tutorData.hourly_rate ?? null;
        updates.experience_years = tutorData.experience_years ?? null;
        updates.subjects = subjects.length > 0 ? subjects : null;
        updates.certifications = certifications.length > 0 ? certifications : null;
      }

      const { error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('user_id', profile.user_id);

      if (error) throw error;

      await refreshProfile();
      toast({ title: 'Profile saved!', description: 'Your changes have been updated.' });
      navigate('/dashboard');
    } catch (err: unknown) {
      toast({ title: 'Save failed', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  if (!profile) return null;

  const form = isParent ? parentForm : tutorForm;
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = form as ReturnType<typeof useForm<ParentForm>> & ReturnType<typeof useForm<TutorForm>>;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="py-10">
        <div className="container max-w-2xl space-y-8">
          <div>
            <h1 className="text-3xl font-serif font-bold">Edit Profile</h1>
            <p className="text-muted-foreground mt-1">
              {isParent ? 'Keep your parent profile up to date.' : 'Showcase your tutoring experience to parents.'}
            </p>
          </div>

          <form onSubmit={handleSubmit(save as Parameters<typeof handleSubmit>[0])} className="space-y-8">
            <div className="bg-card border rounded-2xl p-6 space-y-4">
              <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">Photo</h2>
              <div className="flex items-center gap-5">
                <div className="relative group">
                  <Avatar className="h-20 w-20">
                    {avatarUrl && <AvatarImage src={avatarUrl} alt={profile.full_name} />}
                    <AvatarFallback className="bg-primary/10 text-primary text-xl font-bold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  {uploadingAvatar && (
                    <div className="absolute inset-0 bg-background/70 rounded-full flex items-center justify-center">
                      <Loader2 className="h-5 w-5 animate-spin text-primary" />
                    </div>
                  )}
                </div>
                <div className="space-y-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="gap-2"
                  >
                    <Camera className="h-4 w-4" />
                    {avatarUrl ? 'Change photo' : 'Upload photo'}
                  </Button>
                  <p className="text-xs text-muted-foreground">JPG, PNG or WebP · max 5 MB</p>
                </div>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleAvatarChange}
                />
              </div>
            </div>

            <div className="bg-card border rounded-2xl p-6 space-y-5">
              <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">Basic Info</h2>

              <div className="space-y-2">
                <Label htmlFor="full_name">Full name *</Label>
                <Input id="full_name" {...register('full_name')} placeholder="Jane Smith" />
                {errors.full_name && <p className="text-xs text-destructive">{errors.full_name.message}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone number</Label>
                  <Input id="phone" {...register('phone')} placeholder="+44 7700 000000" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="address">Location / Address</Label>
                  <Input id="address" {...register('address')} placeholder="London, UK" />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="bio">Bio</Label>
                <Textarea
                  id="bio"
                  {...register('bio')}
                  placeholder={isParent
                    ? 'Tell tutors a bit about your family and your child\'s learning needs…'
                    : 'Describe your teaching style, experience, and what makes you great…'}
                  rows={4}
                  className="resize-none"
                />
                {errors.bio && <p className="text-xs text-destructive">{errors.bio.message}</p>}
              </div>
            </div>

            {isParent ? (
              <div className="bg-card border rounded-2xl p-6 space-y-5">
                <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">Family Details</h2>
                <div className="space-y-2 max-w-xs">
                  <Label htmlFor="number_of_children">Number of children</Label>
                  <Input
                    id="number_of_children"
                    type="number"
                    min={0}
                    max={20}
                    {...(parentForm.register as typeof register)('number_of_children')}
                    placeholder="1"
                  />
                  {parentForm.formState.errors.number_of_children && (
                    <p className="text-xs text-destructive">{parentForm.formState.errors.number_of_children.message}</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-card border rounded-2xl p-6 space-y-5">
                <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">Tutoring Details</h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="hourly_rate">Hourly rate (£)</Label>
                    <Input
                      id="hourly_rate"
                      type="number"
                      min={0}
                      step={0.5}
                      {...(tutorForm.register as typeof register)('hourly_rate')}
                      placeholder="25"
                    />
                    {tutorForm.formState.errors.hourly_rate && (
                      <p className="text-xs text-destructive">{tutorForm.formState.errors.hourly_rate.message}</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="experience_years">Years of experience</Label>
                    <Input
                      id="experience_years"
                      type="number"
                      min={0}
                      max={60}
                      {...(tutorForm.register as typeof register)('experience_years')}
                      placeholder="3"
                    />
                    {tutorForm.formState.errors.experience_years && (
                      <p className="text-xs text-destructive">{tutorForm.formState.errors.experience_years.message}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <Label>Subjects you teach</Label>
                  <div className="flex flex-wrap gap-2 min-h-[2rem]">
                    {subjects.map(s => (
                      <Badge key={s} variant="secondary" className="gap-1 pr-1">
                        {s}
                        <button type="button" onClick={() => removeSubject(s)} className="hover:text-destructive transition-colors">
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {COMMON_SUBJECTS.filter(s => !subjects.includes(s)).map(s => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => addSubject(s)}
                        className="text-xs px-2.5 py-1 rounded-full border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                      >
                        + {s}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Input
                      value={subjectInput}
                      onChange={e => setSubjectInput(e.target.value)}
                      placeholder="Add a custom subject…"
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSubject(subjectInput); } }}
                      className="text-sm"
                    />
                    <Button type="button" variant="outline" size="icon" onClick={() => addSubject(subjectInput)} disabled={!subjectInput.trim()}>
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-3 border-t pt-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <Label>Certifications</Label>
                      <p className="text-xs text-muted-foreground mt-1">Upload PDF or image certificates.</p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-2"
                      onClick={() => certificationInputRef.current?.click()}
                      disabled={uploadingCertification}
                    >
                      {uploadingCertification ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                      Upload file
                    </Button>
                    <input
                      ref={certificationInputRef}
                      type="file"
                      accept="application/pdf,image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={handleCertificationUpload}
                    />
                  </div>

                  <div className="space-y-2">
                    {certifications.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No certifications uploaded yet.</p>
                    ) : (
                      certifications.map(item => {
                        const fileName = item.split('/').pop() || item;
                        const previewUrl = toCertificationPreviewUrl(item);
                        return (
                          <div key={item} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                            <p className="text-sm truncate">{fileName}</p>
                            <div className="flex items-center gap-2">
                              <Button type="button" variant="ghost" size="sm" asChild>
                                <a href={previewUrl} target="_blank" rel="noreferrer" className="gap-1.5">
                                  <ExternalLink className="h-3.5 w-3.5" /> Preview
                                </a>
                              </Button>
                              <Button type="button" variant="ghost" size="sm" onClick={() => removeCertification(item)} className="gap-1.5 text-destructive hover:text-destructive">
                                <Trash2 className="h-3.5 w-3.5" /> Remove
                              </Button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-2">
              <Button type="button" variant="ghost" onClick={() => navigate('/dashboard')}>Cancel</Button>
              <Button type="submit" disabled={saving} className="min-w-[120px] gap-2">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                {saving ? 'Saving…' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </div>
      </main>
      <Footer />
    </div>
  );
}
