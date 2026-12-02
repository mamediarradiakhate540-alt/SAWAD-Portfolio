-- SAWĀD contact-message inbox.
-- Preparation only: this script is not executed against Supabase by the project.
-- It fails closed unless the existing Admin authorization helper is safe and
-- no messaging objects with these names already exist.

BEGIN;

DO $preflight$
DECLARE
  admin_function oid;
  admin_is_safe boolean;
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Run this script as postgres; no objects were changed.';
  END IF;

  IF pg_catalog.to_regclass('public.portfolio_contact_messages') IS NOT NULL THEN
    RAISE EXCEPTION
      'public.portfolio_contact_messages already exists. Inspect its columns and RLS policies before applying; no objects were changed.';
  END IF;

  IF pg_catalog.to_regprocedure(
       'public.submit_sawad_contact_message(uuid,text,text,text,text,text)'
     ) IS NOT NULL
     OR pg_catalog.to_regprocedure(
       'public.list_sawad_admin_contact_messages(boolean,text,integer,integer)'
     ) IS NOT NULL THEN
    RAISE EXCEPTION
      'A contact-message RPC already exists. Inspect its definition and permissions before applying; no objects were changed.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies AS policy
    WHERE policy.schemaname = 'public'
      AND policy.policyname IN (
        'portfolio_contact_messages_admin_select',
        'portfolio_contact_messages_admin_update'
      )
  ) THEN
    RAISE EXCEPTION
      'A policy name reserved by this script already exists. Inspect it before applying; no objects were changed.';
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
END;
$preflight$;

CREATE TABLE public.portfolio_contact_messages (
  id uuid PRIMARY KEY,
  sender_name text NOT NULL
    CHECK (pg_catalog.length(pg_catalog.btrim(sender_name)) BETWEEN 1 AND 120),
  sender_email text NOT NULL
    CHECK (
      pg_catalog.length(sender_email) <= 254
      AND sender_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    ),
  subject text NOT NULL
    CHECK (pg_catalog.length(pg_catalog.btrim(subject)) BETWEEN 1 AND 160),
  message_body text NOT NULL
    CHECK (pg_catalog.length(pg_catalog.btrim(message_body)) BETWEEN 1 AND 10000),
  received_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  is_read boolean NOT NULL DEFAULT false,
  is_archived boolean NOT NULL DEFAULT false
);

CREATE INDEX portfolio_contact_messages_inbox_order_idx
  ON public.portfolio_contact_messages (is_archived, received_at DESC, id);

CREATE INDEX portfolio_contact_messages_sender_email_recent_idx
  ON public.portfolio_contact_messages (sender_email, received_at DESC);

ALTER TABLE public.portfolio_contact_messages ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.portfolio_contact_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.portfolio_contact_messages TO authenticated;
GRANT UPDATE (is_read, is_archived)
  ON TABLE public.portfolio_contact_messages TO authenticated;

CREATE POLICY portfolio_contact_messages_admin_select
  ON public.portfolio_contact_messages
  FOR SELECT
  TO authenticated
  USING (public.sawad_is_portfolio_admin());

CREATE POLICY portfolio_contact_messages_admin_update
  ON public.portfolio_contact_messages
  FOR UPDATE
  TO authenticated
  USING (public.sawad_is_portfolio_admin())
  WITH CHECK (public.sawad_is_portfolio_admin());

