import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const epubs = admin.storage.from('epubs');

function reply(data: object, status = 200) {
  return Response.json(data, { status, headers: cors });
}

function pendingPath(userId: string, grantId: string) {
  return `_pending/${userId}/${grantId}.epub`;
}

async function reconcileExpiredUploads(userId?: string) {
  // Signed upload URLs are valid for two hours. Each reservation outlives its grant.
  let query = admin.from('epub_upload_reservations').select('user_id,grant_id')
    .lt('expires_at', new Date().toISOString()).order('expires_at').limit(100);
  if (userId) query = query.eq('user_id', userId);
  const { data: expired, error: listError } = await query;
  if (listError) throw listError;
  if (!expired.length) return 0;

  const { error } = await epubs.remove(expired.map((row) => pendingPath(row.user_id, row.grant_id)));
  if (error) throw error;
  const { error: cleanupError } = await admin.from('epub_upload_reservations').delete()
    .in('grant_id', expired.map((row) => row.grant_id));
  if (cleanupError) throw cleanupError;
  return expired.length;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (request.method !== 'POST') return reply({}, 405);
  const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return reply({}, 401);
  try {
    const { action, bookId, bytes } = await request.json();
    if (action === 'reconcile') {
      if (token !== serviceKey) return reply({}, 403);
      return reply({ reconciled: await reconcileExpiredUploads() });
    }
    const { data: { user }, error: authError } = await admin.auth.getUser(token);
    if (authError || !user) return reply({}, 401);
    const userId = user.id;
    if (action === 'usage') {
      const { data, error } = await admin.rpc('epub_storage_usage', { p_user: userId });
      if (error) throw error;
      return reply(data);
    }
    if (typeof bookId !== 'string' || !uuid.test(bookId)) {
      return reply({ error: 'Invalid book ID.' });
    }
    const path = `${userId}/${bookId}.epub`;
    if (action === 'exists') {
      const { data, error } = await epubs.exists(path);
      if (error) throw error;
      return reply({ exists: data });
    }
    if (action === 'delete') {
      const { data: book, error: bookError } = await admin.from('books')
        .select('deleted_at').eq('user_id', userId).eq('id', bookId).maybeSingle();
      if (bookError) throw bookError;
      if (!book?.deleted_at) return reply({ error: 'Delete the library entry before removing its EPUB.' });
      const { error } = await epubs.remove([path]);
      if (error) throw error;
      const { error: updateError } = await admin.from('books').update({ epub_storage_path: null })
        .eq('user_id', userId).eq('id', bookId).not('deleted_at', 'is', null);
      if (updateError) throw updateError;
      return reply({ deleted: true });
    }
    if (action !== 'reserve' && action !== 'complete') return reply({}, 400);
    if (!Number.isSafeInteger(bytes) || bytes <= 0) return reply({ error: 'Invalid EPUB size.' });

    await reconcileExpiredUploads(userId);

    const { data: reservation, error: quotaError } = await admin.rpc('reserve_epub_upload', {
      p_user: userId, p_book: bookId, p_bytes: bytes,
    });
    if (quotaError) throw quotaError;
    if (reservation.error || reservation.complete) return reply(reservation);
    const staging = pendingPath(userId, reservation.grantId);
    const { data: object, error: inspectError } = await epubs.info(staging);
    if (inspectError && String(inspectError.status) !== '404' && String(inspectError.statusCode) !== '404') {
      throw inspectError;
    }
    if (object) {
      if (Number(object.size) !== bytes) {
        const { error } = await epubs.remove([staging]);
        if (error) throw error;
        return reply({ error: 'Uploaded EPUB size did not match its reservation. Retry the upload.' });
      }
      const { error: moveError } = await epubs.move(staging, path);
      if (moveError) {
        const { data: finalized } = await epubs.info(path);
        if (Number(finalized?.size) !== bytes) throw moveError;
      }
      return reply({ path, complete: true });
    }
    if (action === 'complete') return reply({ error: 'Upload incomplete. Retry the upload.' });
    if (Date.parse(reservation.expiresAt) - Date.now() < 121 * 60 * 1000) {
      return reply({ error: 'The previous upload grant is still active. Retry after it expires.' });
    }
    const { data: signed, error: signError } = await epubs.createSignedUploadUrl(staging, { upsert: false });
    if (signError) throw signError;
    return reply({ path: staging, token: signed.token });
  } catch {
    console.error('EPUB storage request failed');
    return reply({ error: 'Cloud storage is temporarily unavailable. Try again.' });
  }
});
