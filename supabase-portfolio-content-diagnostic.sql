-- Read-only diagnostics for the SAWĀD editorial CMS migration.
-- Every statement below is a SELECT query; this file changes no data or schema.

-- 1. Confirm whether the CMS table exists.
SELECT
  'public.portfolio_site_content' AS table_name,
  pg_catalog.to_regclass('public.portfolio_site_content') IS NOT NULL AS table_exists;

-- 2a. Columns, types, nullability, defaults, and table owner.
SELECT
  columns.table_schema,
  columns.table_name,
  columns.ordinal_position,
  columns.column_name,
  columns.data_type,
  columns.udt_name,
  columns.is_nullable,
  columns.column_default,
  pg_catalog.pg_get_userbyid(relation.relowner) AS table_owner
FROM information_schema.columns AS columns
JOIN pg_catalog.pg_class AS relation
  ON relation.oid = pg_catalog.to_regclass(
    pg_catalog.format('%I.%I', columns.table_schema, columns.table_name)
  )
WHERE columns.table_schema = 'public'
  AND columns.table_name = 'portfolio_site_content'
ORDER BY columns.ordinal_position;

-- 2b. All constraints and their definitions, with the table owner.
SELECT
  constraint_record.conname AS constraint_name,
  constraint_record.contype AS constraint_type,
  pg_catalog.pg_get_constraintdef(constraint_record.oid, true) AS definition,
  pg_catalog.pg_get_userbyid(relation.relowner) AS table_owner
FROM pg_catalog.pg_constraint AS constraint_record
JOIN pg_catalog.pg_class AS relation
  ON relation.oid = constraint_record.conrelid
JOIN pg_catalog.pg_namespace AS namespace
  ON namespace.oid = relation.relnamespace
WHERE namespace.nspname = 'public'
  AND relation.relname = 'portfolio_site_content'
ORDER BY constraint_record.conname;

-- 3. Row-level security and FORCE ROW LEVEL SECURITY state.
SELECT
  namespace.nspname AS schema_name,
  relation.relname AS table_name,
  relation.relrowsecurity AS row_level_security_enabled,
  relation.relforcerowsecurity AS row_level_security_forced,
  pg_catalog.pg_get_userbyid(relation.relowner) AS table_owner
FROM pg_catalog.pg_class AS relation
JOIN pg_catalog.pg_namespace AS namespace
  ON namespace.oid = relation.relnamespace
WHERE namespace.nspname = 'public'
  AND relation.relname = 'portfolio_site_content';

-- 4. Every policy currently defined on portfolio_site_content, regardless of name.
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
  AND tablename = 'portfolio_site_content'
ORDER BY policyname;

-- 5. Direct table ACL grants and effective privileges for the requested roles.
SELECT
  'public' AS schema_name,
  relation.relname AS table_name,
  expected_roles.role_name,
  expected_roles.role_name = 'PUBLIC' OR database_role.oid IS NOT NULL AS role_exists,
  requested_privileges.privilege_type,
  COALESCE(
    pg_catalog.bool_or(table_acl.privilege_type = requested_privileges.privilege_type),
    false
  )
    AS granted_directly,
  COALESCE(
    pg_catalog.bool_or(
      table_acl.privilege_type = requested_privileges.privilege_type
      AND table_acl.is_grantable
    ),
    false
  ) AS grantable,
  CASE
    WHEN expected_roles.role_name = 'PUBLIC' OR database_role.oid IS NULL THEN NULL
    ELSE pg_catalog.has_table_privilege(
      database_role.oid,
      relation.oid,
      requested_privileges.privilege_type
    )
  END AS effective_for_role
FROM pg_catalog.pg_class AS relation
JOIN pg_catalog.pg_namespace AS namespace
  ON namespace.oid = relation.relnamespace
CROSS JOIN (VALUES ('PUBLIC'), ('anon'), ('authenticated'), ('service_role'))
  AS expected_roles(role_name)
