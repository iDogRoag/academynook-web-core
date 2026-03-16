import { useCallback, useEffect, useRef, useState } from 'react';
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
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import {
  Camera, Loader2, Plus, X, CheckCircle, Upload,
  ExternalLink, Trash2, FileText, AlertCircle, CloudUpload, ShieldCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import TutorVerification from '@/components/TutorVerification';
import AddressFields from '@/components/AddressFields';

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

// ── Types ──────────────────────────────────────────────────────────────────
type UploadStatus = 'queued' | 'uploading' | 'done' | 'error';

interface UploadEntry {
  id: string;           // temp id
  fileName: string;
  progress: number;     // 0–100
  status: UploadStatus;
  storagePath?: string; // set on success
  error?: string;
}

const COMMON_SUBJECTS = [
  'Mathematics', 'English', 'Science', 'Physics', 'Chemistry', 'Biology',
  'History', 'Geography', 'French', 'Spanish', 'Art', 'Music', 'Computer Science',
];

const ALLOWED_CERT_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_CERT_SIZE = 10 * 1024 * 1024; // 10 MB

const sanitizeFileName = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, '_');

const toCertPreviewUrl = (pathOrUrl: string) => {
  if (pathOrUrl.startsWith('http')) return pathOrUrl;
  const { data } = supabase.storage.from('certifications').getPublicUrl(pathOrUrl);
  return data.publicUrl;
};

// ── Upload one file via XHR for real progress ──────────────────────────────
function uploadCertificationXHR(
  path: string,
  file: File,
  token: string,
  supabaseUrl: string,
  onProgress: (pct: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const url = `${supabaseUrl}/storage/v1/object/certifications/${path}`;
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('x-upsert', 'false');
    // content-type handled by FormData boundary
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else {
        try { reject(new Error(JSON.parse(xhr.responseText)?.error || 'Upload failed')); }
        catch { reject(new Error('Upload failed')); }
      }
    };
    xhr.onerror = () => reject(new Error('Network error'));
    const form = new FormData();
    form.append('', file, file.name);
    xhr.send(form);
  });
}

