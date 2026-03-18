import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from '@/hooks/use-toast';
import { ArrowLeft, AlertTriangle, Eye } from 'lucide-react';
import { Link } from 'react-router-dom';

interface Dispute {
  id: string;
  reporter_id: string;
  reported_user_id: string | null;
  category: string;
  subject: string;
  description: string;
  status: string;
  priority: string;
  admin_notes: string | null;
  resolution: string | null;
  evidence_urls: string[] | null;
  created_at: string;
  reporter_name?: string;
  reported_name?: string;
}

const statusColors: Record<string, string> = {
  open: 'destructive',
  investigating: 'default',
  resolved: 'secondary',
  dismissed: 'outline',
};

const priorityColors: Record<string, string> = {
  low: 'outline',
  medium: 'secondary',
  high: 'default',
  critical: 'destructive',
};

const AdminDisputes = () => {
  const { user } = useAuth();
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [selectedDispute, setSelectedDispute] = useState<Dispute | null>(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [resolution, setResolution] = useState('');
  const [newStatus, setNewStatus] = useState('');

  const fetchDisputes = async () => {
    const { data, error } = await supabase
      .from('disputes')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      toast({ title: 'Error', description: 'Failed to load disputes', variant: 'destructive' });
      return;
    }

    // Fetch reporter/reported names
    const userIds = new Set<string>();
    (data || []).forEach((d: any) => {
      userIds.add(d.reporter_id);
      if (d.reported_user_id) userIds.add(d.reported_user_id);
    });

    const { data: profiles } = await supabase
      .from('profiles')
      .select('user_id, full_name')
      .in('user_id', Array.from(userIds));

    const nameMap = new Map((profiles || []).map((p: any) => [p.user_id, p.full_name]));

    setDisputes(
      (data || []).map((d: any) => ({
        ...d,
        reporter_name: nameMap.get(d.reporter_id) || 'Unknown',
        reported_name: d.reported_user_id ? nameMap.get(d.reported_user_id) || 'Unknown' : null,
      }))
    );
    setLoading(false);
  };

  useEffect(() => { fetchDisputes(); }, []);

  const filtered = statusFilter === 'all' ? disputes : disputes.filter((d) => d.status === statusFilter);

  const handleUpdate = async () => {
    if (!selectedDispute || !user) return;

    const updates: any = {};
    if (newStatus) updates.status = newStatus;
    if (adminNotes) updates.admin_notes = adminNotes;
    if (resolution) {
      updates.resolution = resolution;
      updates.resolved_by = user.id;
      updates.resolved_at = new Date().toISOString();
    }

    const { error } = await supabase
      .from('disputes')
      .update(updates)
      .eq('id', selectedDispute.id);

    if (error) {
      toast({ title: 'Error', description: 'Failed to update dispute', variant: 'destructive' });
      return;
    }

    await supabase.from('compliance_logs').insert({
      action: 'update_dispute',
      target_user_id: selectedDispute.reported_user_id,
      performed_by: user.id,
      details: { dispute_id: selectedDispute.id, new_status: newStatus, subject: selectedDispute.subject },
    });

    toast({ title: 'Dispute updated' });
    setSelectedDispute(null);
    setAdminNotes('');
    setResolution('');
    setNewStatus('');
    fetchDisputes();
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <div className="flex items-center gap-3 mb-6">
          <Link to="/admin" className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-3xl font-bold text-foreground font-display">Dispute Resolution</h1>
        </div>

        <Card className="mb-6">
          <CardContent className="pt-6">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Disputes</SelectItem>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="investigating">Investigating</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
                <SelectItem value="dismissed">Dismissed</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              {filtered.length} Disputes
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Subject</TableHead>
                  <TableHead>Reporter</TableHead>
                  <TableHead>Reported</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium max-w-[200px] truncate">{d.subject}</TableCell>
                    <TableCell>{d.reporter_name}</TableCell>
                    <TableCell>{d.reported_name || '—'}</TableCell>
                    <TableCell>
                      <Badge variant={priorityColors[d.priority] as any}>{d.priority}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusColors[d.status] as any}>{d.status}</Badge>
                    </TableCell>
                    <TableCell>{new Date(d.created_at).toLocaleDateString()}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedDispute(d);
                          setAdminNotes(d.admin_notes || '');
                          setResolution(d.resolution || '');
                          setNewStatus(d.status);
                        }}
                      >
                        <Eye className="h-4 w-4 mr-1" /> Review
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                      No disputes found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </main>
      <Footer />

      <Dialog open={!!selectedDispute} onOpenChange={(open) => !open && setSelectedDispute(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Dispute: {selectedDispute?.subject}</DialogTitle>
          </DialogHeader>
          {selectedDispute && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-muted-foreground">Reporter:</span>
                  <p className="font-medium">{selectedDispute.reporter_name}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Reported User:</span>
                  <p className="font-medium">{selectedDispute.reported_name || 'N/A'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Category:</span>
                  <p className="font-medium capitalize">{selectedDispute.category}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Priority:</span>
                  <Badge variant={priorityColors[selectedDispute.priority] as any}>{selectedDispute.priority}</Badge>
                </div>
              </div>

              <div>
                <span className="text-sm text-muted-foreground">Description:</span>
                <p className="mt-1 p-3 bg-muted rounded-lg text-sm">{selectedDispute.description}</p>
              </div>

              {selectedDispute.evidence_urls && selectedDispute.evidence_urls.length > 0 && (
                <div>
                  <span className="text-sm text-muted-foreground">Evidence ({selectedDispute.evidence_urls.length} files)</span>
                  <div className="flex gap-2 mt-1">
                    {selectedDispute.evidence_urls.map((url, i) => (
                      <a key={i} href={url} target="_blank" rel="noreferrer" className="text-primary underline text-sm">
                        File {i + 1}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="text-sm text-muted-foreground">Status</label>
                <Select value={newStatus} onValueChange={setNewStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="investigating">Investigating</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                    <SelectItem value="dismissed">Dismissed</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-sm text-muted-foreground">Admin Notes</label>
                <Textarea value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} placeholder="Internal notes..." />
              </div>

              <div>
                <label className="text-sm text-muted-foreground">Resolution</label>
                <Textarea value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder="Resolution details (visible to users)..." />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedDispute(null)}>Cancel</Button>
            <Button onClick={handleUpdate}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminDisputes;
