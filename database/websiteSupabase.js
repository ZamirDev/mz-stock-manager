import { createClient } from '@supabase/supabase-js';

// MZ Women's Wear website catalog lives in the SAME Supabase project.
// We keep this as a separate client module so the sync code is clear.
const websiteSupabaseUrl = 'https://apohhgoopkizrvrzzymv.supabase.co';
const websiteSupabaseAnonKey = 'sb_publishable_SRMZ4puH9mRgWIoVwc0vhg_aPQPrp6i';

export const websiteSupabase = createClient(websiteSupabaseUrl, websiteSupabaseAnonKey);
