import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from '@/hooks/use-toast';
import { Search, Ban, CheckCircle, Shield, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

interface UserProfile {
  id: string;
  user_id: string;
  full_name: string;
  user_type: string;
  verified: boolean | null;
  suspended: boolean | null;
  suspended_reason: string | null;
  created_at: string;
  subjects: string[] | null;
  email?: string;
}

const AdminUsers = () => {
  const { user } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [filteredUsers, setFilteredUsers] = useState<UserProfile[]>([]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [suspendDialog, setSuspendDialog] = useState<{ open: boolean; user: UserProfile | null }>({ open: false, user: null });
  const [suspendReason, setSuspendReason] = useState('');

  const fetchUsers = async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      toast({ title: 'Error', description: 'Failed to load users', variant: 'destructive' });
      return;
    }
    setUsers(data || []);
    setLoading(false);
  };

  useEffect(() => { fetchUsers(); }, []);

  useEffect(() => {
    let result = users;
    if (search) {
      const s = search.toLowerCase();
      result = result.filter((u) => u.full_name.toLowerCase().includes(s) || u.user_id.toLowerCase().includes(s));
    }
    if (typeFilter !== 'all') {
      result = result.filter((u) => u.user_type === typeFilter);
    }
    setFilteredUsers(result);
  }, [users, search, typeFilter]);

  const handleSuspend = async () => {
    if (!suspendDialog.user || !user) return;
    const target = suspendDialog.user;
    const isSuspended = target.suspended;

    const { error } = await supabase
      .from('profiles')
      .update({
        suspended: !isSuspended,
        suspended_reason: isSuspended ? null : suspendReason,
      })
      .eq('id', target.id);

    if (error) {
      toast({ title: 'Error', description: 'Failed to update user', variant: 'destructive' });
      return;
    }

    // Log compliance action
    await supabase.from('compliance_logs').insert({
      action: isSuspended ? 'unsuspend_user' : 'suspend_user',
      target_user_id: target.user_id,
      performed_by: user.id,
      details: { reason: suspendReason, user_name: target.full_name },
    });

    toast({ title: isSuspended ? 'User reinstated' : 'User suspended' });
    setSuspendDialog({ open: false, user: null });
    setSuspendReason('');
    fetchUsers();
  };

  const handleVerify = async (profile: UserProfile) => {
    if (!user) return;
    const { error } = await supabase
      .from('profiles')
      .update({ verified: !profile.verified })
      .eq('id', profile.id);

    if (error) {
      toast({ title: 'Error', description: 'Failed to update verification', variant: 'destructive' });
      return;
    }

    await supabase.from('compliance_logs').insert({
      action: profile.verified ? 'unverify_tutor' : 'verify_tutor',
      target_user_id: profile.user_id,
      performed_by: user.id,
      details: { user_name: profile.full_name },
    });

    toast({ title: profile.verified ? 'Verification removed' : 'Tutor verified' });
    fetchUsers();
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <div className="flex items-center gap-3 mb-6">
          <Link to="/admin" className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-3xl font-bold text-foreground font-display">User Management</h1>
        </div>

        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Search by name..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
              </div>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Filter by type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Users</SelectItem>
                  <SelectItem value="parent">Parents</SelectItem>
                  <SelectItem value="tutor">Tutors</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{filteredUsers.length} Users</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">{u.full_name || 'Unnamed'}</TableCell>
                    <TableCell>
                      <Badge variant={u.user_type === 'tutor' ? 'default' : 'secondary'}>{u.user_type}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {u.suspended && <Badge variant="destructive">Suspended</Badge>}
                        {u.verified && <Badge className="bg-[hsl(var(--success))] text-[hsl(var(--success-foreground))]">Verified</Badge>}
                        {!u.suspended && !u.verified && <Badge variant="outline">Active</Badge>}
                      </div>
                    </TableCell>
                    <TableCell>{new Date(u.created_at).toLocaleDateString()}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {u.user_type === 'tutor' && (
                          <Button size="sm" variant="outline" onClick={() => handleVerify(u)}>
                            <CheckCircle className="h-4 w-4 mr-1" />
                            {u.verified ? 'Unverify' : 'Verify'}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant={u.suspended ? 'outline' : 'destructive'}
                          onClick={() => {
                            setSuspendDialog({ open: true, user: u });
                            setSuspendReason(u.suspended_reason || '');
                          }}
                        >
                          {u.suspended ? <CheckCircle className="h-4 w-4 mr-1" /> : <Ban className="h-4 w-4 mr-1" />}
                          {u.suspended ? 'Reinstate' : 'Suspend'}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {filteredUsers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                      No users found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </main>
      <Footer />

      <Dialog open={suspendDialog.open} onOpenChange={(open) => setSuspendDialog({ open, user: open ? suspendDialog.user : null })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{suspendDialog.user?.suspended ? 'Reinstate' : 'Suspend'} {suspendDialog.user?.full_name}?</DialogTitle>
          </DialogHeader>
          {!suspendDialog.user?.suspended && (
            <Textarea
              placeholder="Reason for suspension..."
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
            />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSuspendDialog({ open: false, user: null })}>Cancel</Button>
            <Button variant={suspendDialog.user?.suspended ? 'default' : 'destructive'} onClick={handleSuspend}>
              {suspendDialog.user?.suspended ? 'Reinstate User' : 'Suspend User'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminUsers;
