-- Configure the private sawad-portfolio-media bucket and narrowly scoped Storage RLS.
-- This script does not create tables or alter public.projects or
-- public.sawad_is_portfolio_admin(). It updates only the media_assets role/kind
-- check when it matches the known legacy definition used by this application.
--
-- Review existing storage.objects policies before applying: PostgreSQL permissive
-- policies are combined with OR, so another broad policy can override these rules.
-- Inspect supabase-portfolio-media-diagnostic.sql before applying. In particular,
-- a boolean return type does not establish that sawad_is_portfolio_admin() is safe.

BEGIN;

DO $preflight$
DECLARE
  projects_id_type oid;
  media_project_id_type oid;
  admin_function regprocedure;
  admin_function_return_type oid;
BEGIN
  IF to_regclass('public.projects') IS NULL THEN
    RAISE EXCEPTION 'Missing required table public.projects; no schema was changed.';
  END IF;

  IF to_regclass('public.media_assets') IS NULL THEN
    RAISE EXCEPTION 'Missing required table public.media_assets; no schema was changed.';
  END IF;

  IF to_regclass('storage.objects') IS NULL OR to_regclass('storage.buckets') IS NULL THEN
    RAISE EXCEPTION 'Supabase Storage tables are unavailable; no schema was changed.';
  END IF;

  IF NOT (
    SELECT relation.relrowsecurity
    FROM pg_class AS relation
    WHERE relation.oid = to_regclass('storage.objects')
  ) THEN
    RAISE EXCEPTION 'RLS is not enabled on storage.objects; no schema was changed.';
  END IF;

  IF NOT (
    SELECT relation.relrowsecurity
    FROM pg_class AS relation
    WHERE relation.oid = to_regclass('storage.buckets')
  ) THEN
    RAISE EXCEPTION 'RLS is not enabled on storage.buckets; no schema was changed.';
  END IF;

  SELECT attribute.atttypid
  INTO projects_id_type
  FROM pg_attribute AS attribute
  WHERE attribute.attrelid = to_regclass('public.projects')
    AND attribute.attname = 'id'
    AND attribute.attnum > 0
    AND NOT attribute.attisdropped;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Missing public.projects.id; no schema was changed.';
  END IF;

  SELECT attribute.atttypid
  INTO media_project_id_type
  FROM pg_attribute AS attribute
  WHERE attribute.attrelid = to_regclass('public.media_assets')
    AND attribute.attname = 'project_id'
    AND attribute.attnum > 0
    AND NOT attribute.attisdropped;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Missing public.media_assets.project_id; no schema was changed.';
  END IF;

  IF projects_id_type IS DISTINCT FROM media_project_id_type THEN
    RAISE EXCEPTION
      'public.media_assets.project_id and public.projects.id have different types; no schema was changed.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_attribute AS attribute
    WHERE attribute.attrelid = to_regclass('public.projects')
      AND attribute.attname = 'status'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped
      AND attribute.atttypid IN ('text'::regtype::oid, 'character varying'::regtype::oid)
  ) THEN
    RAISE EXCEPTION 'Missing compatible public.projects.status; no schema was changed.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_attribute AS attribute
    WHERE attribute.attrelid = to_regclass('public.media_assets')
      AND attribute.attname = 'object_path'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped
      AND attribute.atttypid IN ('text'::regtype::oid, 'character varying'::regtype::oid)
  ) THEN
    RAISE EXCEPTION 'Missing compatible public.media_assets.object_path; no schema was changed.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_attribute AS attribute
    WHERE attribute.attrelid = to_regclass('public.media_assets')
      AND attribute.attname = 'is_public'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped
      AND attribute.atttypid = 'boolean'::regtype::oid
  ) THEN
    RAISE EXCEPTION 'Missing boolean public.media_assets.is_public; no schema was changed.';
  END IF;

  admin_function := to_regprocedure('public.sawad_is_portfolio_admin()');
  IF admin_function IS NULL THEN
    RAISE EXCEPTION 'Missing public.sawad_is_portfolio_admin(); no schema was changed.';
  END IF;

  SELECT procedure.prorettype
  INTO admin_function_return_type
  FROM pg_proc AS procedure
  WHERE procedure.oid = admin_function::oid;

  IF admin_function_return_type IS DISTINCT FROM 'boolean'::regtype::oid THEN
    RAISE EXCEPTION 'public.sawad_is_portfolio_admin() must return boolean; no schema was changed.';
  END IF;

  IF NOT has_function_privilege('authenticated', admin_function, 'EXECUTE') THEN
    RAISE EXCEPTION
      'authenticated cannot execute public.sawad_is_portfolio_admin(); no schema was changed.';
  END IF;

  IF to_regprocedure('storage.allow_any_operation(text[])') IS NULL THEN
    RAISE EXCEPTION 'Missing storage.allow_any_operation(text[]); no schema was changed.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'storage'
      AND table_name = 'buckets'
      AND column_name = 'id'
  ) OR NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'storage'
      AND table_name = 'buckets'
      AND column_name = 'name'
  ) OR NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'storage'
      AND table_name = 'buckets'
      AND column_name = 'public'
  ) OR NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'storage'
      AND table_name = 'buckets'
      AND column_name = 'file_size_limit'
  ) OR NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'storage'
      AND table_name = 'buckets'
      AND column_name = 'allowed_mime_types'
  ) THEN
    RAISE EXCEPTION 'The Storage bucket schema is not compatible; no schema was changed.';
  END IF;
