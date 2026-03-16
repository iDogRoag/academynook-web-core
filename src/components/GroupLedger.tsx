import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DollarSign, Users, CalendarDays, Clock, Loader2, CheckCircle2,
  AlertCircle, Receipt,
} from 'lucide-react';

interface LedgerEntry {
  id: string;
  session_id: string;
  group_id: string;
  parent_id: string;
  amount_due: number;
  payment_status: string;
  paid_at: string | null;
  created_at: string;
  parent_name: string;
  session_subject: string;
  session_date: string;
  session_start: string;
  session_end: string;
  session_status: string;
}

interface SessionGroup {
  session_id: string;
  subject: string;
  date: string;
  start_time: string;
  end_time: string;
  session_status: string;
  total: number;
  entries: LedgerEntry[];
}

const statusBadge: Record<string, { className: string; label: string }> = {
  pending: { className: 'bg-yellow-100 text-yellow-800 border-yellow-200', label: 'Unpaid' },
  paid: { className: 'bg-green-100 text-green-800 border-green-200', label: 'Paid' },
  released: { className: 'bg-blue-100 text-blue-800 border-blue-200', label: 'Released' },
  refunded: { className: 'bg-red-100 text-red-800 border-red-200', label: 'Refunded' },
};

interface Props {
  groupId: string;
  isLeader: boolean;
}

export default function GroupLedger({ groupId, isLeader }: Props) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchLedger = useCallback(async () => {
    setLoading(true);
    // Fetch ledger entries for this group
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

    // Fetch parent names
    const parentIds = [...new Set(ledgerRows.map(e => e.parent_id))];
    const sessionIds = [...new Set(ledgerRows.map(e => e.session_id))];

    const [{ data: profiles }, { data: bookings }] = await Promise.all([
      supabase.from('profiles').select('user_id, full_name').in('user_id', parentIds),
      supabase.from('bookings').select('id, subject, booking_date, start_time, end_time, status').in('id', sessionIds),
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
      toast({ title: 'Payment confirmed' });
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

  const totalOwed = entries.filter(e => e.payment_status === 'pending').reduce((s, e) => s + Number(e.amount_due), 0);
  const totalPaid = entries.filter(e => e.payment_status === 'paid' || e.payment_status === 'released').reduce((s, e) => s + Number(e.amount_due), 0);

  return (
    <div className="space-y-6">
      {/* Summary bar */}
      <div className="flex flex-wrap gap-4 p-4 bg-muted/50 rounded-xl border">
        <div className="flex items-center gap-2 text-sm">
          <DollarSign className="h-4 w-4 text-primary" />
          <span className="text-muted-foreground">Total Collected:</span>
          <span className="font-semibold text-foreground">R{totalPaid.toFixed(2)}</span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <AlertCircle className="h-4 w-4 text-yellow-600" />
          <span className="text-muted-foreground">Outstanding:</span>
          <span className="font-semibold text-yellow-700">R{totalOwed.toFixed(2)}</span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Users className="h-4 w-4 text-muted-foreground" />
          <span className="text-muted-foreground">Sessions:</span>
          <span className="font-semibold">{sessionGroups.length}</span>
        </div>
      </div>

      {/* Session-grouped entries */}
      {sessionGroups.map(sg => (
        <div key={sg.session_id} className="border rounded-xl overflow-hidden">
          {/* Session header */}
          <div className="bg-muted/30 px-4 py-3 border-b flex flex-wrap items-center gap-3 text-sm">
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
              Total: R{sg.total.toFixed(2)}
            </span>
            <span className="text-xs text-muted-foreground">
              (R{sg.total.toFixed(2)} ÷ {sg.entries.length} = R{(sg.total / sg.entries.length).toFixed(2)} each)
            </span>
          </div>

          {/* Individual parent splits */}
          <div className="divide-y">
            {sg.entries.map(entry => {
              const badge = statusBadge[entry.payment_status] ?? statusBadge.pending;
              const isMyEntry = entry.parent_id === user?.id;

              return (
                <div key={entry.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">
                      {entry.parent_name}
                      {isMyEntry && <span className="text-xs text-muted-foreground ml-1">(you)</span>}
                    </p>
                  </div>
                  <span className="text-sm font-semibold tabular-nums">
                    R{Number(entry.amount_due).toFixed(2)}
                  </span>
                  <Badge variant="outline" className={badge.className}>
                    {badge.label}
                  </Badge>
                  {/* Parent can confirm their own pending payment */}
                  {isMyEntry && entry.payment_status === 'pending' && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 shrink-0"
                      disabled={actionLoading === entry.id}
                      onClick={() => confirmPayment(entry.id)}
                    >
                      {actionLoading === entry.id
                        ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        : <CheckCircle2 className="h-3.5 w-3.5" />}
                      Confirm Paid
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
