-- ============================================================================
-- ClassSphere Migration: 025_notice_event_meeting_details.sql
-- Event / meeting details on notices: start & end time, venue (events) and
-- meeting link (meetings). notice_type now also accepts 'meeting'. Idempotent.
-- ============================================================================

ALTER TABLE engagement.notices ADD COLUMN IF NOT EXISTS event_start_at TIMESTAMPTZ;
ALTER TABLE engagement.notices ADD COLUMN IF NOT EXISTS event_end_at TIMESTAMPTZ;
ALTER TABLE engagement.notices ADD COLUMN IF NOT EXISTS venue VARCHAR(255);
ALTER TABLE engagement.notices ADD COLUMN IF NOT EXISTS meeting_link VARCHAR(500);

COMMENT ON COLUMN engagement.notices.notice_type IS 'announcement | notice | alert | event | meeting';
