-- SAWĀD CMS: use the existing public.portfolio_site_content table only.
-- Expected payload per row:
--   content = { "draft": <section patch>, "published": <section patch|null> }
-- All CMS rows remain is_published = false. Public readers use the published-only RPC.
-- Review this script before applying it in Supabase; it has not been run remotely.

BEGIN;

DO $preflight$
DECLARE
  site_content_table pg_catalog.regclass;
  table_rls_enabled boolean;
  admin_function pg_catalog.pg_proc%ROWTYPE;
  getter_oid oid;
  publisher_oid oid;
BEGIN
  site_content_table := pg_catalog.to_regclass('public.portfolio_site_content');
  IF site_content_table IS NULL THEN
    RAISE EXCEPTION
      'Expected existing public.portfolio_site_content. No table is created by this script.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns AS column_record
    WHERE column_record.table_schema = 'public'
      AND column_record.table_name = 'portfolio_site_content'
      AND column_record.column_name = 'section'
      AND column_record.data_type = 'text'
  ) OR NOT EXISTS (
    SELECT 1
    FROM information_schema.columns AS column_record
    WHERE column_record.table_schema = 'public'
      AND column_record.table_name = 'portfolio_site_content'
      AND column_record.column_name = 'content'
      AND column_record.data_type = 'jsonb'
  ) OR NOT EXISTS (
    SELECT 1
    FROM information_schema.columns AS column_record
    WHERE column_record.table_schema = 'public'
      AND column_record.table_name = 'portfolio_site_content'
      AND column_record.column_name = 'is_published'
      AND column_record.data_type = 'boolean'
  ) OR NOT EXISTS (
    SELECT 1
    FROM information_schema.columns AS column_record
    WHERE column_record.table_schema = 'public'
      AND column_record.table_name = 'portfolio_site_content'
      AND column_record.column_name = 'updated_at'
      AND column_record.data_type = 'timestamp with time zone'
  ) THEN
    RAISE EXCEPTION
      'portfolio_site_content is missing a required column or has an unexpected type.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint AS constraint_record
    WHERE constraint_record.conrelid = site_content_table
      AND constraint_record.contype = 'p'
      AND constraint_record.conkey = ARRAY[
        (
          SELECT attribute.attnum
          FROM pg_catalog.pg_attribute AS attribute
          WHERE attribute.attrelid = site_content_table
            AND attribute.attname = 'section'
            AND NOT attribute.attisdropped
        )
      ]::smallint[]
  ) THEN
    RAISE EXCEPTION
      'portfolio_site_content.section must remain the primary key.';
  END IF;

  SELECT relation.relrowsecurity
  INTO table_rls_enabled
  FROM pg_catalog.pg_class AS relation
  WHERE relation.oid = site_content_table;

  IF table_rls_enabled IS DISTINCT FROM true THEN
    RAISE EXCEPTION
      'Row-level security must be enabled on portfolio_site_content.';
  END IF;

  SELECT procedure.*
  INTO admin_function
  FROM pg_catalog.pg_proc AS procedure
  JOIN pg_catalog.pg_namespace AS namespace
    ON namespace.oid = procedure.pronamespace
  WHERE namespace.nspname = 'public'
    AND procedure.proname = 'sawad_is_portfolio_admin'
    AND procedure.prokind = 'f'
    AND procedure.pronargs = 0;

  IF admin_function.oid IS NULL
     OR NOT admin_function.prosecdef
     OR pg_catalog.pg_get_userbyid(admin_function.proowner) <> 'postgres'
     OR NOT EXISTS (
       SELECT 1
       FROM pg_catalog.unnest(
         COALESCE(admin_function.proconfig, ARRAY[]::text[])
       ) AS settings(setting)
       WHERE settings.setting LIKE 'search_path=%'
         AND pg_catalog.btrim(
           pg_catalog.replace(settings.setting, 'search_path=', ''),
           '"'
         ) = ''
     )
     OR NOT pg_catalog.has_function_privilege(
       'authenticated'::pg_catalog.name,
       admin_function.oid,
       'EXECUTE'
     ) THEN
    RAISE EXCEPTION
      'sawad_is_portfolio_admin() must remain SECURITY DEFINER, owned by postgres, use an empty search_path, and be executable by authenticated.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies AS policy
    WHERE policy.schemaname = 'public'
      AND policy.tablename = 'portfolio_site_content'
      AND policy.policyname = 'sawad_admin_manage_site_content'
      AND policy.cmd = 'ALL'
      AND policy.permissive = 'PERMISSIVE'
      AND policy.roles = ARRAY['authenticated']::pg_catalog.name[]
      AND pg_catalog.regexp_replace(
        pg_catalog.lower(COALESCE(policy.qual, '')),
        '[[:space:]()]',
        '',
        'g'
      ) IN ('sawad_is_portfolio_admin', 'public.sawad_is_portfolio_admin')
      AND pg_catalog.regexp_replace(
        pg_catalog.lower(COALESCE(policy.with_check, '')),
        '[[:space:]()]',
        '',
        'g'
      ) IN ('sawad_is_portfolio_admin', 'public.sawad_is_portfolio_admin')
  ) THEN
    RAISE EXCEPTION
      'The expected sawad_admin_manage_site_content policy was not found unchanged.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies AS policy
    WHERE policy.schemaname = 'public'
      AND policy.tablename = 'portfolio_site_content'
      AND policy.policyname = 'sawad_public_read_site_content'
      AND policy.cmd = 'SELECT'
      AND policy.permissive = 'PERMISSIVE'
      AND policy.roles @> ARRAY['anon', 'authenticated']::pg_catalog.name[]
      AND pg_catalog.cardinality(policy.roles) = 2
      AND pg_catalog.regexp_replace(
        pg_catalog.lower(COALESCE(policy.qual, '')),
        '[[:space:]()]',
        '',
        'g'
      ) IN ('is_published', 'is_published=true', 'is_publishedistrue')
      AND policy.with_check IS NULL
  ) THEN
    RAISE EXCEPTION
      'The expected sawad_public_read_site_content policy was not found unchanged.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies AS policy
    WHERE policy.schemaname = 'public'
      AND policy.tablename = 'portfolio_site_content'
      AND policy.policyname NOT IN (
        'sawad_admin_manage_site_content',
        'sawad_public_read_site_content'
      )
  ) THEN
    RAISE EXCEPTION
      'Unexpected RLS policies exist on portfolio_site_content; review them before applying this migration.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.portfolio_site_content AS site_content
    WHERE site_content.is_published IS DISTINCT FROM false
  ) THEN
    RAISE EXCEPTION
      'Existing portfolio_site_content rows are not all private; inspect them before applying this migration.';
  END IF;

  getter_oid := pg_catalog.to_regprocedure(
    'public.get_sawad_published_portfolio_content()'
  )::oid;
  IF getter_oid IS NOT NULL
     AND (
       SELECT procedure.prorettype
       FROM pg_catalog.pg_proc AS procedure
       WHERE procedure.oid = getter_oid
     ) <> pg_catalog.to_regtype('pg_catalog.jsonb')::oid THEN
    RAISE EXCEPTION
      'An incompatible get_sawad_published_portfolio_content() already exists.';
  END IF;

  publisher_oid := pg_catalog.to_regprocedure(
    'public.publish_sawad_portfolio_content()'
  )::oid;
  IF publisher_oid IS NOT NULL
     AND (
       SELECT procedure.prorettype
       FROM pg_catalog.pg_proc AS procedure
       WHERE procedure.oid = publisher_oid
     ) <> pg_catalog.to_regtype('pg_catalog.void')::oid THEN
    RAISE EXCEPTION
      'An incompatible publish_sawad_portfolio_content() already exists.';
  END IF;
