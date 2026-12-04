import { NextRequest } from 'next/server';
import { withTransaction } from '@/lib/db/db';
import { authorize } from '@/lib/api/context';
import { can } from '@/lib/auth';
import { ok, fail, problem } from '@/lib/api/respond';
import { batchInScope } from '@/lib/api/scope';
import {
    billingError, fromMinor, getEnrollment, lockStudent, postCreditEntry, toMinor, writeAudit,
} from '@/lib/billing/credit-ledger';
import {
    recordSubjectInvoiceItems, resolveCourseSubjects, snapshotEnrollmentSubjects,
} from '@/lib/billing/subject-fees';

/**
 * Student Enrollment Subject Amendments API
 * - POST: Add additional subject(s) to an existing enrollment (generates incremental invoice)
 * - PUT: Withdraw from a subject or review a pending subject withdrawal credit
 */
export async function POST(req: NextRequest) {
    const context = await authorize(req, 'students.write');
    if (context instanceof Response) return context;

    try {
        const body = await req.json();
        const enrollmentId = String(body.enrollmentId || '').trim();
        const subjectIds: string[] = Array.isArray(body.subjectIds)
            ? body.subjectIds.map(String).filter(Boolean)
            : (body.subjectId ? [String(body.subjectId)] : []);

        if (!enrollmentId || subjectIds.length === 0) {
            return problem(context, req, 400, 'Validation Error', 'enrollmentId and at least one subjectId are required.');
        }

        const result = await withTransaction(async (tx) => {
            const enrollment = await getEnrollment(tx, context.tenantId, enrollmentId);
            if (!(await batchInScope(context, enrollment.batchId))) {
                throw billingError('forbidden', 'Cannot modify an enrollment outside your branch or assigned batches.');
            }
            if (!['enrolled', 'confirmed', 'active', 'approved'].includes(enrollment.status.toLowerCase())) {
                throw billingError('invalid', 'Subjects can only be added to an active enrollment.');
            }

            await lockStudent(tx, context.tenantId, enrollment.studentId);

            const resolved = await resolveCourseSubjects(tx, context.tenantId, enrollment.courseId, subjectIds);

            const existingActive = await tx.query<{ subject_id: string; subject_name: string }>(
                `SELECT subject_id, subject_name
                 FROM academics.enrollment_subjects
                 WHERE tenant_id = $1 AND enrollment_id = $2 AND status = 'active'`,
                [context.tenantId, enrollmentId]
            );
            const activeSet = new Set(existingActive.map(r => r.subject_id));
            const duplicate = resolved.selectedSubjects.find(s => activeSet.has(s.subjectId));
            if (duplicate) {
                throw billingError('conflict', `Subject '${duplicate.name}' is already enrolled for this student.`);
            }

            const addedSubjects = await snapshotEnrollmentSubjects(
                tx, context.tenantId, enrollmentId, resolved.selectedSubjects, context.actorId
            );
            const addedTotal = fromMinor(addedSubjects.reduce((sum, s) => sum + toMinor(s.feeAmount), 0));

            // Update active enrollment_fee_plan if one exists
            const [activePlan] = await tx.query<{
                enrollment_plan_id: string; course_fee: string; discount_amount: string; credit_applied: string;
            }>(
                `SELECT enrollment_plan_id, course_fee::text, discount_amount::text, credit_applied::text
                 FROM billing.enrollment_fee_plans
                 WHERE tenant_id = $1 AND enrollment_id = $2 AND status = 'active'
                 LIMIT 1`,
                [context.tenantId, enrollmentId]
            );
            if (activePlan && addedTotal > 0) {
                const newCourseFee = fromMinor(toMinor(Number(activePlan.course_fee)) + toMinor(addedTotal));
                const discount = Number(activePlan.discount_amount);
                const creditApplied = Number(activePlan.credit_applied);
                const newNetFee = fromMinor(Math.max(0, toMinor(newCourseFee) - toMinor(discount)));
                const newPayable = fromMinor(Math.max(0, toMinor(newNetFee) - toMinor(creditApplied)));
                await tx.query(
                    `UPDATE billing.enrollment_fee_plans
                     SET course_fee = $1, net_fee = $2, payable_amount = $3
                     WHERE enrollment_plan_id = $4 AND tenant_id = $5`,
                    [newCourseFee, newNetFee, newPayable, activePlan.enrollment_plan_id, context.tenantId]
                );
            }

            let invoiceId: string | null = null;
            let invoiceNumber: string | null = null;
            if (addedTotal > 0) {
                const now = new Date();
                const yyyymm = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
                const period = now.toLocaleString('en-US', { month: 'short', year: 'numeric' });
                const [maxRow] = await tx.query<{ max_inv: string | null }>(
                    `SELECT MAX(invoice_number) AS max_inv FROM billing.invoices WHERE tenant_id = $1 AND invoice_number LIKE $2`,
                    [context.tenantId, `INV-${yyyymm}-%`]
                );
                let seq = 0;
                const match = maxRow?.max_inv?.match(/INV-\d{6}-(\d+)/);
                if (match) seq = parseInt(match[1], 10);
                seq++;
                invoiceNumber = `INV-${yyyymm}-${String(seq).padStart(4, '0')}`;
                while (true) {
                    const dupInv = await tx.query(
                        `SELECT 1 FROM billing.invoices WHERE tenant_id = $1 AND invoice_number = $2 LIMIT 1`,
                        [context.tenantId, invoiceNumber]
                    );
                    if (dupInv.length === 0) break;
                    seq++;
                    invoiceNumber = `INV-${yyyymm}-${String(seq).padStart(4, '0')}`;
                }

                const subjectNames = addedSubjects.map(s => s.name).join(', ');
                const designation = `${enrollment.courseTitle} — Additional Subject${addedSubjects.length > 1 ? 's' : ''}: ${subjectNames}`.slice(0, 250);
                const dueDate = body.dueDate ? new Date(body.dueDate) : new Date(Date.now() + 15 * 86400000);

                const [inv] = await tx.query<{ invoice_id: string }>(
                    `INSERT INTO billing.invoices (
                        tenant_id, invoice_number, student_id, billing_period,
                        subtotal_amount, total_amount, paid_amount, balance_amount,
                        due_date, status, designation, idempotency_key, enrollment_id, enrollment_plan_id
                    ) VALUES (
                        $1, $2, $3, $4, $5, $5, 0, $5, $6, 'pending', $7, $8, $9, $10
                    ) RETURNING invoice_id`,
                    [
                        context.tenantId,
                        invoiceNumber,
                        enrollment.studentId,
                        period,
                        addedTotal,
                        dueDate,
                        designation,
                        `subj-add-${enrollmentId.slice(0, 12)}-${Date.now()}`,
                        enrollmentId,
                        activePlan?.enrollment_plan_id ?? null,
                    ]
                );
                invoiceId = inv.invoice_id;
                await recordSubjectInvoiceItems(tx, context.tenantId, invoiceId, addedSubjects, addedTotal, addedTotal);
            }

            await writeAudit(tx, {
                tenantId: context.tenantId,
                actorId: context.actorId,
                action: 'student.subject_added',
                entityType: 'enrollment',
                entityId: enrollmentId,
                details: {
                    studentId: enrollment.studentId,
                    courseId: enrollment.courseId,
                    addedSubjects: addedSubjects.map(s => ({ subjectId: s.subjectId, name: s.name, feeAmount: s.feeAmount })),
                    addedTotal,
                    invoiceId,
                    invoiceNumber,
                },
            });

            return {
                enrollmentId,
                addedSubjects,
                addedTotal,
                invoiceId,
                invoiceNumber,
            };
        });

        return ok(context, result, 201);
    } catch (err) {
        return fail(err, context, req);
    }
}

