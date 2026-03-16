import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import BookingDialog from '@/components/BookingDialog';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Star, MapPin, BadgeCheck, Clock, GraduationCap, FileText,
  ExternalLink, MessageCircle, ArrowLeft, CalendarDays, Phone, Home,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface TutorProfile {
  id: string;
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  bio: string | null;
  phone: string | null;
  address: string | null;
  street: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  subjects: string[] | null;
  hourly_rate: number | null;
  experience_years: number | null;
  verified: boolean | null;
  certifications: string[] | null;
}

interface Review {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  reviewer_name: string;
  reviewer_avatar: string | null;
}

const toCertUrl = (path: string) => {
  if (path.startsWith('http')) return path;
  const { data } = supabase.storage.from('certifications').getPublicUrl(path);
  return data.publicUrl;
};

export default function TutorProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [tutor, setTutor] = useState<TutorProfile | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;

    const fetchData = async () => {
      setLoading(true);
      setError(null);

      // Fetch tutor profile
      const { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', id)
        .eq('user_type', 'tutor')
        .single();

      if (profileErr || !profile) {
        setError('Tutor not found');
        setLoading(false);
        return;
      }

      setTutor(profile as TutorProfile);

      // Fetch reviews for this tutor (tutor_id is the profile's user_id)
      const { data: reviewsData } = await supabase
        .from('reviews')
        .select('id, rating, comment, created_at, reviewer_id')
        .eq('tutor_id', profile.user_id)
        .order('created_at', { ascending: false });

      if (reviewsData && reviewsData.length > 0) {
        // Fetch reviewer profiles
        const reviewerIds = reviewsData.map(r => r.reviewer_id);
        const { data: reviewers } = await supabase
          .from('profiles')
          .select('user_id, full_name, avatar_url')
          .in('user_id', reviewerIds);

        const reviewerMap = new Map(
          (reviewers ?? []).map(r => [r.user_id, { name: r.full_name, avatar: r.avatar_url }])
        );

        setReviews(
          reviewsData.map(r => ({
            id: r.id,
            rating: r.rating,
            comment: r.comment,
            created_at: r.created_at,
            reviewer_name: reviewerMap.get(r.reviewer_id)?.name ?? 'Anonymous',
            reviewer_avatar: reviewerMap.get(r.reviewer_id)?.avatar ?? null,
          }))
        );
      }

      setLoading(false);
    };

    fetchData();
  }, [id]);

  const avgRating = reviews.length
    ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
    : null;

  const initials = tutor?.full_name
    ? tutor.full_name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : '??';

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="py-10">
          <div className="container max-w-4xl space-y-8">
            <Skeleton className="h-8 w-32" />
            <div className="flex gap-6">
              <Skeleton className="h-32 w-32 rounded-full" />
              <div className="space-y-3 flex-1">
                <Skeleton className="h-8 w-64" />
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-5 w-32" />
              </div>
            </div>
            <Skeleton className="h-40 w-full" />
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (error || !tutor) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="py-20">
          <div className="container text-center space-y-4">
            <h1 className="text-2xl font-serif font-bold">Tutor Not Found</h1>
            <p className="text-muted-foreground">The tutor you're looking for doesn't exist or has been removed.</p>
            <Button asChild variant="outline">
              <Link to="/find-tutors">
                <ArrowLeft className="h-4 w-4 mr-2" /> Back to Tutors
              </Link>
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="py-10">
        <div className="container max-w-4xl space-y-10">
          {/* Back link */}
          <Link to="/find-tutors" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="h-4 w-4" /> Back to tutors
          </Link>

          {/* Hero section */}
          <div className="bg-card border rounded-2xl p-6 md:p-8">
            <div className="flex flex-col md:flex-row gap-6">
              <Avatar className="h-28 w-28 md:h-32 md:w-32 shrink-0">
                {tutor.avatar_url && <AvatarImage src={tutor.avatar_url} alt={tutor.full_name} />}
                <AvatarFallback className="bg-primary/10 text-primary text-3xl font-bold">
                  {initials}
                </AvatarFallback>
              </Avatar>

              <div className="flex-1 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl md:text-3xl font-serif font-bold">{tutor.full_name}</h1>
                  {tutor.verified && (
                    <BadgeCheck className="h-6 w-6 text-primary fill-primary/20" />
                  )}
                </div>

                <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                  {avgRating && (
                    <span className="flex items-center gap-1.5">
                      <Star className="h-4 w-4 fill-accent text-accent" />
                      <span className="font-medium text-foreground">{avgRating}</span>
                      <span>({reviews.length} review{reviews.length !== 1 ? 's' : ''})</span>
                    </span>
                  )}
                  {(tutor.city || tutor.state || tutor.address) && (
                    <span className="flex items-center gap-1.5">
                      <MapPin className="h-4 w-4" />
                      {[tutor.city, tutor.state].filter(Boolean).join(', ') || tutor.address}
                    </span>
                  )}
                  {tutor.experience_years != null && (
                    <span className="flex items-center gap-1.5">
                      <Clock className="h-4 w-4" />
                      {tutor.experience_years} year{tutor.experience_years !== 1 ? 's' : ''} experience
                    </span>
                  )}
                </div>

                {/* Subjects */}
                {tutor.subjects && tutor.subjects.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {tutor.subjects.map(s => (
                      <Badge key={s} variant="secondary" className="text-xs">
                        <GraduationCap className="h-3 w-3 mr-1" />
                        {s}
                      </Badge>
                    ))}
                  </div>
                )}

                {/* Rate + CTA */}
                <div className="flex flex-wrap items-center gap-4 pt-2">
                  {tutor.hourly_rate != null && (
                    <p className="text-2xl font-bold text-primary">
                      ${tutor.hourly_rate}<span className="text-sm font-normal text-muted-foreground">/hr</span>
                    </p>
                  )}
                  <Button className="gap-2" onClick={() => navigate(`/calendar?tutor=${tutor.user_id}`)}>
                    <CalendarDays className="h-4 w-4" /> View Availability & Book
                  </Button>
                  <BookingDialog
                    tutorUserId={tutor.user_id}
                    tutorName={tutor.full_name}
                    subjects={tutor.subjects}
                    hourlyRate={tutor.hourly_rate}
                  >
                    <Button variant="outline" className="gap-2">
                      <Clock className="h-4 w-4" /> Quick Book
                    </Button>
                  </BookingDialog>
                  <Button variant="outline" className="gap-2" onClick={() => navigate(`/messages?with=${tutor.user_id}`)}>
                    <MessageCircle className="h-4 w-4" /> Contact Tutor
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* Bio */}
          {tutor.bio && (
            <div className="bg-card border rounded-2xl p-6 space-y-3">
              <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">About</h2>
              <p className="text-foreground leading-relaxed whitespace-pre-line">{tutor.bio}</p>
            </div>
          )}

          {/* Contact & Location Details */}
          {(tutor.street || tutor.city || tutor.state || tutor.zip_code || tutor.phone) && (
            <div className="bg-card border rounded-2xl p-6 space-y-4">
              <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">Contact & Location</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(tutor.street || tutor.city || tutor.state || tutor.zip_code) && (
                  <div className="flex items-start gap-3">
                    <Home className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
                    <div className="text-sm">
                      {tutor.street && <p>{tutor.street}</p>}
                      <p>
                        {[tutor.city, tutor.state].filter(Boolean).join(', ')}
                        {tutor.zip_code && ` ${tutor.zip_code}`}
                      </p>
                    </div>
                  </div>
                )}
                {tutor.phone && (
                  <div className="flex items-center gap-3">
                    <Phone className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="text-sm">{tutor.phone}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Certifications */}
          {tutor.certifications && tutor.certifications.length > 0 && (
            <div className="bg-card border rounded-2xl p-6 space-y-4">
              <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">Certifications</h2>
              <div className="space-y-2">
                {tutor.certifications.map((cert, i) => {
                  const fileName = cert.split('/').pop() ?? cert;
                  return (
                    <div key={i} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <p className="text-sm truncate">{fileName}</p>
                      </div>
                      <Button variant="ghost" size="sm" asChild>
                        <a href={toCertUrl(cert)} target="_blank" rel="noreferrer" className="gap-1.5">
                          <ExternalLink className="h-3.5 w-3.5" /> View
                        </a>
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Reviews */}
          <div className="bg-card border rounded-2xl p-6 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">
                Reviews {reviews.length > 0 && `(${reviews.length})`}
              </h2>
              {avgRating && (
                <div className="flex items-center gap-2">
                  <div className="flex">
                    {[1, 2, 3, 4, 5].map(n => (
                      <Star
                        key={n}
                        className={cn(
                          'h-4 w-4',
                          n <= Math.round(Number(avgRating)) ? 'fill-accent text-accent' : 'text-muted-foreground/30'
                        )}
                      />
                    ))}
                  </div>
                  <span className="text-sm font-medium">{avgRating} average</span>
                </div>
              )}
            </div>

            {reviews.length === 0 ? (
              <p className="text-muted-foreground text-sm">No reviews yet.</p>
            ) : (
              <div className="space-y-5">
                {reviews.map(r => {
                  const reviewerInitials = r.reviewer_name
                    .split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
                  return (
                    <div key={r.id} className="border-t pt-5 first:border-t-0 first:pt-0">
                      <div className="flex items-start gap-4">
                        <Avatar className="h-10 w-10 shrink-0">
                          {r.reviewer_avatar && <AvatarImage src={r.reviewer_avatar} />}
                          <AvatarFallback className="bg-muted text-muted-foreground text-sm">{reviewerInitials}</AvatarFallback>
                        </Avatar>
                        <div className="flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-3">
                            <p className="font-medium text-sm">{r.reviewer_name}</p>
                            <p className="text-xs text-muted-foreground">
                              {new Date(r.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </p>
                          </div>
                          <div className="flex">
                            {[1, 2, 3, 4, 5].map(n => (
                              <Star
                                key={n}
                                className={cn(
                                  'h-3.5 w-3.5',
                                  n <= r.rating ? 'fill-accent text-accent' : 'text-muted-foreground/30'
                                )}
                              />
                            ))}
                          </div>
                          {r.comment && <p className="text-sm text-muted-foreground pt-1">{r.comment}</p>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
