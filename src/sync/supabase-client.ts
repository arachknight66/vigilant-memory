import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://lvaisknknizlhiqeovhr.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx2YWlza25rbml6bGhpcWVvdmhyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUwNDcyOTgsImV4cCI6MjExMDYyMzI5OH0.M0i28rj52m_SdilwVbOPF0Og5QPwYvWFvVIen8kymFA';

let clientInstance: SupabaseClient | null = null;

export function getSupabaseCredentials(): { url: string; anonKey: string } | null {
  let localUrl = '';
  let localKey = '';

  if (typeof window !== 'undefined' && window.localStorage) {
    localUrl = localStorage.getItem('vigilant_supabase_url') || '';
    localKey = localStorage.getItem('vigilant_supabase_anon_key') || '';
  }

  const envUrl =
    (typeof process !== 'undefined'
      ? process.env?.NEXT_PUBLIC_SUPABASE_URL || process.env?.VITE_SUPABASE_URL
      : undefined) || (typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_SUPABASE_URL : undefined);
  const envKey =
    (typeof process !== 'undefined'
      ? process.env?.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env?.VITE_SUPABASE_ANON_KEY
      : undefined) || (typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_SUPABASE_ANON_KEY : undefined);

  const url = localUrl || envUrl || DEFAULT_SUPABASE_URL;
  const anonKey = localKey || envKey || DEFAULT_SUPABASE_ANON_KEY;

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
