// End-to-end integration tests for Fee Heads, Fee Plans, Subject-Based Course Fees,
// Automatic Invoice Generation, Installments, Payments, Overdue, Snapshot Isolation, and Reports.
// Runs on a throw-away in-memory PGlite database; DATABASE_URL is ignored on purpose.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

delete process.env.DATABASE_URL;
process.env.DATABASE_DIR = 'memory://';
process.env.AUTH_SECRET = 'test-secret-for-session-tokens-0123456789';

const { NextRequest } = await import('next/server');
const { query, closeDb } = await import('@/lib/db/db');
const { applyScripts } = await import('../database/migrate.ts');
const { signToken } = await import('@/lib/auth');
const feesApi = await import('@/app/api/v1/fees/route');
const coursesApi = await import('@/app/api/v1/courses/route');
const batchesApi = await import('@/app/api/v1/batches/route');
const studentsApi = await import('@/app/api/v1/students/route');
const invoicesApi = await import('@/app/api/v1/invoices/route');
const paymentsApi = await import('@/app/api/v1/payments/route');
const reportsApi = await import('@/app/api/v1/reports/route');

type Handler = (req: InstanceType<typeof NextRequest>) => Promise<Response>;
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let tenantId = '';
let branchAId = '';
let branchBId = '';
let adminUserId = '';
let branchManagerAUserId = '';
let mathCourseId = '';
let mathBatchId = '';
let physicsCourseId = '';
let physicsBatchId = '';
let mathSubjects: Array<{ subjectId: string; name: string; feeAmount: number }> = [];

let tuitionHeadId = '';
let admissionHeadId = '';
let materialHeadId = '';
let unusedHeadId = '';
let mathFeePlanId = '';

let studentAllId = '';
let studentThreeId = '';
let studentBranchBId = '';

async function call(
    handler: Handler,
    method: string,
    role: string,
    userId: string,
    opts: { body?: Json; search?: string; key?: string; branchId?: string | null } = {}
) {
    const token = signToken({
        sub: userId,
        name: role,
        tid: tenantId,
        role: role as Json,
        bid: opts.branchId ?? null,
        pa: false,
    });
    const res = await handler(new NextRequest(`http://localhost/api/v1/x${opts.search ?? ''}`, {
        method,
        headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
            ...(opts.key ? { 'idempotency-key': opts.key } : {}),
        },
        ...(opts.body ? { body: JSON.stringify(opts.body) } : {}),
    }));
    const json: Json = await res.json();
    return { status: res.status, data: json.data, detail: json.detail as string };
}

async function must(p: Promise<{ status: number; data: Json; detail: string }>) {
    const r = await p;
    assert.equal(r.status < 300, true, `expected success, got ${r.status}: ${r.detail}`);
    return r.data;
}

before(async () => {
    await applyScripts(['migrations', 'functions', 'roles']);
    tenantId = randomUUID();
    branchAId = randomUUID();
    branchBId = randomUUID();
    adminUserId = randomUUID();
    branchManagerAUserId = randomUUID();

    await query(`INSERT INTO tenant.organizations (tenant_id, slug, name) VALUES ($1, $2, $3)`,
        [tenantId, `fee-int-${tenantId.slice(0, 8)}`, 'Fee Integration Academy']);
    const [plan] = await query<{ plan_tier: string }>(`SELECT plan_tier FROM platform.plans LIMIT 1`);
    if (plan) {
        await query(`INSERT INTO platform.subscriptions (tenant_id, plan_tier, max_seats, max_branches, status) VALUES ($1, $2, 100, 10, 'active')`,
            [tenantId, plan.plan_tier]);
    }
    await query(`INSERT INTO tenant.branches (branch_id, tenant_id, name, code) VALUES ($1, $2, 'Pune Main', 'PNQ'), ($3, $2, 'Mumbai West', 'BOM')`,
        [branchAId, tenantId, branchBId]);
    await query(`INSERT INTO identity_app.users (user_id, email, full_name, password_hash, is_active) VALUES
        ($1, $2, 'Admin User', 'x', true),
        ($3, $4, 'Branch Manager A', 'x', true)`,
        [adminUserId, `admin-${tenantId.slice(0, 6)}@test.in`, branchManagerAUserId, `bm-${tenantId.slice(0, 6)}@test.in`]);
    await query(`INSERT INTO tenant.memberships (tenant_id, user_id, role, branch_id, is_active) VALUES
        ($1, $2, 'TenantAdmin', NULL, true),
        ($1, $3, 'BranchManager', $4, true)`,
        [tenantId, adminUserId, branchManagerAUserId, branchAId]);

    const mathCourse = await must(call(coursesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            title: 'Advanced Mathematics',
            code: 'MATH-ADV',
            category: 'Mathematics',
            tuitionAmount: 30000,
            durationMonths: 6,
            branchId: branchAId,
            subjects: [
                { name: 'Algebra', feeAmount: 5000 },
                { name: 'Geometry', feeAmount: 5000 },
                { name: 'Trigonometry', feeAmount: 7000 },
                { name: 'Statistics', feeAmount: 6000 },
                { name: 'Calculus', feeAmount: 7000 },
            ],
        },
    }));
    mathCourseId = mathCourse.courseId;
    const courseList = await must(call(coursesApi.GET, 'GET', 'TenantAdmin', adminUserId));
    const mathRow = courseList.find((c: Json) => c.courseId === mathCourseId);
    mathSubjects = mathRow.subjects;

    const batchA = await must(call(batchesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            courseId: mathCourseId,
            branchId: branchAId,
            name: 'MATH-A1',
            capacity: 30,
            startDate: '2026-01-01',
            endDate: '2026-06-30',
        },
    }));
    mathBatchId = batchA.batchId;

    const physCourse = await must(call(coursesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            title: 'Physics Foundation',
            code: 'PHY-101',
            category: 'Science',
            tuitionAmount: 18000,
            durationMonths: 6,
            branchId: branchBId,
            subjects: [
                { name: 'Mechanics', feeAmount: 10000 },
                { name: 'Optics', feeAmount: 8000 },
            ],
        },
    }));
    physicsCourseId = physCourse.courseId;
    const batchB = await must(call(batchesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            courseId: physicsCourseId,
            branchId: branchBId,
            name: 'PHY-B1',
            capacity: 25,
            startDate: '2026-01-01',
            endDate: '2026-06-30',
        },
    }));
    physicsBatchId = batchB.batchId;
});

