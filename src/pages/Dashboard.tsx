import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import {
  CalendarDays, Users, MessageCircle, CreditCard, BookOpen, Bell,
  Clock, MapPin, AlertTriangle, Info, ArrowRight, Zap, ChevronRight,
  ShieldAlert, CalendarCheck, DollarSign
} from 'lucide-react';
import { format, parseISO, isToday, isTomorrow, differenceInHours, differenceInMinutes, isPast } from 'date-fns';

interface Booking {
  id: string;
  subject: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  status: string;
  tutor_id: string;
  notes: string | null;
}

interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  link: string | null;
  created_at: string;
}

interface LedgerEntry {
  id: string;
  amount_due: number;
  payment_status: string;
  escrow_status: string;
  group_id: string;
}

type AlertPriority = 'critical' | 'warning' | 'info';

interface PrioritizedAlert {
  id: string;
  title: string;
  message: string;
  priority: AlertPriority;
  icon: typeof AlertTriangle;
  action?: () => void;
  actionLabel?: string;
  timestamp: string;
}

const Dashboard = () => {
  const { profile, user } = useAuth();
  const navigate = useNavigate();
  const isParent = profile?.user_type === 'parent';

  const [nextSession, setNextSession] = useState<Booking | null>(null);
  const [tutorName, setTutorName] = useState('');
  const [upcomingCount, setUpcomingCount] = useState(0);
  const [alerts, setAlerts] = useState<PrioritizedAlert[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || !isParent) {
      setLoading(false);
      return;
    }
    loadDashboardData();
  }, [user, isParent]);

  const loadDashboardData = async () => {
    if (!user) return;
    setLoading(true);
    await Promise.all([loadNextSession(), loadAlerts()]);
    setLoading(false);
  };

  const loadNextSession = async () => {
    if (!user) return;
    const today = new Date().toISOString().split('T')[0];

    const { data: bookings } = await supabase
      .from('bookings')
      .select('*')
      .eq('parent_id', user.id)
      .in('status', ['confirmed', 'pending'])
      .gte('booking_date', today)
      .order('booking_date', { ascending: true })
      .order('start_time', { ascending: true })
      .limit(5);

    if (bookings && bookings.length > 0) {
      setNextSession(bookings[0]);
      setUpcomingCount(bookings.length);

      const { data: tutorProfile } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('user_id', bookings[0].tutor_id)
        .single();

      if (tutorProfile) setTutorName(tutorProfile.full_name);
    }
  };

  const loadAlerts = async () => {
    if (!user) return;
    const collected: PrioritizedAlert[] = [];

    // 1. Unpaid ledger entries → critical
    const { data: unpaid } = await supabase
      .from('ledger_entries')
      .select('*')
      .eq('parent_id', user.id)
      .eq('payment_status', 'unpaid')
      .limit(5);

    if (unpaid && unpaid.length > 0) {
      const totalDue = unpaid.reduce((sum, e) => sum + Number(e.amount_due), 0);
      collected.push({
        id: 'unpaid-ledger',
        title: 'Payment Due',
        message: `You have $${totalDue.toFixed(2)} in unpaid session fees across ${unpaid.length} session${unpaid.length > 1 ? 's' : ''}.`,
        priority: 'critical',
        icon: DollarSign,
        action: () => navigate('/groups'),
        actionLabel: 'Pay Now',
        timestamp: new Date().toISOString(),
      });
    }

    // 2. Escrow awaiting parent confirmation → critical
    const { data: pendingEscrow } = await supabase
      .from('ledger_entries')
      .select('*')
      .eq('parent_id', user.id)
      .eq('escrow_status', 'held')
      .eq('tutor_confirmed', true)
      .eq('parent_confirmed', false)
      .limit(5);

    if (pendingEscrow && pendingEscrow.length > 0) {
      collected.push({
        id: 'escrow-confirm',
        title: 'Confirm Session Completion',
        message: `${pendingEscrow.length} session${pendingEscrow.length > 1 ? 's need' : ' needs'} your confirmation to release tutor payment.`,
        priority: 'critical',
        icon: ShieldAlert,
        action: () => navigate('/groups'),
        actionLabel: 'Review & Confirm',
        timestamp: new Date().toISOString(),
      });
    }

    // 3. Pending booking confirmations → warning
    const { data: pendingBookings } = await supabase
      .from('bookings')
      .select('*')
      .eq('parent_id', user.id)
      .eq('status', 'pending')
      .limit(5);

    if (pendingBookings && pendingBookings.length > 0) {
      collected.push({
        id: 'pending-bookings',
        title: 'Pending Bookings',
        message: `${pendingBookings.length} booking${pendingBookings.length > 1 ? 's are' : ' is'} awaiting confirmation from the tutor.`,
        priority: 'warning',
        icon: CalendarCheck,
        action: () => navigate('/bookings'),
        actionLabel: 'View Bookings',
        timestamp: new Date().toISOString(),
      });
    }

    // 4. Unread notifications → info
    const { data: unreadNotifs } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .eq('read', false)
      .order('created_at', { ascending: false })
      .limit(5);

    if (unreadNotifs) {
      unreadNotifs.forEach((n) => {
        collected.push({
          id: n.id,
          title: n.title,
          message: n.message,
          priority: n.type === 'payment' || n.type === 'dispute' ? 'warning' : 'info',
          icon: Info,
          action: n.link ? () => navigate(n.link!) : undefined,
          actionLabel: n.link ? 'View' : undefined,
          timestamp: n.created_at,
        });
      });
    }

    // Sort: critical first, then warning, then info
    const priorityOrder: Record<AlertPriority, number> = { critical: 0, warning: 1, info: 2 };
    collected.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);
    setAlerts(collected);
  };

  const getSessionTimeLabel = () => {
    if (!nextSession) return '';
    const sessionDate = parseISO(nextSession.booking_date);
    if (isToday(sessionDate)) {
      const [h, m] = nextSession.start_time.split(':').map(Number);
      const sessionStart = new Date();
      sessionStart.setHours(h, m, 0, 0);
      const minsLeft = differenceInMinutes(sessionStart, new Date());
      if (minsLeft <= 0) return 'In progress now';
      if (minsLeft < 60) return `Starts in ${minsLeft} min`;
      return `Today at ${nextSession.start_time.slice(0, 5)}`;
    }
    if (isTomorrow(sessionDate)) return `Tomorrow at ${nextSession.start_time.slice(0, 5)}`;
    return `${format(sessionDate, 'EEE, MMM d')} at ${nextSession.start_time.slice(0, 5)}`;
  };

  const getSessionUrgencyColor = () => {
    if (!nextSession) return 'border-border';
    const sessionDate = parseISO(nextSession.booking_date);
    if (isToday(sessionDate)) {
      const [h, m] = nextSession.start_time.split(':').map(Number);
      const sessionStart = new Date();
      sessionStart.setHours(h, m, 0, 0);
      const minsLeft = differenceInMinutes(sessionStart, new Date());
      if (minsLeft <= 30) return 'border-destructive/50 bg-destructive/5';
      return 'border-warm/40 bg-warm/5';
    }
    if (isTomorrow(sessionDate)) return 'border-primary/30 bg-primary/5';
    return 'border-border';
  };

  const alertStyles: Record<AlertPriority, { bg: string; border: string; badge: string; badgeLabel: string }> = {
    critical: {
      bg: 'bg-destructive/5',
      border: 'border-destructive/30',
      badge: 'bg-destructive text-destructive-foreground',
      badgeLabel: 'Urgent',
    },
    warning: {
      bg: 'bg-warm/5',
      border: 'border-warm/30',
      badge: 'bg-warm text-warm-foreground',
      badgeLabel: 'Action Needed',
    },
    info: {
      bg: 'bg-muted/50',
      border: 'border-border',
      badge: 'bg-muted text-muted-foreground',
      badgeLabel: 'Info',
    },
  };

  const criticalAlerts = alerts.filter((a) => a.priority === 'critical');
  const standardAlerts = alerts.filter((a) => a.priority !== 'critical');

  const quickActions = isParent
    ? [
        { icon: BookOpen, label: 'Find a Tutor', desc: 'Browse verified tutors', action: () => navigate('/find-tutors') },
        { icon: MessageCircle, label: 'Messages', desc: 'Chat with tutors', action: () => navigate('/messages') },
        { icon: Users, label: 'My Groups', desc: 'Manage study groups', action: () => navigate('/groups') },
        { icon: CalendarDays, label: 'Sessions', desc: 'View all sessions', action: () => navigate('/bookings') },
      ]
    : [
        { icon: MessageCircle, label: 'Messages', desc: 'Chat with parents', action: () => navigate('/messages') },
        { icon: Users, label: 'Study Groups', desc: 'Manage your groups', action: () => navigate('/groups') },
        { icon: CalendarDays, label: 'My Sessions', desc: 'Upcoming sessions', action: () => navigate('/bookings') },
        { icon: CreditCard, label: 'Earnings', desc: 'View your earnings', action: () => navigate('/earnings') },
      ];

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="py-10">
        <div className="container space-y-8">
          {/* Welcome */}
          <div className="space-y-1">
            <h1 className="text-3xl font-serif font-bold">
              Welcome back, {profile?.full_name?.split(' ')[0] ?? 'there'} 👋
            </h1>
            <p className="text-muted-foreground">
              {isParent ? "Here's what's happening with your child's learning" : 'Manage your tutoring sessions and students'}
            </p>
          </div>

          {/* Parent-only: Up Next + Urgency Matrix */}
          {isParent && (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              {/* Up Next Session Widget — 2 cols */}
              <div className={`lg:col-span-2 rounded-2xl border-2 p-6 transition-colors ${nextSession ? getSessionUrgencyColor() : 'border-border bg-card'}`}>
                <div className="flex items-center gap-2 mb-4">
                  <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Zap className="h-4 w-4 text-primary" />
                  </div>
                  <h2 className="font-semibold text-lg">Up Next</h2>
                </div>

                {loading ? (
                  <div className="space-y-3 animate-pulse">
                    <div className="h-5 bg-muted rounded w-3/4" />
                    <div className="h-4 bg-muted rounded w-1/2" />
                    <div className="h-4 bg-muted rounded w-2/3" />
                  </div>
                ) : nextSession ? (
                  <div className="space-y-4">
                    <div>
                      <p className="text-2xl font-serif font-bold leading-tight">{nextSession.subject}</p>
                      <p className="text-sm text-muted-foreground mt-1">with {tutorName || 'Tutor'}</p>
                    </div>

                    <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                      <Clock className="h-4 w-4 text-primary" />
                      <span>{getSessionTimeLabel()}</span>
                    </div>

                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <CalendarDays className="h-4 w-4" />
                      <span>{nextSession.start_time.slice(0, 5)} – {nextSession.end_time.slice(0, 5)}</span>
                    </div>

                    {nextSession.status === 'pending' && (
                      <Badge variant="outline" className="border-warm/50 text-warm bg-warm/10 text-xs">
                        Awaiting Confirmation
                      </Badge>
                    )}

                    {upcomingCount > 1 && (
                      <button
                        onClick={() => navigate('/bookings')}
                        className="flex items-center gap-1 text-xs text-primary hover:underline mt-2"
                      >
                        +{upcomingCount - 1} more upcoming <ChevronRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-4 space-y-3">
                    <CalendarDays className="h-10 w-10 text-muted-foreground/40 mx-auto" />
                    <div>
                      <p className="text-sm text-muted-foreground">No upcoming sessions</p>
                      <Button size="sm" variant="outline" className="mt-3" onClick={() => navigate('/find-tutors')}>
                        Book a Session
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Urgency Matrix — 3 cols */}
              <div className="lg:col-span-3 space-y-4">
                {/* Critical Alerts */}
                {criticalAlerts.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-destructive" />
                      <h3 className="text-sm font-semibold text-destructive uppercase tracking-wide">
                        Requires Immediate Action
                      </h3>
                    </div>
                    <div className="space-y-2">
                      {criticalAlerts.map((alert) => (
                        <AlertCard key={alert.id} alert={alert} styles={alertStyles.critical} />
                      ))}
                    </div>
                  </div>
                )}

                {/* Standard Alerts */}
                {standardAlerts.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                      Notifications
                    </h3>
                    <div className="space-y-2">
                      {standardAlerts.slice(0, 4).map((alert) => (
                        <AlertCard key={alert.id} alert={alert} styles={alertStyles[alert.priority]} />
                      ))}
                    </div>
                    {standardAlerts.length > 4 && (
                      <button
                        onClick={() => navigate('/settings/notifications')}
                        className="text-xs text-primary hover:underline flex items-center gap-1"
                      >
                        View all notifications <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                )}

                {/* Empty state */}
                {alerts.length === 0 && !loading && (
                  <div className="rounded-2xl border bg-card p-8 text-center">
                    <Bell className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                    <p className="text-sm text-muted-foreground">You're all caught up — no alerts right now.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Quick actions */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {quickActions.map((item, i) => (
              <button
                key={i}
                onClick={item.action}
                className="group bg-card border rounded-2xl p-5 text-left space-y-3 hover:shadow-md hover:shadow-primary/5 hover:-translate-y-0.5 transition-all duration-200"
              >
                <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                  <item.icon className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="font-semibold text-sm">{item.label}</p>
                  <p className="text-xs text-muted-foreground">{item.desc}</p>
                </div>
              </button>
            ))}
          </div>

          {/* Profile completion */}
          {!profile?.bio && (
            <div className="bg-accent/10 border border-accent/20 rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <p className="font-semibold">Complete your profile</p>
                <p className="text-sm text-muted-foreground">Add your details to get the most out of AcademyNook</p>
              </div>
              <Button size="sm" onClick={() => navigate('/profile')}>Complete Profile</Button>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

/* ─── Alert Card sub-component ─── */
const AlertCard = ({
  alert,
  styles,
}: {
  alert: PrioritizedAlert;
  styles: { bg: string; border: string; badge: string; badgeLabel: string };
}) => (
  <div className={`rounded-xl border ${styles.border} ${styles.bg} p-4 flex items-start gap-3`}>
    <div className="mt-0.5 shrink-0">
      <alert.icon className="h-4 w-4 text-foreground/70" />
    </div>
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-2 mb-0.5">
        <p className="text-sm font-semibold truncate">{alert.title}</p>
        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${styles.badge}`}>
          {styles.badgeLabel}
        </span>
      </div>
      <p className="text-xs text-muted-foreground line-clamp-2">{alert.message}</p>
    </div>
    {alert.action && (
      <Button
        size="sm"
        variant={alert.priority === 'critical' ? 'destructive' : 'outline'}
        className="shrink-0 text-xs h-7"
        onClick={alert.action}
      >
        {alert.actionLabel}
      </Button>
    )}
  </div>
);

export default Dashboard;
