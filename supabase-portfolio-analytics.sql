-- SAWĀD privacy-conscious portfolio analytics.
-- Preparation only: this script is not executed against Supabase by the project.
-- Run supabase-portfolio-analytics-diagnostic.sql first and review its results.
-- The script creates only analytics-owned objects, fails closed on name
-- collisions, and does not alter existing projects, messages, policies, or RPCs.

BEGIN;

DO $preflight$
DECLARE
  admin_function oid;
  admin_is_safe boolean;
  message_table oid;
  received_at_exists boolean;
  published_projects_available boolean;
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Run this script as postgres; no objects were changed.';
  END IF;

  IF pg_catalog.to_regclass('public.portfolio_analytics_events') IS NOT NULL THEN
    RAISE EXCEPTION
      'public.portfolio_analytics_events already exists. Review it and its policies before applying a separate update; no objects were changed.';
  END IF;

  IF pg_catalog.to_regprocedure(
       'public.track_sawad_analytics_event(uuid,uuid,text,text,text,text,text,text,text,text)'
     ) IS NOT NULL
     OR pg_catalog.to_regprocedure(
       'public.get_sawad_admin_analytics(text)'
     ) IS NOT NULL THEN
    RAISE EXCEPTION
      'An analytics RPC already exists. Review its definition and permissions before applying; no objects were changed.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies AS policy
    WHERE policy.schemaname = 'public'
      AND policy.policyname = 'sawad_analytics_admin_read'
  ) THEN
    RAISE EXCEPTION
      'Policy sawad_analytics_admin_read already exists. Inspect it before applying; no policy was changed.';
  END IF;

  message_table := pg_catalog.to_regclass('public.portfolio_contact_messages');
  IF message_table IS NULL THEN
    RAISE EXCEPTION
      'Expected existing public.portfolio_contact_messages. Apply and verify its existing setup first; no objects were changed.';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns AS column_record
    WHERE column_record.table_schema = 'public'
      AND column_record.table_name = 'portfolio_contact_messages'
      AND column_record.column_name = 'received_at'
      AND column_record.udt_name = 'timestamptz'
  )
  INTO received_at_exists;

  IF received_at_exists IS DISTINCT FROM true THEN
    RAISE EXCEPTION
      'portfolio_contact_messages.received_at must be timestamptz; no objects were changed.';
  END IF;

  SELECT
    pg_catalog.to_regclass('public.projects') IS NOT NULL
    AND pg_catalog.count(*) FILTER (
      WHERE column_record.column_name = 'slug'
        AND column_record.udt_name IN ('text', 'varchar')
    ) = 1
    AND pg_catalog.count(*) FILTER (
      WHERE column_record.column_name = 'status'
        AND column_record.udt_name IN ('text', 'varchar')
    ) = 1
  INTO published_projects_available
  FROM information_schema.columns AS column_record
  WHERE column_record.table_schema = 'public'
    AND column_record.table_name = 'projects';

  IF published_projects_available IS DISTINCT FROM true THEN
    RAISE EXCEPTION
      'Expected public.projects with text slug and status columns to validate tracked project names; no objects were changed.';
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

CREATE TABLE public.portfolio_analytics_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id uuid NOT NULL UNIQUE,
  visitor_id uuid NOT NULL,
  event_type text NOT NULL
    CHECK (
      event_type IN (
        'page_view',
        'project_view',
        'project_click',
        'contact_click',
        'social_click',
        'cv_view',
        'cv_download',
        'contact_submit'
      )
    ),
  occurred_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  page_path text NOT NULL
    CHECK (
      pg_catalog.length(page_path) BETWEEN 1 AND 200
      AND page_path LIKE '/%'
      AND pg_catalog.strpos(page_path, '?') = 0
      AND pg_catalog.strpos(page_path, '#') = 0
    ),
  project_slug text NOT NULL DEFAULT ''
    CHECK (pg_catalog.length(project_slug) <= 120),
  referrer_host text NOT NULL DEFAULT ''
    CHECK (pg_catalog.length(referrer_host) <= 253),
  traffic_source text NOT NULL
    CHECK (traffic_source IN ('google', 'social', 'direct', 'referral', 'other')),
  device_type text NOT NULL
    CHECK (device_type IN ('mobile', 'tablet', 'desktop', 'other')),
  browser_name text NOT NULL
    CHECK (browser_name IN ('Chrome', 'Safari', 'Firefox', 'Edge', 'Other')),
  country_code text,
  city_name text
    CHECK (city_name IS NULL OR pg_catalog.length(city_name) <= 100),
  dedupe_bucket bigint NOT NULL,
  dedupe_key text NOT NULL UNIQUE,
  CHECK (
    (event_type IN ('project_view', 'project_click') AND project_slug <> '')
    OR event_type NOT IN ('project_view', 'project_click')
  ),
  CHECK (
    country_code IS NULL
    OR country_code ~ '^[A-Z]{2}$'
  )
);

