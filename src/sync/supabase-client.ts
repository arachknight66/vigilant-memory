import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let clientInstance: SupabaseClient | null = null;

export function getSupabaseCredentials(): { url: string; anonKey: string } | null {
  const envUrl = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_SUPABASE_URL : undefined;
  const envKey = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_SUPABASE_ANON_KEY : undefined;

  let localUrl = '';
  let localKey = '';

  if (typeof window !== 'undefined' && window.localStorage) {
    localUrl = localStorage.getItem('vigilant_supabase_url') || '';
    localKey = localStorage.getItem('vigilant_supabase_anon_key') || '';
  }

  const url = localUrl || envUrl;
  const anonKey = localKey || envKey;

  if (url && anonKey) {
    return { url, anonKey };
  }
  return null;
}

export function setSupabaseCredentials(url: string, anonKey: string): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    localStorage.setItem('vigilant_supabase_url', url);
    localStorage.setItem('vigilant_supabase_anon_key', anonKey);
    clientInstance = null; // force re-creation
  }
}

export function clearSupabaseCredentials(): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    localStorage.removeItem('vigilant_supabase_url');
    localStorage.removeItem('vigilant_supabase_anon_key');
    clientInstance = null;
  }
}

export function getSupabaseClient(): SupabaseClient | null {
  if (clientInstance) return clientInstance;

  const creds = getSupabaseCredentials();
  if (!creds) return null;

  clientInstance = createClient(creds.url, creds.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  return clientInstance;
}
