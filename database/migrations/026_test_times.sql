-- ============================================================================
-- ClassSphere Migration: 026_test_times.sql
-- Start and end time of a test (on its test_date). Idempotent.
-- ============================================================================

ALTER TABLE academics.tests ADD COLUMN IF NOT EXISTS start_time TIME;
ALTER TABLE academics.tests ADD COLUMN IF NOT EXISTS end_time TIME;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_tests_time_order') THEN
        ALTER TABLE academics.tests ADD CONSTRAINT chk_tests_time_order
            CHECK (start_time IS NULL OR end_time IS NULL OR end_time > start_time);
    END IF;
END $$;
