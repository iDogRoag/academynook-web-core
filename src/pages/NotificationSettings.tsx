import { useNavigate } from 'react-router-dom';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { ArrowLeft, Volume2, VolumeX, BellRing, BellOff, CalendarDays, Users, MessageSquare, CreditCard } from 'lucide-react';
import { useNotificationPreferences } from '@/hooks/use-notification-preferences';

export default function NotificationSettings() {
  const navigate = useNavigate();
  const { prefs, update } = useNotificationPreferences();

  const alertSettings = [
    {
      key: 'soundEnabled' as const,
      label: 'Notification sound',
      desc: 'Play a chime when new notifications arrive',
      iconOn: <Volume2 className="h-5 w-5 text-primary" />,
      iconOff: <VolumeX className="h-5 w-5 text-muted-foreground" />,
    },
    {
      key: 'browserEnabled' as const,
      label: 'Browser notifications',
      desc: 'Show OS-level alerts when the tab is in the background',
      iconOn: <BellRing className="h-5 w-5 text-primary" />,
      iconOff: <BellOff className="h-5 w-5 text-muted-foreground" />,
    },
  ];

  const typeSettings = [
    {
      key: 'bookingNotifs' as const,
      label: 'Bookings',
      desc: 'New requests, confirmations, and cancellations',
      icon: <CalendarDays className="h-5 w-5 text-primary" />,
    },
    {
      key: 'paymentNotifs' as const,
      label: 'Payments',
      desc: 'Payment releases, escrow confirmations, and receipts',
      icon: <CreditCard className="h-5 w-5 text-primary" />,
    },
    {
      key: 'groupNotifs' as const,
      label: 'Study groups',
      desc: 'Join requests, acceptances, and schedule changes',
      icon: <Users className="h-5 w-5 text-primary" />,
    },
    {
      key: 'messageNotifs' as const,
      label: 'Messages',
      desc: 'New group and direct messages',
      icon: <MessageSquare className="h-5 w-5 text-primary" />,
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="py-10">
        <div className="container max-w-2xl space-y-8">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-3xl font-serif font-bold">Notification Settings</h1>
              <p className="text-muted-foreground mt-1">Control how and when you receive alerts</p>
            </div>
          </div>

          {/* Alert delivery */}
          <div className="bg-card border rounded-2xl p-6 space-y-5">
            <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">Alert Delivery</h2>
            {alertSettings.map((s) => (
              <div key={s.key} className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {prefs[s.key] ? s.iconOn : s.iconOff}
                  <div>
                    <p className="text-sm font-medium">{s.label}</p>
                    <p className="text-xs text-muted-foreground">{s.desc}</p>
                  </div>
                </div>
                <Switch checked={prefs[s.key]} onCheckedChange={(v) => update({ [s.key]: v })} />
              </div>
            ))}
          </div>

          {/* Notification types */}
          <div className="bg-card border rounded-2xl p-6 space-y-5">
            <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">Notification Types</h2>
            {typeSettings.map((s) => (
              <div key={s.key} className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {s.icon}
                  <div>
                    <p className="text-sm font-medium">{s.label}</p>
                    <p className="text-xs text-muted-foreground">{s.desc}</p>
                  </div>
                </div>
                <Switch checked={prefs[s.key]} onCheckedChange={(v) => update({ [s.key]: v })} />
              </div>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
