import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Send, MessageCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ChatMessage {
  id: string;
  content: string;
  sender_id: string;
  created_at: string;
}

interface SenderProfile {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
}

const ini = (name: string) =>
  name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

interface GroupChatProps {
  groupId: string;
  isMember: boolean;
}

export default function GroupChat({ groupId, isMember }: GroupChatProps) {
  const { user } = useAuth();
  const myId = user?.id;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [profiles, setProfiles] = useState<Map<string, SenderProfile>>(new Map());
  const [loading, setLoading] = useState(true);
  const [newMsg, setNewMsg] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // ── Fetch profiles helper ──────────────────────────────────────────────
  const ensureProfiles = useCallback(async (userIds: string[]) => {
    const missing = userIds.filter(id => !profiles.has(id));
    if (!missing.length) return;

    const { data } = await supabase
      .from('profiles')
      .select('user_id, full_name, avatar_url')
      .in('user_id', missing);

    if (data) {
      setProfiles(prev => {
        const next = new Map(prev);
        data.forEach(p => next.set(p.user_id, p as SenderProfile));
        return next;
      });
    }
  }, [profiles]);

  // ── Fetch initial messages ─────────────────────────────────────────────
  useEffect(() => {
    const fetchMessages = async () => {
      setLoading(true);
      const { data } = await supabase
        .from('messages')
        .select('id, content, sender_id, created_at')
        .eq('group_id', groupId)
        .order('created_at', { ascending: true })
        .limit(200);

      const msgs = (data ?? []) as ChatMessage[];
      setMessages(msgs);

      // Fetch profiles
      const senderIds = [...new Set(msgs.map(m => m.sender_id))];
      if (senderIds.length) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('user_id, full_name, avatar_url')
          .in('user_id', senderIds);
        const map = new Map<string, SenderProfile>();
        (profs ?? []).forEach(p => map.set(p.user_id, p as SenderProfile));
        setProfiles(map);
      }

      setLoading(false);
    };
    fetchMessages();
  }, [groupId]);

  // ── Mark messages as read ──────────────────────────────────────────────
  useEffect(() => {
    if (!myId || !isMember) return;
    
    // Update last_read_at when viewing the chat
    const updateLastRead = async () => {
      await supabase
        .from('group_members')
        .update({ last_read_at: new Date().toISOString() })
        .eq('group_id', groupId)
        .eq('user_id', myId);
    };
    
    updateLastRead();
    
    // Also update when new messages come in while viewing
    const interval = setInterval(updateLastRead, 5000);
    return () => clearInterval(interval);
  }, [groupId, myId, isMember]);

  // ── Auto-scroll ────────────────────────────────────────────────────────
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // ── Realtime ───────────────────────────────────────────────────────────
  useEffect(() => {
    const channel = supabase
      .channel(`group-chat-${groupId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `group_id=eq.${groupId}` },
        async (payload) => {
          const msg = payload.new as ChatMessage;
          setMessages(prev => [...prev, msg]);
          await ensureProfiles([msg.sender_id]);
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [groupId, ensureProfiles]);

  // ── Send ───────────────────────────────────────────────────────────────
  const handleSend = async () => {
    if (!myId || !newMsg.trim() || sending) return;
    setSending(true);

    const { error } = await supabase.from('messages').insert({
      sender_id: myId,
      group_id: groupId,
      content: newMsg.trim(),
    });

    if (!error) setNewMsg('');
    setSending(false);
    inputRef.current?.focus();
  };

  if (!isMember) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center space-y-3">
        <MessageCircle className="h-10 w-10 text-muted-foreground/30" />
        <p className="text-sm text-muted-foreground">Join this group to participate in the chat.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[500px]">
      {/* Messages area */}
      <ScrollArea className="flex-1 p-4">
        {loading ? (
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className={cn('flex gap-3', i % 2 === 0 ? 'justify-start' : 'justify-end')}>
                {i % 2 === 0 && <Skeleton className="h-8 w-8 rounded-full shrink-0" />}
                <Skeleton className="h-12 w-48 rounded-2xl" />
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
            <p>No messages yet. Start the conversation! 💬</p>
          </div>
        ) : (
          <div className="space-y-1.5">
            {messages.map((m, idx) => {
              const isMine = m.sender_id === myId;
              const sender = profiles.get(m.sender_id);
              const showDate = idx === 0 || new Date(m.created_at).toDateString() !== new Date(messages[idx - 1].created_at).toDateString();
              const showSender = !isMine && (idx === 0 || messages[idx - 1].sender_id !== m.sender_id);

              return (
                <div key={m.id}>
                  {showDate && (
                    <p className="text-center text-xs text-muted-foreground py-3">
                      {new Date(m.created_at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
                    </p>
                  )}
                  <div className={cn('flex gap-2', isMine ? 'justify-end' : 'justify-start')}>
                    {!isMine && showSender && (
                      <Avatar className="h-7 w-7 shrink-0 mt-1">
                        {sender?.avatar_url && <AvatarImage src={sender.avatar_url} />}
                        <AvatarFallback className="bg-muted text-muted-foreground text-[10px]">
                          {ini(sender?.full_name ?? '?')}
                        </AvatarFallback>
                      </Avatar>
                    )}
                    {!isMine && !showSender && <div className="w-7 shrink-0" />}
                    <div className={cn(
                      'max-w-[75%] rounded-2xl px-3.5 py-2 text-sm',
                      isMine
                        ? 'bg-primary text-primary-foreground rounded-br-md'
                        : 'bg-muted text-foreground rounded-bl-md'
                    )}>
                      {showSender && !isMine && sender && (
                        <p className="text-[11px] font-medium mb-0.5 opacity-70">{sender.full_name}</p>
                      )}
                      <p className="break-words whitespace-pre-wrap">{m.content}</p>
                      <p className={cn(
                        'text-[10px] mt-0.5 text-right',
                        isMine ? 'text-primary-foreground/60' : 'text-muted-foreground'
                      )}>
                        {new Date(m.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>
        )}
      </ScrollArea>

      {/* Input */}
      <div className="p-4 border-t">
        <form onSubmit={e => { e.preventDefault(); handleSend(); }} className="flex items-center gap-2">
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
    </div>
  );
}