export async function PUT(req: NextRequest) {
    const body = await req.json().catch(() => null);
    if (!body) {
        const ctx = await authorize(req, 'students.write');
        return ctx instanceof Response ? ctx : problem(ctx, req, 400, 'Malformed Request', 'Request payload must be valid JSON.');
    }

    const action = body.action === 'review_withdrawal' ? 'review_withdrawal' : 'withdraw';
    const context = await authorize(req, action === 'review_withdrawal' ? 'billing.write' : 'students.write');
    if (context instanceof Response) return context;

    try {
        const enrollmentSubjectId = String(body.enrollmentSubjectId || '').trim();
        if (!enrollmentSubjectId) {
            return problem(context, req, 400, 'Validation Error', 'enrollmentSubjectId is required.');
        }

        const result = await withTransaction(async (tx) => {
            const [row] = await tx.query<{
                enrollment_subject_id: string;
                enrollment_id: string;
                subject_id: string;
                subject_name: string;
                subject_fee: string;
                status: string;
                withdrawal_status: string | null;
                refund_amount: string;
            }>(
                `SELECT enrollment_subject_id, enrollment_id, subject_id, subject_name, subject_fee::text,
                        status, withdrawal_status, COALESCE(refund_amount, 0)::text AS refund_amount
                 FROM academics.enrollment_subjects
                 WHERE tenant_id = $1 AND enrollment_subject_id = $2
                 FOR UPDATE`,
                [context.tenantId, enrollmentSubjectId]
            );
            if (!row) throw billingError('not_found', 'Enrolled subject record not found.');

            const enrollment = await getEnrollment(tx, context.tenantId, row.enrollment_id);
            if (!(await batchInScope(context, enrollment.batchId))) {
                throw billingError('forbidden', 'Cannot modify an enrollment outside your branch or assigned batches.');
            }
            await lockStudent(tx, context.tenantId, enrollment.studentId);

            if (action === 'withdraw') {
                if (row.status === 'withdrawn') {
                    throw billingError('conflict', `Subject '${row.subject_name}' has already been withdrawn.`);
                }
                const reason = String(body.reason || '').trim();
                if (!reason) {
                    throw billingError('invalid', 'Withdrawal reason is required.');
                }
                const requestedRefund = body.refundAmount !== undefined ? Number(body.refundAmount) : 0;
                if (!Number.isFinite(requestedRefund) || requestedRefund < 0) {
                    throw billingError('invalid', 'Refund or credit amount cannot be negative.');
                }
                if (requestedRefund > Number(row.subject_fee)) {
                    throw billingError('invalid', `Refund/credit amount cannot exceed the enrolled subject fee (${row.subject_fee}).`);
                }

                const canApproveNow = can(context.actorRole, 'billing.write');
                const approveImmediately = Boolean(body.approveImmediately) && canApproveNow;
                const withdrawalStatus = requestedRefund > 0
                    ? (approveImmediately ? 'approved' : 'pending_review')
                    : 'approved';

                await tx.query(
                    `UPDATE academics.enrollment_subjects
                     SET status = 'withdrawn',
                         withdrawn_at = clock_timestamp(),
                         withdrawal_reason = $1,
                         withdrawal_status = $2,
                         refund_amount = $3,
                         reviewed_by_actor_id = CASE WHEN $4::boolean THEN $5::uuid ELSE NULL END,
                         reviewed_at = CASE WHEN $4::boolean THEN clock_timestamp() ELSE NULL END
                     WHERE enrollment_subject_id = $6 AND tenant_id = $7`,
                    [
                        reason,
                        withdrawalStatus,
                        requestedRefund,
                        withdrawalStatus === 'approved',
                        context.actorId,
                        enrollmentSubjectId,
                        context.tenantId,
                    ]
                );

                let creditEntry: { entryId: string; balanceAfter: number } | null = null;
                if (requestedRefund > 0 && approveImmediately) {
                    creditEntry = await postCreditEntry(tx, {
                        tenantId: context.tenantId,
                        studentId: enrollment.studentId,
                        entryType: 'subject_withdrawal_credit',
                        amount: requestedRefund,
                        sourceEnrollmentId: enrollment.enrollmentId,
                        reason: `Subject withdrawal credit (${row.subject_name}): ${reason}`,
                        actorId: context.actorId,
                        idempotencyKey: `subj-withdraw-${enrollmentSubjectId}`,
                    });
                }

                await writeAudit(tx, {
                    tenantId: context.tenantId,
                    actorId: context.actorId,
                    action: 'student.subject_withdrawn',
                    entityType: 'enrollment_subject',
                    entityId: enrollmentSubjectId,
                    details: {
                        enrollmentId: enrollment.enrollmentId,
                        studentId: enrollment.studentId,
                        subjectId: row.subject_id,
                        subjectName: row.subject_name,
                        subjectFeeSnapshot: Number(row.subject_fee),
                        reason,
                        requestedRefund,
                        withdrawalStatus,
                        creditEntryId: creditEntry?.entryId ?? null,
                    },
                });

                return {
                    enrollmentSubjectId,
                    status: 'withdrawn',
                    withdrawalStatus,
                    refundAmount: requestedRefund,
                    creditBalance: creditEntry?.balanceAfter ?? null,
                };
            }

            // review_withdrawal
            if (row.status !== 'withdrawn' || row.withdrawal_status !== 'pending_review') {
                throw billingError('invalid', 'This subject withdrawal is not pending review.');
            }
            const decision = body.decision === 'reject' ? 'rejected' : 'approved';
            const approvedAmount = decision === 'approved'
                ? (body.refundAmount !== undefined ? Number(body.refundAmount) : Number(row.refund_amount))
                : 0;
            if (!Number.isFinite(approvedAmount) || approvedAmount < 0 || approvedAmount > Number(row.subject_fee)) {
                throw billingError('invalid', 'Approved credit amount must be between 0 and the enrolled subject fee.');
            }

            await tx.query(
                `UPDATE academics.enrollment_subjects
                 SET withdrawal_status = $1,
                     refund_amount = $2,
                     reviewed_by_actor_id = $3,
                     reviewed_at = clock_timestamp()
                 WHERE enrollment_subject_id = $4 AND tenant_id = $5`,
                [decision, approvedAmount, context.actorId, enrollmentSubjectId, context.tenantId]
            );

            let creditEntry: { entryId: string; balanceAfter: number } | null = null;
            if (decision === 'approved' && approvedAmount > 0) {
                creditEntry = await postCreditEntry(tx, {
                    tenantId: context.tenantId,
                    studentId: enrollment.studentId,
                    entryType: 'subject_withdrawal_credit',
                    amount: approvedAmount,
                    sourceEnrollmentId: enrollment.enrollmentId,
                    reason: `Approved subject withdrawal credit (${row.subject_name})`,
                    actorId: context.actorId,
                    idempotencyKey: `subj-withdraw-${enrollmentSubjectId}`,
                });
            }

            await writeAudit(tx, {
                tenantId: context.tenantId,
                actorId: context.actorId,
                action: 'student.subject_withdrawal_reviewed',
                entityType: 'enrollment_subject',
                entityId: enrollmentSubjectId,
                details: {
                    decision,
                    approvedAmount,
                    creditEntryId: creditEntry?.entryId ?? null,
                },
            });

            return {
                enrollmentSubjectId,
                withdrawalStatus: decision,
                refundAmount: approvedAmount,
                creditBalance: creditEntry?.balanceAfter ?? null,
            };
        });

        return ok(context, result);
    } catch (err) {
        return fail(err, context, req);
    }
}
