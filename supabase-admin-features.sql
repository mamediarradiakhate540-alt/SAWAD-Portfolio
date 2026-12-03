-- SAWĀD Admin resources, site controls, and private resource-file access.
-- This script is local preparation only. Run the read-only diagnostic query
-- provided with this script before applying it manually in Supabase.
-- It does not update projects, media_assets, or existing project media files.
-- It fails closed if its new table, RPCs, or policy names already exist.

BEGIN;

DO $preflight$
DECLARE
  admin_function oid;
  admin_is_safe boolean;
  controls_table oid;
  controls_schema_is_compatible boolean;
  section_is_primary_key boolean;
  bucket_is_private boolean;
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION
      'Run this script as postgres; no objects were changed.';
  END IF;

  controls_table := pg_catalog.to_regclass('public.portfolio_site_content');
  IF controls_table IS NULL THEN
    RAISE EXCEPTION
      'Expected existing public.portfolio_site_content; no objects were changed.';
  END IF;

  SELECT
    count(*) FILTER (
      WHERE column_name = 'section' AND udt_name = 'text'
    ) = 1
    AND count(*) FILTER (
      WHERE column_name = 'content' AND udt_name = 'jsonb'
    ) = 1
    AND count(*) FILTER (
      WHERE column_name = 'is_published' AND udt_name = 'bool'
    ) = 1
    AND count(*) FILTER (
      WHERE column_name = 'created_at' AND udt_name = 'timestamptz'
    ) = 1
    AND count(*) FILTER (
      WHERE column_name = 'updated_at' AND udt_name = 'timestamptz'
    ) = 1
  INTO controls_schema_is_compatible
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'portfolio_site_content';

  IF controls_schema_is_compatible IS DISTINCT FROM true THEN
    RAISE EXCEPTION
      'portfolio_site_content does not have the expected column names and types; no objects were changed.';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint AS constraint_row
    JOIN pg_catalog.pg_attribute AS attribute
      ON attribute.attrelid = constraint_row.conrelid
     AND attribute.attnum = constraint_row.conkey[1]
    WHERE constraint_row.conrelid = controls_table
      AND constraint_row.contype = 'p'
      AND pg_catalog.cardinality(constraint_row.conkey) = 1
      AND attribute.attname = 'section'
      AND NOT attribute.attisdropped
  )
  INTO section_is_primary_key;

  IF section_is_primary_key IS DISTINCT FROM true THEN
    RAISE EXCEPTION
      'portfolio_site_content.section must be its single-column primary key for the controls RPC; no objects were changed.';
  END IF;

  IF NOT (
    SELECT relation.relrowsecurity
    FROM pg_catalog.pg_class AS relation
    WHERE relation.oid = controls_table
  ) THEN
    RAISE EXCEPTION
      'RLS must be enabled on portfolio_site_content; no objects were changed.';
  END IF;

  SELECT procedure.oid,
         procedure.prosecdef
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
  INTO admin_function, admin_is_safe
  FROM pg_catalog.pg_proc AS procedure
  JOIN pg_catalog.pg_namespace AS namespace
    ON namespace.oid = procedure.pronamespace
  WHERE namespace.nspname = 'public'
    AND procedure.proname = 'sawad_is_portfolio_admin'
    AND procedure.pronargs = 0
    AND procedure.prokind = 'f';

  IF admin_function IS NULL
     OR admin_is_safe IS DISTINCT FROM true
     OR NOT pg_catalog.has_function_privilege(
       'authenticated'::pg_catalog.name,
       admin_function,
       'EXECUTE'
     ) THEN
    RAISE EXCEPTION
      'The existing sawad_is_portfolio_admin() must be a postgres-owned SECURITY DEFINER function with an empty search_path, executable by authenticated.';
  END IF;

  IF NOT pg_catalog.has_table_privilege(
    'authenticated'::pg_catalog.name,
    controls_table,
    'SELECT,INSERT,UPDATE'
  ) THEN
    RAISE EXCEPTION
      'authenticated requires SELECT, INSERT, and UPDATE on portfolio_site_content for Admin controls.';
  END IF;

  IF pg_catalog.to_regclass('public.portfolio_admin_resources') IS NOT NULL THEN
    RAISE EXCEPTION
      'public.portfolio_admin_resources already exists. Inspect its data, columns, and RLS policies before applying a separate reviewed update; no objects were changed.';
  END IF;

  IF pg_catalog.to_regprocedure(
       'public.get_sawad_portfolio_site_controls()'
     ) IS NOT NULL
     OR pg_catalog.to_regprocedure(
       'public.set_sawad_portfolio_site_controls(boolean,text)'
     ) IS NOT NULL THEN
    RAISE EXCEPTION
      'A site-controls RPC already exists. Inspect its definition and permissions before replacing it; no objects were changed.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies AS policy
    WHERE (
      policy.schemaname = 'public'
      AND policy.tablename = 'portfolio_admin_resources'
      AND policy.policyname IN (
        'portfolio_admin_resources_public_read',
        'portfolio_admin_resources_admin_manage',
        'sawad_admin_features_resource_public_read',
        'sawad_admin_features_resource_admin_manage'
      )
    )
    OR (
      policy.schemaname = 'storage'
      AND policy.tablename = 'objects'
      AND policy.policyname IN (
        'portfolio_resources_published_signing',
        'portfolio_resources_admin_signing',
        'portfolio_resources_admin_insert',
        'portfolio_resources_admin_delete',
        'sawad_admin_features_resource_published_signing',
        'sawad_admin_features_resource_admin_signing',
        'sawad_admin_features_resource_admin_insert',
        'sawad_admin_features_resource_admin_delete',
        'sawad_portfolio_site_asset_published_signing'
      )
    )
  ) THEN
    RAISE EXCEPTION
      'A policy name reserved by this script already exists. Inspect it before applying; no policies were changed.';
  END IF;

  IF pg_catalog.to_regclass('storage.objects') IS NULL
     OR pg_catalog.to_regclass('storage.buckets') IS NULL THEN
    RAISE EXCEPTION
      'Supabase Storage is unavailable; no objects were changed.';
  END IF;

  SELECT bucket.public IS FALSE
  INTO bucket_is_private
  FROM storage.buckets AS bucket
  WHERE bucket.id = 'sawad-portfolio-media';

  IF bucket_is_private IS DISTINCT FROM true THEN
    RAISE EXCEPTION
      'The private sawad-portfolio-media bucket must exist before applying this script.';
  END IF;

  IF pg_catalog.to_regprocedure('storage.allow_any_operation(text[])') IS NULL THEN
    RAISE EXCEPTION
      'storage.allow_any_operation(text[]) is unavailable; no objects were changed.';
  END IF;
