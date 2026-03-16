import { useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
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

  const set = (key: keyof AddressFieldsProps extends 'onChange' | 'errors' ? never : string, value: string) => {
    onChange({ street, city, state, zipCode, [key]: value });
  };

  const lookupZip = async () => {
    const zip = zipCode.trim();
    if (!zip) {
      toast.error('Please enter a zip code first.');
      return;
    }
    setLookingUp(true);
    try {
      const res = await fetch(`https://api.zippopotam.us/us/${encodeURIComponent(zip)}`);
      if (!res.ok) {
        toast.error('Zip code not found. Please check and try again.');
        return;
      }
      const data = await res.json();
      const place = data.places?.[0];
      if (place) {
        onChange({
          street,
          zipCode: zip,
          city: place['place name'] ?? city,
          state: place['state abbreviation'] ?? place.state ?? state,
        });
        toast.success(`Found: ${place['place name']}, ${place['state abbreviation']}`);
      }
    } catch {
      toast.error('Could not look up zip code. Please try again.');
    } finally {
      setLookingUp(false);
    }
  };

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
          <div className="flex gap-2">
            <Input
              id="zip_code"
              value={zipCode}
              onChange={e => set('zipCode', e.target.value)}
              placeholder="10001"
              className="flex-1"
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); lookupZip(); } }}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={lookupZip}
              disabled={lookingUp || !zipCode.trim()}
              title="Auto-fill city & state"
            >
              {lookingUp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            </Button>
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