CREATE INDEX portfolio_analytics_events_time_type_idx
  ON public.portfolio_analytics_events (occurred_at DESC, event_type);

CREATE INDEX portfolio_analytics_events_visitor_time_idx
  ON public.portfolio_analytics_events (visitor_id, occurred_at DESC);

CREATE INDEX portfolio_analytics_events_project_time_idx
  ON public.portfolio_analytics_events (project_slug, occurred_at DESC)
  WHERE project_slug <> '';

ALTER TABLE public.portfolio_analytics_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.portfolio_analytics_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.portfolio_analytics_events TO authenticated;

CREATE POLICY sawad_analytics_admin_read
  ON public.portfolio_analytics_events
  FOR SELECT
  TO authenticated
  USING (public.sawad_is_portfolio_admin());

CREATE FUNCTION public.track_sawad_analytics_event(
  p_event_id uuid,
  p_visitor_id uuid,
  p_event_type text,
  p_page_path text,
  p_project_slug text DEFAULT '',
  p_referrer_host text DEFAULT '',
  p_device_type text DEFAULT 'other',
  p_browser_name text DEFAULT 'Other',
  p_country_code text DEFAULT NULL,
  p_city_name text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET timezone = 'UTC'
AS $function$
DECLARE
  normalized_path text;
  normalized_slug text;
  normalized_referrer text;
  normalized_country text;
  normalized_city text;
  normalized_source text;
  dedupe_window bigint;
  recent_event_count integer;
BEGIN
  IF p_event_id IS NULL
     OR p_visitor_id IS NULL
     OR p_event_type IS NULL
     OR p_event_type NOT IN (
       'page_view',
       'project_view',
       'project_click',
       'contact_click',
       'social_click',
       'cv_view',
       'cv_download',
       'contact_submit'
     )
     OR p_page_path IS NULL
     OR pg_catalog.left(p_page_path, 1) <> '/'
     OR pg_catalog.length(p_page_path) > 200
     OR pg_catalog.strpos(p_page_path, '?') > 0
     OR pg_catalog.strpos(p_page_path, '#') > 0
     OR p_page_path !~ '^/[a-zA-Z0-9/_-]{0,199}$'
     OR p_device_type IS NULL
     OR p_device_type NOT IN ('mobile', 'tablet', 'desktop', 'other')
     OR p_browser_name IS NULL
     OR p_browser_name NOT IN ('Chrome', 'Safari', 'Firefox', 'Edge', 'Other') THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'Invalid analytics event.';
  END IF;

  normalized_path := p_page_path;
  normalized_slug := COALESCE(pg_catalog.lower(pg_catalog.btrim(p_project_slug)), '');
  normalized_referrer := COALESCE(pg_catalog.lower(pg_catalog.btrim(p_referrer_host)), '');
  normalized_country := CASE
    WHEN p_country_code ~* '^[a-z]{2}$' THEN pg_catalog.upper(p_country_code)
    ELSE NULL
  END;
  normalized_city := NULLIF(
    pg_catalog.left(
      pg_catalog.regexp_replace(
        COALESCE(p_city_name, ''),
        '[[:cntrl:]]',
        '',
        'g'
      ),
      100
    ),
    ''
  );

  IF normalized_slug <> ''
     AND normalized_slug !~ '^[a-z0-9][a-z0-9-]{0,119}$' THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'Invalid analytics project slug.';
  END IF;

  IF p_event_type IN ('project_view', 'project_click') AND normalized_slug = '' THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'Project events require a project slug.';
  END IF;

  IF p_event_type IN ('project_view', 'project_click')
     AND NOT EXISTS (
       SELECT 1
       FROM public.projects AS project
       WHERE project.slug = normalized_slug
         AND project.status = 'published'
     ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'The analytics project is not published.';
  END IF;

  IF normalized_referrer <> ''
     AND normalized_referrer !~ '^[a-z0-9.-]{1,253}$' THEN
    normalized_referrer := '';
  END IF;

  normalized_source := CASE
    WHEN normalized_referrer = '' THEN 'direct'
    WHEN normalized_referrer ~ '(^|\.)(google|bing|yahoo|duckduckgo)\.' THEN 'google'
    WHEN normalized_referrer ~ '(^|\.)(facebook|instagram|tiktok|linkedin|youtube|x|twitter|pinterest|behance)\.' THEN 'social'
    ELSE 'referral'
  END;

  dedupe_window := pg_catalog.floor(
    pg_catalog.extract(epoch FROM pg_catalog.statement_timestamp()) / 30
  )::bigint;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_visitor_id::text, 0)
  );

  IF EXISTS (
    SELECT 1
    FROM public.portfolio_analytics_events AS event
    WHERE event.event_id = p_event_id
  ) THEN
    RETURN false;
  END IF;

  SELECT pg_catalog.count(*)::integer
    INTO recent_event_count
    FROM public.portfolio_analytics_events AS event
   WHERE event.visitor_id = p_visitor_id
     AND event.occurred_at >= pg_catalog.statement_timestamp() - interval '1 minute';

  IF recent_event_count >= 80 THEN
    RETURN false;
  END IF;

  INSERT INTO public.portfolio_analytics_events (
    event_id,
    visitor_id,
    event_type,
    page_path,
    project_slug,
    referrer_host,
    traffic_source,
    device_type,
    browser_name,
    country_code,
    city_name,
    dedupe_bucket,
    dedupe_key
  )
  VALUES (
    p_event_id,
    p_visitor_id,
    p_event_type,
    normalized_path,
    normalized_slug,
    normalized_referrer,
    normalized_source,
    p_device_type,
    p_browser_name,
    normalized_country,
    normalized_city,
    dedupe_window,
    pg_catalog.md5(
      p_visitor_id::text || '|' ||
      p_event_type || '|' ||
      CASE
        WHEN p_event_type = 'contact_submit' THEN p_event_id::text
        ELSE normalized_path || '|' || normalized_slug || '|' || dedupe_window::text
      END
    )
  )
  ON CONFLICT DO NOTHING;

  RETURN FOUND;