LEFT JOIN pg_catalog.pg_roles AS database_role
  ON database_role.rolname = expected_roles.role_name
CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'))
  AS requested_privileges(privilege_type)
LEFT JOIN LATERAL pg_catalog.aclexplode(
  COALESCE(relation.relacl, pg_catalog.acldefault('r', relation.relowner))
) AS table_acl
  ON table_acl.grantee = CASE
    WHEN expected_roles.role_name = 'PUBLIC' THEN 0::oid
    ELSE database_role.oid
  END
 AND table_acl.privilege_type = requested_privileges.privilege_type
WHERE namespace.nspname = 'public'
  AND relation.relname = 'portfolio_site_content'
GROUP BY
  relation.oid,
  relation.relname,
  expected_roles.role_name,
  database_role.oid,
  requested_privileges.privilege_type
ORDER BY expected_roles.role_name, requested_privileges.privilege_type;

-- 6-8. Definitions, owners, SECURITY DEFINER state, configured search_path,
-- ACLs, and effective EXECUTE access for the CMS functions.
SELECT
  requested_functions.function_name,
  procedure.oid IS NOT NULL AS function_exists,
  CASE
    WHEN procedure.oid IS NOT NULL
    THEN pg_catalog.pg_get_userbyid(procedure.proowner)
  END AS function_owner,
  procedure.prosecdef AS security_definer,
  COALESCE(
    (
      SELECT configured_setting
      FROM pg_catalog.unnest(COALESCE(procedure.proconfig, ARRAY[]::text[]))
        AS settings(configured_setting)
      WHERE configured_setting LIKE 'search_path=%'
      LIMIT 1
    ),
    '(not explicitly set)'
  ) AS configured_search_path,
  procedure.proconfig AS function_settings,
  procedure.proacl AS stored_execute_acl,
  COALESCE(
    (
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'grantee',
          CASE
            WHEN function_acl.grantee = 0 THEN 'PUBLIC'
            ELSE pg_catalog.pg_get_userbyid(function_acl.grantee)
          END,
          'privilege',
          function_acl.privilege_type,
          'grantable',
          function_acl.is_grantable
        )
        ORDER BY function_acl.grantee, function_acl.privilege_type
      )
      FROM pg_catalog.aclexplode(
        COALESCE(
          procedure.proacl,
          pg_catalog.acldefault('f', procedure.proowner)
        )
      ) AS function_acl
    ),
    '[]'::jsonb
  ) AS effective_execute_acl,
  CASE
    WHEN procedure.oid IS NULL OR anon_role.oid IS NULL THEN NULL
    ELSE pg_catalog.has_function_privilege(anon_role.oid, procedure.oid, 'EXECUTE')
  END AS anon_can_execute,
  CASE
    WHEN procedure.oid IS NULL OR authenticated_role.oid IS NULL THEN NULL
    ELSE pg_catalog.has_function_privilege(
      authenticated_role.oid,
      procedure.oid,
      'EXECUTE'
    )
  END AS authenticated_can_execute,
  CASE
    WHEN procedure.oid IS NOT NULL
    THEN pg_catalog.pg_get_functiondef(procedure.oid)
  END AS function_definition
FROM (
  VALUES
    ('sawad_is_portfolio_admin'),
    ('get_sawad_published_portfolio_content'),
    ('publish_sawad_portfolio_content')
) AS requested_functions(function_name)
LEFT JOIN pg_catalog.pg_proc AS procedure
  ON procedure.proname = requested_functions.function_name
 AND procedure.pronamespace = pg_catalog.to_regnamespace('public')
 AND procedure.prokind = 'f'
 AND procedure.pronargs = 0
LEFT JOIN pg_catalog.pg_roles AS anon_role
  ON anon_role.rolname = 'anon'
LEFT JOIN pg_catalog.pg_roles AS authenticated_role
  ON authenticated_role.rolname = 'authenticated'
ORDER BY requested_functions.function_name;
