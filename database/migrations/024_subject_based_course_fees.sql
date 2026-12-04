-- ============================================================================
-- ClassSphere Migration: 024_subject_based_course_fees.sql
-- Subject-wise course fees, enrollment subject snapshots, invoice item links,
-- and subject withdrawal credit support. Idempotent.
-- ============================================================================

-- 1. Individual fee allocation per course subject
ALTER TABLE academics.course_subjects
ADD COLUMN IF NOT EXISTS fee_amount NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (fee_amount >= 0);

-- 2. Student enrollment subjects (stores fee snapshot at enrollment time)
CREATE TABLE IF NOT EXISTS academics.enrollment_subjects (
    enrollment_subject_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenant.organizations(tenant_id) ON DELETE CASCADE,
    enrollment_id UUID NOT NULL REFERENCES academics.enrollments(enrollment_id) ON DELETE CASCADE,
    subject_id UUID NOT NULL REFERENCES academics.course_subjects(subject_id) ON DELETE RESTRICT,
    subject_name VARCHAR(150) NOT NULL,
    subject_fee NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (subject_fee >= 0),
    status VARCHAR(30) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'withdrawn', 'completed')),
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    withdrawn_at TIMESTAMPTZ,
    withdrawal_reason TEXT,
    withdrawal_status VARCHAR(30) CHECK (withdrawal_status IN ('pending_review', 'approved', 'rejected')),
    refund_amount NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (refund_amount >= 0),
    reviewed_by_actor_id UUID,
    reviewed_at TIMESTAMPTZ,
    created_by_actor_id UUID
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_enrollment_subjects_active
    ON academics.enrollment_subjects (enrollment_id, subject_id)
    WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_enrollment_subjects_enrollment
    ON academics.enrollment_subjects (tenant_id, enrollment_id);

CREATE INDEX IF NOT EXISTS idx_enrollment_subjects_subject
    ON academics.enrollment_subjects (tenant_id, subject_id);

-- 3. Link invoice line items to course subjects & enrollment subject snapshots
ALTER TABLE billing.invoice_items
ADD COLUMN IF NOT EXISTS subject_id UUID REFERENCES academics.course_subjects(subject_id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS enrollment_subject_id UUID REFERENCES academics.enrollment_subjects(enrollment_subject_id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_invoice_items_subject
    ON billing.invoice_items (tenant_id, subject_id)
    WHERE subject_id IS NOT NULL;

-- 4. Allow subject withdrawal credits in credit_ledger
ALTER TABLE billing.credit_ledger DROP CONSTRAINT IF EXISTS credit_ledger_entry_type_check;
ALTER TABLE billing.credit_ledger ADD CONSTRAINT credit_ledger_entry_type_check
    CHECK (entry_type IN ('transfer_credit', 'advance_payment', 'legacy_credit', 'credit_applied', 'subject_withdrawal_credit'));
