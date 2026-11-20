INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('epubs', 'epubs', false, 209715200, ARRAY['application/epub+zip', 'application/octet-stream']),
  ('covers', 'covers', false, 2097152, ARRAY['image/webp', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO UPDATE SET public = false;

DROP POLICY IF EXISTS "Users manage own epub files" ON storage.objects;
DROP POLICY IF EXISTS "Users manage own cover files" ON storage.objects;
CREATE POLICY "Read own EPUB" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'epubs' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "Guard EPUB reads" ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated, anon
  USING (bucket_id <> 'epubs' OR (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "Block client EPUB inserts" ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated, anon
  WITH CHECK (bucket_id <> 'epubs');
CREATE POLICY "Block client EPUB updates" ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated, anon
  USING (bucket_id <> 'epubs') WITH CHECK (bucket_id <> 'epubs');
CREATE POLICY "Block client EPUB deletes" ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated, anon
  USING (bucket_id <> 'epubs');
CREATE POLICY "Manage own covers" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'covers' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'covers' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "Guard cover ownership" ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated, anon
  USING (bucket_id <> 'covers' OR (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id <> 'covers' OR (storage.foldername(name))[1] = (SELECT auth.uid())::text);

CREATE TABLE public.epub_storage_accounts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  limit_bytes bigint NOT NULL DEFAULT 1073741824 CHECK (limit_bytes >= 0)
);
CREATE TABLE public.epub_upload_reservations (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  book_id uuid NOT NULL,
  bytes bigint NOT NULL CHECK (bytes BETWEEN 1 AND 209715200),
  grant_id uuid NOT NULL DEFAULT gen_random_uuid(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '125 minutes'),
  PRIMARY KEY (user_id, book_id)
);
ALTER TABLE public.epub_storage_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.epub_upload_reservations ENABLE ROW LEVEL SECURITY;

-- Read existing object sizes directly. Existing archives count from the first reservation.
CREATE FUNCTION public.epub_storage_usage(p_user uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'usedBytes', coalesce(sum((o.metadata->>'size')::bigint), 0),
    'limitBytes', coalesce((SELECT limit_bytes FROM public.epub_storage_accounts WHERE user_id = p_user), 1073741824)
  )
  FROM storage.objects o
  WHERE o.bucket_id = 'epubs' AND split_part(o.name, '/', 1) = p_user::text;
$$;

CREATE FUNCTION public.reserve_epub_upload(p_user uuid, p_book uuid, p_bytes bigint)
RETURNS jsonb LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  usage jsonb;
  reserved bigint;
  existing public.epub_upload_reservations%ROWTYPE;
  final_path text := p_user::text || '/' || p_book::text || '.epub';
  existing_size bigint;
BEGIN
  IF p_bytes NOT BETWEEN 1 AND 209715200 THEN
    RETURN jsonb_build_object('error', 'EPUB size is outside the upload limit.');
  END IF;
  INSERT INTO public.epub_storage_accounts (user_id) VALUES (p_user) ON CONFLICT DO NOTHING;
  PERFORM 1 FROM public.epub_storage_accounts WHERE user_id = p_user FOR UPDATE;

  SELECT (metadata->>'size')::bigint INTO existing_size FROM storage.objects
    WHERE bucket_id = 'epubs' AND name = final_path;
  IF FOUND THEN
    IF existing_size IS DISTINCT FROM p_bytes THEN
      RETURN jsonb_build_object('error', 'A different-size cloud file already exists for this book.');
    END IF;
    RETURN jsonb_build_object('path', final_path, 'complete', true);
  END IF;

  SELECT * INTO existing FROM public.epub_upload_reservations WHERE user_id = p_user AND book_id = p_book;
  IF FOUND THEN
    IF existing.expires_at <= now() OR existing.bytes <> p_bytes THEN
      RETURN jsonb_build_object('error', 'Another upload is pending. Retry after it is reconciled.');
    END IF;
    UPDATE public.epub_upload_reservations
      SET expires_at = now() + interval '125 minutes'
      WHERE user_id = p_user AND book_id = p_book
      RETURNING * INTO existing;
    RETURN jsonb_build_object('path', final_path, 'grantId', existing.grant_id, 'expiresAt', existing.expires_at);
  END IF;

  SELECT public.epub_storage_usage(p_user), coalesce(sum(r.bytes), 0) INTO usage, reserved FROM public.epub_upload_reservations r
    WHERE r.user_id = p_user AND NOT EXISTS (
      SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'epubs'
        AND o.name = p_user::text || '/' || r.book_id::text || '.epub'
    );

  IF (usage->>'usedBytes')::bigint + reserved + p_bytes > (usage->>'limitBytes')::bigint THEN
    RETURN jsonb_build_object('error', 'Cloud storage is full. Delete a cloud book, then retry. This EPUB is still on your device.');
  END IF;

  INSERT INTO public.epub_upload_reservations (user_id, book_id, bytes)
    VALUES (p_user, p_book, p_bytes) RETURNING * INTO existing;
  RETURN jsonb_build_object('path', final_path, 'grantId', existing.grant_id, 'expiresAt', existing.expires_at);
END;
$$;

REVOKE ALL ON FUNCTION public.epub_storage_usage(uuid), public.reserve_epub_upload(uuid, uuid, bigint)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.epub_storage_usage(uuid), public.reserve_epub_upload(uuid, uuid, bigint)
  TO service_role;