END
$preflight$;

DO $private_rows_constraint$
DECLARE
  private_rows_constraint pg_catalog.pg_constraint%ROWTYPE;
BEGIN
  SELECT constraint_record.*
  INTO private_rows_constraint
  FROM pg_catalog.pg_constraint AS constraint_record
  WHERE constraint_record.conrelid =
      pg_catalog.to_regclass('public.portfolio_site_content')
    AND constraint_record.conname = 'portfolio_site_content_cms_private_rows';

  IF private_rows_constraint.oid IS NULL THEN
    ALTER TABLE public.portfolio_site_content
      ADD CONSTRAINT portfolio_site_content_cms_private_rows
      CHECK (is_published IS FALSE);
  ELSIF pg_catalog.regexp_replace(
    pg_catalog.lower(
      pg_catalog.pg_get_constraintdef(private_rows_constraint.oid)
    ),
    '[[:space:]()]',
    '',
    'g'
  ) <> 'checkis_publishedisfalse' THEN
    RAISE EXCEPTION
      'portfolio_site_content_cms_private_rows exists with an unexpected definition.';
  ELSIF NOT private_rows_constraint.convalidated THEN
    ALTER TABLE public.portfolio_site_content
      VALIDATE CONSTRAINT portfolio_site_content_cms_private_rows;
  END IF;
