import { useCallback, useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import {
  ArrowLeft, Users, Calendar, BookOpen, UserPlus, Check, X, Clock,
  LogOut, Loader2, Shield,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface GroupInfo {
  id: string;
  creator_id: string;
  subject: string;
  description: string | null;
  schedule: string | null;
  max_members: number;
  created_at: string;
}

interface MemberInfo {
  id: string;
  user_id: string;
  status: string;
  joined_at: string;
  full_name: string;
  avatar_url: string | null;
  user_type: string;
}

const initials = (name: string) =>
  name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

export default function GroupDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [group, setGroup] = useState<GroupInfo | null>(null);
  const [members, setMembers] = useState<MemberInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null); // member id being processed

  const myId = user?.id;
  const isCreator = group?.creator_id === myId;
  const myMembership = members.find(m => m.user_id === myId);
  const acceptedMembers = members.filter(m => m.status === 'accepted');
  const pendingMembers = members.filter(m => m.status === 'pending');
  const isFull = acceptedMembers.length >= (group?.max_members ?? 0);

  const fetchData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);

    const { data: groupData, error: groupErr } = await supabase
      .from('groups')
      .select('*')
      .eq('id', id)
      .single();

    if (groupErr || !groupData) {
      setError('Group not found');
      setLoading(false);
      return;
    }
    setGroup(groupData as GroupInfo);

    // Fetch all members (including pending)
    const { data: memberRows } = await supabase
      .from('group_members')
      .select('*')
      .eq('group_id', id)
      .order('joined_at', { ascending: true });

    if (memberRows && memberRows.length > 0) {
      const userIds = memberRows.map(m => m.user_id);
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, full_name, avatar_url, user_type')
        .in('user_id', userIds);

      const profileMap = new Map(
        (profiles ?? []).map(p => [p.user_id, p])
      );

      setMembers(memberRows.map(m => ({
        ...m,
        full_name: profileMap.get(m.user_id)?.full_name ?? 'Unknown',
        avatar_url: profileMap.get(m.user_id)?.avatar_url ?? null,
        user_type: profileMap.get(m.user_id)?.user_type ?? 'parent',
      })));
    } else {
      setMembers([]);
    }

    setLoading(false);
  }, [id]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // ── Actions ────────────────────────────────────────────────────────────
  const requestJoin = async () => {
    if (!myId || !group) return;
    setActionLoading('join');
    try {
      const { error } = await supabase.from('group_members').insert({
        group_id: group.id,
        user_id: myId,
        status: 'pending',
      });
      if (error) throw error;
      toast({ title: 'Request sent!', description: 'The group creator will review your request.' });
      await fetchData();
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setActionLoading(null);
    }
  };

  const updateMemberStatus = async (memberId: string, status: 'accepted' | 'rejected') => {
    setActionLoading(memberId);
    try {
      if (status === 'rejected') {
        // Remove the member row entirely
        const { error } = await supabase.from('group_members').delete().eq('id', memberId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('group_members').update({ status }).eq('id', memberId);
        if (error) throw error;
      }
      toast({ title: status === 'accepted' ? 'Member accepted!' : 'Request declined.' });
      await fetchData();
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setActionLoading(null);
    }
  };

  const leaveGroup = async () => {
    if (!myMembership) return;
    setActionLoading('leave');
    try {
      const { error } = await supabase.from('group_members').delete().eq('id', myMembership.id);
      if (error) throw error;
      toast({ title: 'You left the group.' });
      await fetchData();
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setActionLoading(null);
    }
  };

  // ── Loading / Error states ─────────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="py-10">
          <div className="container max-w-3xl space-y-6">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (error || !group) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="py-20">
          <div className="container text-center space-y-4">
            <h1 className="text-2xl font-serif font-bold">Group Not Found</h1>
            <p className="text-muted-foreground">This group doesn't exist or has been removed.</p>
            <Button asChild variant="outline">
              <Link to="/groups"><ArrowLeft className="h-4 w-4 mr-2" /> Back to Groups</Link>
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="py-10">
        <div className="container max-w-3xl space-y-8">
          <Link to="/groups" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="h-4 w-4" /> Back to groups
          </Link>

          {/* ── Header card ── */}
          <div className="bg-card border rounded-2xl p-6 md:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div className="space-y-2">
                <h1 className="text-2xl md:text-3xl font-serif font-bold">{group.subject}</h1>
                {group.description && (
                  <p className="text-muted-foreground leading-relaxed">{group.description}</p>
                )}
              </div>
              <Badge variant="outline" className="shrink-0 gap-1.5 text-sm px-3 py-1.5">
                <Users className="h-3.5 w-3.5" />
                {acceptedMembers.length}/{group.max_members}
              </Badge>
            </div>

            <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
              {group.schedule && (
                <span className="flex items-center gap-1.5">
                  <Calendar className="h-4 w-4" /> {group.schedule}
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <BookOpen className="h-4 w-4" /> Created {new Date(group.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            </div>

            {/* ── Action buttons ── */}
            <div className="flex flex-wrap gap-3 pt-1">
              {!myId ? (
                <Button onClick={() => navigate('/login')}>Log in to join</Button>
              ) : !myMembership ? (
                <Button onClick={requestJoin} disabled={isFull || actionLoading === 'join'} className="gap-2">
                  {actionLoading === 'join' ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                  {isFull ? 'Group Full' : 'Request to Join'}
                </Button>
              ) : myMembership.status === 'pending' ? (
                <Badge variant="secondary" className="gap-1.5 px-4 py-2 text-sm">
                  <Clock className="h-4 w-4" /> Join request pending
                </Badge>
              ) : isCreator ? (
                <Badge className="gap-1.5 px-4 py-2 text-sm bg-primary/10 text-primary border-primary/20 hover:bg-primary/10">
                  <Shield className="h-4 w-4" /> You created this group
                </Badge>
              ) : (
                <Button variant="outline" onClick={leaveGroup} disabled={actionLoading === 'leave'} className="gap-2 text-destructive hover:text-destructive">
                  {actionLoading === 'leave' ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
                  Leave Group
                </Button>
              )}
            </div>
          </div>

          {/* ── Pending requests (creator only) ── */}
          {isCreator && pendingMembers.length > 0 && (
            <div className="bg-card border rounded-2xl p-6 space-y-4">
              <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">
                Pending Requests ({pendingMembers.length})
              </h2>
              <div className="space-y-3">
                {pendingMembers.map(m => (
                  <div key={m.id} className="flex items-center gap-3 rounded-lg border p-3">
                    <Avatar className="h-9 w-9 shrink-0">
                      {m.avatar_url && <AvatarImage src={m.avatar_url} />}
                      <AvatarFallback className="bg-muted text-muted-foreground text-sm">{initials(m.full_name)}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{m.full_name}</p>
                      <p className="text-xs text-muted-foreground capitalize">{m.user_type}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1 text-primary hover:text-primary"
                        onClick={() => updateMemberStatus(m.id, 'accepted')}
                        disabled={actionLoading === m.id || isFull}
                      >
                        {actionLoading === m.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                        Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="gap-1 text-destructive hover:text-destructive"
                        onClick={() => updateMemberStatus(m.id, 'rejected')}
                        disabled={actionLoading === m.id}
                      >
                        {actionLoading === m.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <X className="h-3 w-3" />}
                        Decline
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Members ── */}
          <div className="bg-card border rounded-2xl p-6 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">
              Members ({acceptedMembers.length})
            </h2>
            {acceptedMembers.length === 0 ? (
              <p className="text-sm text-muted-foreground">No members yet.</p>
            ) : (
              <div className="space-y-2">
                {acceptedMembers.map(m => (
                  <div key={m.id} className="flex items-center gap-3 rounded-lg border p-3">
                    <Avatar className="h-9 w-9 shrink-0">
                      {m.avatar_url && <AvatarImage src={m.avatar_url} />}
                      <AvatarFallback className="bg-primary/10 text-primary text-sm">{initials(m.full_name)}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium truncate">{m.full_name}</p>
                        {m.user_id === group.creator_id && (
                          <Badge variant="secondary" className="text-xs gap-1">
                            <Shield className="h-3 w-3" /> Creator
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground capitalize">{m.user_type}</p>
                    </div>
                    {myId && m.user_id !== myId && (
                      <Button variant="ghost" size="sm" asChild className="shrink-0">
                        <Link to={`/messages?with=${m.user_id}`}>Message</Link>
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
