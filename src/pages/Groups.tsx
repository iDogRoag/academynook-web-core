import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Search, Plus, Users, Calendar, BookOpen } from 'lucide-react';

interface GroupData {
  id: string;
  creator_id: string;
  subject: string;
  description: string | null;
  schedule: string | null;
  max_members: number;
  created_at: string;
  memberCount: number;
  creatorName: string;
}

export default function Groups() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [groups, setGroups] = useState<GroupData[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const fetchGroups = async () => {
      setLoading(true);

      const { data: groupRows, error } = await supabase
        .from('groups')
        .select('*')
        .order('created_at', { ascending: false });

      if (error || !groupRows) {
        console.error('Error fetching groups:', error);
        setLoading(false);
        return;
      }

      // Fetch member counts
      const { data: members } = await supabase
        .from('group_members')
        .select('group_id, status')
        .eq('status', 'accepted');

      const countMap = new Map<string, number>();
      (members ?? []).forEach(m => {
        countMap.set(m.group_id, (countMap.get(m.group_id) ?? 0) + 1);
      });

      // Fetch creator profiles
      const creatorIds = [...new Set(groupRows.map(g => g.creator_id))];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, full_name')
        .in('user_id', creatorIds);

      const profileMap = new Map(
        (profiles ?? []).map(p => [p.user_id, p.full_name])
      );

      setGroups(groupRows.map(g => ({
        ...g,
        memberCount: countMap.get(g.id) ?? 0,
        creatorName: profileMap.get(g.creator_id) ?? 'Unknown',
      })));
      setLoading(false);
    };

    fetchGroups();
  }, []);

  const filtered = groups.filter(g => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return g.subject.toLowerCase().includes(q) || (g.description ?? '').toLowerCase().includes(q);
  });

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main>
        <section className="py-12 bg-secondary/50">
          <div className="container space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h1 className="text-3xl md:text-4xl font-serif text-foreground">Study Groups</h1>
                <p className="text-muted-foreground mt-2">Join a group or create your own</p>
              </div>
              {user && (
                <Button onClick={() => navigate('/groups/new')} className="gap-2 shrink-0">
                  <Plus className="h-4 w-4" /> Create Group
                </Button>
              )}
            </div>
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by subject…"
                className="pl-10"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
          </div>
        </section>

        <section className="py-12">
          <div className="container">
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="bg-card border rounded-2xl p-6 space-y-4">
                    <Skeleton className="h-6 w-40" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-9 w-full" />
                  </div>
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-16 space-y-3">
                <BookOpen className="h-12 w-12 mx-auto text-muted-foreground/30" />
                <p className="text-muted-foreground">No groups found. Be the first to create one!</p>
                {user && (
                  <Button variant="outline" onClick={() => navigate('/groups/new')}>
                    <Plus className="h-4 w-4 mr-2" /> Create Group
                  </Button>
                )}
              </div>
            ) : (
              <>
                <p className="text-sm text-muted-foreground mb-6">{filtered.length} group{filtered.length !== 1 ? 's' : ''} found</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filtered.map(g => (
                    <div key={g.id} className="bg-card border rounded-2xl p-6 space-y-4 hover:shadow-md hover:shadow-primary/5 hover:-translate-y-0.5 transition-all duration-200">
                      <div>
                        <h3 className="font-semibold text-lg">{g.subject}</h3>
                        {g.description && (
                          <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{g.description}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5" />
                          {g.memberCount}/{g.max_members} members
                        </span>
                        {g.schedule && (
                          <span className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5" />
                            {g.schedule}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs text-muted-foreground">by {g.creatorName}</p>
                        <Button size="sm" asChild>
                          <Link to={`/groups/${g.id}`}>View Group</Link>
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