END
$private_rows_constraint$;

DO $cms_storage_constraints$
DECLARE
  content_constraint pg_catalog.pg_constraint%ROWTYPE;
  cms_content_constraint pg_catalog.pg_constraint%ROWTYPE;
  section_constraint pg_catalog.pg_constraint%ROWTYPE;
  current_definition text;
  section_constraint_needs_update boolean := false;
BEGIN
  SELECT constraint_record.*
  INTO content_constraint
  FROM pg_catalog.pg_constraint AS constraint_record
  WHERE constraint_record.conrelid =
      pg_catalog.to_regclass('public.portfolio_site_content')
    AND constraint_record.conname = 'portfolio_site_content_content_check';

  IF content_constraint.oid IS NOT NULL THEN
    current_definition := pg_catalog.regexp_replace(
      pg_catalog.lower(
        pg_catalog.pg_get_constraintdef(content_constraint.oid, true)
      ),
      '[[:space:]()]',
      '',
      'g'
    );
    IF current_definition <> 'checksawad_is_bilingual_objectcontent' THEN
      RAISE EXCEPTION
        'portfolio_site_content_content_check has an unexpected definition; inspect it before updating CMS storage.';
    END IF;

    ALTER TABLE public.portfolio_site_content
      DROP CONSTRAINT portfolio_site_content_content_check;
  END IF;

  SELECT constraint_record.*
  INTO cms_content_constraint
  FROM pg_catalog.pg_constraint AS constraint_record
  WHERE constraint_record.conrelid =
      pg_catalog.to_regclass('public.portfolio_site_content')
    AND constraint_record.conname = 'portfolio_site_content_cms_content_check';

  IF cms_content_constraint.oid IS NULL THEN
    ALTER TABLE public.portfolio_site_content
      ADD CONSTRAINT portfolio_site_content_cms_content_check
      CHECK (
        content IS NOT NULL
        AND (
          public.sawad_is_bilingual_object(content) IS TRUE
          OR (
            section = ANY (
              ARRAY[
                'home'::text,
                'about'::text,
                'skills'::text,
                'background'::text,
                'projects'::text,
                'contact'::text,
                'settings'::text
              ]
            )
            AND pg_catalog.jsonb_typeof(content) = 'object'
            AND content ?& ARRAY['draft', 'published']::text[]
            AND (
              content - ARRAY['draft', 'published']::text[]
            ) = '{}'::jsonb
            AND pg_catalog.jsonb_typeof(content -> 'draft') = 'object'
            AND pg_catalog.jsonb_typeof(content -> 'published')
              IN ('object', 'null')
          )
        )
      );
  ELSE
    current_definition := pg_catalog.lower(
      pg_catalog.pg_get_constraintdef(cms_content_constraint.oid, true)
    );
    IF pg_catalog.strpos(current_definition, 'sawad_is_bilingual_object') = 0
       OR pg_catalog.strpos(current_definition, 'content - array') = 0
       OR pg_catalog.strpos(current_definition, 'draft') = 0
       OR pg_catalog.strpos(current_definition, 'published') = 0
       OR pg_catalog.strpos(current_definition, 'settings') = 0 THEN
      RAISE EXCEPTION
        'portfolio_site_content_cms_content_check has an unexpected definition; inspect it before continuing.';
    END IF;
  END IF;

  SELECT constraint_record.*
  INTO section_constraint
  FROM pg_catalog.pg_constraint AS constraint_record
  WHERE constraint_record.conrelid =
      pg_catalog.to_regclass('public.portfolio_site_content')
    AND constraint_record.conname = 'portfolio_site_content_section_check';

  IF section_constraint.oid IS NOT NULL THEN
    current_definition := pg_catalog.lower(
      pg_catalog.pg_get_constraintdef(section_constraint.oid, true)
    );
    IF pg_catalog.strpos(current_definition, 'section') = 0
       OR pg_catalog.strpos(current_definition, 'navigation') = 0
       OR pg_catalog.strpos(current_definition, 'imageviewer') = 0
       OR pg_catalog.strpos(current_definition, 'footer') = 0
       OR pg_catalog.strpos(current_definition, 'home') = 0
       OR pg_catalog.strpos(current_definition, 'about') = 0
       OR pg_catalog.strpos(current_definition, 'skills') = 0
       OR pg_catalog.strpos(current_definition, 'projects') = 0
       OR pg_catalog.strpos(current_definition, 'detail') = 0
       OR pg_catalog.strpos(current_definition, 'background') = 0
       OR pg_catalog.strpos(current_definition, 'contact') = 0
       OR pg_catalog.strpos(current_definition, 'site_controls') = 0 THEN
      RAISE EXCEPTION
        'portfolio_site_content_section_check has an unexpected definition; inspect it before updating CMS sections.';
    END IF;

    IF pg_catalog.strpos(current_definition, 'settings') = 0 THEN
      ALTER TABLE public.portfolio_site_content
        DROP CONSTRAINT portfolio_site_content_section_check;
      section_constraint_needs_update := true;
    END IF;
  ELSE
    section_constraint_needs_update := true;
  END IF;

  IF section_constraint_needs_update THEN
    ALTER TABLE public.portfolio_site_content
      ADD CONSTRAINT portfolio_site_content_section_check
      CHECK (
        section = ANY (
          ARRAY[
            'navigation'::text,
            'imageViewer'::text,
            'footer'::text,
            'home'::text,
            'about'::text,
            'skills'::text,
            'projects'::text,
            'detail'::text,
            'background'::text,
            'contact'::text,
            'site_controls'::text,
            'settings'::text
          ]
        )
      );
  END IF;
