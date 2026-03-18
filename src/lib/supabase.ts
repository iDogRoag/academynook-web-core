import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

// Initialize the Supabase client
// We use the service role key here because this backend will be interacting with Supabase securely
// from Server Actions or API routes, often bypassing RLS to orchestrate group data and payments.
export const supabase = createClient(supabaseUrl, supabaseServiceKey);
