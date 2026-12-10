import { createClient } from '@supabase/supabase-js';

// MZ Women's Wear website Supabase (catalog site)
const websiteSupabaseUrl = 'https://apohhgoopkizrvrzzymv.supabase.co';
const websiteSupabaseAnonKey = 'sb_publishable_SRMZ4puH9mRgWIoVwc0vhg_aPQPrp6i';

export const websiteSupabase = createClient(websiteSupabaseUrl, websiteSupabaseAnonKey);
