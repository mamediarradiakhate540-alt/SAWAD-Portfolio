-- Read-only inspection queries for the portfolio media Storage setup.
-- This file contains SELECT statements only; it creates or changes nothing.

-- RLS status for the tables involved.
SELECT
  namespace.nspname AS schema_name,
  relation.relname AS table_name,
  relation.relrowsecurity AS row_level_security_enabled,
  relation.relforcerowsecurity AS row_level_security_forced
FROM pg_class AS relation
JOIN pg_namespace AS namespace
  ON namespace.oid = relation.relnamespace
WHERE (namespace.nspname = 'storage' AND relation.relname IN ('objects', 'buckets'))
   OR (namespace.nspname = 'public' AND relation.relname IN ('projects', 'media_assets'))
ORDER BY schema_name, table_name;

-- Actual columns and types used by the app and proposed Storage policies.
SELECT
  table_schema,
  table_name,
  column_name,
  data_type,
  udt_name,
  is_nullable
FROM information_schema.columns
WHERE (table_schema = 'public' AND table_name IN ('projects', 'media_assets'))
   OR (table_schema = 'storage' AND table_name IN ('objects', 'buckets'))
ORDER BY table_schema, table_name, ordinal_position;

-- Declared foreign keys from media_assets to projects, if any.
SELECT
  constraint_record.conname AS constraint_name,
  pg_get_constraintdef(constraint_record.oid) AS definition
FROM pg_constraint AS constraint_record
WHERE constraint_record.contype = 'f'
  AND constraint_record.conrelid = to_regclass('public.media_assets')
  AND constraint_record.confrelid = to_regclass('public.projects')
ORDER BY constraint_record.conname;

-- Existing bucket settings; this does not list or read any stored files.
SELECT
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
FROM storage.buckets
WHERE id = 'sawad-portfolio-media';

-- Existing policies on Storage objects and the project tables used by the
-- public-signing predicate. Pay attention to permissive policies: they combine
-- with OR and may grant broader access than a policy's name suggests.
SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE (schemaname = 'storage' AND tablename = 'objects')
   OR (schemaname = 'public' AND tablename IN ('media_assets', 'projects'))
ORDER BY schemaname, tablename, policyname;

-- Definition and security settings of the no-argument admin predicate.
-- Inspect the definition, owner, SECURITY DEFINER flag, and search_path before
-- relying on this function from a Storage RLS policy.
SELECT
  namespace.nspname AS schema_name,
  procedure.proname AS function_name,
  pg_get_function_identity_arguments(procedure.oid) AS arguments,
  pg_get_function_result(procedure.oid) AS return_type,
  pg_get_userbyid(procedure.proowner) AS owner,
  procedure.prosecdef AS security_definer,
  procedure.proconfig AS function_settings,
  procedure.provolatile AS volatility,
  procedure.proleakproof AS leakproof,
  procedure.proacl AS stored_execute_acl,
  COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'grantee',
          CASE
            WHEN acl_entry.grantee = 0 THEN 'PUBLIC'
            ELSE pg_get_userbyid(acl_entry.grantee)
          END,
          'privilege',
          acl_entry.privilege_type,
          'grantable',
          acl_entry.is_grantable
        )
        ORDER BY acl_entry.grantee, acl_entry.privilege_type
      )
      FROM aclexplode(
        COALESCE(
          procedure.proacl,
          acldefault('f', procedure.proowner)
        )
      ) AS acl_entry
    ),
    '[]'::jsonb
  ) AS effective_execute_acl,
  has_function_privilege('anon', procedure.oid, 'EXECUTE') AS anon_can_execute,
  has_function_privilege('authenticated', procedure.oid, 'EXECUTE') AS authenticated_can_execute,
  pg_get_functiondef(procedure.oid) AS function_definition
FROM pg_proc AS procedure
JOIN pg_namespace AS namespace
  ON namespace.oid = procedure.pronamespace
WHERE namespace.nspname = 'public'
  AND procedure.proname = 'sawad_is_portfolio_admin'
  AND procedure.prokind = 'f'
  AND procedure.pronargs = 0
ORDER BY procedure.oid;
