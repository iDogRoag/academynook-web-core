import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/hooks/use-toast';
import {
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  ExternalLink,
  Filter,
  Loader2,
  ShieldCheck,
  UserCheck,
  AlertTriangle,
} from 'lucide-react';

interface Verification {
  id: string;
  tutor_id: string;
  document_type: string;
  document_url: string;
  status: string;
  rejection_reason: string | null;
  submitted_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  tutor_name?: string;
  tutor_email?: string;
}

const AdminVerifications = () => {
  const { user } = useAuth();
  const [verifications, setVerifications] = useState<Verification[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('pending');
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [selectedVerification, setSelectedVerification] = useState<Verification | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [processing, setProcessing] = useState<string | null>(null);

  useEffect(() => {
    loadVerifications();
  }, [statusFilter]);

  const loadVerifications = async () => {
    setLoading(true);
    let query = supabase
      .from('tutor_verifications')
      .select('*')
      .order('submitted_at', { ascending: false });

    if (statusFilter !== 'all') {
      query = query.eq('status', statusFilter);
    }

    const { data, error } = await query;

    if (error) {
      toast({ title: 'Error loading verifications', description: error.message, variant: 'destructive' });
      setLoading(false);
      return;
    }

    // Fetch tutor profiles for names
    if (data && data.length > 0) {
      const tutorIds = [...new Set(data.map((v) => v.tutor_id))];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, full_name')
        .in('user_id', tutorIds);

      const profileMap = new Map(profiles?.map((p) => [p.user_id, p.full_name]) || []);

      setVerifications(
        data.map((v) => ({
          ...v,
          tutor_name: profileMap.get(v.tutor_id) || 'Unknown',
        }))
      );
    } else {
      setVerifications([]);
    }

    setLoading(false);
  };

  const handleApprove = async (verification: Verification) => {
    if (!user) return;
    setProcessing(verification.id);

    const { error } = await supabase
      .from('tutor_verifications')
      .update({
        status: 'approved',
        reviewed_at: new Date().toISOString(),
        reviewed_by: user.id,
        rejection_reason: null,
      })
      .eq('id', verification.id);

    if (error) {
      toast({ title: 'Error approving', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Document approved', description: `${verification.document_type} for ${verification.tutor_name} has been approved.` });

      // Check if tutor now has all required docs approved → mark verified
      const { data: allDocs } = await supabase
        .from('tutor_verifications')
        .select('document_type, status')
        .eq('tutor_id', verification.tutor_id);

      if (allDocs) {
        const degreeApproved = allDocs.some((d) => d.document_type === 'degree' && d.status === 'approved');
        const bgApproved = allDocs.some((d) => d.document_type === 'background_check' && d.status === 'approved');
        if (degreeApproved && bgApproved) {
          await supabase
            .from('profiles')
            .update({ verified: true })
            .eq('user_id', verification.tutor_id);
        }
      }

      loadVerifications();
    }
    setProcessing(null);
  };

  const openRejectDialog = (verification: Verification) => {
    setSelectedVerification(verification);
    setRejectionReason('');
    setRejectDialogOpen(true);
  };

  const handleReject = async () => {
    if (!selectedVerification || !user || !rejectionReason.trim()) return;
    setProcessing(selectedVerification.id);

    const { error } = await supabase
      .from('tutor_verifications')
      .update({
        status: 'rejected',
        reviewed_at: new Date().toISOString(),
        reviewed_by: user.id,
        rejection_reason: rejectionReason.trim(),
      })
      .eq('id', selectedVerification.id);

    if (error) {
      toast({ title: 'Error rejecting', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Document rejected', description: `Rejection reason sent to ${selectedVerification.tutor_name}.` });

      // If rejected, ensure tutor is not marked as verified
      await supabase
        .from('profiles')
        .update({ verified: false })
        .eq('user_id', selectedVerification.tutor_id);

      loadVerifications();
    }
    setProcessing(null);
    setRejectDialogOpen(false);
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case 'pending':
        return (
          <Badge variant="outline" className="border-warm/50 text-warm bg-warm/10">
            <Clock className="h-3 w-3 mr-1" /> Pending
          </Badge>
        );
      case 'approved':
        return (
          <Badge variant="outline" className="border-primary/50 text-primary bg-primary/10">
            <CheckCircle2 className="h-3 w-3 mr-1" /> Approved
          </Badge>
        );
      case 'rejected':
        return (
          <Badge variant="outline" className="border-destructive/50 text-destructive bg-destructive/10">
            <XCircle className="h-3 w-3 mr-1" /> Rejected
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const docTypeLabel = (type: string) => {
    switch (type) {
      case 'degree': return 'Degree Certificate';
      case 'background_check': return 'Background Check';
      default: return type;
    }
  };

  const pendingCount = verifications.length;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-8 gap-4">
          <div>
            <h1 className="text-3xl font-bold font-serif text-foreground">Tutor Verifications</h1>
            <p className="text-muted-foreground mt-1">Review and manage tutor document submissions</p>
          </div>
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="all">All</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 text-primary animate-spin" />
          </div>
        ) : verifications.length === 0 ? (
          <div className="text-center py-20 space-y-3">
            <ShieldCheck className="h-12 w-12 text-muted-foreground/30 mx-auto" />
            <p className="text-muted-foreground">No {statusFilter !== 'all' ? statusFilter : ''} verifications found.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {verifications.map((v) => (
              <div
                key={v.id}
                className="bg-card border rounded-2xl p-6 flex flex-col md:flex-row items-start md:items-center gap-4"
              >
                {/* Doc info */}
                <div className="flex items-start gap-4 flex-1 min-w-0">
                  <div className="h-11 w-11 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                    <FileText className="h-5 w-5 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold truncate">{v.tutor_name}</p>
                      {statusBadge(v.status)}
                    </div>
                    <p className="text-sm text-muted-foreground mt-0.5">{docTypeLabel(v.document_type)}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Submitted {new Date(v.submitted_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                    {v.status === 'rejected' && v.rejection_reason && (
                      <div className="mt-2 flex items-start gap-1.5 text-xs text-destructive bg-destructive/5 border border-destructive/20 rounded-lg p-2">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>{v.rejection_reason}</span>
                      </div>
                    )}
                    {v.reviewed_at && (
                      <p className="text-xs text-muted-foreground mt-1">
                        Reviewed {new Date(v.reviewed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </p>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => window.open(v.document_url, '_blank')}
                    className="text-xs"
                  >
                    <ExternalLink className="h-3.5 w-3.5 mr-1" />
                    View Doc
                  </Button>
                  {v.status === 'pending' && (
                    <>
                      <Button
                        size="sm"
                        onClick={() => handleApprove(v)}
                        disabled={processing === v.id}
                        className="text-xs bg-primary text-primary-foreground"
                      >
                        {processing === v.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                            Approve
                          </>
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => openRejectDialog(v)}
                        disabled={processing === v.id}
                        className="text-xs"
                      >
                        <XCircle className="h-3.5 w-3.5 mr-1" />
                        Reject
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
      <Footer />

      {/* Rejection Dialog */}
      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Document</DialogTitle>
            <DialogDescription>
              Provide a reason for rejecting {selectedVerification?.tutor_name}'s {selectedVerification ? docTypeLabel(selectedVerification.document_type).toLowerCase() : 'document'}. The tutor will see this reason and can re-upload.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="e.g. Document is blurry and unreadable. Please re-upload a clear scan."
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            rows={4}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleReject}
              disabled={!rejectionReason.trim() || processing !== null}
            >
              {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Reject Document'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

const docTypeLabel = (type: string) => {
  switch (type) {
    case 'degree': return 'Degree Certificate';
    case 'background_check': return 'Background Check';
    default: return type;
  }
};

export default AdminVerifications;
