-- =============================================================================
-- Rangisha: Supabase Storage buckets and policies (run in the Supabase SQL editor
-- or with psql against the Supabase database, as the postgres/supabase_admin role).
--
-- Model: ONLY the Rangisha API touches these buckets, using the service-role key
-- (which bypasses RLS) from the server. Browsers, the anon key and any Supabase
-- Auth user get no access at all: no listing, reading, uploading or deleting.
-- Staff see an image only through a 60-second signed URL that the API issues
-- after checking permissions and writing an audit entry.
-- =============================================================================

-- Private buckets, with server-side limits as a second line of defence.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    ('rangisha-quarantine', 'rangisha-quarantine', false, 8388608, ARRAY['image/webp']),
    ('rangisha-documents',  'rangisha-documents',  false, 8388608, ARRAY['image/webp'])
ON CONFLICT (id) DO UPDATE
    SET public = false,
        file_size_limit = EXCLUDED.file_size_limit,
        allowed_mime_types = EXCLUDED.allowed_mime_types;

-- RLS is on by default for storage.objects; make sure.
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- A RESTRICTIVE policy is AND-ed with every permissive policy, so even if someone
-- later adds a broad "authenticated users can read" policy for other buckets, it
-- can never open these two to anon or authenticated clients.
DROP POLICY IF EXISTS rangisha_private_buckets_deny_clients ON storage.objects;
CREATE POLICY rangisha_private_buckets_deny_clients ON storage.objects
    AS RESTRICTIVE
    FOR ALL
    TO anon, authenticated
    USING      (bucket_id NOT IN ('rangisha-quarantine', 'rangisha-documents'))
    WITH CHECK (bucket_id NOT IN ('rangisha-quarantine', 'rangisha-documents'));

-- Hide the buckets themselves from clients too.
ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rangisha_buckets_deny_clients ON storage.buckets;
CREATE POLICY rangisha_buckets_deny_clients ON storage.buckets
    AS RESTRICTIVE
    FOR ALL
    TO anon, authenticated
    USING      (id NOT IN ('rangisha-quarantine', 'rangisha-documents'))
    WITH CHECK (id NOT IN ('rangisha-quarantine', 'rangisha-documents'));

-- Check (should return 0 rows): any permissive policy naming our buckets.
-- SELECT policyname FROM pg_policies
-- WHERE schemaname = 'storage' AND permissive = 'PERMISSIVE'
--   AND (qual ILIKE '%rangisha-%' OR with_check ILIKE '%rangisha-%');