END
$preflight$;

CREATE TABLE public.portfolio_admin_resources (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  resource_type text NOT NULL
    CHECK (resource_type IN ('course', 'resource', 'certification')),
  title jsonb NOT NULL
    CHECK (
      pg_catalog.jsonb_typeof(title) = 'object'
      AND title ?& ARRAY['fr', 'en']::text[]
      AND pg_catalog.length(pg_catalog.btrim(title ->> 'fr')) > 0
      AND pg_catalog.length(pg_catalog.btrim(title ->> 'en')) > 0
    ),
  description jsonb
    CHECK (
      description IS NULL
      OR (
        pg_catalog.jsonb_typeof(description) = 'object'
        AND description ?& ARRAY['fr', 'en']::text[]
        AND pg_catalog.jsonb_typeof(description -> 'fr') = 'string'
        AND pg_catalog.jsonb_typeof(description -> 'en') = 'string'
      )
    ),
  module text,
  topic text,
  competency text,
  external_url text
    CHECK (
      external_url IS NULL
      OR (
        pg_catalog.length(external_url) <= 2048
        AND external_url ~ '^https://[^[:space:]]+$'
      )
    ),
  object_path text
    CHECK (
      object_path IS NULL
      OR object_path ~ '^portfolio-resources/[0-9a-fA-F-]{36}-[A-Za-z0-9._-]{1,120}$'
    ),
  issuer text,
  obtained_at date,
  verification_url text
    CHECK (
      verification_url IS NULL
      OR (
        pg_catalog.length(verification_url) <= 2048
        AND verification_url ~ '^https://[^[:space:]]+$'
      )
    ),
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT portfolio_admin_resources_attachment_required
    CHECK (
      resource_type = 'certification'
      OR external_url IS NOT NULL
      OR object_path IS NOT NULL
    ),
  CONSTRAINT portfolio_admin_resources_certification_fields
    CHECK (
      resource_type <> 'certification'
      OR (
        issuer IS NOT NULL
        AND pg_catalog.length(pg_catalog.btrim(issuer)) > 0
        AND obtained_at IS NOT NULL
      )
    )
);

