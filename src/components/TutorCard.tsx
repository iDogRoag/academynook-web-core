import { Link } from 'react-router-dom';
import { Star, MapPin, BadgeCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

interface TutorCardProps {
  id: string;
  name: string;
  subject: string;
  location: string;
  rate: number;
  rating: number | null;
  reviews: number;
  image: string | null;
  verified: boolean;
}

const TutorCard = ({ id, name, subject, location, rate, rating, reviews, image, verified }: TutorCardProps) => {
  const initials = name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  const fallbackAvatar = `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(name)}&backgroundColor=6366f1,8b5cf6,a855f7,ec4899,f43f5e&backgroundType=gradientLinear&fontFamily=Arial&fontSize=40`;

  return (
  <div className="bg-card border rounded-2xl overflow-hidden hover:shadow-lg hover:shadow-primary/5 transition-all duration-300 hover:-translate-y-1">
    <div className="aspect-[4/3] overflow-hidden bg-muted">
      <img
        src={image || fallbackAvatar}
        alt={name}
        className="w-full h-full object-cover"
        loading="lazy"
      />
    </div>
    <div className="p-5 space-y-3">
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-1.5">
            <h3 className="font-semibold">{name}</h3>
            {verified && <BadgeCheck className="h-4 w-4 text-primary fill-primary/20" />}
          </div>
          <p className="text-sm text-muted-foreground">{subject}</p>
        </div>
        <span className="text-lg font-bold text-primary">${rate}<span className="text-xs font-normal text-muted-foreground">/hr</span></span>
      </div>
      <div className="flex items-center gap-4 text-sm text-muted-foreground">
        <span className="flex items-center gap-1">
          <Star className="h-3.5 w-3.5 fill-accent text-accent" />
          {rating?.toFixed(1) ?? '–'} ({reviews})
        </span>
        <span className="flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5" />
          {location || 'Location not set'}
        </span>
      </div>
      <Button className="w-full" size="sm" asChild>
        <Link to={`/tutors/${id}`}>View Profile</Link>
      </Button>
    </div>
  </div>
  );
};

export default TutorCard;
