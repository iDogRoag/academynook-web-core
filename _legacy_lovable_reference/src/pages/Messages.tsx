import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Send, MessageCircle, Search } from 'lucide-react';
import { cn } from '@/lib/utils';

// ── Types ──────────────────────────────────────────────────────────────────
interface Contact {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  user_type: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
}

interface Message {
  id: string;
  content: string;
  sender_id: string;
  receiver_id: string | null;
  created_at: string;
  read_at: string | null;
}

// ── Helpers ────────────────────────────────────────────────────────────────
const initials = (name: string) =>
  name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

const timeLabel = (iso: string) => {
  const d = new Date(iso);
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - d.getTime()) / 86400000);
  if (diffDays === 0) return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return d.toLocaleDateString('en-GB', { weekday: 'short' });
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

export default function Messages() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeUserId = searchParams.get('with');

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [newMsg, setNewMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [contactSearch, setContactSearch] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const myId = user?.id;

  // ── Active contact info ────────────────────────────────────────────────
  const activeContact = contacts.find(c => c.user_id === activeUserId) ?? null;

  // ── Fetch contacts (conversations) ─────────────────────────────────────
  const fetchContacts = useCallback(async () => {
    if (!myId) return;
    setLoadingContacts(true);

    // Fetch all DMs involving current user
    const { data: msgs } = await supabase
      .from('messages')
      .select('*')
      .or(`sender_id.eq.${myId},receiver_id.eq.${myId}`)
      .is('group_id', null)
      .order('created_at', { ascending: false });

    if (!msgs || msgs.length === 0) {
      setContacts([]);
      setLoadingContacts(false);
      return;
    }

    // Build contact map: last message, unread count per contact
    const contactMap = new Map<string, { lastMsg: typeof msgs[0]; unread: number }>();
    for (const m of msgs) {
      const otherId = m.sender_id === myId ? m.receiver_id : m.sender_id;
      if (!otherId) continue;
      if (!contactMap.has(otherId)) {
        contactMap.set(otherId, { lastMsg: m, unread: 0 });
      }
      if (m.receiver_id === myId && !m.read_at) {
        const entry = contactMap.get(otherId)!;
        entry.unread += 1;
      }
    }

    // Fetch profiles for all contacts
    const contactIds = Array.from(contactMap.keys());
    const { data: profiles } = await supabase
      .from('profiles')
      .select('user_id, full_name, avatar_url, user_type')
      .in('user_id', contactIds);

    const profileMap = new Map(
      (profiles ?? []).map(p => [p.user_id, p])
    );

    const contactList: Contact[] = contactIds
      .map(cid => {
        const entry = contactMap.get(cid)!;
        const profile = profileMap.get(cid);
        return {
          user_id: cid,
          full_name: profile?.full_name ?? 'Unknown',
          avatar_url: profile?.avatar_url ?? null,
          user_type: profile?.user_type ?? 'parent',
          lastMessage: entry.lastMsg.content,
          lastMessageAt: entry.lastMsg.created_at,
          unreadCount: entry.unread,
        };
      })
      .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());

    setContacts(contactList);
    setLoadingContacts(false);
  }, [myId]);

  useEffect(() => { fetchContacts(); }, [fetchContacts]);

  // ── Fetch messages for active conversation ────────────────────────────
  const fetchMessages = useCallback(async () => {
    if (!myId || !activeUserId) { setMessages([]); return; }
    setLoadingMessages(true);

    const { data } = await supabase
      .from('messages')
      .select('*')
      .is('group_id', null)
      .or(`and(sender_id.eq.${myId},receiver_id.eq.${activeUserId}),and(sender_id.eq.${activeUserId},receiver_id.eq.${myId})`)
      .order('created_at', { ascending: true });

    setMessages((data as Message[]) ?? []);
    setLoadingMessages(false);

    // Mark unread messages as read
    if (data && data.length > 0) {
      const unread = data.filter(m => m.receiver_id === myId && !m.read_at);
      if (unread.length > 0) {
        await supabase
          .from('messages')
          .update({ read_at: new Date().toISOString() })
          .in('id', unread.map(m => m.id));

        // Update contact unread count locally
        setContacts(prev => prev.map(c =>
          c.user_id === activeUserId ? { ...c, unreadCount: 0 } : c
        ));
      }
    }
  }, [myId, activeUserId]);

  useEffect(() => { fetchMessages(); }, [fetchMessages]);

  // ── Auto-scroll to bottom ──────────────────────────────────────────────
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Focus input when conversation opens
  useEffect(() => {
    if (activeUserId) inputRef.current?.focus();
  }, [activeUserId]);

  // ── Realtime subscription ──────────────────────────────────────────────
  useEffect(() => {
    if (!myId) return;

    const channel = supabase
      .channel('user-messages')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const msg = payload.new as Message;
          // Only handle DMs involving current user
          if (msg.sender_id !== myId && msg.receiver_id !== myId) return;

          const otherId = msg.sender_id === myId ? msg.receiver_id : msg.sender_id;

          // If viewing this conversation, add message + mark read
          if (otherId === activeUserId) {
            setMessages(prev => [...prev, msg]);
            if (msg.receiver_id === myId) {
              supabase.from('messages').update({ read_at: new Date().toISOString() }).eq('id', msg.id).then();
            }
          }

          // Update contacts list
          setContacts(prev => {
            const existing = prev.find(c => c.user_id === otherId);
            if (existing) {
              return prev.map(c =>
                c.user_id === otherId
                  ? {
                      ...c,
                      lastMessage: msg.content,
                      lastMessageAt: msg.created_at,
                      unreadCount: otherId === activeUserId ? 0 : c.unreadCount + (msg.receiver_id === myId ? 1 : 0),
                    }
                  : c
              ).sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
            }
            // New contact – refetch
            fetchContacts();
            return prev;
          });
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [myId, activeUserId, fetchContacts]);

  // ── Send message ───────────────────────────────────────────────────────
  const handleSend = async () => {
    if (!myId || !activeUserId || !newMsg.trim() || sending) return;
    setSending(true);

    const { error } = await supabase.from('messages').insert({
      sender_id: myId,
      receiver_id: activeUserId,
      content: newMsg.trim(),
    });

    if (!error) setNewMsg('');
    setSending(false);
    inputRef.current?.focus();
  };

  // ── If a new conversation via ?with= but no contact yet, fetch their profile ──
  useEffect(() => {
    if (!activeUserId || contacts.find(c => c.user_id === activeUserId)) return;

    const fetchNewContact = async () => {
      const { data } = await supabase
        .from('profiles')
        .select('user_id, full_name, avatar_url, user_type')
        .eq('user_id', activeUserId)
        .single();

      if (data) {
        setContacts(prev => {
          if (prev.find(c => c.user_id === data.user_id)) return prev;
          return [{
            user_id: data.user_id,
            full_name: data.full_name,
            avatar_url: data.avatar_url,
            user_type: data.user_type,
            lastMessage: '',
            lastMessageAt: new Date().toISOString(),
            unreadCount: 0,
          }, ...prev];
        });
      }
    };
    fetchNewContact();
  }, [activeUserId, contacts]);

  // ── Filter contacts ────────────────────────────────────────────────────
  const filteredContacts = contacts.filter(c =>
    !contactSearch.trim() || c.full_name.toLowerCase().includes(contactSearch.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main className="flex-1 flex flex-col">
        <div className="container flex-1 py-6">
          <div className="bg-card border rounded-2xl overflow-hidden flex h-[calc(100vh-12rem)] min-h-[500px]">

            {/* ── Sidebar: contact list ── */}
            <div className={cn(
              'w-full md:w-80 lg:w-96 border-r flex flex-col shrink-0',
              activeUserId ? 'hidden md:flex' : 'flex'
            )}>
              <div className="p-4 border-b space-y-3">
                <h2 className="font-serif font-bold text-lg">Messages</h2>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search conversations…"
                    className="pl-10 h-9 text-sm"
                    value={contactSearch}
                    onChange={e => setContactSearch(e.target.value)}
                  />
                </div>
              </div>

              <ScrollArea className="flex-1">
                {loadingContacts ? (
                  <div className="p-4 space-y-4">
                    {[...Array(5)].map((_, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <Skeleton className="h-10 w-10 rounded-full" />
                        <div className="flex-1 space-y-2">
                          <Skeleton className="h-4 w-28" />
                          <Skeleton className="h-3 w-40" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredContacts.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground text-sm space-y-3">
                    <MessageCircle className="h-10 w-10 mx-auto text-muted-foreground/30" />
                    <p>No conversations yet.</p>
                    <Button variant="outline" size="sm" onClick={() => navigate('/find-tutors')}>
                      Find a Tutor
                    </Button>
                  </div>
                ) : (
                  filteredContacts.map(c => (
                    <button
                      key={c.user_id}
                      onClick={() => setSearchParams({ with: c.user_id })}
                      className={cn(
                        'w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-muted/50 transition-colors',
                        activeUserId === c.user_id && 'bg-muted/70'
                      )}
                    >
                      <Avatar className="h-10 w-10 shrink-0">
                        {c.avatar_url && <AvatarImage src={c.avatar_url} />}
                        <AvatarFallback className="bg-primary/10 text-primary text-sm">{initials(c.full_name)}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-medium text-sm truncate">{c.full_name}</p>
                          <span className="text-xs text-muted-foreground shrink-0">{timeLabel(c.lastMessageAt)}</span>
                        </div>
                        <p className="text-xs text-muted-foreground truncate">{c.lastMessage || 'Start a conversation'}</p>
                      </div>
                      {c.unreadCount > 0 && (
                        <span className="h-5 min-w-[1.25rem] px-1.5 rounded-full bg-primary text-primary-foreground text-xs font-medium flex items-center justify-center shrink-0">
                          {c.unreadCount}
                        </span>
                      )}
                    </button>
                  ))
                )}
              </ScrollArea>
            </div>

            {/* ── Chat area ── */}
            <div className={cn(
              'flex-1 flex flex-col',
              !activeUserId ? 'hidden md:flex' : 'flex'
            )}>
              {!activeUserId ? (
                <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
                  <div className="text-center space-y-3">
                    <MessageCircle className="h-12 w-12 mx-auto text-muted-foreground/20" />
                    <p>Select a conversation to start chatting</p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Chat header */}
                  <div className="px-4 py-3 border-b flex items-center gap-3">
                    <button
                      className="md:hidden shrink-0 text-muted-foreground hover:text-foreground"
                      onClick={() => setSearchParams({})}
                    >
                      <ArrowLeft className="h-5 w-5" />
                    </button>
                    <Avatar className="h-8 w-8 shrink-0">
                      {activeContact?.avatar_url && <AvatarImage src={activeContact.avatar_url} />}
                      <AvatarFallback className="bg-primary/10 text-primary text-xs">
                        {initials(activeContact?.full_name ?? '?')}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="font-medium text-sm truncate">{activeContact?.full_name ?? 'Loading...'}</p>
                      <p className="text-xs text-muted-foreground capitalize">{activeContact?.user_type}</p>
                    </div>
                  </div>

                  {/* Messages */}
                  <ScrollArea className="flex-1 p-4">
                    {loadingMessages ? (
                      <div className="space-y-4">
                        {[...Array(4)].map((_, i) => (
                          <div key={i} className={cn('flex', i % 2 === 0 ? 'justify-end' : 'justify-start')}>
                            <Skeleton className="h-10 w-48 rounded-2xl" />
                          </div>
                        ))}
                      </div>
                    ) : messages.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                        <p>No messages yet. Say hello! 👋</p>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {messages.map((m, idx) => {
                          const isMine = m.sender_id === myId;
                          const showDate = idx === 0 || new Date(m.created_at).toDateString() !== new Date(messages[idx - 1].created_at).toDateString();

                          return (
                            <div key={m.id}>
                              {showDate && (
                                <p className="text-center text-xs text-muted-foreground py-3">
                                  {new Date(m.created_at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
                                </p>
                              )}
                              <div className={cn('flex', isMine ? 'justify-end' : 'justify-start')}>
                                <div className={cn(
                                  'max-w-[75%] rounded-2xl px-4 py-2.5 text-sm',
                                  isMine
                                    ? 'bg-primary text-primary-foreground rounded-br-md'
                                    : 'bg-muted text-foreground rounded-bl-md'
                                )}>
                                  <p className="break-words whitespace-pre-wrap">{m.content}</p>
                                  <p className={cn(
                                    'text-[10px] mt-1 text-right',
                                    isMine ? 'text-primary-foreground/60' : 'text-muted-foreground'
                                  )}>
                                    {new Date(m.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                                  </p>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                        <div ref={messagesEndRef} />
                      </div>
                    )}
                  </ScrollArea>

                  {/* Input */}
                  <div className="p-4 border-t">
                    <form
                      onSubmit={e => { e.preventDefault(); handleSend(); }}
                      className="flex items-center gap-2"
                    >
                      <Input
                        ref={inputRef}
                        value={newMsg}
                        onChange={e => setNewMsg(e.target.value)}
                        placeholder="Type a message…"
                        className="flex-1"
                        maxLength={2000}
                        disabled={sending}
                      />
                      <Button type="submit" size="icon" disabled={!newMsg.trim() || sending}>
                        <Send className="h-4 w-4" />
                      </Button>
                    </form>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
