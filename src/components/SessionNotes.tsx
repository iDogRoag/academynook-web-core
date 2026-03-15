import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { StickyNote, Lock, Globe, Plus, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';

interface SessionNote {
  id: string;
  content: string;
  is_private: boolean;
  created_at: string;
  updated_at: string;
}

interface SessionNotesProps {
  bookingId: string;
  bookingStatus: string;
}

export default function SessionNotes({ bookingId, bookingStatus }: SessionNotesProps) {
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const isTutor = profile?.user_type === 'tutor';

  const [notes, setNotes] = useState<SessionNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [content, setContent] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const fetchNotes = async () => {
    const { data } = await supabase
      .from('session_notes')
      .select('*')
      .eq('booking_id', bookingId)
      .order('created_at', { ascending: false });
    setNotes((data as any) ?? []);
    setLoading(false);
  };

  useEffect(() => { fetchNotes(); }, [bookingId]);

  // Realtime subscription
  useEffect(() => {
    const channel = supabase
      .channel(`notes-${bookingId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'session_notes', filter: `booking_id=eq.${bookingId}` }, () => fetchNotes())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [bookingId]);

  const addNote = async () => {
    if (!user || !content.trim()) return;
    setSubmitting(true);
    const { error } = await supabase.from('session_notes').insert({
      booking_id: bookingId,
      tutor_id: user.id,
      content: content.trim(),
      is_private: isPrivate,
    } as any);
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } else {
      setContent('');
      setIsPrivate(false);
      setShowForm(false);
      fetchNotes();
    }
    setSubmitting(false);
  };

  if (loading) return <p className="text-sm text-muted-foreground">Loading notes…</p>;

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <StickyNote className="h-4 w-4" /> Session Notes
          </CardTitle>
          {isTutor && (bookingStatus === 'confirmed' || bookingStatus === 'completed') && (
            <Button variant="ghost" size="sm" onClick={() => setShowForm(!showForm)} className="gap-1.5">
              <Plus className="h-3.5 w-3.5" /> Add Note
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {showForm && (
          <div className="space-y-3 p-3 bg-muted/50 rounded-lg">
            <Textarea
              placeholder="Session observations, progress, homework…"
              value={content}
              onChange={e => setContent(e.target.value)}
              rows={3}
            />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Switch id="private" checked={isPrivate} onCheckedChange={setIsPrivate} />
                <Label htmlFor="private" className="text-sm flex items-center gap-1.5">
                  {isPrivate ? <Lock className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5" />}
                  {isPrivate ? 'Private (tutor only)' : 'Shared with parent'}
                </Label>
              </div>
              <Button size="sm" onClick={addNote} disabled={!content.trim() || submitting}>
                {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Save'}
              </Button>
            </div>
          </div>
        )}

        {notes.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">No notes yet.</p>
        ) : (
          notes.map(note => (
            <div key={note.id} className="border rounded-lg p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <Badge variant="outline" className="text-xs gap-1">
                  {note.is_private ? <Lock className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                  {note.is_private ? 'Private' : 'Shared'}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {format(new Date(note.created_at), 'MMM d, yyyy h:mm a')}
                </span>
              </div>
              <p className="text-sm whitespace-pre-wrap">{note.content}</p>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
