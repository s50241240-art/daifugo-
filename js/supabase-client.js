import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  hasSupabaseConfig
} from './config.js';

let client;

export function getSupabase() {
  if (!hasSupabaseConfig()) {
    throw new Error('Supabaseの接続設定が未入力です。');
  }

  if (!client) {
    client = createClient(
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        },
        realtime: {
          params: { eventsPerSecond: 5 }
        }
      }
    );
  }

  return client;
}

export async function ensureAnonymousSession() {
  const supabase = getSupabase();

  const { data: current, error: readError } =
    await supabase.auth.getSession();

  if (readError) throw readError;
  if (current.session) return current.session;

  const { data, error } =
    await supabase.auth.signInAnonymously();

  if (error) throw error;
  return data.session;
}