END
$preflight$;

DO $media_role_constraint$
DECLARE
  media_constraint pg_catalog.pg_constraint%ROWTYPE;
  constraint_definition text;
BEGIN
  SELECT constraint_record.*
  INTO media_constraint
  FROM pg_catalog.pg_constraint AS constraint_record
  WHERE constraint_record.conrelid =
      pg_catalog.to_regclass('public.media_assets')
    AND constraint_record.conname = 'media_assets_check'
    AND constraint_record.contype = 'c';

  IF media_constraint.oid IS NULL THEN
    RAISE EXCEPTION
      'Expected public.media_assets.media_assets_check; no media constraint was changed.';
  END IF;

  constraint_definition := pg_catalog.lower(
    pg_catalog.pg_get_constraintdef(media_constraint.oid, true)
  );

  IF pg_catalog.strpos(constraint_definition, 'project_id is null') > 0 THEN
    IF pg_catalog.strpos(constraint_definition, 'project_id is not null') = 0
       OR pg_catalog.strpos(constraint_definition, 'cover') = 0
       OR pg_catalog.strpos(constraint_definition, 'gallery') = 0
       OR pg_catalog.strpos(constraint_definition, 'project_video') = 0
       OR pg_catalog.strpos(constraint_definition, 'project_document') = 0
       OR pg_catalog.strpos(constraint_definition, 'profile_photo') = 0
       OR pg_catalog.strpos(constraint_definition, 'cv') = 0
       OR pg_catalog.strpos(constraint_definition, 'image') = 0
       OR pg_catalog.strpos(constraint_definition, 'video') = 0
       OR pg_catalog.strpos(constraint_definition, 'pdf') = 0
       OR pg_catalog.strpos(constraint_definition, 'file') = 0 THEN
      RAISE EXCEPTION
        'media_assets_check has an unexpected legacy definition; inspect it before updating media roles.';
    END IF;

    ALTER TABLE public.media_assets
      DROP CONSTRAINT media_assets_check;

    ALTER TABLE public.media_assets
      ADD CONSTRAINT media_assets_check
      CHECK (
        (
          project_id IS NOT NULL
          AND (
            (role IN ('cover', 'gallery') AND kind = 'image')
            OR (role = 'project_video' AND kind = 'video')
            OR (role = 'project_document' AND kind IN ('pdf', 'file'))
          )
        )
        OR (
          (role = 'profile_photo' AND kind = 'image')
          OR (role = 'cv' AND kind IN ('pdf', 'file'))
        )
      );
  ELSIF pg_catalog.strpos(constraint_definition, 'project_id is not null') = 0
     OR pg_catalog.strpos(constraint_definition, 'profile_photo') = 0
     OR pg_catalog.strpos(constraint_definition, 'project_video') = 0
     OR pg_catalog.strpos(constraint_definition, 'project_document') = 0
     OR pg_catalog.strpos(constraint_definition, 'cover') = 0
     OR pg_catalog.strpos(constraint_definition, 'gallery') = 0
     OR pg_catalog.strpos(constraint_definition, 'cv') = 0 THEN
    RAISE EXCEPTION
      'media_assets_check has an unexpected definition; inspect it before applying Storage policies.';
  END IF;
