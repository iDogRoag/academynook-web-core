import { useAuth } from '@/contexts/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { BookOpen, LayoutDashboard, LogOut, User, MessageSquare, Users, Shield, CalendarDays } from 'lucide-react';
import NotificationBell from '@/components/NotificationBell';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useState, useEffect } from 'react';
import { Menu, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { useAdmin } from '@/hooks/use-admin';

const Header = () => {
  const { user, profile, signOut } = useAuth();
  const { isAdmin } = useAdmin();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const navigate = useNavigate();

  // Fetch unread message count (DMs + group chats)
  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }

    const fetchUnread = async () => {
      // Count unread DMs (receiver_id = me, read_at is null)
      const { count: dmCount } = await supabase
        .from('messages')
        .select('*', { count: 'exact', head: true })
        .eq('receiver_id', user.id)
        .is('read_at', null);

      // Get groups I'm a member of with their last_read_at
      const { data: memberships } = await supabase
        .from('group_members')
        .select('group_id, last_read_at')
        .eq('user_id', user.id)
        .eq('status', 'accepted');

      let groupUnread = 0;
      if (memberships && memberships.length > 0) {
        // Count unread messages in each group
        for (const m of memberships) {
          const { count } = await supabase
            .from('messages')
            .select('*', { count: 'exact', head: true })
            .eq('group_id', m.group_id)
            .neq('sender_id', user.id)
            .gt('created_at', m.last_read_at || '1970-01-01');
          groupUnread += count ?? 0;
        }
      }

      setUnreadCount((dmCount ?? 0) + groupUnread);
    };

    fetchUnread();

    // Subscribe to new messages
    const channel = supabase
      .channel('header-unread')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        () => fetchUnread()
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages' },
        () => fetchUnread()
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'group_members', filter: `user_id=eq.${user.id}` },
        () => fetchUnread()
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const initials = profile?.full_name
    ? profile.full_name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : '??';

  return (
    <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-md border-b">
      <div className="container flex items-center justify-between h-16">
        <Link to="/" className="flex items-center gap-2">
          <BookOpen className="h-7 w-7 text-primary" />
          <span className="text-xl font-serif font-bold text-foreground">AcademyNook</span>
        </Link>

        <nav className="hidden md:flex items-center gap-8">
          <Link to="/" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">Home</Link>
          <Link to="/find-tutors" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">Find Tutors</Link>
          <Link to="/groups" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">Study Groups</Link>
          <Link to="/jobs" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">Tutoring Jobs</Link>
          <a href="#how-it-works" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">How It Works</a>
        </nav>

        <div className="hidden md:flex items-center gap-3">
          {user ? (
            <>
              <NotificationBell />
              <Button
                variant="ghost"
                size="icon"
                className="relative"
                onClick={() => navigate('/messages')}
              >
                <MessageSquare className="h-5 w-5" />
                {unreadCount > 0 && (
                  <Badge className="absolute -top-1 -right-1 h-5 min-w-5 px-1 text-[10px] font-bold">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </Badge>
                )}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-2 hover:opacity-80 transition-opacity">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-primary text-primary-foreground text-xs font-semibold">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-sm font-medium">{profile?.full_name?.split(' ')[0]}</span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem onClick={() => navigate('/dashboard')}>
                    <LayoutDashboard className="h-4 w-4 mr-2" /> Dashboard
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('/profile')}>
                    <User className="h-4 w-4 mr-2" /> Profile
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('/groups')}>
                    <Users className="h-4 w-4 mr-2" /> Study Groups
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('/calendar')}>
                    <CalendarDays className="h-4 w-4 mr-2" /> Calendar
                  </DropdownMenuItem>
                  {isAdmin && (
                    <DropdownMenuItem onClick={() => navigate('/admin')}>
                      <Shield className="h-4 w-4 mr-2" /> Admin Panel
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive">
                    <LogOut className="h-4 w-4 mr-2" /> Sign Out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" onClick={() => navigate('/login')}>Log In</Button>
              <Button size="sm" onClick={() => navigate('/signup')}>Sign Up Free</Button>
            </>
          )}
        </div>

        <button
          className="md:hidden p-2 text-foreground"
          onClick={() => setMobileOpen(!mobileOpen)}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t bg-background px-4 py-4 space-y-3">
          <Link to="/" className="block text-sm font-medium py-2" onClick={() => setMobileOpen(false)}>Home</Link>
          <Link to="/find-tutors" className="block text-sm font-medium py-2" onClick={() => setMobileOpen(false)}>Find Tutors</Link>
          <Link to="/groups" className="block text-sm font-medium py-2" onClick={() => setMobileOpen(false)}>Study Groups</Link>
          <Link to="/jobs" className="block text-sm font-medium py-2" onClick={() => setMobileOpen(false)}>Tutoring Jobs</Link>
          <a href="#how-it-works" className="block text-sm font-medium py-2" onClick={() => setMobileOpen(false)}>How It Works</a>
          {user && (
            <Link to="/messages" className="flex items-center gap-2 text-sm font-medium py-2" onClick={() => setMobileOpen(false)}>
              Messages
              {unreadCount > 0 && (
                <Badge className="h-5 min-w-5 px-1 text-[10px] font-bold">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </Badge>
              )}
            </Link>
          )}
          <div className="flex gap-2 pt-2">
            {user ? (
              <>
                <Button variant="ghost" size="sm" className="flex-1" onClick={() => { navigate('/dashboard'); setMobileOpen(false); }}>Dashboard</Button>
                <Button variant="outline" size="sm" className="flex-1" onClick={handleSignOut}>Sign Out</Button>
              </>
            ) : (
              <>
                <Button variant="ghost" size="sm" className="flex-1" onClick={() => { navigate('/login'); setMobileOpen(false); }}>Log In</Button>
                <Button size="sm" className="flex-1" onClick={() => { navigate('/signup'); setMobileOpen(false); }}>Sign Up Free</Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export default Header;