END
$cms_storage_constraints$;

-- Keep the existing RLS policies. Direct table access is restricted to authenticated
-- users; RLS then limits those operations to the existing portfolio-admin policy.
-- No DELETE privilege is needed by the CMS.
REVOKE ALL ON TABLE public.portfolio_site_content
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.portfolio_site_content
  TO authenticated;

CREATE OR REPLACE FUNCTION public.get_sawad_published_portfolio_content()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  WITH expected_sections(section) AS (
    VALUES
      ('home'::text),
      ('about'::text),
      ('skills'::text),
      ('background'::text),
      ('projects'::text),
      ('contact'::text),
      ('settings'::text)
  ),
  section_snapshots AS (
    SELECT
      expected_sections.section,
      site_content.content -> 'published' AS published
    FROM expected_sections
    LEFT JOIN public.portfolio_site_content AS site_content
      ON site_content.section = expected_sections.section
     AND site_content.is_published IS FALSE
  )
  SELECT CASE
    WHEN pg_catalog.count(*) = 7
      AND pg_catalog.count(*) FILTER (
        WHERE pg_catalog.jsonb_typeof(section_snapshots.published) = 'object'
      ) = 7
    THEN pg_catalog.jsonb_object_agg(
      section_snapshots.section,
      section_snapshots.published
    )
    ELSE NULL
  END
  FROM section_snapshots