END
$media_role_constraint$;

-- New buckets use a conservative 50 MiB cap and the application's supported MIME
-- types. Existing private bucket settings are preserved and validated by the Admin UI.
INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'sawad-portfolio-media',
  'sawad-portfolio-media',
  false,
  52428800,
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
    'image/gif',
    'video/mp4',
    'video/quicktime',
    'video/webm',
    'application/pdf'
  ]::text[]
)
ON CONFLICT (id) DO NOTHING;

DO $bucket_check$
DECLARE
  bucket_is_public boolean;
BEGIN
  SELECT bucket.public
  INTO bucket_is_public
  FROM storage.buckets AS bucket
  WHERE bucket.id = 'sawad-portfolio-media';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bucket sawad-portfolio-media could not be created.';
  END IF;

  IF bucket_is_public IS DISTINCT FROM false THEN
    RAISE EXCEPTION
      'Bucket sawad-portfolio-media already exists but is not private. Review it manually; this script will not change its visibility.';
  END IF;
END
$bucket_check$;

-- Bucket configuration lookup is used by the authenticated Admin UI.
DROP POLICY IF EXISTS "portfolio_media_admin_bucket_read" ON storage.buckets;
CREATE POLICY "portfolio_media_admin_bucket_read"
ON storage.buckets
FOR SELECT
TO authenticated
USING (
  id = 'sawad-portfolio-media'
  AND public.sawad_is_portfolio_admin()
);

-- A private signed URL is a bearer token. Storage checks SELECT when the URL is
-- created; using the URL later does not re-run this RLS predicate. Restrict signing
-- to the sign/sign_many API operations and published, explicitly public media.
-- The EXISTS subquery also depends on the existing public-project RLS policies
-- exposing only published projects and public media to anonymous requests.
DROP POLICY IF EXISTS "portfolio_media_published_signing" ON storage.objects;
CREATE POLICY "portfolio_media_published_signing"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (
  bucket_id = 'sawad-portfolio-media'
  AND storage.allow_any_operation(
    ARRAY['storage.object.sign', 'storage.object.sign_many']::text[]
  )
  AND EXISTS (
    SELECT 1
    FROM public.media_assets AS media
    JOIN public.projects AS project
      ON project.id = media.project_id
    WHERE media.object_path = storage.objects.name
      AND media.is_public IS TRUE
      AND project.status = 'published'
  )
);

-- Admins can sign any portfolio media for the protected Admin interface.
-- The operation filter avoids granting object listing through SELECT.
DROP POLICY IF EXISTS "portfolio_media_admin_signing" ON storage.objects;
CREATE POLICY "portfolio_media_admin_signing"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'sawad-portfolio-media'
  AND public.sawad_is_portfolio_admin()
  AND storage.allow_any_operation(
    ARRAY['storage.object.sign', 'storage.object.sign_many']::text[]
  )
);

-- Uploads, replacement (new object followed by old-object removal), and cleanup
-- are restricted to authenticated portfolio administrators.
DROP POLICY IF EXISTS "portfolio_media_admin_insert" ON storage.objects;
CREATE POLICY "portfolio_media_admin_insert"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'sawad-portfolio-media'
  AND public.sawad_is_portfolio_admin()
);

DROP POLICY IF EXISTS "portfolio_media_admin_delete" ON storage.objects;
CREATE POLICY "portfolio_media_admin_delete"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'sawad-portfolio-media'
  AND public.sawad_is_portfolio_admin()
);

COMMIT;

-- Read-only verification queries; run after the transaction succeeds.
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id = 'sawad-portfolio-media';

SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies
WHERE (schemaname = 'storage' AND tablename IN ('buckets', 'objects'))
  AND (
    policyname LIKE 'portfolio_media_%'
    OR tablename = 'objects'
  )
ORDER BY tablename, policyname;