after(async () => {
    await closeDb();
});

test('1. Create, edit, activate, deactivate, and safely delete Fee Heads', async () => {
    const t = await must(call(feesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: { type: 'fee_head', code: 'TUITION', name: 'Tuition Fee', feeType: 'recurring', frequency: 'monthly', isActive: true },
    }));
    tuitionHeadId = t.feeHeadId;

    const a = await must(call(feesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: { type: 'fee_head', code: 'ADM', name: 'Admission Fee', description: 'One-time enrollment fee', feeType: 'one-time', frequency: 'once', isActive: true },
    }));
    admissionHeadId = a.feeHeadId;

    const m = await must(call(feesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: { type: 'fee_head', code: 'MAT', name: 'Study Material Fee', feeType: 'fixed', frequency: 'one-time', isActive: true },
    }));
    materialHeadId = m.feeHeadId;

    const u = await must(call(feesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: { type: 'fee_head', code: 'EXAM', name: 'Exam Fee', feeType: 'recurring', frequency: 'per-exam', isActive: false },
    }));
    unusedHeadId = u.feeHeadId;

    // Activate unused head, then delete it (allowed because unused)
    await must(call(feesApi.PUT, 'PUT', 'TenantAdmin', adminUserId, {
        body: { action: 'toggle_fee_head', feeHeadId: unusedHeadId, isActive: true },
    }));
    const del = await must(call(feesApi.DELETE, 'DELETE', 'TenantAdmin', adminUserId, {
        search: `?feeHeadId=${unusedHeadId}`,
    }));
    assert.equal(del.deleted, true);
});

test('2 & 3. Create Fee Plan with multiple Fee Heads, branch/course scope, and conflict guard', async () => {
    const plan = await must(call(feesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            type: 'fee_plan',
            name: 'Advanced Math Standard Plan',
            branchId: branchAId,
            courseId: mathCourseId,
            batchId: mathBatchId,
            subjectApplicability: 'selected_subjects',
            paymentMode: 'installment',
            installmentFrequency: 'monthly',
            installmentCount: 3,
            discountPercent: 0,
            isActive: true,
            items: [
                { feeHeadId: tuitionHeadId, amount: 30000 },
                { feeHeadId: admissionHeadId, amount: 2000 },
                { feeHeadId: materialHeadId, amount: 1000 },
            ],
        },
    }));
    mathFeePlanId = plan.planId;
    assert.ok(mathFeePlanId);

    // Creating a second active plan for the exact same scope must return 409 Conflict
    const dup = await call(feesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            type: 'fee_plan',
            name: 'Duplicate Math Plan',
            branchId: branchAId,
            courseId: mathCourseId,
            batchId: mathBatchId,
            isActive: true,
            items: [{ feeHeadId: admissionHeadId, amount: 1500 }],
        },
    });
    assert.equal(dup.status, 409);

    // Deleting a Fee Head already used in a Fee Plan must be blocked (409)
    const blockedDel = await call(feesApi.DELETE, 'DELETE', 'TenantAdmin', adminUserId, {
        search: `?feeHeadId=${admissionHeadId}`,
    });
    assert.equal(blockedDel.status, 409);
});

