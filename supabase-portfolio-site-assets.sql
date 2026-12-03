-- Public signed-URL access for global site assets in the private media bucket.
-- Admin uploads continue to use the existing authenticated Storage policies.
-- This script adds one narrowly scoped policy and changes no existing policies.

BEGIN;

DO $preflight$
DECLARE
  published_content_function oid;
  published_content_function_is_safe boolean;
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION
      'Run this script as postgres; no policies were changed.';
  END IF;

  IF pg_catalog.to_regclass('storage.objects') IS NULL
     OR pg_catalog.to_regclass('storage.buckets') IS NULL THEN
    RAISE EXCEPTION
      'Supabase Storage is unavailable; no policies were changed.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM storage.buckets AS bucket
    WHERE bucket.id = 'sawad-portfolio-media'
      AND bucket.public IS FALSE
  ) THEN
    RAISE EXCEPTION
      'The private sawad-portfolio-media bucket must exist; no policies were changed.';
  END IF;

  SELECT
    procedure.oid,
    procedure.prorettype = 'jsonb'::pg_catalog.regtype
    AND procedure.prosecdef
    AND pg_catalog.pg_get_userbyid(procedure.proowner) = 'postgres'
    AND EXISTS (
      SELECT 1
      FROM pg_catalog.unnest(
        COALESCE(procedure.proconfig, ARRAY[]::text[])
      ) AS setting(value)
      WHERE setting.value LIKE 'search_path=%'
        AND pg_catalog.btrim(
          pg_catalog.replace(setting.value, 'search_path=', ''),
          '"'
        ) = ''
    )
  INTO published_content_function, published_content_function_is_safe
  FROM pg_catalog.pg_proc AS procedure
  JOIN pg_catalog.pg_namespace AS namespace
    ON namespace.oid = procedure.pronamespace
  WHERE namespace.nspname = 'public'
    AND procedure.proname = 'get_sawad_published_portfolio_content'
    AND procedure.pronargs = 0
    AND procedure.prokind = 'f';

  IF published_content_function IS NULL
     OR published_content_function_is_safe IS DISTINCT FROM true
     OR NOT pg_catalog.has_function_privilege(
       'anon'::pg_catalog.name,
       published_content_function,
       'EXECUTE'
     )
     OR NOT pg_catalog.has_function_privilege(
       'authenticated'::pg_catalog.name,
       published_content_function,
       'EXECUTE'
     ) THEN
    RAISE EXCEPTION
      'The safe published CMS function must be installed and executable by anon and authenticated before enabling global asset signing.';
  END IF;

  IF pg_catalog.to_regprocedure('storage.allow_any_operation(text[])') IS NULL THEN
    RAISE EXCEPTION
      'storage.allow_any_operation(text[]) is unavailable; no policies were changed.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies AS policy
    WHERE policy.schemaname = 'storage'
      AND policy.tablename = 'objects'
      AND policy.policyname =
        'sawad_portfolio_site_asset_published_signing'
  ) THEN
    RAISE EXCEPTION
      'Policy sawad_portfolio_site_asset_published_signing already exists; inspect it before applying this script.';
  END IF;
END
$preflight$;

CREATE POLICY sawad_portfolio_site_asset_published_signing
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (
    bucket_id = 'sawad-portfolio-media'
    AND name ~ '^portfolio-site-assets/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}-[A-Za-z0-9._-]{1,120}\.(png|jpg|webp|avif|pdf)$'
    AND storage.allow_any_operation(
      ARRAY['storage.object.sign', 'storage.object.sign_many']::text[]
    )
    AND EXISTS (
      SELECT 1
      FROM pg_catalog.jsonb_each(
        COALESCE(
          public.get_sawad_published_portfolio_content()
            -> 'settings'
            -> 'site'
            -> 'media',
          '{}'::jsonb
        )
      ) AS media(field, asset_reference)
      WHERE media.field IN (
        'logo',
        'footerLogo',
        'favicon',
        'heroImage',
        'portrait',
        'cv'
      )
        AND media.asset_reference = pg_catalog.to_jsonb(
          'sawad-site-media://'
            || pg_catalog.regexp_replace(
              storage.objects.name,
              '^portfolio-site-assets/',
              ''
            )
        )
        AND (
          (media.field = 'cv' AND storage.objects.name ~ '\.pdf$')
          OR (media.field <> 'cv' AND storage.objects.name !~ '\.pdf$')
        )
    )
  );

COMMIT;

NOTIFY pgrst, 'reload schema';
