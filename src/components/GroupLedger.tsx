import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DollarSign, Users, CalendarDays, Clock, Loader2, CheckCircle2,
  AlertCircle, Receipt, Lock, Unlock, ShieldCheck, UserCheck,
} from 'lucide-react';

interface LedgerEntry {
  id: string;
  session_id: string;
  group_id: string;
  parent_id: string;
  amount_due: number;
  payment_status: string;
  escrow_status: string;
  tutor_confirmed: boolean;
  tutor_confirmed_at: string | null;
  parent_confirmed: boolean;
  parent_confirmed_at: string | null;
  paid_at: string | null;
  created_at: string;
  parent_name: string;
  session_subject: string;
  session_date: string;
  session_start: string;
  session_end: string;
  session_status: string;
  tutor_id: string;
}

interface SessionGroup {
  session_id: string;
  subject: string;
  date: string;
  start_time: string;
  end_time: string;
  session_status: string;
  tutor_id: string;
  total: number;
  entries: LedgerEntry[];
}

const paymentBadge: Record<string, { className: string; label: string }> = {
  pending: { className: 'bg-yellow-100 text-yellow-800 border-yellow-200', label: 'Unpaid' },
  paid: { className: 'bg-green-100 text-green-800 border-green-200', label: 'Paid' },
  released: { className: 'bg-primary/10 text-primary border-primary/20', label: 'Released' },
  refunded: { className: 'bg-destructive/10 text-destructive border-destructive/20', label: 'Refunded' },
};

const escrowBadge: Record<string, { icon: typeof Lock; className: string; label: string }> = {
  held: { icon: Lock, className: 'bg-amber-50 text-amber-700 border-amber-200', label: 'In Escrow' },
  released: { icon: Unlock, className: 'bg-green-50 text-green-700 border-green-200', label: 'Released' },
  refunded: { icon: AlertCircle, className: 'bg-destructive/10 text-destructive border-destructive/20', label: 'Refunded' },
};

interface Props {
  groupId: string;
  isLeader: boolean;
}