$function$;

ALTER FUNCTION public.get_sawad_published_portfolio_content() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_sawad_published_portfolio_content()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_sawad_published_portfolio_content()
  TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.publish_sawad_portfolio_content()
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  section_count integer := 0;
  updated_count integer;
  content_row record;
  draft_patch jsonb;
  published_patch jsonb;
  pages_patch jsonb;
  localized_patch jsonb;
  site_patch jsonb;
  expected_page_keys text[];
  expected_site_keys text[];
  expected_patch_keys text[];
  language_code text;
  page_key text;
BEGIN
  IF public.sawad_is_portfolio_admin() IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Portfolio administrator access is required.'
      USING ERRCODE = '42501';
  END IF;

  FOR content_row IN
    SELECT site_content.section, site_content.content
    FROM public.portfolio_site_content AS site_content
    WHERE site_content.section IN (
      'home',
      'about',
      'skills',
      'background',
      'projects',
      'contact',
      'settings'
    )
      AND site_content.is_published IS FALSE
    ORDER BY site_content.section
    FOR UPDATE
  LOOP
    IF pg_catalog.jsonb_typeof(content_row.content) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'A CMS section has an invalid content envelope.';
    END IF;

    IF (
         SELECT pg_catalog.count(*)
         FROM pg_catalog.jsonb_object_keys(content_row.content)
       ) <> 2
       OR NOT (content_row.content ?& ARRAY['draft', 'published']::text[]) THEN
      RAISE EXCEPTION 'A CMS section must contain exactly draft and published.';
    END IF;

    draft_patch := content_row.content -> 'draft';
    published_patch := content_row.content -> 'published';

    IF pg_catalog.jsonb_typeof(draft_patch) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'A CMS section draft must be a JSON object.';
    END IF;

    IF pg_catalog.jsonb_typeof(published_patch) IS DISTINCT FROM 'object'
       AND pg_catalog.jsonb_typeof(published_patch) IS DISTINCT FROM 'null' THEN
      RAISE EXCEPTION 'A published CMS snapshot must be an object or null.';
    END IF;

    CASE content_row.section
      WHEN 'home' THEN
        expected_page_keys := ARRAY['home'];
        expected_site_keys := NULL;
      WHEN 'about' THEN
        expected_page_keys := ARRAY['about'];
        expected_site_keys := NULL;
      WHEN 'skills' THEN
        expected_page_keys := ARRAY['skills'];
        expected_site_keys := NULL;
      WHEN 'background' THEN
        expected_page_keys := ARRAY['background'];
        expected_site_keys := NULL;
      WHEN 'projects' THEN
        expected_page_keys := ARRAY['projects', 'detail', 'imageViewer'];
        expected_site_keys := NULL;
      WHEN 'contact' THEN
        expected_page_keys := ARRAY['contact'];
        expected_site_keys := ARRAY['contact', 'socialProfiles'];
      WHEN 'settings' THEN
        expected_page_keys := ARRAY['navigation', 'footer'];
        expected_site_keys := ARRAY['brandName', 'media', 'seo', 'projectFilters'];
      ELSE
        RAISE EXCEPTION 'Unexpected CMS section.';
    END CASE;

    IF expected_site_keys IS NULL THEN
      expected_patch_keys := ARRAY['pages'];
    ELSE
      expected_patch_keys := ARRAY['pages', 'site'];
    END IF;

    IF (
         SELECT pg_catalog.count(*)
         FROM pg_catalog.jsonb_object_keys(draft_patch)
       ) <> pg_catalog.cardinality(expected_patch_keys)
       OR NOT (draft_patch ?& expected_patch_keys) THEN
      RAISE EXCEPTION 'A CMS draft has an invalid section patch shape.';
    END IF;

    pages_patch := draft_patch -> 'pages';
    IF pg_catalog.jsonb_typeof(pages_patch) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'A CMS draft pages patch must be a JSON object.';
    END IF;

    IF (
         SELECT pg_catalog.count(*)
         FROM pg_catalog.jsonb_object_keys(pages_patch)
       ) <> 2
       OR NOT (pages_patch ?& ARRAY['fr', 'en']::text[]) THEN
      RAISE EXCEPTION 'A CMS draft must contain French and English page patches.';
    END IF;

    FOREACH language_code IN ARRAY ARRAY['fr', 'en']::text[]
    LOOP
      localized_patch := pages_patch -> language_code;
      IF pg_catalog.jsonb_typeof(localized_patch) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'A localized CMS page patch must be a JSON object.';
      END IF;

      IF (
           SELECT pg_catalog.count(*)
           FROM pg_catalog.jsonb_object_keys(localized_patch)
         ) <> pg_catalog.cardinality(expected_page_keys)
         OR NOT (localized_patch ?& expected_page_keys) THEN
        RAISE EXCEPTION 'A localized CMS page patch has unexpected keys.';
      END IF;

      FOREACH page_key IN ARRAY expected_page_keys
      LOOP
        IF pg_catalog.jsonb_typeof(localized_patch -> page_key)
             IS DISTINCT FROM 'object' THEN
          RAISE EXCEPTION 'A localized CMS page section must be a JSON object.';
        END IF;
      END LOOP;
    END LOOP;

    IF expected_site_keys IS NOT NULL THEN
      site_patch := draft_patch -> 'site';
      IF pg_catalog.jsonb_typeof(site_patch) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'A CMS site patch must be a JSON object.';
      END IF;

      IF (
           SELECT pg_catalog.count(*)
           FROM pg_catalog.jsonb_object_keys(site_patch)
         ) <> pg_catalog.cardinality(expected_site_keys)
         OR NOT (site_patch ?& expected_site_keys) THEN
        RAISE EXCEPTION 'A CMS site patch has unexpected keys.';
      END IF;

      IF content_row.section = 'contact' THEN
        IF pg_catalog.jsonb_typeof(site_patch -> 'contact')
             IS DISTINCT FROM 'object'
           OR pg_catalog.jsonb_typeof(site_patch -> 'socialProfiles')
             IS DISTINCT FROM 'array' THEN
          RAISE EXCEPTION 'The CMS contact patch has invalid JSON types.';
        END IF;
      ELSE
        IF pg_catalog.jsonb_typeof(site_patch -> 'brandName')
             IS DISTINCT FROM 'string'
           OR pg_catalog.jsonb_typeof(site_patch -> 'media')
             IS DISTINCT FROM 'object'
           OR pg_catalog.jsonb_typeof(site_patch -> 'seo')
             IS DISTINCT FROM 'object'
           OR pg_catalog.jsonb_typeof(site_patch -> 'projectFilters')
             IS DISTINCT FROM 'array' THEN
          RAISE EXCEPTION 'The CMS settings patch has invalid JSON types.';
        END IF;
      END IF;
    END IF;

    section_count := section_count + 1;
  END LOOP;

  IF section_count <> 7 THEN
    RAISE EXCEPTION
      'Save valid drafts for all seven CMS sections before publishing.';
  END IF;

  UPDATE public.portfolio_site_content AS site_content
  SET content = pg_catalog.jsonb_set(
        site_content.content,
        '{published}',
        site_content.content -> 'draft',
        true
      ),
      is_published = false,
      updated_at = pg_catalog.now()
  WHERE site_content.section IN (
      'home',
      'about',
      'skills',
      'background',
      'projects',
      'contact',
      'settings'
    )
    AND site_content.is_published IS FALSE
    AND pg_catalog.jsonb_typeof(site_content.content -> 'draft') = 'object';

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  IF updated_count <> 7 THEN
    RAISE EXCEPTION
      'The CMS publication did not update every section.';
  END IF;
END
$function$;

ALTER FUNCTION public.publish_sawad_portfolio_content() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.publish_sawad_portfolio_content()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.publish_sawad_portfolio_content()
  TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
