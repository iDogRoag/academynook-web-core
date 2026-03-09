import { useEffect, useState } from 'react';
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import TutorCard from "@/components/TutorCard";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Search } from "lucide-react";
import { supabase } from '@/integrations/supabase/client';

interface TutorData {
  id: string;
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  address: string | null;
  subjects: string[] | null;
  hourly_rate: number | null;
  verified: boolean | null;
}

interface TutorWithRating extends TutorData {
  avgRating: number | null;
  reviewCount: number;
}

const FindTutors = () => {
  const [tutors, setTutors] = useState<TutorWithRating[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const fetchTutors = async () => {
      setLoading(true);

      // Fetch all tutors
      const { data: profiles, error } = await supabase
        .from('profiles')
        .select('id, user_id, full_name, avatar_url, address, subjects, hourly_rate, verified')
        .eq('user_type', 'tutor')
        .order('full_name');

      if (error || !profiles) {
        console.error('Error fetching tutors:', error);
        setLoading(false);
        return;
      }

      // Fetch all reviews to compute ratings
      const tutorUserIds = profiles.map(p => p.user_id);
      const { data: reviews } = await supabase
        .from('reviews')
        .select('tutor_id, rating')
        .in('tutor_id', tutorUserIds);

      // Compute average ratings per tutor
      const ratingMap = new Map<string, { sum: number; count: number }>();
      (reviews ?? []).forEach(r => {
        const existing = ratingMap.get(r.tutor_id) ?? { sum: 0, count: 0 };
        ratingMap.set(r.tutor_id, { sum: existing.sum + r.rating, count: existing.count + 1 });
      });

      const tutorsWithRatings: TutorWithRating[] = profiles.map(p => {
        const rating = ratingMap.get(p.user_id);
        return {
          ...p,
          avgRating: rating ? rating.sum / rating.count : null,
          reviewCount: rating?.count ?? 0,
        };
      });

      setTutors(tutorsWithRatings);
      setLoading(false);
    };

    fetchTutors();
  }, []);

  // Simple client-side filtering
  const filtered = tutors.filter(t => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      t.full_name.toLowerCase().includes(q) ||
      (t.subjects ?? []).some(s => s.toLowerCase().includes(q)) ||
      (t.address ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen">
      <Header />
      <main>
        <section className="py-12 bg-secondary/50">
          <div className="container space-y-6">
            <div>
              <h1 className="text-3xl md:text-4xl font-serif text-foreground">Find Tutors</h1>
              <p className="text-muted-foreground mt-2">Browse verified tutors in your area</p>
            </div>
            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by subject, name, or location..."
                  className="pl-10"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </div>
              <Button className="gap-2">
                <Search className="h-4 w-4" /> Search
              </Button>
            </div>
          </div>
        </section>

        <section className="py-12">
          <div className="container">
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="bg-card border rounded-2xl overflow-hidden">
                    <Skeleton className="aspect-[4/3]" />
                    <div className="p-5 space-y-3">
                      <Skeleton className="h-5 w-32" />
                      <Skeleton className="h-4 w-48" />
                      <Skeleton className="h-9 w-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-16">
                <p className="text-muted-foreground">No tutors found. Try adjusting your search.</p>
              </div>
            ) : (
              <>
                <p className="text-sm text-muted-foreground mb-6">{filtered.length} tutor{filtered.length !== 1 ? 's' : ''} found</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filtered.map(tutor => (
                    <TutorCard
                      key={tutor.id}
                      id={tutor.id}
                      name={tutor.full_name}
                      subject={(tutor.subjects ?? []).slice(0, 2).join(', ') || 'Various subjects'}
                      location={tutor.address ?? ''}
                      rate={tutor.hourly_rate ?? 0}
                      rating={tutor.avgRating}
                      reviews={tutor.reviewCount}
                      image={tutor.avatar_url}
                      verified={tutor.verified ?? false}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
};

export default FindTutors;
