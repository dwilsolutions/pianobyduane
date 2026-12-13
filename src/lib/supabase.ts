import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Public project values (safe in the browser; data is protected by Row Level Security). .env can override them.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://dwpwzruffnlsuhcaxbik.supabase.co';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_Bt6l0uPKd0jg_WCR1d_5Mg_3tSWb9gC';

export const supabaseConfigured = Boolean(url && key);

/**
 * Browser client using the publishable (anon) key. All private data is protected by Row Level Security.
 * The implicit flow is used so that a sign-in link opened on a different device or browser still works.
 */
export const supabase: SupabaseClient = createClient(url ?? 'http://localhost', key ?? 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
});
