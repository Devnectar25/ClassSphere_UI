-- ============================================================================
-- ClassSphere Migration: 027_notice_target_students.sql
-- Notices sent to particular students (target_audience = 'individual'). Idempotent.
-- ============================================================================

ALTER TABLE engagement.notices ADD COLUMN IF NOT EXISTS target_student_ids UUID[];

COMMENT ON COLUMN engagement.notices.target_audience IS 'all | guardians | students | staff | batch | individual';
COMMENT ON COLUMN engagement.notices.target_student_ids IS 'Students a notice is sent to when target_audience = individual';