export default function GroupLedger({ groupId, isLeader }: Props) {
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const isTutor = profile?.user_type === 'tutor';

  const fetchLedger = useCallback(async () => {
    setLoading(true);
    const { data: ledgerRows, error } = await supabase
      .from('ledger_entries')
      .select('*')
      .eq('group_id', groupId)
      .order('created_at', { ascending: false });

    if (error || !ledgerRows || ledgerRows.length === 0) {
      setEntries([]);
      setLoading(false);
      return;
    }

    const parentIds = [...new Set(ledgerRows.map(e => e.parent_id))];
    const sessionIds = [...new Set(ledgerRows.map(e => e.session_id))];

    const [{ data: profiles }, { data: bookings }] = await Promise.all([
      supabase.from('profiles').select('user_id, full_name').in('user_id', parentIds),
      supabase.from('bookings').select('id, subject, booking_date, start_time, end_time, status, tutor_id').in('id', sessionIds),
    ]);

    const nameMap = new Map((profiles ?? []).map(p => [p.user_id, p.full_name]));
    const bookingMap = new Map((bookings ?? []).map(b => [b.id, b]));

    setEntries(ledgerRows.map(e => {
      const booking = bookingMap.get(e.session_id);
      return {
        ...e,
        parent_name: nameMap.get(e.parent_id) ?? 'Unknown',
        session_subject: booking?.subject ?? 'Session',
        session_date: booking?.booking_date ?? '',
        session_start: booking?.start_time ?? '',
        session_end: booking?.end_time ?? '',
        session_status: booking?.status ?? 'unknown',
        tutor_id: booking?.tutor_id ?? '',
      };
    }));
    setLoading(false);
  }, [groupId]);

  useEffect(() => { fetchLedger(); }, [fetchLedger]);

  // Group entries by session
  const sessionGroups: SessionGroup[] = [];
  const sessionMap = new Map<string, SessionGroup>();

  entries.forEach(e => {
    if (!sessionMap.has(e.session_id)) {
      const sg: SessionGroup = {
        session_id: e.session_id,
        subject: e.session_subject,
        date: e.session_date,
        start_time: e.session_start,
        end_time: e.session_end,
        session_status: e.session_status,
        tutor_id: e.tutor_id,
        total: 0,
        entries: [],
      };
      sessionMap.set(e.session_id, sg);
      sessionGroups.push(sg);
    }
    const sg = sessionMap.get(e.session_id)!;
    sg.entries.push(e);
    sg.total += Number(e.amount_due);
  });

  const confirmPayment = async (entryId: string) => {
    setActionLoading(entryId);
    const { error } = await supabase
      .from('ledger_entries')
      .update({ payment_status: 'paid', paid_at: new Date().toISOString() })
      .eq('id', entryId);

    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Payment confirmed — funds held in escrow' });
      fetchLedger();
    }
    setActionLoading(null);
  };

  const parentConfirmCompletion = async (entryId: string) => {
    setActionLoading(`confirm-${entryId}`);
    const { error } = await supabase
      .from('ledger_entries')
      .update({ parent_confirmed: true, parent_confirmed_at: new Date().toISOString() })
      .eq('id', entryId);

    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Session confirmed — escrow will release when tutor also confirms' });
      fetchLedger();
    }
    setActionLoading(null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="text-center py-12 space-y-3">
        <Receipt className="h-10 w-10 mx-auto text-muted-foreground/30" />
        <p className="text-sm text-muted-foreground">No ledger entries yet.</p>
        <p className="text-xs text-muted-foreground">
          Entries are created automatically when group sessions are booked.
        </p>
      </div>
    );
  }

  const totalHeld = entries.filter(e => e.escrow_status === 'held' && e.payment_status === 'paid').reduce((s, e) => s + Number(e.amount_due), 0);
  const totalReleased = entries.filter(e => e.escrow_status === 'released').reduce((s, e) => s + Number(e.amount_due), 0);
  const totalPending = entries.filter(e => e.payment_status === 'pending').reduce((s, e) => s + Number(e.amount_due), 0);

  return (
    <div className="space-y-6">
      {/* Summary bar */}
      <div className="flex flex-wrap gap-4 p-4 bg-muted/50 rounded-xl border">
        <div className="flex items-center gap-2 text-sm">
          <Lock className="h-4 w-4 text-amber-600" />
          <span className="text-muted-foreground">In Escrow:</span>
          <span className="font-semibold text-foreground">R{totalHeld.toFixed(2)}</span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Unlock className="h-4 w-4 text-green-600" />
          <span className="text-muted-foreground">Released:</span>
          <span className="font-semibold text-green-700">R{totalReleased.toFixed(2)}</span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <AlertCircle className="h-4 w-4 text-yellow-600" />
          <span className="text-muted-foreground">Unpaid:</span>
          <span className="font-semibold text-yellow-700">R{totalPending.toFixed(2)}</span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Users className="h-4 w-4 text-muted-foreground" />
          <span className="text-muted-foreground">Sessions:</span>
          <span className="font-semibold">{sessionGroups.length}</span>
        </div>
      </div>

      {/* Escrow explainer */}
      <div className="flex items-start gap-3 p-3 rounded-lg bg-primary/5 border border-primary/10 text-xs text-muted-foreground">
        <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
        <p>
          <strong className="text-foreground">Escrow Protection:</strong> Payments are held securely until the tutor marks attendance and the parent confirms session completion. Both confirmations trigger automatic fund release.
        </p>
      </div>

      {/* Session-grouped entries */}
      {sessionGroups.map(sg => {
        const allTutorConfirmed = sg.entries.every(e => e.tutor_confirmed);
        const allParentConfirmed = sg.entries.every(e => e.parent_confirmed);
        const allReleased = sg.entries.every(e => e.escrow_status === 'released');
        const isTutorForSession = user?.id === sg.tutor_id;

        return (
          <div key={sg.session_id} className="border rounded-xl overflow-hidden">
            {/* Session header */}
            <div className="bg-muted/30 px-4 py-3 border-b space-y-2">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="font-medium">{sg.subject}</span>
                {sg.date && (
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {new Date(sg.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                  </span>
                )}
                {sg.start_time && (
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    {sg.start_time.slice(0, 5)} – {sg.end_time.slice(0, 5)}
                  </span>
                )}
                <span className="ml-auto font-semibold">
                  R{sg.total.toFixed(2)}
                </span>
              </div>

              {/* Escrow status indicators */}
              <div className="flex flex-wrap gap-2">
                {allReleased ? (
                  <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200 gap-1 text-xs">
                    <Unlock className="h-3 w-3" /> Escrow Released
                  </Badge>
                ) : (
                  <>
                    <Badge variant="outline" className={`gap-1 text-xs ${allTutorConfirmed ? 'bg-green-50 text-green-700 border-green-200' : 'bg-muted text-muted-foreground'}`}>
                      <UserCheck className="h-3 w-3" />
                      Tutor {allTutorConfirmed ? 'Confirmed ✓' : 'Pending'}
                    </Badge>
                    <Badge variant="outline" className={`gap-1 text-xs ${allParentConfirmed ? 'bg-green-50 text-green-700 border-green-200' : 'bg-muted text-muted-foreground'}`}>
                      <UserCheck className="h-3 w-3" />
                      Parent {allParentConfirmed ? 'Confirmed ✓' : 'Pending'}
                    </Badge>
                  </>
                )}
              </div>
            </div>

            {/* Individual parent splits */}
            <div className="divide-y">
              {sg.entries.map(entry => {
                const pBadge = paymentBadge[entry.payment_status] ?? paymentBadge.pending;
                const eBadge = escrowBadge[entry.escrow_status] ?? escrowBadge.held;
                const EscrowIcon = eBadge.icon;
                const isMyEntry = entry.parent_id === user?.id;

                return (
                  <div key={entry.id} className="px-4 py-3 space-y-2">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">
                          {entry.parent_name}
                          {isMyEntry && <span className="text-xs text-muted-foreground ml-1">(you)</span>}
                        </p>
                      </div>
                      <span className="text-sm font-semibold tabular-nums">
                        R{Number(entry.amount_due).toFixed(2)}
                      </span>
                      <Badge variant="outline" className={pBadge.className}>
                        {pBadge.label}
                      </Badge>
                      {entry.payment_status !== 'pending' && (
                        <Badge variant="outline" className={`gap-1 ${eBadge.className}`}>
                          <EscrowIcon className="h-3 w-3" />
                          {eBadge.label}
                        </Badge>
                      )}
                    </div>

                    {/* Action buttons */}
                    <div className="flex flex-wrap gap-2">
                      {/* Step 1: Parent pays */}
                      {isMyEntry && entry.payment_status === 'pending' && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5"
                          disabled={actionLoading === entry.id}
                          onClick={() => confirmPayment(entry.id)}
                        >
                          {actionLoading === entry.id
                            ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            : <DollarSign className="h-3.5 w-3.5" />}
                          Pay & Hold in Escrow
                        </Button>
                      )}

                      {/* Step 2: Parent confirms completion (after tutor marks attendance) */}
                      {isMyEntry && entry.payment_status === 'paid' && entry.escrow_status === 'held' && entry.tutor_confirmed && !entry.parent_confirmed && (
                        <Button
                          size="sm"
                          className="gap-1.5"
                          disabled={actionLoading === `confirm-${entry.id}`}
                          onClick={() => parentConfirmCompletion(entry.id)}
                        >
                          {actionLoading === `confirm-${entry.id}`
                            ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            : <CheckCircle2 className="h-3.5 w-3.5" />}
                          Confirm Completion & Release
                        </Button>
                      )}

                      {/* Status indicators */}
                      {isMyEntry && entry.payment_status === 'paid' && entry.escrow_status === 'held' && !entry.tutor_confirmed && (
                        <span className="text-xs text-muted-foreground flex items-center gap-1">
                          <Clock className="h-3 w-3" /> Waiting for tutor to mark attendance
                        </span>
                      )}

                      {entry.tutor_confirmed && entry.parent_confirmed && entry.escrow_status === 'released' && (
                        <span className="text-xs text-green-600 flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" /> Funds released to tutor
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
