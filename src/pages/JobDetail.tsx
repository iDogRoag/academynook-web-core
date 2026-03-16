import { useCallback, useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { useVerificationStatus } from '@/components/TutorVerification';
import {
  ArrowLeft, Briefcase, MapPin, Users, DollarSign, Loader2,
  Check, X, Send, Clock, ShieldAlert,
} from 'lucide-react';

interface JobInfo {
  id: string;
  group_id: string;
  posted_by: string;
  title: string;
  subject: string;
  description: string | null;
  location: string | null;
  desired_rate: number | null;
  group_size: number;
  status: string;
  created_at: string;
}

interface ApplicationInfo {
  id: string;
  tutor_id: string;
  proposal: string;
  availability: string | null;
  proposed_rate: number | null;
  status: string;
  created_at: string;
  tutor_name: string;
  avatar_url: string | null;
}

const initials = (n: string) => n.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

export default function JobDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { isVerified, loading: verificationLoading } = useVerificationStatus();

  const [job, setJob] = useState<JobInfo | null>(null);
  const [applications, setApplications] = useState<ApplicationInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [isLeader, setIsLeader] = useState(false);
  const [isTutor, setIsTutor] = useState(false);
  const [myApp, setMyApp] = useState<ApplicationInfo | null>(null);

  // Apply form
  const [showForm, setShowForm] = useState(false);
  const [proposal, setProposal] = useState('');
  const [availability, setAvailability] = useState('');
  const [proposedRate, setProposedRate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!id) return;
    setLoading(true);

    const { data: jobData } = await supabase
      .from('job_postings').select('*').eq('id', id).single();
    if (!jobData) { setLoading(false); return; }
    setJob(jobData as JobInfo);

    // Check if current user is group leader
    if (user) {
      const { data: group } = await supabase
        .from('groups').select('leader_id').eq('id', jobData.group_id).single();
      setIsLeader(group?.leader_id === user.id);

      const { data: profile } = await supabase
        .from('profiles').select('user_type').eq('user_id', user.id).single();
      setIsTutor(profile?.user_type === 'tutor');
    }

    // Fetch applications (visible to leader and own tutor)
    const { data: apps } = await supabase
      .from('job_applications').select('*').eq('job_id', id).order('created_at', { ascending: false });

    if (apps && apps.length > 0) {
      const tutorIds = apps.map(a => a.tutor_id);
      const { data: profiles } = await supabase
        .from('profiles').select('user_id, full_name, avatar_url').in('user_id', tutorIds);
      const pMap = new Map((profiles ?? []).map(p => [p.user_id, p]));

      const enriched = apps.map(a => ({
        ...a,
        tutor_name: pMap.get(a.tutor_id)?.full_name ?? 'Unknown',
        avatar_url: pMap.get(a.tutor_id)?.avatar_url ?? null,
      }));
      setApplications(enriched);
      if (user) setMyApp(enriched.find(a => a.tutor_id === user.id) ?? null);
    } else {
      setApplications([]);
    }

    setLoading(false);
  }, [id, user]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleApply = async () => {
    if (!user || !job) return;
    setSubmitting(true);
    try {
      const { error } = await supabase.from('job_applications').insert({
        job_id: job.id,
        tutor_id: user.id,
        proposal,
        availability: availability || null,
        proposed_rate: proposedRate ? parseFloat(proposedRate) : null,
      });
      if (error) throw error;
      toast({ title: 'Application submitted!', description: 'The group leader will review your proposal.' });
      setShowForm(false);
      await fetchData();
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err as Error).message, variant: 'destructive' });
    } finally { setSubmitting(false); }
  };

  const updateAppStatus = async (appId: string, status: 'accepted' | 'rejected') => {
    setActionLoading(appId);
    try {
      const { error } = await supabase.from('job_applications').update({ status }).eq('id', appId);
      if (error) throw error;

      // If accepted, close the job
      if (status === 'accepted' && job) {
        await supabase.from('job_postings').update({ status: 'filled' }).eq('id', job.id);
      }

      toast({ title: status === 'accepted' ? 'Tutor hired!' : 'Application declined.' });
      await fetchData();
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err as Error).message, variant: 'destructive' });
    } finally { setActionLoading(null); }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="py-10"><div className="container max-w-3xl space-y-6">
          <Skeleton className="h-6 w-32" /><Skeleton className="h-10 w-64" /><Skeleton className="h-40 w-full" />
        </div></main>
        <Footer />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="py-20"><div className="container text-center space-y-4">
          <h1 className="text-2xl font-serif font-bold">Job Not Found</h1>
          <Button asChild variant="outline"><Link to="/jobs"><ArrowLeft className="h-4 w-4 mr-2" /> Back to Jobs</Link></Button>
        </div></main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="py-10">
        <div className="container max-w-3xl space-y-8">
          <Link to="/jobs" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="h-4 w-4" /> Back to jobs
          </Link>

          {/* Job details */}
          <div className="bg-card border rounded-2xl p-6 md:p-8 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2">
                <h1 className="text-2xl md:text-3xl font-serif font-bold">{job.title}</h1>
                <Badge variant="secondary">{job.subject}</Badge>
              </div>
              <Badge variant={job.status === 'open' ? 'default' : 'outline'} className="shrink-0 capitalize">
                {job.status}
              </Badge>
            </div>

            {job.description && <p className="text-muted-foreground leading-relaxed">{job.description}</p>}

            <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
              {job.location && <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" />{job.location}</span>}
              <span className="flex items-center gap-1.5"><Users className="h-4 w-4" />{job.group_size} students</span>
              {job.desired_rate && <span className="flex items-center gap-1.5"><DollarSign className="h-4 w-4" />R{job.desired_rate}/hr</span>}
              <span className="flex items-center gap-1.5">
                <Briefcase className="h-4 w-4" />
                Posted {new Date(job.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            </div>

            {/* Apply button for tutors */}
            {isTutor && job.status === 'open' && !myApp && !showForm && (
              isVerified ? (
                <Button onClick={() => setShowForm(true)} className="gap-2">
                  <Send className="h-4 w-4" /> Apply Now
                </Button>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200">
                    <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-amber-800">Verification Required</p>
                      <p className="text-xs text-amber-600 mt-0.5">
                        You need to upload and get your degree and background check documents approved before applying to jobs.
                      </p>
                    </div>
                  </div>
                  <Button variant="outline" onClick={() => navigate('/profile')} className="gap-2">
                    <ShieldAlert className="h-4 w-4" /> Complete Verification
                  </Button>
                </div>
              )
            )}
            {myApp && (
              <Badge variant="secondary" className="gap-1.5 px-4 py-2 text-sm">
                <Clock className="h-4 w-4" /> Application {myApp.status}
              </Badge>
            )}
          </div>

          {/* Application form */}
          {showForm && (
            <div className="bg-card border rounded-2xl p-6 space-y-5">
              <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">Your Application</h2>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Proposal *</Label>
                  <Textarea value={proposal} onChange={e => setProposal(e.target.value)}
                    placeholder="Describe your approach, relevant experience, and why you're a good fit…" rows={4} className="resize-none" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Availability</Label>
                    <Input value={availability} onChange={e => setAvailability(e.target.value)} placeholder="e.g. Weekday evenings" />
                  </div>
                  <div className="space-y-2">
                    <Label>Proposed Rate (R/hr)</Label>
                    <Input type="number" value={proposedRate} onChange={e => setProposedRate(e.target.value)} placeholder="e.g. 250" />
                  </div>
                </div>
                <div className="flex gap-3 justify-end">
                  <Button variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
                  <Button onClick={handleApply} disabled={!proposal.trim() || submitting} className="gap-2">
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    Submit Application
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Applications list (leader view) */}
          {isLeader && applications.length > 0 && (
            <div className="bg-card border rounded-2xl p-6 space-y-5">
              <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">
                Applications ({applications.length})
              </h2>
              <div className="space-y-4">
                {applications.map(app => (
                  <div key={app.id} className="border rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-9 w-9">
                        {app.avatar_url && <AvatarImage src={app.avatar_url} />}
                        <AvatarFallback className="bg-primary/10 text-primary text-sm">{initials(app.tutor_name)}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{app.tutor_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {app.proposed_rate && `R${app.proposed_rate}/hr · `}
                          {app.availability ?? 'Flexible'}
                        </p>
                      </div>
                      <Badge variant={app.status === 'pending' ? 'secondary' : app.status === 'accepted' ? 'default' : 'outline'} className="capitalize">
                        {app.status}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">{app.proposal}</p>
                    {app.status === 'pending' && (
                      <div className="flex gap-2 justify-end">
                        <Button size="sm" variant="outline" className="gap-1 text-primary"
                          onClick={() => updateAppStatus(app.id, 'accepted')} disabled={actionLoading === app.id}>
                          {actionLoading === app.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />} Hire
                        </Button>
                        <Button size="sm" variant="ghost" className="gap-1 text-destructive"
                          onClick={() => updateAppStatus(app.id, 'rejected')} disabled={actionLoading === app.id}>
                          {actionLoading === app.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <X className="h-3 w-3" />} Decline
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