CREATE INDEX portfolio_admin_resources_public_order
  ON public.portfolio_admin_resources (is_published, updated_at DESC);
CREATE INDEX portfolio_admin_resources_object_path
  ON public.portfolio_admin_resources (object_path)
  WHERE object_path IS NOT NULL;

ALTER TABLE public.portfolio_admin_resources ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.portfolio_admin_resources
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.portfolio_admin_resources TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.portfolio_admin_resources
  TO authenticated;

CREATE POLICY sawad_admin_features_resource_public_read
  ON public.portfolio_admin_resources
  FOR SELECT
  TO anon, authenticated
  USING (is_published IS TRUE);

CREATE POLICY sawad_admin_features_resource_admin_manage
  ON public.portfolio_admin_resources
  FOR ALL
  TO authenticated
  USING (public.sawad_is_portfolio_admin())
  WITH CHECK (public.sawad_is_portfolio_admin());

-- A private asset is signable only when a published resource row points to it.
CREATE POLICY sawad_admin_features_resource_published_signing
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
      FROM public.portfolio_admin_resources AS resource
      WHERE resource.object_path = storage.objects.name
        AND resource.is_published IS TRUE
    )
  );

CREATE POLICY sawad_admin_features_resource_admin_signing
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'sawad-portfolio-media'
    AND storage.objects.name LIKE 'portfolio-resources/%'
    AND public.sawad_is_portfolio_admin()
    AND storage.allow_any_operation(
      ARRAY['storage.object.sign', 'storage.object.sign_many']::text[]
    )
  );

CREATE POLICY sawad_admin_features_resource_admin_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'sawad-portfolio-media'
    AND storage.objects.name LIKE 'portfolio-resources/%'
    AND public.sawad_is_portfolio_admin()
  );

CREATE POLICY sawad_admin_features_resource_admin_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'sawad-portfolio-media'
    AND storage.objects.name LIKE 'portfolio-resources/%'
    AND public.sawad_is_portfolio_admin()
  );

-- Public signed URLs are available only for site assets referenced by the
-- complete published CMS snapshot. The bucket remains private.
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

CREATE FUNCTION public.get_sawad_portfolio_site_controls()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT COALESCE(
    (
      SELECT pg_catalog.jsonb_build_object(
        'maintenance_enabled',
        CASE
          WHEN pg_catalog.jsonb_typeof(
            site_content.content -> 'fr' -> 'maintenance_enabled'
          ) = 'boolean'
            THEN site_content.content -> 'fr' -> 'maintenance_enabled'
          ELSE 'false'::jsonb
        END,
        'professional_status',
        CASE
          WHEN site_content.content -> 'fr' -> 'professional_status' IN (
            '"employed"'::jsonb,
            '"internship"'::jsonb,
            '"available"'::jsonb,
            '"freelance"'::jsonb
          )
            THEN site_content.content -> 'fr' -> 'professional_status'
          ELSE 'null'::jsonb
        END
      )
      FROM public.portfolio_site_content AS site_content
      WHERE site_content.section = 'site_controls'
        AND site_content.is_published IS FALSE
        AND public.sawad_is_bilingual_object(site_content.content) IS TRUE
        AND (site_content.content -> 'fr') = (site_content.content -> 'en')
      LIMIT 1
    ),
    pg_catalog.jsonb_build_object(
      'maintenance_enabled', false,
      'professional_status', NULL
    )
  )
$function$;

REVOKE ALL ON FUNCTION public.get_sawad_portfolio_site_controls()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_sawad_portfolio_site_controls()
  TO anon, authenticated;

