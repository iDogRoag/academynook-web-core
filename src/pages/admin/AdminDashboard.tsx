import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, AlertTriangle, Shield, BookOpen, Briefcase, MessageSquare } from 'lucide-react';

const AdminDashboard = () => {
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalTutors: 0,
    totalParents: 0,
    openDisputes: 0,
    totalBookings: 0,
    totalGroups: 0,
    activeJobs: 0,
    suspendedUsers: 0,
  });

  useEffect(() => {
    const fetchStats = async () => {
      const [profiles, disputes, bookings, groups, jobs] = await Promise.all([
        supabase.from('profiles').select('user_type, suspended'),
        supabase.from('disputes').select('status'),
        supabase.from('bookings').select('id'),
        supabase.from('groups').select('id'),
        supabase.from('job_postings').select('status'),
      ]);

      const profileData = profiles.data || [];
      const disputeData = disputes.data || [];
      const jobData = jobs.data || [];

      setStats({
        totalUsers: profileData.length,
        totalTutors: profileData.filter((p: any) => p.user_type === 'tutor').length,
        totalParents: profileData.filter((p: any) => p.user_type === 'parent').length,
        openDisputes: disputeData.filter((d: any) => d.status === 'open' || d.status === 'investigating').length,
        totalBookings: bookings.data?.length || 0,
        totalGroups: groups.data?.length || 0,
        activeJobs: jobData.filter((j: any) => j.status === 'open').length,
        suspendedUsers: profileData.filter((p: any) => p.suspended).length,
      });
    };

    fetchStats();
  }, []);

  const statCards = [
    { label: 'Total Users', value: stats.totalUsers, icon: Users, color: 'text-primary', link: '/admin/users' },
    { label: 'Tutors', value: stats.totalTutors, icon: BookOpen, color: 'text-accent' },
    { label: 'Parents', value: stats.totalParents, icon: Users, color: 'text-muted-foreground' },
    { label: 'Open Disputes', value: stats.openDisputes, icon: AlertTriangle, color: 'text-destructive', link: '/admin/disputes' },
    { label: 'Suspended Users', value: stats.suspendedUsers, icon: Shield, color: 'text-destructive', link: '/admin/users' },
    { label: 'Total Bookings', value: stats.totalBookings, icon: BookOpen, color: 'text-primary' },
    { label: 'Active Groups', value: stats.totalGroups, icon: MessageSquare, color: 'text-primary' },
    { label: 'Open Jobs', value: stats.activeJobs, icon: Briefcase, color: 'text-accent' },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-foreground font-display">Admin Dashboard</h1>
            <p className="text-muted-foreground mt-1">Overview of platform activity</p>
          </div>
          <div className="flex gap-3">
            <Link to="/admin/users" className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:opacity-90 transition">
              Manage Users
            </Link>
            <Link to="/admin/disputes" className="px-4 py-2 bg-destructive text-destructive-foreground rounded-lg text-sm font-medium hover:opacity-90 transition">
              Disputes
            </Link>
            <Link to="/admin/verifications" className="px-4 py-2 bg-accent text-accent-foreground rounded-lg text-sm font-medium hover:opacity-90 transition">
              Verifications
            </Link>
            <Link to="/admin/compliance" className="px-4 py-2 bg-secondary text-secondary-foreground rounded-lg text-sm font-medium hover:opacity-90 transition">
              Compliance
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map((stat) => {
            const content = (
              <Card key={stat.label} className="hover:shadow-md transition-shadow">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">{stat.label}</CardTitle>
                  <stat.icon className={`h-5 w-5 ${stat.color}`} />
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-foreground">{stat.value}</div>
                </CardContent>
              </Card>
            );

            return stat.link ? (
              <Link key={stat.label} to={stat.link}>{content}</Link>
            ) : (
              <div key={stat.label}>{content}</div>
            );
          })}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default AdminDashboard;
