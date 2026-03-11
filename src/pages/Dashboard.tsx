import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { CalendarDays, Users, MessageCircle, CreditCard, BookOpen, Bell } from 'lucide-react';

const Dashboard = () => {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const isParent = profile?.user_type === 'parent';

  const quickActions = isParent
    ? [
        { icon: BookOpen, label: 'Find a Tutor', desc: 'Browse verified tutors near you', action: () => navigate('/find-tutors') },
        { icon: MessageCircle, label: 'Messages', desc: 'Chat with tutors', action: () => navigate('/messages') },
        { icon: Users, label: 'My Groups', desc: 'Manage your study groups', action: () => navigate('/groups') },
        { icon: CalendarDays, label: 'Sessions', desc: 'View upcoming sessions', action: () => navigate('/bookings') },
        { icon: Bell, label: 'Notifications', desc: 'Manage alert preferences', action: () => navigate('/settings/notifications') },
      ]
    : [
        { icon: MessageCircle, label: 'Messages', desc: 'Chat with parents', action: () => navigate('/messages') },
        { icon: Users, label: 'Study Groups', desc: 'Manage your groups', action: () => navigate('/groups') },
        { icon: CalendarDays, label: 'My Sessions', desc: 'Upcoming sessions', action: () => navigate('/bookings') },
        { icon: CreditCard, label: 'Earnings', desc: 'View your earnings', action: () => {} },
        { icon: Bell, label: 'Notifications', desc: 'Manage alert preferences', action: () => navigate('/settings/notifications') },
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
              {isParent ? "Manage your child's learning journey" : 'Manage your tutoring sessions and students'}
            </p>
          </div>

          {/* Quick actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {quickActions.map((item, i) => (
              <button
                key={i}
                onClick={item.action}
                className="group bg-card border rounded-2xl p-6 text-left space-y-3 hover:shadow-md hover:shadow-primary/5 hover:-translate-y-0.5 transition-all duration-200"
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

export default Dashboard;
