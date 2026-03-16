export type UserType = 'parent' | 'tutor';

export interface Profile {
  id: string;
  user_id: string;
  user_type: UserType;
  full_name: string;
  avatar_url: string | null;
  bio: string | null;
  phone: string | null;
  address: string | null;
  street: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  // Parent fields
  number_of_children: number | null;
  // Tutor fields
  hourly_rate: number | null;
  subjects: string[] | null;
  experience_years: number | null;
  verified: boolean;
  certifications: string[] | null;
  created_at: string;
  updated_at: string;
}
