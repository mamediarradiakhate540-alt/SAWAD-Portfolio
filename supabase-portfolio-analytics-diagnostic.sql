-- Read-only inspection queries for SAWĀD portfolio analytics.
-- Every statement below is a SELECT query; this file changes no data or schema.

-- Existing relations used by the Admin and the proposed analytics backend.
SELECT
  expected.relation_name,
  pg_catalog.to_regclass(expected.relation_name) IS NOT NULL AS relation_exists
FROM (
  VALUES
    ('public.projects'),
    ('public.media_assets'),
    ('public.portfolio_admin_resources'),
    ('public.portfolio_contact_messages'),
    ('public.portfolio_site_content'),
    ('public.portfolio_analytics_events')
) AS expected(relation_name)
ORDER BY expected.relation_name;

-- Existing analytics table columns, RLS state, owner, and policies, if present.
SELECT
  columns.table_schema,
  columns.table_name,
  columns.ordinal_position,
  columns.column_name,
  columns.data_type,
  columns.udt_name,
  columns.is_nullable,
  relation.relrowsecurity AS row_level_security_enabled,
  pg_catalog.pg_get_userbyid(relation.relowner) AS table_owner
FROM information_schema.columns AS columns
JOIN pg_catalog.pg_class AS relation
  ON relation.oid = pg_catalog.to_regclass(
    pg_catalog.format('%I.%I', columns.table_schema, columns.table_name)
  )
WHERE columns.table_schema = 'public'
  AND columns.table_name = 'portfolio_analytics_events'
ORDER BY columns.ordinal_position;

SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
  AND tablename = 'portfolio_analytics_events'
ORDER BY policyname;

-- Reserved analytics function names and security settings.
SELECT
  namespace.nspname AS schema_name,
  procedure.proname AS function_name,
  pg_catalog.pg_get_function_identity_arguments(procedure.oid) AS arguments,
  pg_catalog.pg_get_function_result(procedure.oid) AS return_type,
  pg_catalog.pg_get_userbyid(procedure.proowner) AS function_owner,
  procedure.prosecdef AS security_definer,
  procedure.proconfig AS function_settings,
  procedure.proacl AS stored_execute_acl,
  pg_catalog.pg_get_functiondef(procedure.oid) AS function_definition
FROM pg_catalog.pg_proc AS procedure
JOIN pg_catalog.pg_namespace AS namespace
  ON namespace.oid = procedure.pronamespace
WHERE namespace.nspname = 'public'
  AND procedure.proname IN (
    'track_sawad_analytics_event',
    'get_sawad_admin_analytics',
    'sawad_is_portfolio_admin'
  )
ORDER BY procedure.proname, procedure.oid;

-- Existing messaging timestamp column used only for aggregate message counts.
SELECT
  columns.table_name,
  columns.column_name,
  columns.data_type,
  columns.udt_name,
  columns.is_nullable
FROM information_schema.columns AS columns
WHERE columns.table_schema = 'public'
  AND columns.table_name = 'portfolio_contact_messages'
  AND columns.column_name = 'received_at';

-- Existing project columns used by the Admin project list; no project data is read.
SELECT
  columns.table_name,
  columns.column_name,
  columns.data_type,
  columns.udt_name
FROM information_schema.columns AS columns
WHERE columns.table_schema = 'public'
  AND columns.table_name = 'projects'
  AND columns.column_name IN ('id', 'slug', 'name', 'status');