CREATE FUNCTION public.set_sawad_portfolio_site_controls(
  p_maintenance_enabled boolean,
  p_professional_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF public.sawad_is_portfolio_admin() IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Portfolio administrator access is required.'
      USING ERRCODE = '42501';
  END IF;

  IF p_professional_status IS NOT NULL
     AND p_professional_status NOT IN (
       'employed',
       'internship',
       'available',
       'freelance'
     ) THEN
    RAISE EXCEPTION 'Invalid professional status.'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.portfolio_site_content AS site_content
    WHERE site_content.section = 'site_controls'
      AND (
        public.sawad_is_bilingual_object(site_content.content) IS DISTINCT FROM true
        OR (
          site_content.content - ARRAY['fr', 'en']::text[]
        ) <> '{}'::jsonb
        OR NOT (site_content.content ? 'fr')
        OR NOT (site_content.content ? 'en')
        OR pg_catalog.jsonb_typeof(site_content.content -> 'fr') IS DISTINCT FROM 'object'
        OR pg_catalog.jsonb_typeof(site_content.content -> 'en') IS DISTINCT FROM 'object'
        OR (
          site_content.content -> 'fr'
            - ARRAY['maintenance_enabled', 'professional_status']::text[]
        ) <> '{}'::jsonb
        OR (
          site_content.content -> 'en'
            - ARRAY['maintenance_enabled', 'professional_status']::text[]
        ) <> '{}'::jsonb
        OR NOT (site_content.content -> 'fr' ? 'maintenance_enabled')
        OR NOT (site_content.content -> 'fr' ? 'professional_status')
        OR NOT (site_content.content -> 'en' ? 'maintenance_enabled')
        OR NOT (site_content.content -> 'en' ? 'professional_status')
        OR pg_catalog.jsonb_typeof(
          site_content.content -> 'fr' -> 'maintenance_enabled'
        ) IS DISTINCT FROM 'boolean'
        OR pg_catalog.jsonb_typeof(
          site_content.content -> 'en' -> 'maintenance_enabled'
        ) IS DISTINCT FROM 'boolean'
        OR NOT (
          site_content.content -> 'fr' -> 'professional_status' = 'null'::jsonb
          OR site_content.content -> 'fr' -> 'professional_status' IN (
            '"employed"'::jsonb,
            '"internship"'::jsonb,
            '"available"'::jsonb,
            '"freelance"'::jsonb
          )
        )
        OR NOT (
          site_content.content -> 'en' -> 'professional_status' = 'null'::jsonb
          OR site_content.content -> 'en' -> 'professional_status' IN (
            '"employed"'::jsonb,
            '"internship"'::jsonb,
            '"available"'::jsonb,
            '"freelance"'::jsonb
          )
        )
        OR site_content.content -> 'fr' IS DISTINCT FROM site_content.content -> 'en'
      )
  ) THEN
    RAISE EXCEPTION
      'Existing site_controls content has an unexpected shape. It was not overwritten; inspect and preserve it before saving controls.'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.portfolio_site_content (
    section,
    content,
    is_published,
    updated_at
  )
  VALUES (
    'site_controls',
    pg_catalog.jsonb_build_object(
      'fr', pg_catalog.jsonb_build_object(
        'maintenance_enabled', p_maintenance_enabled,
        'professional_status', p_professional_status
      ),
      'en', pg_catalog.jsonb_build_object(
        'maintenance_enabled', p_maintenance_enabled,
        'professional_status', p_professional_status
      )
    ),
    false,
    pg_catalog.now()
  )
  ON CONFLICT (section) DO UPDATE
  SET content = EXCLUDED.content,
      is_published = false,
      updated_at = pg_catalog.now();
END
$function$;

REVOKE ALL ON FUNCTION public.set_sawad_portfolio_site_controls(boolean, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_sawad_portfolio_site_controls(boolean, text)
  TO authenticated;

COMMIT;

-- Read-only verification queries; run after applying the script.
SELECT id, resource_type, title, issuer, obtained_at, is_published, object_path
FROM public.portfolio_admin_resources
ORDER BY updated_at DESC;

SELECT section, content, is_published, updated_at
FROM public.portfolio_site_content
WHERE section = 'site_controls';