test('4, 5, 6, 7. Subject-based tuition + non-tuition Fee Heads + automatic invoice & installment generation', async () => {
    // Student 1: All 5 subjects (30,000) + Admission (2,000) + Material (1,000) = 33,000
    const sAll = await must(call(studentsApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            firstName: 'Aarav',
            lastName: 'Full',
            email: 'aarav.full@test.in',
            phone: '+91 9820000001',
            branchId: branchAId,
            batchId: mathBatchId,
            subjectIds: mathSubjects.map(s => s.subjectId),
            feeStructure: {
                paymentType: 'one_time',
                feePlanId: mathFeePlanId,
                courseFee: 30000,
                discountAmount: 0,
                finalFee: 33000,
                installments: [{ installmentNumber: 1, amount: 33000, dueDate: '2026-01-10', designation: 'Full Course' }],
            },
        },
    }));
    studentAllId = sAll.studentId;

    const allRes = await must(call(invoicesApi.GET, 'GET', 'TenantAdmin', adminUserId, { search: `?studentId=${studentAllId}` }));
    const allInvs = (allRes.invoices ?? allRes).filter((i: Json) => i.studentId === studentAllId);
    assert.equal(allInvs.length, 1);
    assert.equal(Number(allInvs[0].totalAmount), 33000);

    // Student 2: Selected 3 subjects (Algebra 5000 + Geometry 5000 + Trigonometry 7000 = 17,000) + Admission (2,000) + Material (1,000) = 20,000 in 2 installments
    const threeIds = mathSubjects.filter(s => ['Algebra', 'Geometry', 'Trigonometry'].includes(s.name)).map(s => s.subjectId);
    const sThree = await must(call(studentsApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            firstName: 'Diya',
            lastName: 'Partial',
            email: 'diya.partial@test.in',
            phone: '+91 9820000002',
            branchId: branchAId,
            batchId: mathBatchId,
            subjectIds: threeIds,
            feeStructure: {
                paymentType: 'installment',
                feePlanId: mathFeePlanId,
                courseFee: 17000,
                discountAmount: 0,
                finalFee: 20000,
                installments: [
                    { installmentNumber: 1, amount: 10000, dueDate: '2026-01-05' },
                    { installmentNumber: 2, amount: 10000, dueDate: '2026-02-05' },
                ],
            },
        },
    }));
    studentThreeId = sThree.studentId;

    const threeRes = await must(call(invoicesApi.GET, 'GET', 'TenantAdmin', adminUserId, { search: `?studentId=${studentThreeId}` }));
    const threeInvs = (threeRes.invoices ?? threeRes).filter((i: Json) => i.studentId === studentThreeId);
    assert.equal(threeInvs.length, 2);
    const sumThree = threeInvs.reduce((s: number, inv: Json) => s + Number(inv.totalAmount), 0);
    assert.equal(sumThree, 20000);

    // Check line items include separate subject tuition + Admission Fee + Study Material Fee
    const items = await query<{ item_type: string; description: string; amount: string; fee_head_id: string | null }>(
        `SELECT item_type, description, amount::text, fee_head_id FROM billing.invoice_items WHERE invoice_id = $1`,
        [threeInvs[0].invoiceId]
    );
    assert.ok(items.some(i => i.item_type === 'tuition' && i.description.includes('Algebra')));
    assert.ok(items.some(i => i.item_type === 'fee_head' && i.fee_head_id === admissionHeadId));
    assert.ok(items.some(i => i.item_type === 'fee_head' && i.fee_head_id === materialHeadId));
});

