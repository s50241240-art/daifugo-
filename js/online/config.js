export const SUPABASE_URL =
  'https://wvqbpwholwikiiezzait.supabase.co';

export const SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_5EA21Mrfp1X3zf3LtQRMig_KchGFFF5';

export function hasSupabaseConfig() {
  return SUPABASE_URL.startsWith('https://') &&
    (SUPABASE_PUBLISHABLE_KEY.startsWith('sb_publishable_') ||
     SUPABASE_PUBLISHABLE_KEY.startsWith('eyJ'));
}