END;
$function$;

ALTER FUNCTION public.track_sawad_analytics_event(
  uuid,
  uuid,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text
) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.track_sawad_analytics_event(
  uuid,
  uuid,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.track_sawad_analytics_event(
  uuid,
  uuid,
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  text
) TO anon, authenticated;

CREATE FUNCTION public.get_sawad_admin_analytics(p_period text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET timezone = 'UTC'
AS $function$
DECLARE
  current_time_utc timestamptz := pg_catalog.statement_timestamp();
  range_start timestamptz;
  bucket_name text;
  bucket_step interval;
  total_visits bigint;
  unique_visitors bigint;
  total_clicks bigint;
  project_clicks bigint;
  contact_clicks bigint;
  social_clicks bigint;
  cv_views bigint;
  cv_downloads bigint;
  contact_submissions bigint;
  range_visits bigint;
  range_unique_visitors bigint;
  range_clicks bigint;
  range_project_clicks bigint;
  range_contact_clicks bigint;
  range_social_clicks bigint;
  range_cv_views bigint;
  range_cv_downloads bigint;
  range_contact_submissions bigint;
  active_visitors bigint;
  visits_today bigint;
  visits_week bigint;
  visits_month bigint;
  visits_year bigint;
  messages_total bigint;
  messages_today bigint;
  messages_week bigint;
  messages_month bigint;
  messages_year bigint;
  messages_range bigint;
  series_data jsonb;
  projects_data jsonb;
  sources_data jsonb;
  devices_data jsonb;
  browsers_data jsonb;
  locations_data jsonb;
BEGIN
  IF NOT public.sawad_is_portfolio_admin() THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'Administrator access is required.';
  END IF;

  IF p_period NOT IN ('today', '7d', '30d', '3m', '12m') THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'Invalid analytics period.';
  END IF;

  CASE p_period
    WHEN 'today' THEN
      range_start := pg_catalog.date_trunc('day', current_time_utc);
      bucket_name := 'hour';
      bucket_step := interval '1 hour';
    WHEN '7d' THEN
      range_start := pg_catalog.date_trunc('day', current_time_utc) - interval '6 days';
      bucket_name := 'day';
      bucket_step := interval '1 day';
    WHEN '30d' THEN
      range_start := pg_catalog.date_trunc('day', current_time_utc) - interval '29 days';
      bucket_name := 'day';
      bucket_step := interval '1 day';
    WHEN '3m' THEN
      range_start := pg_catalog.date_trunc('day', current_time_utc - interval '3 months');
      bucket_name := 'day';
      bucket_step := interval '1 day';
    WHEN '12m' THEN
      range_start := pg_catalog.date_trunc('month', current_time_utc) - interval '11 months';
      bucket_name := 'month';
      bucket_step := interval '1 month';
  END CASE;

  SELECT
    pg_catalog.count(*) FILTER (WHERE event.event_type = 'page_view'),
    pg_catalog.count(DISTINCT event.visitor_id) FILTER (WHERE event.event_type = 'page_view'),
    pg_catalog.count(*) FILTER (
      WHERE event.event_type IN (
        'project_click',
        'contact_click',
        'social_click',
        'cv_view',
        'cv_download'
      )
    ),
    pg_catalog.count(*) FILTER (WHERE event.event_type = 'project_click'),
    pg_catalog.count(*) FILTER (WHERE event.event_type = 'contact_click'),
    pg_catalog.count(*) FILTER (WHERE event.event_type = 'social_click'),
    pg_catalog.count(*) FILTER (WHERE event.event_type = 'cv_view'),
    pg_catalog.count(*) FILTER (WHERE event.event_type = 'cv_download'),
    pg_catalog.count(*) FILTER (WHERE event.event_type = 'contact_submit')
  INTO
    total_visits,
    unique_visitors,
    total_clicks,
    project_clicks,
    contact_clicks,
    social_clicks,
    cv_views,
    cv_downloads,
    contact_submissions
  FROM public.portfolio_analytics_events AS event;

  SELECT
    pg_catalog.count(*) FILTER (
      WHERE event.event_type = 'page_view'
        AND event.occurred_at >= range_start
    ),
    pg_catalog.count(DISTINCT event.visitor_id) FILTER (
      WHERE event.event_type = 'page_view'
        AND event.occurred_at >= range_start
    ),
    pg_catalog.count(*) FILTER (
      WHERE event.event_type IN (
        'project_click',
        'contact_click',
        'social_click',
        'cv_view',
        'cv_download'
      )
        AND event.occurred_at >= range_start
    ),
    pg_catalog.count(*) FILTER (
      WHERE event.event_type = 'page_view'
        AND event.occurred_at >= pg_catalog.date_trunc('day', current_time_utc)
    ),
    pg_catalog.count(*) FILTER (
      WHERE event.event_type = 'page_view'
        AND event.occurred_at >= pg_catalog.date_trunc('week', current_time_utc)
    ),
    pg_catalog.count(*) FILTER (
      WHERE event.event_type = 'page_view'
        AND event.occurred_at >= pg_catalog.date_trunc('month', current_time_utc)
    ),
    pg_catalog.count(*) FILTER (
      WHERE event.event_type = 'page_view'
        AND event.occurred_at >= pg_catalog.date_trunc('year', current_time_utc)
    ),
    pg_catalog.count(DISTINCT event.visitor_id) FILTER (
      WHERE event.occurred_at >= current_time_utc - interval '5 minutes'
    ),
    pg_catalog.count(*) FILTER (
      WHERE event.event_type = 'project_click'
        AND event.occurred_at >= range_start
    ),
    pg_catalog.count(*) FILTER (
      WHERE event.event_type = 'contact_click'
        AND event.occurred_at >= range_start
    ),
    pg_catalog.count(*) FILTER (
      WHERE event.event_type = 'social_click'
        AND event.occurred_at >= range_start
    ),
    pg_catalog.count(*) FILTER (
      WHERE event.event_type = 'cv_view'
        AND event.occurred_at >= range_start
    ),
    pg_catalog.count(*) FILTER (
      WHERE event.event_type = 'cv_download'
        AND event.occurred_at >= range_start
    ),
    pg_catalog.count(*) FILTER (
      WHERE event.event_type = 'contact_submit'
        AND event.occurred_at >= range_start
    )
  INTO
    range_visits,
    range_unique_visitors,
    range_clicks,
    visits_today,
    visits_week,
    visits_month,
    visits_year,
    active_visitors,
    range_project_clicks,
    range_contact_clicks,
    range_social_clicks,
    range_cv_views,
    range_cv_downloads,
    range_contact_submissions
  FROM public.portfolio_analytics_events AS event;

  SELECT
    pg_catalog.count(*),
    pg_catalog.count(*) FILTER (
      WHERE message.received_at >= pg_catalog.date_trunc('day', current_time_utc)
    ),
    pg_catalog.count(*) FILTER (
      WHERE message.received_at >= pg_catalog.date_trunc('week', current_time_utc)
    ),
    pg_catalog.count(*) FILTER (
      WHERE message.received_at >= pg_catalog.date_trunc('month', current_time_utc)
    ),
    pg_catalog.count(*) FILTER (
      WHERE message.received_at >= pg_catalog.date_trunc('year', current_time_utc)
    ),
    pg_catalog.count(*) FILTER (WHERE message.received_at >= range_start)
  INTO
    messages_total,
    messages_today,
    messages_week,
    messages_month,
    messages_year,
    messages_range
  FROM public.portfolio_contact_messages AS message;

  WITH buckets AS (
    SELECT generated.bucket
    FROM pg_catalog.generate_series(
      pg_catalog.date_trunc(bucket_name, range_start),
      pg_catalog.date_trunc(bucket_name, current_time_utc),
      bucket_step
    ) AS generated(bucket)
  ),
  grouped_events AS (
    SELECT
      pg_catalog.date_trunc(bucket_name, event.occurred_at) AS bucket,
      pg_catalog.count(*) FILTER (WHERE event.event_type = 'page_view') AS visits,
      pg_catalog.count(DISTINCT event.visitor_id) FILTER (
        WHERE event.event_type = 'page_view'
      ) AS visitors,
      pg_catalog.count(*) FILTER (
        WHERE event.event_type IN (
          'project_click',
          'contact_click',
          'social_click',
          'cv_view',
          'cv_download'
        )
      ) AS clicks
    FROM public.portfolio_analytics_events AS event
    WHERE event.occurred_at >= range_start
    GROUP BY pg_catalog.date_trunc(bucket_name, event.occurred_at)
  )
  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'bucket', buckets.bucket,
        'visits', COALESCE(grouped_events.visits, 0),
        'uniqueVisitors', COALESCE(grouped_events.visitors, 0),
        'clicks', COALESCE(grouped_events.clicks, 0)
      )
      ORDER BY buckets.bucket
    ),
    '[]'::jsonb
  )
  INTO series_data
  FROM buckets
  LEFT JOIN grouped_events USING (bucket);

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'slug', project_events.project_slug,
        'views', project_events.views,
        'clicks', project_events.clicks
      )
      ORDER BY project_events.views DESC, project_events.project_slug
    ),
    '[]'::jsonb
  )
  INTO projects_data
  FROM (
    SELECT
      event.project_slug,
      pg_catalog.count(*) FILTER (WHERE event.event_type = 'project_view') AS views,
      pg_catalog.count(*) FILTER (WHERE event.event_type = 'project_click') AS clicks
    FROM public.portfolio_analytics_events AS event
    WHERE event.occurred_at >= range_start
      AND event.project_slug <> ''
      AND event.event_type IN ('project_view', 'project_click')
    GROUP BY event.project_slug
    ORDER BY views DESC, event.project_slug
  ) AS project_events;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object('source', source_events.traffic_source, 'visits', source_events.visits)
      ORDER BY source_events.visits DESC, source_events.traffic_source
    ),
    '[]'::jsonb
  )
  INTO sources_data
  FROM (
    SELECT event.traffic_source, pg_catalog.count(*) AS visits
    FROM public.portfolio_analytics_events AS event
    WHERE event.event_type = 'page_view'
      AND event.occurred_at >= range_start
    GROUP BY event.traffic_source
  ) AS source_events;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object('device', device_events.device_type, 'visits', device_events.visits)
      ORDER BY device_events.visits DESC, device_events.device_type
    ),
    '[]'::jsonb
  )
  INTO devices_data
  FROM (
    SELECT event.device_type, pg_catalog.count(*) AS visits
    FROM public.portfolio_analytics_events AS event
    WHERE event.event_type = 'page_view'
      AND event.occurred_at >= range_start
    GROUP BY event.device_type
  ) AS device_events;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object('browser', browser_events.browser_name, 'visits', browser_events.visits)
      ORDER BY browser_events.visits DESC, browser_events.browser_name
    ),
    '[]'::jsonb
  )
  INTO browsers_data
  FROM (
    SELECT event.browser_name, pg_catalog.count(*) AS visits
    FROM public.portfolio_analytics_events AS event
    WHERE event.event_type = 'page_view'
      AND event.occurred_at >= range_start
    GROUP BY event.browser_name
  ) AS browser_events;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'countryCode', location_events.country_code,
        'cityName', location_events.city_name,
        'visits', location_events.visits
      )
      ORDER BY location_events.visits DESC, location_events.country_code, location_events.city_name
    ),
    '[]'::jsonb
  )
  INTO locations_data
  FROM (
    SELECT
      event.country_code,
      event.city_name,
      pg_catalog.count(*) AS visits
    FROM public.portfolio_analytics_events AS event
    WHERE event.event_type = 'page_view'
      AND event.occurred_at >= range_start
      AND event.country_code IS NOT NULL
    GROUP BY event.country_code, event.city_name
    ORDER BY visits DESC, event.country_code, event.city_name
    LIMIT 20
  ) AS location_events;

  RETURN pg_catalog.jsonb_build_object(
    'period', p_period,
    'summary', pg_catalog.jsonb_build_object(
      'totalVisits', COALESCE(total_visits, 0),
      'uniqueVisitors', COALESCE(unique_visitors, 0),
      'totalClicks', COALESCE(total_clicks, 0),
      'projectClicks', COALESCE(project_clicks, 0),
      'contactClicks', COALESCE(contact_clicks, 0),
      'socialClicks', COALESCE(social_clicks, 0),
      'cvViews', COALESCE(cv_views, 0),
      'cvDownloads', COALESCE(cv_downloads, 0),
      'contactSubmissions', COALESCE(contact_submissions, 0),
      'messagesTotal', COALESCE(messages_total, 0),
      'messagesToday', COALESCE(messages_today, 0),
      'messagesWeek', COALESCE(messages_week, 0),
      'messagesMonth', COALESCE(messages_month, 0),
      'messagesYear', COALESCE(messages_year, 0),
      'messagesRange', COALESCE(messages_range, 0),
      'visitsToday', COALESCE(visits_today, 0),
      'visitsWeek', COALESCE(visits_week, 0),
      'visitsMonth', COALESCE(visits_month, 0),
      'visitsYear', COALESCE(visits_year, 0),
      'rangeVisits', COALESCE(range_visits, 0),
      'rangeUniqueVisitors', COALESCE(range_unique_visitors, 0),
      'rangeClicks', COALESCE(range_clicks, 0),
      'rangeProjectClicks', COALESCE(range_project_clicks, 0),
      'rangeContactClicks', COALESCE(range_contact_clicks, 0),
      'rangeSocialClicks', COALESCE(range_social_clicks, 0),
      'rangeCvViews', COALESCE(range_cv_views, 0),
      'rangeCvDownloads', COALESCE(range_cv_downloads, 0),
      'rangeContactSubmissions', COALESCE(range_contact_submissions, 0),
      'activeVisitors', COALESCE(active_visitors, 0)
    ),
    'series', COALESCE(series_data, '[]'::jsonb),
    'topProjects', COALESCE(projects_data, '[]'::jsonb),
    'sources', COALESCE(sources_data, '[]'::jsonb),
    'devices', COALESCE(devices_data, '[]'::jsonb),
    'browsers', COALESCE(browsers_data, '[]'::jsonb),
    'locations', COALESCE(locations_data, '[]'::jsonb)
  );
END;
$function$;

ALTER FUNCTION public.get_sawad_admin_analytics(text) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.get_sawad_admin_analytics(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_sawad_admin_analytics(text) TO authenticated;

COMMENT ON TABLE public.portfolio_analytics_events IS
  'Pseudonymous portfolio events only; no IP address, raw user-agent, contact details, full referrer URL, or query string is stored.';

COMMIT;
