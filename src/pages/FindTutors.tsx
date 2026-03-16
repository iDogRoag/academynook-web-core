import { useEffect, useState, useMemo } from 'react';
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import TutorCard from "@/components/TutorCard";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet";
import { Search, SlidersHorizontal, Star, X, BadgeCheck, MapPin } from "lucide-react";
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

interface TutorData {
  id: string;
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  subjects: string[] | null;
  hourly_rate: number | null;
  verified: boolean | null;
  experience_years: number | null;
}

interface TutorWithRating extends TutorData {
  avgRating: number | null;
  reviewCount: number;
  availableDays: number[];
}

type SortOption = 'name' | 'price-low' | 'price-high' | 'rating' | 'reviews';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const FindTutors = () => {
  const [tutors, setTutors] = useState<TutorWithRating[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Filters
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [minRating, setMinRating] = useState(0);
  const [priceRange, setPriceRange] = useState<[number, number]>([0, 200]);
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [locationFilter, setLocationFilter] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('rating');
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Derived: all unique subjects
  const allSubjects = useMemo(() => {
    const set = new Set<string>();
    tutors.forEach(t => (t.subjects ?? []).forEach(s => set.add(s)));
    return Array.from(set).sort();
  }, [tutors]);

  // Derived: price bounds
  const priceBounds = useMemo(() => {
    const rates = tutors.map(t => t.hourly_rate ?? 0).filter(r => r > 0);
    return { min: 0, max: Math.max(200, ...rates) };
  }, [tutors]);

  useEffect(() => {
    const fetchTutors = async () => {
      setLoading(true);

      const { data: profiles, error } = await supabase
        .from('profiles')
        .select('id, user_id, full_name, avatar_url, address, city, state, zip_code, subjects, hourly_rate, verified, experience_years')
        .eq('user_type', 'tutor')
        .order('full_name');

      if (error || !profiles) {
        setLoading(false);
        return;
      }

      const tutorUserIds = profiles.map(p => p.user_id);

      // Fetch reviews and availability in parallel
      const [reviewsRes, availRes] = await Promise.all([
        supabase.from('reviews').select('tutor_id, rating').in('tutor_id', tutorUserIds),
        supabase.from('tutor_availability').select('tutor_id, day_of_week').in('tutor_id', tutorUserIds),
      ]);

      const ratingMap = new Map<string, { sum: number; count: number }>();
      (reviewsRes.data ?? []).forEach(r => {
        const existing = ratingMap.get(r.tutor_id) ?? { sum: 0, count: 0 };
        ratingMap.set(r.tutor_id, { sum: existing.sum + r.rating, count: existing.count + 1 });
      });

      const availMap = new Map<string, Set<number>>();
      (availRes.data ?? []).forEach(a => {
        if (!availMap.has(a.tutor_id)) availMap.set(a.tutor_id, new Set());
        availMap.get(a.tutor_id)!.add(a.day_of_week);
      });

      const result: TutorWithRating[] = profiles.map(p => {
        const rating = ratingMap.get(p.user_id);
        return {
          ...p,
          avgRating: rating ? rating.sum / rating.count : null,
          reviewCount: rating?.count ?? 0,
          availableDays: Array.from(availMap.get(p.user_id) ?? []),
        };
      });

      setTutors(result);
      setLoading(false);
    };

    fetchTutors();
  }, []);

  const activeFilterCount = [
    selectedSubjects.length > 0,
    minRating > 0,
    priceRange[0] > 0 || priceRange[1] < priceBounds.max,
    selectedDays.length > 0,
    verifiedOnly,
    locationFilter.trim().length > 0,
  ].filter(Boolean).length;

  const clearFilters = () => {
    setSelectedSubjects([]);
    setMinRating(0);
    setPriceRange([0, priceBounds.max]);
    setSelectedDays([]);
    setVerifiedOnly(false);
    setLocationFilter('');
  };

  const filtered = useMemo(() => {
    let result = tutors;

    // Text search
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(t =>
        t.full_name.toLowerCase().includes(q) ||
        (t.subjects ?? []).some(s => s.toLowerCase().includes(q)) ||
        (t.address ?? '').toLowerCase().includes(q)
      );
    }

    // Subject filter
    if (selectedSubjects.length > 0) {
      result = result.filter(t =>
        selectedSubjects.some(s => (t.subjects ?? []).map(x => x.toLowerCase()).includes(s.toLowerCase()))
      );
    }

    // Rating filter
    if (minRating > 0) {
      result = result.filter(t => (t.avgRating ?? 0) >= minRating);
    }

    // Price filter
    result = result.filter(t => {
      const rate = t.hourly_rate ?? 0;
      return rate >= priceRange[0] && rate <= priceRange[1];
    });

    // Day filter
    if (selectedDays.length > 0) {
      result = result.filter(t =>
        selectedDays.some(d => t.availableDays.includes(d))
      );
    }

    // Verified filter
    if (verifiedOnly) {
      result = result.filter(t => t.verified);
    }

    // Location filter
    if (locationFilter.trim()) {
      const q = locationFilter.toLowerCase();
      result = result.filter(t =>
        (t.city ?? '').toLowerCase().includes(q) ||
        (t.state ?? '').toLowerCase().includes(q) ||
        (t.zip_code ?? '').includes(q) ||
        (t.address ?? '').toLowerCase().includes(q)
      );
    }

    // Sort
    switch (sortBy) {
      case 'name':
        result = [...result].sort((a, b) => a.full_name.localeCompare(b.full_name));
        break;
      case 'price-low':
        result = [...result].sort((a, b) => (a.hourly_rate ?? 0) - (b.hourly_rate ?? 0));
        break;
      case 'price-high':
        result = [...result].sort((a, b) => (b.hourly_rate ?? 0) - (a.hourly_rate ?? 0));
        break;
      case 'rating':
        result = [...result].sort((a, b) => (b.avgRating ?? 0) - (a.avgRating ?? 0));
        break;
      case 'reviews':
        result = [...result].sort((a, b) => b.reviewCount - a.reviewCount);
        break;
    }

    return result;
  }, [tutors, search, selectedSubjects, minRating, priceRange, selectedDays, verifiedOnly, locationFilter, sortBy]);

  const toggleSubject = (s: string) => {
    setSelectedSubjects(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);
  };

  const toggleDay = (d: number) => {
    setSelectedDays(prev => prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d]);
  };

  const FilterPanel = () => (
    <div className="space-y-6">
      {/* Subjects */}
      <div className="space-y-3">
        <h4 className="text-sm font-semibold text-foreground">Subjects</h4>
        <div className="flex flex-wrap gap-2">
          {allSubjects.length === 0 ? (
            <p className="text-xs text-muted-foreground">No subjects available</p>
          ) : allSubjects.map(s => (
            <Badge
              key={s}
              variant={selectedSubjects.includes(s) ? 'default' : 'outline'}
              className="cursor-pointer text-xs"
              onClick={() => toggleSubject(s)}
            >
              {s}
            </Badge>
          ))}
        </div>
      </div>

      {/* Location */}
      <div className="space-y-3">
        <h4 className="text-sm font-semibold text-foreground">Location</h4>
        <div className="relative">
          <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="City, state, or zip..."
            className="pl-9 text-sm"
            value={locationFilter}
            onChange={e => setLocationFilter(e.target.value)}
          />
        </div>
      </div>

      {/* Rating */}
      <div className="space-y-3">
        <h4 className="text-sm font-semibold text-foreground">Minimum Rating</h4>
        <div className="flex items-center gap-2">
          {[0, 3, 3.5, 4, 4.5].map(r => (
            <button
              key={r}
              onClick={() => setMinRating(r)}
              className={cn(
                'flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors',
                minRating === r
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-card border-border hover:bg-muted'
              )}
            >
              {r === 0 ? 'Any' : <><Star className="h-3 w-3 fill-current" /> {r}+</>}
            </button>
          ))}
        </div>
      </div>

      {/* Price Range */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-foreground">Price Range</h4>
          <span className="text-xs text-muted-foreground">
            ${priceRange[0]} – ${priceRange[1]}
          </span>
        </div>
        <Slider
          min={0}
          max={priceBounds.max}
          step={5}
          value={priceRange}
          onValueChange={(v) => setPriceRange(v as [number, number])}
          className="py-2"
        />
      </div>

      {/* Availability */}
      <div className="space-y-3">
        <h4 className="text-sm font-semibold text-foreground">Availability</h4>
        <div className="flex gap-1.5">
          {DAY_LABELS.map((label, i) => (
            <button
              key={i}
              onClick={() => toggleDay(i)}
              className={cn(
                'h-9 w-9 rounded-lg text-xs font-medium border transition-colors',
                selectedDays.includes(i)
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-card border-border hover:bg-muted'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Verified Only */}
      <div className="space-y-3">
        <button
          onClick={() => setVerifiedOnly(!verifiedOnly)}
          className={cn(
            'flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors w-full',
            verifiedOnly
              ? 'bg-primary/10 border-primary/30 text-primary'
              : 'bg-card border-border hover:bg-muted'
          )}
        >
          <BadgeCheck className="h-4 w-4" />
          Verified tutors only
        </button>
      </div>

      {activeFilterCount > 0 && (
        <Button variant="ghost" size="sm" className="w-full text-xs" onClick={clearFilters}>
          <X className="h-3.5 w-3.5 mr-1" /> Clear all filters
        </Button>
      )}
    </div>
  );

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

              {/* Mobile filter trigger */}
              <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
                <SheetTrigger asChild>
                  <Button variant="outline" className="gap-2 lg:hidden">
                    <SlidersHorizontal className="h-4 w-4" />
                    Filters
                    {activeFilterCount > 0 && (
                      <Badge className="h-5 min-w-5 px-1 text-[10px]">{activeFilterCount}</Badge>
                    )}
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-80 overflow-y-auto">
                  <SheetHeader>
                    <SheetTitle>Filters</SheetTitle>
                  </SheetHeader>
                  <div className="mt-6">
                    <FilterPanel />
                  </div>
                </SheetContent>
              </Sheet>

              <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortOption)}>
                <SelectTrigger className="w-full md:w-44">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="rating">Highest Rated</SelectItem>
                  <SelectItem value="reviews">Most Reviews</SelectItem>
                  <SelectItem value="price-low">Price: Low → High</SelectItem>
                  <SelectItem value="price-high">Price: High → Low</SelectItem>
                  <SelectItem value="name">Name A–Z</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Active filter chips */}
            {activeFilterCount > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {selectedSubjects.map(s => (
                  <Badge key={s} variant="secondary" className="gap-1 cursor-pointer" onClick={() => toggleSubject(s)}>
                    {s} <X className="h-3 w-3" />
                  </Badge>
                ))}
                {minRating > 0 && (
                  <Badge variant="secondary" className="gap-1 cursor-pointer" onClick={() => setMinRating(0)}>
                    <Star className="h-3 w-3 fill-current" /> {minRating}+ <X className="h-3 w-3" />
                  </Badge>
                )}
                {(priceRange[0] > 0 || priceRange[1] < priceBounds.max) && (
                  <Badge variant="secondary" className="gap-1 cursor-pointer" onClick={() => setPriceRange([0, priceBounds.max])}>
                    ${priceRange[0]}–${priceRange[1]} <X className="h-3 w-3" />
                  </Badge>
                )}
                {selectedDays.map(d => (
                  <Badge key={d} variant="secondary" className="gap-1 cursor-pointer" onClick={() => toggleDay(d)}>
                    {DAY_LABELS[d]} <X className="h-3 w-3" />
                  </Badge>
                ))}
                {verifiedOnly && (
                  <Badge variant="secondary" className="gap-1 cursor-pointer" onClick={() => setVerifiedOnly(false)}>
                    <BadgeCheck className="h-3 w-3" /> Verified <X className="h-3 w-3" />
                  </Badge>
                )}
                {locationFilter.trim() && (
                  <Badge variant="secondary" className="gap-1 cursor-pointer" onClick={() => setLocationFilter('')}>
                    <MapPin className="h-3 w-3" /> {locationFilter} <X className="h-3 w-3" />
                  </Badge>
                )}
                <button className="text-xs text-muted-foreground hover:text-foreground" onClick={clearFilters}>
                  Clear all
                </button>
              </div>
            )}
          </div>
        </section>

        <section className="py-12">
          <div className="container">
            <div className="flex gap-8">
              {/* Desktop sidebar filters */}
              <aside className="hidden lg:block w-64 shrink-0">
                <div className="sticky top-24 bg-card border rounded-2xl p-5">
                  <h3 className="font-semibold text-sm mb-4">Filters</h3>
                  <FilterPanel />
                </div>
              </aside>

              {/* Results */}
              <div className="flex-1 min-w-0">
                {loading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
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
                  <div className="text-center py-16 space-y-3">
                    <p className="text-muted-foreground">No tutors match your criteria.</p>
                    {activeFilterCount > 0 && (
                      <Button variant="outline" size="sm" onClick={clearFilters}>
                        Clear filters
                      </Button>
                    )}
                  </div>
                ) : (
                  <>
                    <p className="text-sm text-muted-foreground mb-6">
                      {filtered.length} tutor{filtered.length !== 1 ? 's' : ''} found
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                      {filtered.map(tutor => (
                        <TutorCard
                          key={tutor.id}
                          id={tutor.id}
                          name={tutor.full_name}
                          subject={(tutor.subjects ?? []).slice(0, 2).join(', ') || 'Various subjects'}
                          location={[tutor.city, tutor.state].filter(Boolean).join(', ') || tutor.address || ''}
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
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
};

export default FindTutors;
