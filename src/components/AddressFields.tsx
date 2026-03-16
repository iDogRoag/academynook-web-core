import { useState, useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';

interface AddressFieldsProps {
  street: string;
  city: string;
  state: string;
  zipCode: string;
  onChange: (fields: { street: string; city: string; state: string; zipCode: string }) => void;
  errors?: {
    street?: string;
    city?: string;
    state?: string;
    zipCode?: string;
  };
}

export default function AddressFields({ street, city, state, zipCode, onChange, errors }: AddressFieldsProps) {
  const [lookingUp, setLookingUp] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  const set = (key: string, value: string) => {
    onChange({ street, city, state, zipCode, [key]: value });
  };

  // Auto-lookup when zip code reaches 5 digits
  useEffect(() => {
    const zip = zipCode.trim();
    if (!/^\d{5}$/.test(zip)) return;

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setLookingUp(true);
      try {
        const res = await fetch(`https://api.zippopotam.us/us/${zip}`);
        if (!res.ok) return;
        const data = await res.json();
        const place = data.places?.[0];
        if (place) {
          onChange({
            street,
            zipCode: zip,
            city: place['place name'] ?? city,
            state: place['state abbreviation'] ?? place.state ?? state,
          });
        }
      } catch {
        // silently fail
      } finally {
        setLookingUp(false);
      }
    }, 400);

    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [zipCode]);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="street">Street address</Label>
        <Input
          id="street"
          value={street}
          onChange={e => set('street', e.target.value)}
          placeholder="123 Main St, Apt 4"
        />
        {errors?.street && <p className="text-xs text-destructive">{errors.street}</p>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="space-y-2">
          <Label htmlFor="zip_code">Zip code</Label>
          <div className="relative">
            <Input
              id="zip_code"
              value={zipCode}
              onChange={e => set('zipCode', e.target.value)}
              placeholder="10001"
            />
            {lookingUp && (
              <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
            )}
          </div>
          {errors?.zipCode && <p className="text-xs text-destructive">{errors.zipCode}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor="city">City</Label>
          <Input
            id="city"
            value={city}
            onChange={e => set('city', e.target.value)}
            placeholder="New York"
          />
          {errors?.city && <p className="text-xs text-destructive">{errors.city}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor="state">State</Label>
          <Input
            id="state"
            value={state}
            onChange={e => set('state', e.target.value)}
            placeholder="NY"
          />
          {errors?.state && <p className="text-xs text-destructive">{errors.state}</p>}
        </div>
      </div>
    </div>
  );
}
