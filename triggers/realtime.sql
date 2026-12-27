-- Realtime setup. Safe to run again at any time.
--
-- The `anon` key is shipped to every browser, so whatever `anon` can SELECT is public.
-- Realtime events are only a "something changed" signal here: screens refetch through
-- our own APIs, which check the session. So `anon` may read a row's `id` and nothing
-- else, except the few columns listed below that client code reads from the event.
--
-- If a client starts reading another field from a realtime payload, add it to
-- `extra_columns`. Never add personal data, credentials, tokens or payment details.
DO $$
DECLARE
  t RECORD;
  extra_columns CONSTANT jsonb := '{
    "campaigns": ["code", "status"],
    "users": ["is_active", "session_version"]
  }';
  columns text;
BEGIN
  -- New tables start closed, until this script is run for them.
  ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;

  FOR t IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
  LOOP
    -- Takes away table and column privileges alike
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated;', t.tablename);

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t.tablename);

    EXECUTE format(
      'DROP POLICY IF EXISTS "realtime_select_%s" ON public.%I;',
      t.tablename,
      t.tablename
    );

    -- Tables without an `id` column are not used by the app's realtime: keep them private.
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = t.tablename AND column_name = 'id'
    ) THEN
      IF EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t.tablename
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I;', t.tablename);
      END IF;
      CONTINUE;
    END IF;

    SELECT string_agg(quote_ident(column_name), ', ')
    INTO columns
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = t.tablename
      AND (column_name = 'id' OR coalesce(extra_columns -> t.tablename, '[]') ? column_name);

    EXECUTE format('GRANT SELECT (%s) ON public.%I TO anon;', columns, t.tablename);

    -- Replica identity
    EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL;', t.tablename);

    -- Add to publication (safe)
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', t.tablename);
    EXCEPTION
      WHEN duplicate_object THEN
        NULL;
    END;

    -- Rows are visible so events are delivered; the grant above limits the columns.
    EXECUTE format(
      'CREATE POLICY "realtime_select_%s"
       ON public.%I
       FOR SELECT
       TO anon
       USING (true);',
      t.tablename,
      t.tablename
    );
  END LOOP;
END;
$$;
