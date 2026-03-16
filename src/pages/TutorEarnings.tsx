import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { useEffect, useState, useMemo } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { DollarSign, TrendingUp, Clock, CheckCircle2, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { format, parseISO, startOfMonth, subMonths } from 'date-fns';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts';

interface EarningsEntry {
  id: string;
  amount_due: number;
  payment_status: string;
  escrow_status: string;
  created_at: string;
  parent_confirmed: boolean;
  tutor_confirmed: boolean;
  session_id: string;
  group_id: string;
}

interface SessionInfo {
  id: string;
  subject: string;
  booking_date: string;
  start_time: string;
  end_time: string;
}

const TutorEarnings = () => {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [entries, setEntries] = useState<EarningsEntry[]>([]);
  const [sessions, setSessions] = useState<Record<string, SessionInfo>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    if (profile?.user_type !== 'tutor') {
      navigate('/dashboard');
      return;
    }
    loadEarnings();
  }, [user, profile]);

  const loadEarnings = async () => {
    if (!user) return;
    setLoading(true);

    // Get all bookings for this tutor
    const { data: bookings } = await supabase
      .from('bookings')
      .select('id, subject, booking_date, start_time, end_time')
      .eq('tutor_id', user.id);

    if (!bookings || bookings.length === 0) {
      setLoading(false);
      return;
    }

    const sessionMap: Record<string, SessionInfo> = {};
    bookings.forEach(b => { sessionMap[b.id] = b; });
    setSessions(sessionMap);

    // Get ledger entries for those sessions
    const { data: ledger } = await supabase
      .from('ledger_entries')
      .select('*')
      .in('session_id', bookings.map(b => b.id))
      .order('created_at', { ascending: false });

    setEntries(ledger || []);
    setLoading(false);
  };

  const stats = useMemo(() => {
    const released = entries.filter(e => e.escrow_status === 'released');
    const pending = entries.filter(e => e.escrow_status === 'held');
    const awaitingConfirm = entries.filter(e => e.escrow_status === 'held' && e.tutor_confirmed && !e.parent_confirmed);

    const totalEarned = released.reduce((s, e) => s + Number(e.amount_due), 0);
    const totalPending = pending.reduce((s, e) => s + Number(e.amount_due), 0);
    const awaitingAmount = awaitingConfirm.reduce((s, e) => s + Number(e.amount_due), 0);

    // Monthly data for bar chart (last 6 months)
    const monthlyMap: Record<string, number> = {};
    for (let i = 5; i >= 0; i--) {
      const m = startOfMonth(subMonths(new Date(), i));
      monthlyMap[format(m, 'MMM yyyy')] = 0;
    }
    released.forEach(e => {
      const key = format(parseISO(e.created_at), 'MMM yyyy');
      if (key in monthlyMap) monthlyMap[key] += Number(e.amount_due);
    });
    const monthlyData = Object.entries(monthlyMap).map(([month, amount]) => ({ month, amount }));

    // Status breakdown for pie chart
    const statusData = [
      { name: 'Released', value: totalEarned, color: 'hsl(152, 60%, 42%)' },
      { name: 'Pending', value: totalPending, color: 'hsl(24, 80%, 55%)' },
    ].filter(d => d.value > 0);

    // Month-over-month change
    const thisMonth = monthlyData[monthlyData.length - 1]?.amount || 0;
    const lastMonth = monthlyData[monthlyData.length - 2]?.amount || 0;
    const changePercent = lastMonth > 0 ? ((thisMonth - lastMonth) / lastMonth) * 100 : 0;

    return { totalEarned, totalPending, awaitingAmount, awaitingCount: awaitingConfirm.length, monthlyData, statusData, changePercent, thisMonth };
  }, [entries]);

  const recentTransactions = useMemo(() => {
    return entries.slice(0, 10).map(e => ({
      ...e,
      session: sessions[e.session_id],
    }));
  }, [entries, sessions]);

  const statusBadge = (entry: EarningsEntry) => {
    if (entry.escrow_status === 'released') return <Badge className="bg-success/15 text-success border-success/30 text-xs">Released</Badge>;
    if (entry.tutor_confirmed && !entry.parent_confirmed) return <Badge className="bg-warm/15 text-warm border-warm/30 text-xs">Awaiting Confirmation</Badge>;
    return <Badge variant="outline" className="text-xs">Pending</Badge>;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="py-10">
          <div className="container space-y-6">
            <Skeleton className="h-8 w-64" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[1, 2, 3].map(i => <Skeleton key={i} className="h-32 rounded-2xl" />)}
            </div>
            <Skeleton className="h-80 rounded-2xl" />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="py-10">
        <div className="container space-y-8">
          {/* Header */}
          <div>
            <h1 className="text-3xl font-serif font-bold">Earnings</h1>
            <p className="text-muted-foreground">Track your tutoring income and payment history</p>
          </div>

          {/* Stat Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="rounded-2xl border-2 border-success/20 bg-success/5">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Total Earned</p>
                    <p className="text-3xl font-bold mt-1">${stats.totalEarned.toFixed(2)}</p>
                    {stats.changePercent !== 0 && (
                      <div className={`flex items-center gap-1 mt-2 text-xs font-medium ${stats.changePercent > 0 ? 'text-success' : 'text-destructive'}`}>
                        {stats.changePercent > 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                        {Math.abs(stats.changePercent).toFixed(0)}% vs last month
                      </div>
                    )}
                  </div>
                  <div className="h-12 w-12 rounded-xl bg-success/15 flex items-center justify-center">
                    <DollarSign className="h-6 w-6 text-success" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-2 border-warm/20 bg-warm/5">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Pending Payouts</p>
                    <p className="text-3xl font-bold mt-1">${stats.totalPending.toFixed(2)}</p>
                    {stats.awaitingCount > 0 && (
                      <p className="text-xs text-warm mt-2">{stats.awaitingCount} awaiting parent confirmation</p>
                    )}
                  </div>
                  <div className="h-12 w-12 rounded-xl bg-warm/15 flex items-center justify-center">
                    <Clock className="h-6 w-6 text-warm" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-2 border-primary/20 bg-primary/5">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">This Month</p>
                    <p className="text-3xl font-bold mt-1">${stats.thisMonth.toFixed(2)}</p>
                    <p className="text-xs text-muted-foreground mt-2">{format(new Date(), 'MMMM yyyy')}</p>
                  </div>
                  <div className="h-12 w-12 rounded-xl bg-primary/15 flex items-center justify-center">
                    <TrendingUp className="h-6 w-6 text-primary" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Monthly Earnings Bar Chart */}
            <Card className="lg:col-span-2 rounded-2xl">
              <CardHeader>
                <CardTitle className="text-lg font-semibold">Monthly Earnings</CardTitle>
                <CardDescription>Last 6 months overview</CardDescription>
              </CardHeader>
              <CardContent>
                {stats.monthlyData.some(d => d.amount > 0) ? (
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={stats.monthlyData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="month" tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                      <YAxis tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} tickFormatter={v => `$${v}`} />
                      <Tooltip
                        formatter={(value: number) => [`$${value.toFixed(2)}`, 'Earned']}
                        contentStyle={{ borderRadius: '12px', border: '1px solid hsl(var(--border))', background: 'hsl(var(--card))' }}
                      />
                      <Bar dataKey="amount" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-[280px] flex items-center justify-center text-muted-foreground text-sm">
                    No earnings data yet. Complete sessions to see your chart.
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Status Breakdown Pie */}
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle className="text-lg font-semibold">Payment Status</CardTitle>
                <CardDescription>Released vs Pending</CardDescription>
              </CardHeader>
              <CardContent>
                {stats.statusData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie
                        data={stats.statusData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={90}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {stats.statusData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: number) => `$${value.toFixed(2)}`} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-[280px] flex items-center justify-center text-muted-foreground text-sm">
                    No payment data yet.
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Payment History Table */}
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-lg font-semibold">Payment History</CardTitle>
              <CardDescription>Recent transactions from your sessions</CardDescription>
            </CardHeader>
            <CardContent>
              {recentTransactions.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left py-3 px-2 font-medium text-muted-foreground">Date</th>
                        <th className="text-left py-3 px-2 font-medium text-muted-foreground">Subject</th>
                        <th className="text-right py-3 px-2 font-medium text-muted-foreground">Amount</th>
                        <th className="text-center py-3 px-2 font-medium text-muted-foreground">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentTransactions.map(tx => (
                        <tr key={tx.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                          <td className="py-3 px-2 text-muted-foreground">
                            {format(parseISO(tx.created_at), 'MMM d, yyyy')}
                          </td>
                          <td className="py-3 px-2 font-medium">
                            {tx.session?.subject || 'Session'}
                          </td>
                          <td className="py-3 px-2 text-right font-semibold">
                            ${Number(tx.amount_due).toFixed(2)}
                          </td>
                          <td className="py-3 px-2 text-center">
                            {statusBadge(tx)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-12">
                  <CheckCircle2 className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="text-muted-foreground">No transactions yet</p>
                  <p className="text-xs text-muted-foreground mt-1">Earnings will appear here after completing sessions</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default TutorEarnings;