export default function EditProfile() {
  const { profile, user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const certInputRef = useRef<HTMLInputElement>(null);

  const isParent = profile?.user_type === 'parent';

  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile?.avatar_url ?? null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [subjects, setSubjects] = useState<string[]>(profile?.subjects ?? []);
  const [subjectInput, setSubjectInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [addressFields, setAddressFields] = useState({
    street: profile?.street ?? '',
    city: profile?.city ?? '',
    state: profile?.state ?? '',
    zipCode: profile?.zip_code ?? '',
  });

  // Saved certifications (already persisted in profile)
  const [savedCerts, setSavedCerts] = useState<string[]>(profile?.certifications ?? []);
  // Active upload queue
  const [uploads, setUploads] = useState<UploadEntry[]>([]);

  const initials = profile?.full_name
    ? profile.full_name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : '??';

  // ── Forms ────────────────────────────────────────────────────────────────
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

  useEffect(() => {
    if (!profile) return;
    const base = {
      full_name: profile.full_name ?? '',
      phone: profile.phone ?? '',
      address: profile.address ?? '',
      bio: profile.bio ?? '',
    };
    if (isParent) parentForm.reset({ ...base, number_of_children: profile.number_of_children ?? undefined });
    else tutorForm.reset({ ...base, hourly_rate: profile.hourly_rate ?? undefined, experience_years: profile.experience_years ?? undefined });
    setAvatarUrl(profile.avatar_url ?? null);
    setSubjects(profile.subjects ?? []);
    setSavedCerts(profile.certifications ?? []);
    setAddressFields({
      street: profile.street ?? '',
      city: profile.city ?? '',
      state: profile.state ?? '',
      zipCode: profile.zip_code ?? '',
    });
  }, [profile]);

  // ── Avatar ───────────────────────────────────────────────────────────────
  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: 'File too large', description: 'Avatar must be under 5 MB.', variant: 'destructive' });
      return;
    }
    setUploadingAvatar(true);
    try {
      const ext = file.name.split('.').pop();
      const path = `${user.id}/avatar.${ext}`;
      const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from('avatars').getPublicUrl(path);
      setAvatarUrl(`${data.publicUrl}?t=${Date.now()}`);
    } catch (err: unknown) {
      toast({ title: 'Upload failed', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  // ── Certifications ───────────────────────────────────────────────────────
  const processFiles = useCallback(async (files: File[]) => {
    if (!user) return;

    // Validate & create initial queue entries
    const valid: Array<{ file: File; entry: UploadEntry }> = [];
    for (const file of files) {
      if (!ALLOWED_CERT_TYPES.includes(file.type)) {
        toast({ title: `${file.name}: invalid type`, description: 'Use PDF, JPG, PNG, or WebP.', variant: 'destructive' });
        continue;
      }
      if (file.size > MAX_CERT_SIZE) {
        toast({ title: `${file.name}: too large`, description: 'Max 10 MB per file.', variant: 'destructive' });
        continue;
      }
      const entry: UploadEntry = { id: crypto.randomUUID(), fileName: file.name, progress: 0, status: 'queued' };
      valid.push({ file, entry });
    }

    if (!valid.length) return;

    setUploads(prev => [...valid.map(v => v.entry), ...prev]);

    // Get auth token once
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token ?? '';
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;

    // Upload in parallel
    await Promise.all(valid.map(async ({ file, entry }) => {
      const updateEntry = (patch: Partial<UploadEntry>) =>
        setUploads(prev => prev.map(u => u.id === entry.id ? { ...u, ...patch } : u));

      updateEntry({ status: 'uploading', progress: 0 });
      try {
        const safeName = sanitizeFileName(file.name);
        const path = `${user.id}/certifications/${Date.now()}-${safeName}`;
        await uploadCertificationXHR(path, file, token, supabaseUrl, (pct) => updateEntry({ progress: pct }));
        updateEntry({ status: 'done', progress: 100, storagePath: path });
        setSavedCerts(prev => [path, ...prev]);
      } catch (err: unknown) {
        updateEntry({ status: 'error', error: (err as Error).message });
      }
    }));
  }, [user, toast]);

  const handleCertInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    processFiles(files);
    if (certInputRef.current) certInputRef.current.value = '';
  };

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    processFiles(Array.from(e.dataTransfer.files));
  }, [processFiles]);

  const dismissUpload = (id: string) =>
    setUploads(prev => prev.filter(u => u.id !== id));

  const removeSavedCert = async (path: string) => {
    if (!path.startsWith('http')) {
      const { error } = await supabase.storage.from('certifications').remove([path]);
      if (error) { toast({ title: 'Could not remove file', description: error.message, variant: 'destructive' }); return; }
    }
    setSavedCerts(prev => prev.filter(c => c !== path));
  };

  // ── Subjects ─────────────────────────────────────────────────────────────
  const addSubject = (s: string) => { const t = s.trim(); if (t && !subjects.includes(t)) setSubjects(prev => [...prev, t]); setSubjectInput(''); };
  const removeSubject = (s: string) => setSubjects(prev => prev.filter(x => x !== s));

  // ── Save ─────────────────────────────────────────────────────────────────
  const save = async (data: ParentForm | TutorForm) => {
    if (!profile?.user_id) return;
    setSaving(true);
    try {
      const updates: Record<string, unknown> = {
        full_name: data.full_name,
        phone: (data.phone as string) || null,
        address: (data.address as string) || null,
        street: addressFields.street || null,
        city: addressFields.city || null,
        state: addressFields.state || null,
        zip_code: addressFields.zipCode || null,
        bio: (data.bio as string) || null,
        avatar_url: avatarUrl,
        updated_at: new Date().toISOString(),
      };
      if (isParent) {
        updates.number_of_children = (data as ParentForm).number_of_children ?? null;
      } else {
        const t = data as TutorForm;
        updates.hourly_rate = t.hourly_rate ?? null;
        updates.experience_years = t.experience_years ?? null;
        updates.subjects = subjects.length ? subjects : null;
        updates.certifications = savedCerts.length ? savedCerts : null;
      }
      const { error } = await supabase.from('profiles').update(updates).eq('user_id', profile.user_id);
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
  const { register, handleSubmit, formState: { errors } } =
    form as ReturnType<typeof useForm<ParentForm>> & ReturnType<typeof useForm<TutorForm>>;

  const hasActiveUploads = uploads.some(u => u.status === 'uploading');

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

            {/* ── Photo ── */}
            <div className="bg-card border rounded-2xl p-6 space-y-4">
              <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">Photo</h2>
              <div className="flex items-center gap-5">
                <div className="relative">
                  <Avatar className="h-20 w-20">
                    {avatarUrl && <AvatarImage src={avatarUrl} alt={profile.full_name} />}
                    <AvatarFallback className="bg-primary/10 text-primary text-xl font-bold">{initials}</AvatarFallback>
                  </Avatar>
                  {uploadingAvatar && (
                    <div className="absolute inset-0 bg-background/70 rounded-full flex items-center justify-center">
                      <Loader2 className="h-5 w-5 animate-spin text-primary" />
                    </div>
                  )}
                </div>
                <div className="space-y-1">
                  <Button type="button" variant="outline" size="sm" onClick={() => avatarInputRef.current?.click()} disabled={uploadingAvatar} className="gap-2">
                    <Camera className="h-4 w-4" />
                    {avatarUrl ? 'Change photo' : 'Upload photo'}
                  </Button>
                  <p className="text-xs text-muted-foreground">JPG, PNG or WebP · max 5 MB</p>
                </div>
                <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleAvatarChange} />
              </div>
            </div>

            {/* ── Basic Info ── */}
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
                    ? "Tell tutors about your family and your child's learning needs…"
                    : 'Describe your teaching style, experience, and what makes you great…'}
                  rows={4}
                  className="resize-none"
                />
                {errors.bio && <p className="text-xs text-destructive">{errors.bio.message}</p>}
              </div>
            </div>

            {/* ── Role-specific ── */}
            {isParent ? (
              <div className="bg-card border rounded-2xl p-6 space-y-5">
                <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">Family Details</h2>
                <div className="space-y-2 max-w-xs">
                  <Label htmlFor="number_of_children">Number of children</Label>
                  <Input id="number_of_children" type="number" min={0} max={20} {...(parentForm.register as typeof register)('number_of_children')} placeholder="1" />
                  {parentForm.formState.errors.number_of_children && <p className="text-xs text-destructive">{parentForm.formState.errors.number_of_children.message}</p>}
                </div>
              </div>
            ) : (
              <div className="bg-card border rounded-2xl p-6 space-y-5">
                <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">Tutoring Details</h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="hourly_rate">Hourly rate (£)</Label>
                    <Input id="hourly_rate" type="number" min={0} step={0.5} {...(tutorForm.register as typeof register)('hourly_rate')} placeholder="25" />
                    {tutorForm.formState.errors.hourly_rate && <p className="text-xs text-destructive">{tutorForm.formState.errors.hourly_rate.message}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="experience_years">Years of experience</Label>
                    <Input id="experience_years" type="number" min={0} max={60} {...(tutorForm.register as typeof register)('experience_years')} placeholder="3" />
                    {tutorForm.formState.errors.experience_years && <p className="text-xs text-destructive">{tutorForm.formState.errors.experience_years.message}</p>}
                  </div>
                </div>

                {/* Subjects */}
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
                      <button key={s} type="button" onClick={() => addSubject(s)} className="text-xs px-2.5 py-1 rounded-full border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary transition-colors">
                        + {s}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Input value={subjectInput} onChange={e => setSubjectInput(e.target.value)} placeholder="Add a custom subject…" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSubject(subjectInput); } }} className="text-sm" />
                    <Button type="button" variant="outline" size="icon" onClick={() => addSubject(subjectInput)} disabled={!subjectInput.trim()}>
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* ── Certifications ── */}
                <div className="space-y-4 border-t pt-5">
                  <div>
                    <Label>Certifications</Label>
                    <p className="text-xs text-muted-foreground mt-1">PDF, JPG, PNG or WebP · max 10 MB each</p>
                  </div>

                  {/* Drop zone */}
                  <div
                    onDragOver={e => { e.preventDefault(); setIsDragOver(true); }}
                    onDragLeave={() => setIsDragOver(false)}
                    onDrop={handleDrop}
                    onClick={() => certInputRef.current?.click()}
                    className={cn(
                      'relative cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition-colors',
                      isDragOver
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:border-primary/50 hover:bg-muted/40',
                    )}
                  >
                    <div className="flex flex-col items-center gap-2 pointer-events-none">
                      <div className={cn('h-12 w-12 rounded-full flex items-center justify-center transition-colors', isDragOver ? 'bg-primary/15' : 'bg-muted')}>
                        <CloudUpload className={cn('h-6 w-6 transition-colors', isDragOver ? 'text-primary' : 'text-muted-foreground')} />
                      </div>
                      <p className="text-sm font-medium">
                        {isDragOver ? 'Drop files here' : 'Drag & drop or click to browse'}
                      </p>
                      <p className="text-xs text-muted-foreground">Upload multiple files at once</p>
                    </div>
                    <input ref={certInputRef} type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={handleCertInput} />
                  </div>

                  {/* Active upload queue */}
                  {uploads.length > 0 && (
                    <div className="space-y-2">
                      {uploads.map(u => (
                        <div key={u.id} className="flex items-center gap-3 rounded-lg border p-3">
                          <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm truncate">{u.fileName}</p>
                              {u.status === 'queued' && <Badge variant="secondary" className="shrink-0 text-xs">Queued</Badge>}
                              {u.status === 'uploading' && (
                                <Badge variant="outline" className="shrink-0 text-xs gap-1 text-primary border-primary/30 bg-primary/5">
                                  <Loader2 className="h-3 w-3 animate-spin" /> Uploading
                                </Badge>
                              )}
                              {u.status === 'done' && (
                                <Badge className="shrink-0 text-xs gap-1 bg-success/10 text-success border-success/20 hover:bg-success/10">
                                  <CheckCircle className="h-3 w-3" /> Done
                                </Badge>
                              )}
                              {u.status === 'error' && (
                                <Badge variant="destructive" className="shrink-0 text-xs gap-1">
                                  <AlertCircle className="h-3 w-3" /> Failed
                                </Badge>
                              )}
                            </div>
                            {u.status === 'uploading' && <Progress value={u.progress} className="h-1.5" />}
                            {u.status === 'error' && <p className="text-xs text-destructive">{u.error}</p>}
                          </div>
                          {(u.status === 'done' || u.status === 'error') && (
                            <button type="button" onClick={() => dismissUpload(u.id)} className="shrink-0 text-muted-foreground hover:text-foreground transition-colors">
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Saved certifications */}
                  {savedCerts.length === 0 && uploads.length === 0 && (
                    <p className="text-sm text-muted-foreground">No certifications uploaded yet.</p>
                  )}
                  {savedCerts.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Saved</p>
                      {savedCerts.map(item => {
                        const fileName = item.split('/').pop() ?? item;
                        return (
                          <div key={item} className="flex items-center gap-3 rounded-lg border p-3">
                            <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                            <p className="text-sm truncate flex-1">{fileName}</p>
                            <div className="flex items-center gap-1 shrink-0">
                              <Button type="button" variant="ghost" size="sm" asChild>
                                <a href={toCertPreviewUrl(item)} target="_blank" rel="noreferrer" className="gap-1.5">
                                  <ExternalLink className="h-3.5 w-3.5" /> Preview
                                </a>
                              </Button>
                              <Button type="button" variant="ghost" size="sm" onClick={() => removeSavedCert(item)} className="gap-1.5 text-destructive hover:text-destructive">
                                <Trash2 className="h-3.5 w-3.5" /> Remove
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── Verification (Tutor only) ── */}
            {!isParent && (
              <div className="bg-card border rounded-2xl p-6 space-y-5">
                <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4" /> Verification Documents
                </h2>
                <p className="text-xs text-muted-foreground">
                  Upload your qualifications and background check to get verified and apply to tutoring jobs.
                </p>
                <TutorVerification />
              </div>
            )}

            {/* ── Actions ── */}
            <div className="flex items-center justify-between gap-3 pt-2">
              <Button type="button" variant="ghost" onClick={() => navigate('/dashboard')}>Cancel</Button>
              <Button type="submit" disabled={saving || hasActiveUploads} className="min-w-[120px] gap-2">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                {hasActiveUploads ? 'Uploading…' : saving ? 'Saving…' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </div>
      </main>
      <Footer />
    </div>
  );
}
