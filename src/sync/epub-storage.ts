import type { SupabaseClient } from '@supabase/supabase-js';

interface StorageReply {
  error?: string;
  complete?: boolean;
  path?: string;
  token?: string;
  exists?: boolean;
  deleted?: boolean;
  usedBytes?: number;
  limitBytes?: number;
}

export async function requestEpubStorage(
  client: SupabaseClient,
  action: 'usage' | 'exists' | 'reserve' | 'complete' | 'delete',
  bookId?: string,
  bytes?: number,
): Promise<StorageReply> {
  const { data, error } = await client.functions.invoke<StorageReply>('epub-storage', {
    body: { action, bookId, bytes },
  });
  if (error || !data) throw new Error('Cloud storage is unavailable. Try again.');
  if (data.error) throw new Error(data.error);
  return data;
}
