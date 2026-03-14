import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, Shield, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';

interface ComplianceLog {
  id: string;
  action: string;
  target_user_id: string | null;
  performed_by: string;
  details: any;
  created_at: string;
  performer_name?: string;
  target_name?: string;
}

const actionLabels: Record<string, { label: string; color: string }> = {
  suspend_user: { label: 'User Suspended', color: 'destructive' },
  unsuspend_user: { label: 'User Reinstated', color: 'default' },
  verify_tutor: { label: 'Tutor Verified', color: 'default' },
  unverify_tutor: { label: 'Verification Removed', color: 'secondary' },
  update_dispute: { label: 'Dispute Updated', color: 'secondary' },
};

const AdminCompliance = () => {
  const [logs, setLogs] = useState<ComplianceLog[]>([]);
  const [actionFilter, setActionFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLogs = async () => {
      const { data, error } = await supabase
        .from('compliance_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);

      if (error) return;

      const userIds = new Set<string>();
      (data || []).forEach((l: any) => {
        userIds.add(l.performed_by);
        if (l.target_user_id) userIds.add(l.target_user_id);
      });

      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, full_name')
        .in('user_id', Array.from(userIds));

      const nameMap = new Map((profiles || []).map((p: any) => [p.user_id, p.full_name]));

      setLogs(
        (data || []).map((l: any) => ({
          ...l,
          performer_name: nameMap.get(l.performed_by) || 'System',
          target_name: l.target_user_id ? nameMap.get(l.target_user_id) || 'Unknown' : null,
        }))
      );
      setLoading(false);
    };

    fetchLogs();
  }, []);

  const filtered = actionFilter === 'all' ? logs : logs.filter((l) => l.action === actionFilter);

  const uniqueActions = Array.from(new Set(logs.map((l) => l.action)));

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <div className="flex items-center gap-3 mb-6">
          <Link to="/admin" className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-3xl font-bold text-foreground font-display">Compliance Monitoring</h1>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Total Actions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">{logs.length}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Suspensions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-destructive">
                {logs.filter((l) => l.action === 'suspend_user').length}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Verifications</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-primary">
                {logs.filter((l) => l.action === 'verify_tutor').length}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="mb-6">
          <CardContent className="pt-6">
            <Select value={actionFilter} onValueChange={setActionFilter}>
              <SelectTrigger className="w-[220px]">
                <SelectValue placeholder="Filter by action" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Actions</SelectItem>
                {uniqueActions.map((a) => (
                  <SelectItem key={a} value={a}>
                    {actionLabels[a]?.label || a}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              Audit Log
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Action</TableHead>
                  <TableHead>Performed By</TableHead>
                  <TableHead>Target User</TableHead>
                  <TableHead>Details</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((l) => {
                  const info = actionLabels[l.action] || { label: l.action, color: 'outline' };
                  return (
                    <TableRow key={l.id}>
                      <TableCell>
                        <Badge variant={info.color as any}>{info.label}</Badge>
                      </TableCell>
                      <TableCell>{l.performer_name}</TableCell>
                      <TableCell>{l.target_name || '—'}</TableCell>
                      <TableCell className="max-w-[200px] truncate text-sm text-muted-foreground">
                        {l.details?.reason || l.details?.dispute_id || '—'}
                      </TableCell>
                      <TableCell className="flex items-center gap-1 text-sm text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {new Date(l.created_at).toLocaleString()}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                      No compliance logs found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </main>
      <Footer />
    </div>
  );
};

export default AdminCompliance;
