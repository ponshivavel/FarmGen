import { createClient } from '@supabase/supabase-js';

const env = (import.meta as any).env || {};
const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL || 'https://dowaixtorrqffamavxoq.supabase.co';
const supabaseAnonKey =
  env.VITE_SUPABASE_ANON_KEY ||
  env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  env.SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_fPy_ln-UZNli6OchKduVqA_THYk8MgD';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

export const getSupabaseConfig = () => ({
  url: supabaseUrl,
  projectRef: 'dowaixtorrqffamavxoq',
  isConfigured: Boolean(supabaseUrl && supabaseAnonKey),
});
