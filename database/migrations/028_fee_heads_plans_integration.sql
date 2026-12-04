-- Complete Fee Head & Fee Plan Integration (Idempotent)

-- 1. Extend billing.fee_heads with description, fee_type, and branch_ids
ALTER TABLE billing.fee_heads ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE billing.fee_heads ADD COLUMN IF NOT EXISTS fee_type VARCHAR(30) NOT NULL DEFAULT 'fixed';
ALTER TABLE billing.fee_heads ADD COLUMN IF NOT EXISTS branch_ids UUID[];

-- 2. Extend billing.fee_plans with branch, batch, subject applicability, payment mode, installment config, and effective dates
ALTER TABLE billing.fee_plans ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES tenant.branches(branch_id);
ALTER TABLE billing.fee_plans ADD COLUMN IF NOT EXISTS batch_id UUID REFERENCES academics.batches(batch_id);
ALTER TABLE billing.fee_plans ADD COLUMN IF NOT EXISTS subject_applicability VARCHAR(30) NOT NULL DEFAULT 'all_subjects';
ALTER TABLE billing.fee_plans ADD COLUMN IF NOT EXISTS payment_mode VARCHAR(20) NOT NULL DEFAULT 'one_time';
ALTER TABLE billing.fee_plans ADD COLUMN IF NOT EXISTS installment_frequency VARCHAR(20);
ALTER TABLE billing.fee_plans ADD COLUMN IF NOT EXISTS installment_count INT NOT NULL DEFAULT 1;
ALTER TABLE billing.fee_plans ADD COLUMN IF NOT EXISTS effective_start_date DATE;
ALTER TABLE billing.fee_plans ADD COLUMN IF NOT EXISTS effective_end_date DATE;
ALTER TABLE billing.fee_plans ADD COLUMN IF NOT EXISTS discount_type VARCHAR(15) NOT NULL DEFAULT 'percent';
ALTER TABLE billing.fee_plans ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10,2) NOT NULL DEFAULT 0.00;

-- 3. Link billing.invoice_items to billing.fee_heads for Fee Head-wise reporting
ALTER TABLE billing.invoice_items ADD COLUMN IF NOT EXISTS fee_head_id UUID REFERENCES billing.fee_heads(fee_head_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_fee_head ON billing.invoice_items (fee_head_id) WHERE fee_head_id IS NOT NULL;

-- 4. Store historical Fee Head snapshot & additional heads total on billing.enrollment_fee_plans
ALTER TABLE billing.enrollment_fee_plans ADD COLUMN IF NOT EXISTS additional_heads_amount NUMERIC(10,2) NOT NULL DEFAULT 0.00;
ALTER TABLE billing.enrollment_fee_plans ADD COLUMN IF NOT EXISTS fee_head_snapshot JSONB;
