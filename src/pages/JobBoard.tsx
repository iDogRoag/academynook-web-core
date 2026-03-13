import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Search, Briefcase, MapPin, Users, DollarSign } from 'lucide-react';

interface JobPosting {
  id: string;
  group_id: string;
  title: string;
  subject: string;
  description: string | null;
  location: string | null;
  desired_rate: number | null;
  group_size: number;
  status: string;
  created_at: string;
  group_subject: string;
}

export default function JobBoard() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const fetchJobs = async () => {
      setLoading(true);
      const { data: jobRows } = await supabase
        .from('job_postings')
        .select('*')
        .eq('status', 'open')
        .order('created_at', { ascending: false });

      if (!jobRows) { setLoading(false); return; }

      const groupIds = [...new Set(jobRows.map(j => j.group_id))];
      const { data: groups } = await supabase
        .from('groups')
        .select('id, subject')
        .in('id', groupIds.length > 0 ? groupIds : ['none']);

      const groupMap = new Map((groups ?? []).map(g => [g.id, g.subject]));

      setJobs(jobRows.map(j => ({
        ...j,
        group_subject: groupMap.get(j.group_id) ?? 'Unknown',
      })));
      setLoading(false);
    };
    fetchJobs();
  }, []);

  const filtered = jobs.filter(j => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return j.title.toLowerCase().includes(q) || j.subject.toLowerCase().includes(q) || (j.location ?? '').toLowerCase().includes(q);
  });

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main>
        <section className="py-12 bg-secondary/50">
          <div className="container space-y-6">
            <div>
              <h1 className="text-3xl md:text-4xl font-serif text-foreground">Tutoring Jobs</h1>
              <p className="text-muted-foreground mt-2">Browse open positions posted by study groups</p>
            </div>
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search by subject or location…" className="pl-10" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
          </div>
        </section>

        <section className="py-12">
          <div className="container">
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="bg-card border rounded-2xl p-6 space-y-4">
                    <Skeleton className="h-6 w-48" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-9 w-32" />
                  </div>
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-16 space-y-3">
                <Briefcase className="h-12 w-12 mx-auto text-muted-foreground/30" />
                <p className="text-muted-foreground">No open jobs right now. Check back soon!</p>
              </div>
            ) : (
              <>
                <p className="text-sm text-muted-foreground mb-6">{filtered.length} open position{filtered.length !== 1 ? 's' : ''}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {filtered.map(job => (
                    <div key={job.id} className="bg-card border rounded-2xl p-6 space-y-4 hover:shadow-md hover:shadow-primary/5 hover:-translate-y-0.5 transition-all duration-200">
                      <div>
                        <h3 className="font-semibold text-lg">{job.title}</h3>
                        {job.description && <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{job.description}</p>}
                      </div>
                      <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                        <Badge variant="secondary">{job.subject}</Badge>
                        {job.location && (
                          <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{job.location}</span>
                        )}
                        <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{job.group_size} students</span>
                        {job.desired_rate && (
                          <span className="flex items-center gap-1"><DollarSign className="h-3.5 w-3.5" />R{job.desired_rate}/hr</span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs text-muted-foreground">
                          {new Date(job.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                        </p>
                        <Button size="sm" asChild>
                          <Link to={`/jobs/${job.id}`}>View & Apply</Link>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
