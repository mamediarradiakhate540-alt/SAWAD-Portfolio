-- Additive, server-only lockout storage for SAWAD Admin authentication.
-- Apply through the Lovable/Supabase SQL editor after reviewing the preflight.
-- This does not alter existing tables, policies, or RPCs.

BEGIN;

DO $preflight$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION
      'Run this script as postgres; no objects were changed.';
  END IF;

  IF pg_catalog.to_regclass('public.sawad_admin_login_rate_limits') IS NOT NULL THEN
    RAISE EXCEPTION
      'public.sawad_admin_login_rate_limits already exists. Inspect it before applying; no objects were changed.';
  END IF;

  IF pg_catalog.to_regprocedure(
       'public.sawad_admin_login_rate_limit_v1(text,text,text)'
     ) IS NOT NULL THEN
    RAISE EXCEPTION
      'The login rate-limit RPC already exists. Inspect it before applying; no objects were changed.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_roles
    WHERE rolname = 'service_role'
  ) THEN
    RAISE EXCEPTION
      'The Supabase service_role does not exist; no objects were changed.';
  END IF;
END
$preflight$;

CREATE TABLE public.sawad_admin_login_rate_limits (
  fingerprint text PRIMARY KEY
    CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  failed_attempts smallint NOT NULL DEFAULT 0
    CHECK (failed_attempts BETWEEN 0 AND 4),
  blocked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX sawad_admin_login_rate_limits_updated_at
  ON public.sawad_admin_login_rate_limits (updated_at);

ALTER TABLE public.sawad_admin_login_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sawad_admin_login_rate_limits
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.sawad_admin_login_rate_limit_v1(
  p_operation text,
  p_account_fingerprint text,
  p_client_fingerprint text
)
RETURNS TABLE (allowed boolean, blocked_until timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_fingerprints text[];
  v_blocked_until timestamptz;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Server-only execution is required.'
      USING ERRCODE = '42501';
  END IF;

  IF p_operation NOT IN ('begin', 'success')
     OR p_account_fingerprint !~ '^[0-9a-f]{64}$'
     OR p_client_fingerprint !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid login rate-limit input.'
      USING ERRCODE = '22023';
  END IF;

  v_fingerprints := ARRAY[p_account_fingerprint, p_client_fingerprint];

  DELETE FROM public.sawad_admin_login_rate_limits AS rate_limit
  WHERE rate_limit.updated_at < v_now - INTERVAL '10 minutes'
    AND (
      rate_limit.blocked_until IS NULL
      OR rate_limit.blocked_until <= v_now
    );

  IF p_operation = 'success' THEN
    DELETE FROM public.sawad_admin_login_rate_limits AS rate_limit
    WHERE rate_limit.fingerprint = ANY (v_fingerprints);

    RETURN QUERY SELECT true, NULL::timestamptz;
    RETURN;
  END IF;

  INSERT INTO public.sawad_admin_login_rate_limits (fingerprint)
  SELECT fingerprint
  FROM pg_catalog.unnest(v_fingerprints) AS fingerprints(fingerprint)
  ORDER BY fingerprint
  ON CONFLICT (fingerprint) DO NOTHING;

  PERFORM 1
  FROM public.sawad_admin_login_rate_limits AS rate_limit
  WHERE rate_limit.fingerprint = ANY (v_fingerprints)
  ORDER BY rate_limit.fingerprint
  FOR UPDATE;

  SELECT pg_catalog.max(rate_limit.blocked_until)
  INTO v_blocked_until
  FROM public.sawad_admin_login_rate_limits AS rate_limit
  WHERE rate_limit.fingerprint = ANY (v_fingerprints)
    AND rate_limit.blocked_until > v_now;

  IF v_blocked_until IS NOT NULL THEN
    RETURN QUERY SELECT false, v_blocked_until;
    RETURN;
  END IF;

  UPDATE public.sawad_admin_login_rate_limits AS rate_limit
  SET failed_attempts = CASE
        WHEN rate_limit.blocked_until IS NOT NULL
          AND rate_limit.blocked_until <= v_now
          THEN 1
        ELSE rate_limit.failed_attempts + 1
      END,
      blocked_until = CASE
        WHEN CASE
          WHEN rate_limit.blocked_until IS NOT NULL
            AND rate_limit.blocked_until <= v_now
            THEN 1
          ELSE rate_limit.failed_attempts + 1
        END >= 4
          THEN v_now + INTERVAL '5 minutes'
        ELSE NULL
      END,
      updated_at = v_now
  WHERE rate_limit.fingerprint = ANY (v_fingerprints);

  SELECT pg_catalog.max(rate_limit.blocked_until)
  INTO v_blocked_until
  FROM public.sawad_admin_login_rate_limits AS rate_limit
  WHERE rate_limit.fingerprint = ANY (v_fingerprints);

  RETURN QUERY SELECT true, v_blocked_until;
END
$function$;

REVOKE ALL ON FUNCTION public.sawad_admin_login_rate_limit_v1(text, text, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sawad_admin_login_rate_limit_v1(text, text, text)
  TO service_role;

COMMIT;

-- Read-only verification queries; run after applying through Lovable.
SELECT fingerprint, failed_attempts, blocked_until, updated_at
FROM public.sawad_admin_login_rate_limits
ORDER BY updated_at DESC
LIMIT 20;

SELECT
  pg_catalog.has_function_privilege(
    'service_role',
    'public.sawad_admin_login_rate_limit_v1(text,text,text)',
    'EXECUTE'
  ) AS service_role_can_execute,
  pg_catalog.has_function_privilege(
    'authenticated',
    'public.sawad_admin_login_rate_limit_v1(text,text,text)',
    'EXECUTE'
  ) AS authenticated_can_execute;
