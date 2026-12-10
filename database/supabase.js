import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://aropmokjqnzfxhdzjadq.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFyb3Btb2tqcW56ZnhoZHpqYWRxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1NzM1MDUsImV4cCI6MjA5NDE0OTUwNX0.7d9GY6Shg70NZl-4fhIiztsXXptqrPSiO3VAqUye_Lk';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);