CREATE FUNCTION public.submit_sawad_contact_message(
  p_message_id uuid,
  p_sender_name text,
  p_sender_email text,
  p_subject text,
  p_message_body text,
  p_honeypot text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  normalized_name text;
  normalized_email text;
  normalized_subject text;
  normalized_body text;
  stored_name text;
  stored_email text;
  stored_subject text;
  stored_body text;
  recent_message_count integer;
BEGIN
  IF p_honeypot IS NOT NULL AND pg_catalog.btrim(p_honeypot) <> '' THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'Contact form rejected.';
  END IF;

  IF p_message_id IS NULL
     OR p_sender_name IS NULL
     OR p_sender_email IS NULL
     OR p_subject IS NULL
     OR p_message_body IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'Contact form fields are required.';
  END IF;

  normalized_name := pg_catalog.regexp_replace(
    pg_catalog.btrim(p_sender_name),
    '[[:space:]]+',
    ' ',
    'g'
  );
  normalized_email := pg_catalog.lower(pg_catalog.btrim(p_sender_email));
  normalized_subject := pg_catalog.regexp_replace(
    pg_catalog.btrim(p_subject),
    '[[:space:]]+',
    ' ',
    'g'
  );
  normalized_body := pg_catalog.btrim(p_message_body);

  IF pg_catalog.length(normalized_name) NOT BETWEEN 1 AND 120
     OR pg_catalog.length(normalized_email) NOT BETWEEN 3 AND 254
     OR normalized_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     OR pg_catalog.length(normalized_subject) NOT BETWEEN 1 AND 160
     OR pg_catalog.length(normalized_body) NOT BETWEEN 1 AND 10000 THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'Contact form fields are invalid.';
  END IF;

  SELECT message.sender_name, message.sender_email, message.subject, message.message_body
    INTO stored_name, stored_email, stored_subject, stored_body
    FROM public.portfolio_contact_messages AS message
   WHERE message.id = p_message_id;

  IF FOUND THEN
    IF stored_name IS DISTINCT FROM normalized_name
       OR stored_email IS DISTINCT FROM normalized_email
       OR stored_subject IS DISTINCT FROM normalized_subject
       OR stored_body IS DISTINCT FROM normalized_body THEN
      RAISE EXCEPTION USING
        ERRCODE = '22023',
        MESSAGE = 'Idempotency key was reused with different content.';
    END IF;
    RETURN p_message_id;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(normalized_email, 0)
  );

  SELECT message.sender_name, message.sender_email, message.subject, message.message_body
    INTO stored_name, stored_email, stored_subject, stored_body
    FROM public.portfolio_contact_messages AS message
   WHERE message.id = p_message_id;

  IF FOUND THEN
    IF stored_name IS DISTINCT FROM normalized_name
       OR stored_email IS DISTINCT FROM normalized_email
       OR stored_subject IS DISTINCT FROM normalized_subject
       OR stored_body IS DISTINCT FROM normalized_body THEN
      RAISE EXCEPTION USING
        ERRCODE = '22023',
        MESSAGE = 'Idempotency key was reused with different content.';
    END IF;
    RETURN p_message_id;
  END IF;

  SELECT pg_catalog.count(*)::integer
    INTO recent_message_count
    FROM public.portfolio_contact_messages AS message
   WHERE message.sender_email = normalized_email
     AND message.received_at > pg_catalog.now() - INTERVAL '15 minutes';

  IF recent_message_count >= 3 THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'Contact message rate limit exceeded.';
  END IF;

  INSERT INTO public.portfolio_contact_messages (
    id,
    sender_name,
    sender_email,
    subject,
    message_body
  )
  VALUES (
    p_message_id,
    normalized_name,
    normalized_email,
    normalized_subject,
    normalized_body
  )
  ON CONFLICT (id) DO NOTHING;

  SELECT message.sender_name, message.sender_email, message.subject, message.message_body
    INTO stored_name, stored_email, stored_subject, stored_body
    FROM public.portfolio_contact_messages AS message
   WHERE message.id = p_message_id;

  IF NOT FOUND
     OR stored_name IS DISTINCT FROM normalized_name
     OR stored_email IS DISTINCT FROM normalized_email
     OR stored_subject IS DISTINCT FROM normalized_subject
     OR stored_body IS DISTINCT FROM normalized_body THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'Idempotency key was reused with different content.';
  END IF;

  RETURN p_message_id;
END;
$function$;

ALTER FUNCTION public.submit_sawad_contact_message(
  uuid, text, text, text, text, text
) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.submit_sawad_contact_message(
  uuid, text, text, text, text, text
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_sawad_contact_message(
  uuid, text, text, text, text, text
) TO anon, authenticated;

CREATE FUNCTION public.list_sawad_admin_contact_messages(
  p_is_archived boolean,
  p_search text,
  p_limit integer,
  p_offset integer
)
RETURNS TABLE (
  id uuid,
  sender_name text,
  sender_email text,
  subject text,
  message_body text,
  received_at timestamptz,
  is_read boolean,
  is_archived boolean,
  total_count bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT
    message.id,
    message.sender_name,
    message.sender_email,
    message.subject,
    message.message_body,
    message.received_at,
    message.is_read,
    message.is_archived,
    pg_catalog.count(*) OVER () AS total_count
  FROM public.portfolio_contact_messages AS message
  WHERE message.is_archived = p_is_archived
    AND (
      p_search IS NULL
      OR pg_catalog.btrim(p_search) = ''
      OR message.sender_name ILIKE '%' || pg_catalog.btrim(p_search) || '%'
      OR message.sender_email ILIKE '%' || pg_catalog.btrim(p_search) || '%'
      OR message.subject ILIKE '%' || pg_catalog.btrim(p_search) || '%'
    )
  ORDER BY message.received_at DESC, message.id
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
$function$;

ALTER FUNCTION public.list_sawad_admin_contact_messages(
  boolean, text, integer, integer
) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.list_sawad_admin_contact_messages(
  boolean, text, integer, integer
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_sawad_admin_contact_messages(
  boolean, text, integer, integer
) TO authenticated;

COMMENT ON TABLE public.portfolio_contact_messages IS
  'Private SAWĀD portfolio contact submissions; only the portfolio Admin may read or update statuses.';
COMMENT ON FUNCTION public.submit_sawad_contact_message(
  uuid, text, text, text, text, text
) IS
  'Validated, idempotent public insert for SAWĀD contact submissions. It does not grant public read access.';

COMMIT;

NOTIFY pgrst, 'reload schema';
