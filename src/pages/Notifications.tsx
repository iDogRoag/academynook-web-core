import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import {
  Bell, CalendarDays, Users, MessageSquare, CreditCard, Check, CheckCheck,
  Trash2, Settings, ArrowLeft, Filter,
} from 'lucide-react';
import { format, isToday, isYesterday, parseISO } from 'date-fns';

interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  link: string | null;
  created_at: string;
}

type FilterType = 'all' | 'booking' | 'group' | 'message' | 'payment';

const iconForType = (type: string) => {
  switch (type) {
    case 'booking': return <CalendarDays className="h-4 w-4 text-primary shrink-0" />;
    case 'group': return <Users className="h-4 w-4 text-accent-foreground shrink-0" />;
    case 'message': return <MessageSquare className="h-4 w-4 text-secondary-foreground shrink-0" />;
    case 'payment': return <CreditCard className="h-4 w-4 text-primary shrink-0" />;
    default: return <Bell className="h-4 w-4 text-muted-foreground shrink-0" />;
  }
};

function groupByDate(notifications: Notification[]): Record<string, Notification[]> {
  const groups: Record<string, Notification[]> = {};
  for (const n of notifications) {
    const date = parseISO(n.created_at);
    let label: string;
    if (isToday(date)) label = 'Today';
    else if (isYesterday(date)) label = 'Yesterday';
    else label = format(date, 'EEEE, MMMM d');
    if (!groups[label]) groups[label] = [];
    groups[label].push(n);
  }
  return groups;
}

export default function Notifications() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [filter, setFilter] = useState<FilterType>('all');
  const [loading, setLoading] = useState(true);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(200);
    if (data) setNotifications(data as Notification[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    fetchNotifications();

    if (!user) return;
    const channel = supabase
      .channel('notifications-page')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        (payload) => {
          setNotifications(prev => [payload.new as Notification, ...prev]);
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        (payload) => {
          const updated = payload.new as Notification;
          setNotifications(prev => prev.map(n => n.id === updated.id ? updated : n));
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        (payload) => {
          const deleted = payload.old as { id: string };
          setNotifications(prev => prev.filter(n => n.id !== deleted.id));
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user, fetchNotifications]);

  const filtered = filter === 'all' ? notifications : notifications.filter(n => n.type === filter);
  const unreadCount = notifications.filter(n => !n.read).length;
  const grouped = groupByDate(filtered);

  const markAsRead = async (id: string) => {
    await supabase.from('notifications').update({ read: true }).eq('id', id);
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const markAllRead = async () => {
    const unreadIds = notifications.filter(n => !n.read).map(n => n.id);
    if (unreadIds.length === 0) return;
    await supabase.from('notifications').update({ read: true }).in('id', unreadIds);
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const deleteNotification = async (id: string) => {
    await supabase.from('notifications').delete().eq('id', id);
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const clearAll = async () => {
    if (notifications.length === 0) return;
    const ids = notifications.map(n => n.id);
    await supabase.from('notifications').delete().in('id', ids);
    setNotifications([]);
  };

  const handleClick = (n: Notification) => {
    if (!n.read) markAsRead(n.id);
    if (n.link) navigate(n.link);
  };

  const formatTime = (dateStr: string) => {
    return format(parseISO(dateStr), 'h:mm a');
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="py-10">
        <div className="container max-w-3xl space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <div>
                <h1 className="text-3xl font-serif font-bold">Notifications</h1>
                <p className="text-muted-foreground text-sm mt-0.5">
                  {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up!'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <Button variant="outline" size="sm" className="gap-1.5" onClick={markAllRead}>
                  <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                </Button>
              )}
              <Button variant="ghost" size="icon" onClick={() => navigate('/settings/notifications')} title="Settings">
                <Settings className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Filter tabs */}
          <Tabs value={filter} onValueChange={(v) => setFilter(v as FilterType)}>
            <TabsList className="w-full justify-start">
              <TabsTrigger value="all" className="gap-1.5">
                <Filter className="h-3.5 w-3.5" /> All
              </TabsTrigger>
              <TabsTrigger value="booking" className="gap-1.5">
                <CalendarDays className="h-3.5 w-3.5" /> Bookings
              </TabsTrigger>
              <TabsTrigger value="payment" className="gap-1.5">
                <CreditCard className="h-3.5 w-3.5" /> Payments
              </TabsTrigger>
              <TabsTrigger value="group" className="gap-1.5">
                <Users className="h-3.5 w-3.5" /> Groups
              </TabsTrigger>
              <TabsTrigger value="message" className="gap-1.5">
                <MessageSquare className="h-3.5 w-3.5" /> Messages
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Notification list grouped by date */}
          {loading ? (
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="animate-pulse flex gap-3 p-4 rounded-xl bg-card border">
                  <div className="h-4 w-4 rounded bg-muted mt-1" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-muted rounded w-1/3" />
                    <div className="h-3 bg-muted rounded w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16 space-y-3">
              <Bell className="h-12 w-12 text-muted-foreground/30 mx-auto" />
              <p className="text-muted-foreground">
                {filter === 'all' ? 'No notifications yet' : `No ${filter} notifications`}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {Object.entries(grouped).map(([dateLabel, items]) => (
                <div key={dateLabel} className="space-y-2">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide px-1">
                    {dateLabel}
                  </h3>
                  <div className="space-y-1">
                    {items.map(n => (
                      <div
                        key={n.id}
                        className={cn(
                          'flex items-start gap-3 px-4 py-3 rounded-xl cursor-pointer hover:bg-muted/50 transition-colors group border',
                          !n.read ? 'bg-primary/5 border-primary/10' : 'bg-card border-transparent'
                        )}
                        onClick={() => handleClick(n)}
                      >
                        <div className="mt-0.5">{iconForType(n.type)}</div>
                        <div className="flex-1 min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <p className={cn('text-sm leading-tight', !n.read && 'font-semibold')}>
                              {n.title}
                            </p>
                            {!n.read && (
                              <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground line-clamp-2">{n.message}</p>
                          <p className="text-[11px] text-muted-foreground/60">{formatTime(n.created_at)}</p>
                        </div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                          {!n.read && (
                            <button
                              className="p-1.5 rounded-lg hover:bg-muted"
                              onClick={e => { e.stopPropagation(); markAsRead(n.id); }}
                              title="Mark as read"
                            >
                              <Check className="h-3.5 w-3.5 text-muted-foreground" />
                            </button>
                          )}
                          <button
                            className="p-1.5 rounded-lg hover:bg-destructive/10"
                            onClick={e => { e.stopPropagation(); deleteNotification(n.id); }}
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {/* Clear all */}
              {notifications.length > 0 && (
                <div className="text-center pt-4">
                  <Button variant="ghost" size="sm" className="text-xs text-muted-foreground" onClick={clearAll}>
                    <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Clear all notifications
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
