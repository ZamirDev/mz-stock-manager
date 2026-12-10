import { createClient } from '@supabase/supabase-js';

// Single Supabase project used for BOTH stock manager data and MZ website catalog.
// (This is the MZ website project you have access to.)
const supabaseUrl = 'https://apohhgoopkizrvrzzymv.supabase.co';
const supabaseAnonKey = 'sb_publishable_SRMZ4puH9mRgWIoVwc0vhg_aPQPrp6i';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