test('8, 9, 10. Installment payment collection, receipts, and overdue status (fully paid not overdue)', async () => {
    const invRes = await must(call(invoicesApi.GET, 'GET', 'TenantAdmin', adminUserId, { search: `?studentId=${studentThreeId}` }));
    const invs = (invRes.invoices ?? invRes).filter((i: Json) => i.studentId === studentThreeId);
    const firstInv = invs.find((i: Json) => i.installmentNumber === 1) ?? invs[0];

    // Record offline payment on installment 1
    const pay = await must(call(paymentsApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            invoiceId: firstInv.invoiceId,
            amount: Number(firstInv.totalAmount),
            paymentMethod: 'Cash',
            reference: 'CASH-101',
        },
        key: `pay-${firstInv.invoiceId}`,
    }));
    assert.ok(pay);
    const [payRow] = await query<{ receipt_number: string; status: string; amount: string }>(
        `SELECT receipt_number, status, amount::text FROM billing.payments WHERE invoice_id = $1`,
        [firstInv.invoiceId]
    );
    assert.ok(payRow?.receipt_number);
    assert.equal(payRow.status, 'posted');
    assert.equal(Number(payRow.amount), Number(firstInv.totalAmount));

    // Recalculate overdue and verify fully paid invoice is NOT marked overdue
    await must(call(invoicesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: { action: 'recalculate_overdue' },
        key: `recalc-${randomUUID()}`,
    }));
    const [paidRow] = await query<{ status: string; overdue_status: string; balance_amount: string }>(
        `SELECT status, overdue_status, balance_amount::text FROM billing.invoices WHERE invoice_id = $1`,
        [firstInv.invoiceId]
    );
    assert.equal(paidRow.status, 'paid');
    assert.equal(Number(paidRow.balance_amount), 0);
    assert.notEqual(paidRow.overdue_status, 'overdue');
});

test('11. Updating Fee Plan does not mutate existing historical invoices', async () => {
    const beforeRes = await must(call(invoicesApi.GET, 'GET', 'TenantAdmin', adminUserId, { search: `?studentId=${studentAllId}` }));
    const beforeInvs = (beforeRes.invoices ?? beforeRes).filter((i: Json) => i.studentId === studentAllId);
    const beforeTotal = Number(beforeInvs[0].totalAmount);

    await must(call(feesApi.PUT, 'PUT', 'TenantAdmin', adminUserId, {
        body: {
            type: 'fee_plan',
            planId: mathFeePlanId,
            name: 'Advanced Math Standard Plan',
            branchId: branchAId,
            courseId: mathCourseId,
            batchId: mathBatchId,
            discountPercent: 10,
            isActive: true,
            items: [
                { feeHeadId: tuitionHeadId, amount: 30000 },
                { feeHeadId: admissionHeadId, amount: 5000 },
                { feeHeadId: materialHeadId, amount: 2500 },
            ],
        },
    }));

    const afterRes = await must(call(invoicesApi.GET, 'GET', 'TenantAdmin', adminUserId, { search: `?studentId=${studentAllId}` }));
    const afterInvs = (afterRes.invoices ?? afterRes).filter((i: Json) => i.studentId === studentAllId);
    assert.equal(Number(afterInvs[0].totalAmount), beforeTotal);
});

test('12 & 13. Multi-branch isolation & Fee Head / Course / Branch / Installment reports', async () => {
    // Enroll a student in Branch B
    const sB = await must(call(studentsApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            firstName: 'Kabir',
            lastName: 'Mumbai',
            email: 'kabir.bom@test.in',
            phone: '+91 9820000003',
            branchId: branchBId,
            batchId: physicsBatchId,
            feeStructure: {
                paymentType: 'one_time',
                courseFee: 18000,
                discountAmount: 0,
                finalFee: 18000,
                installments: [{ installmentNumber: 1, amount: 18000, dueDate: '2026-01-15' }],
            },
        },
    }));
    studentBranchBId = sB.studentId;
    assert.ok(studentBranchBId);

    // TenantAdmin sees both branches in branches report
    const branchReportAdmin = await must(call(reportsApi.GET, 'GET', 'TenantAdmin', adminUserId, { search: '?type=branches' }));
    assert.equal(branchReportAdmin.length, 2);

    // BranchManager A only sees Branch A in branches report
    const branchReportA = await must(call(reportsApi.GET, 'GET', 'BranchManager', branchManagerAUserId, {
        search: '?type=branches',
        branchId: branchAId,
    }));
    assert.equal(branchReportA.length, 1);
    assert.equal(branchReportA[0].branchId, branchAId);

    // Fee Head report shows collected vs billed
    const headReport = await must(call(reportsApi.GET, 'GET', 'TenantAdmin', adminUserId, { search: '?type=fee_heads' }));
    assert.ok(headReport.length >= 1);
    const totalCollectedInHeads = headReport.reduce((s: number, r: Json) => s + r.collectedAmount, 0);
    assert.equal(totalCollectedInHeads, 10000);

    // Course & Installment reports return data
    const courseReport = await must(call(reportsApi.GET, 'GET', 'TenantAdmin', adminUserId, { search: '?type=courses' }));
    assert.equal(courseReport.length, 2);
    const instReport = await must(call(reportsApi.GET, 'GET', 'TenantAdmin', adminUserId, { search: '?type=installments' }));
    assert.ok(instReport.length >= 3);
});
