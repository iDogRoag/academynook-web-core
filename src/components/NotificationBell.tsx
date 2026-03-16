import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Bell, Check, CheckCheck, CalendarDays, Trash2, Settings, Volume2, VolumeX, BellRing, BellOff, Users, MessageSquare, CreditCard, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { useNotificationPreferences } from '@/hooks/use-notification-preferences';

interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  link: string | null;
  created_at: string;
}

// Play a short notification sound using Web Audio API
function playNotificationSound() {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // Audio not available
  }
}

// Request browser notification permission
async function requestPushPermission() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'default') {
    await Notification.requestPermission();
  }
}

function showBrowserNotification(title: string, body: string, link?: string | null) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const n = new Notification(title, { body, icon: '/favicon.ico' });
  if (link) {
    n.onclick = () => { window.focus(); n.close(); };
  }
}

export default function NotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const initialLoadDone = useRef(false);
  const { prefs, update, shouldNotify } = useNotificationPreferences();

  const unreadCount = notifications.filter(n => !n.read).length;

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);
    if (data) setNotifications(data as Notification[]);
  }, [user]);

  useEffect(() => {
    fetchNotifications().then(() => {
      initialLoadDone.current = true;
    });
    requestPushPermission();

    if (!user) return;

    const channel = supabase
      .channel('notifications-bell')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        (payload) => {
          const newNotif = payload.new as Notification;
          setNotifications(prev => [newNotif, ...prev]);
          if (initialLoadDone.current && shouldNotify(newNotif.type)) {
            if (prefs.soundEnabled) playNotificationSound();
            if (prefs.browserEnabled && document.hidden) {
              showBrowserNotification(newNotif.title, newNotif.message, newNotif.link);
            }
          }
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

  const handleClick = (notification: Notification) => {
    if (!notification.read) markAsRead(notification.id);
    if (notification.link) {
      setOpen(false);
      navigate(notification.link);
    }
  };

  const iconForType = (type: string) => {
    switch (type) {
      case 'booking': return <CalendarDays className="h-4 w-4 text-primary shrink-0" />;
      case 'group': return <Users className="h-4 w-4 text-accent-foreground shrink-0" />;
      case 'message': return <MessageSquare className="h-4 w-4 text-secondary-foreground shrink-0" />;
      case 'payment': return <CreditCard className="h-4 w-4 text-primary shrink-0" />;
      default: return <Bell className="h-4 w-4 text-muted-foreground shrink-0" />;
    }
  };

  if (!user) return null;

  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (!v) setShowSettings(false); }}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <Badge className="absolute -top-1 -right-1 h-5 min-w-5 px-1 text-[10px] font-bold">
              {unreadCount > 99 ? '99+' : unreadCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        {showSettings ? (
          <div className="space-y-1">
            <div className="flex items-center gap-2 px-4 py-3 border-b">
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setShowSettings(false)}>
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <h3 className="font-semibold text-sm">Notification Settings</h3>
            </div>
            <div className="px-4 py-3 space-y-4">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Alerts</p>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {prefs.soundEnabled ? <Volume2 className="h-4 w-4 text-primary" /> : <VolumeX className="h-4 w-4 text-muted-foreground" />}
                  <span className="text-sm">Sound</span>
                </div>
                <Switch checked={prefs.soundEnabled} onCheckedChange={(v) => update({ soundEnabled: v })} />
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {prefs.browserEnabled ? <BellRing className="h-4 w-4 text-primary" /> : <BellOff className="h-4 w-4 text-muted-foreground" />}
                  <span className="text-sm">Browser notifications</span>
                </div>
                <Switch checked={prefs.browserEnabled} onCheckedChange={(v) => update({ browserEnabled: v })} />
              </div>

              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide pt-2">Notification Types</p>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-primary" />
                  <span className="text-sm">Bookings</span>
                </div>
                <Switch checked={prefs.bookingNotifs} onCheckedChange={(v) => update({ bookingNotifs: v })} />
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-primary" />
                  <span className="text-sm">Study groups</span>
                </div>
                <Switch checked={prefs.groupNotifs} onCheckedChange={(v) => update({ groupNotifs: v })} />
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-primary" />
                  <span className="text-sm">Messages</span>
                </div>
                <Switch checked={prefs.messageNotifs} onCheckedChange={(v) => update({ messageNotifs: v })} />
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <h3 className="font-semibold text-sm">Notifications</h3>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <Button variant="ghost" size="sm" className="h-7 text-xs gap-1" onClick={markAllRead}>
                    <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                  </Button>
                )}
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setShowSettings(true)} title="Settings">
                  <Settings className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <ScrollArea className="max-h-80">
              {notifications.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No notifications yet
                </div>
              ) : notifications.length > 0 && (
                <div className="border-t px-4 py-2">
                  <Button variant="ghost" size="sm" className="w-full text-xs text-primary" onClick={() => { setOpen(false); navigate('/notifications'); }}>
                    View all notifications
                  </Button>
                </div>
              ) : (
                <div className="divide-y">
                  {notifications.map(n => (
                    <div
                      key={n.id}
                      className={cn(
                        'flex items-start gap-3 px-4 py-3 cursor-pointer hover:bg-muted/50 transition-colors group',
                        !n.read && 'bg-primary/5'
                      )}
                      onClick={() => handleClick(n)}
                    >
                      <div className="mt-0.5">{iconForType(n.type)}</div>
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <p className={cn('text-sm leading-tight', !n.read && 'font-semibold')}>
                          {n.title}
                        </p>
                        <p className="text-xs text-muted-foreground line-clamp-2">{n.message}</p>
                        <p className="text-[11px] text-muted-foreground/70">
                          {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        {!n.read && (
                          <button
                            className="p-1 rounded hover:bg-muted"
                            onClick={e => { e.stopPropagation(); markAsRead(n.id); }}
                            title="Mark as read"
                          >
                            <Check className="h-3.5 w-3.5 text-muted-foreground" />
                          </button>
                        )}
                        <button
                          className="p-1 rounded hover:bg-destructive/10"
                          onClick={e => { e.stopPropagation(); deleteNotification(n.id); }}
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
