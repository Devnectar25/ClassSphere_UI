// Subject-based course fees, partial subject enrollment, incremental subject additions,
// withdrawals, fee snapshot isolation, installments, Guardian Portal, and reports.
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
const coursesApi = await import('@/app/api/v1/courses/route');
const batchesApi = await import('@/app/api/v1/batches/route');
const studentsApi = await import('@/app/api/v1/students/route');
const studentSubjectsApi = await import('@/app/api/v1/students/subjects/route');
const invoicesApi = await import('@/app/api/v1/invoices/route');
const paymentsApi = await import('@/app/api/v1/payments/route');
const portalApi = await import('@/app/api/v1/portal/route');
const reportsApi = await import('@/app/api/v1/reports/route');

type Handler = (req: InstanceType<typeof NextRequest>) => Promise<Response>;
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let tenantId = '';
let branchId = '';
let adminUserId = '';
let guardianUserId = '';
let guardianId = '';
let mathCourseId = '';
let mathBatchId = '';
let physicsCourseId = '';
let physicsBatchId = '';
let mathSubjects: Array<{ subjectId: string; name: string; feeAmount: number }> = [];
let physicsSubjects: Array<{ subjectId: string; name: string; feeAmount: number }> = [];

let studentAllId = '';
let studentThreeId = '';
let studentOneId = '';
let studentThreeEnrollmentId = '';
let studentThreeFirstInvoiceId = '';

async function call(
    handler: Handler,
    method: string,
    role: string,
    userId: string,
    opts: { body?: Json; search?: string; key?: string } = {}
) {
    const token = signToken({ sub: userId, name: role, tid: tenantId, role: role as Json, bid: null, pa: false });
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

before(async () => {
    await applyScripts(['migrations', 'functions', 'roles']);

    const [org] = await query<{ tenant_id: string }>(
        `INSERT INTO tenant.organizations (name, slug, academy_type) VALUES ('Subject Fee Academy', $1, 'Tuition') RETURNING tenant_id`,
        [`subj-${randomUUID().slice(0, 8)}`]
    );
    tenantId = org.tenant_id;

    const [plan] = await query<{ plan_tier: string }>(`SELECT plan_tier FROM platform.plans LIMIT 1`);
    await query(
        `INSERT INTO platform.subscriptions (tenant_id, plan_tier, max_seats, max_branches, status)
         VALUES ($1, $2, 100, 10, 'active')`,
        [tenantId, plan.plan_tier]
    );

    const [br] = await query<{ branch_id: string }>(
        `INSERT INTO tenant.branches (tenant_id, name, code, is_primary) VALUES ($1, 'Main Campus', 'MAIN', true) RETURNING branch_id`,
        [tenantId]
    );
    branchId = br.branch_id;

    const [adm] = await query<{ user_id: string }>(
        `INSERT INTO identity_app.users (email, full_name, password_hash) VALUES ($1, 'Admin Owner', 'x') RETURNING user_id`,
        [`admin.${randomUUID().slice(0, 8)}@example.com`]
    );
    adminUserId = adm.user_id;
    await query(
        `INSERT INTO tenant.memberships (tenant_id, user_id, role, is_active) VALUES ($1, $2, 'TenantAdmin', true)`,
        [tenantId, adminUserId]
    );

    const [grdUser] = await query<{ user_id: string }>(
        `INSERT INTO identity_app.users (email, full_name, password_hash) VALUES ($1, 'Parent One', 'x') RETURNING user_id`,
        [`parent.${randomUUID().slice(0, 8)}@example.com`]
    );
    guardianUserId = grdUser.user_id;
    await query(
        `INSERT INTO tenant.memberships (tenant_id, user_id, role, is_active) VALUES ($1, $2, 'Guardian', true)`,
        [tenantId, guardianUserId]
    );
    const [grd] = await query<{ guardian_id: string }>(
        `INSERT INTO academics.guardians (tenant_id, user_id, household_code, first_name, last_name, email, phone)
         VALUES ($1, $2, 'HH-01', 'Parent', 'One', 'parent@example.com', '+91 9876543210') RETURNING guardian_id`,
        [tenantId, guardianUserId]
    );
    guardianId = grd.guardian_id;
});

after(async () => {
    await closeDb();
});

test('Course creation validates subject fee allocation and persists 5 subjects totaling ₹30,000', async () => {
    const negRes = await call(coursesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            title: 'Advanced Mathematics',
            code: 'MATH-ADV',
            category: 'Tuition',
            tuitionAmount: 30000,
            subjects: [
                { name: 'Algebra', feeAmount: -100 },
                { name: 'Geometry', feeAmount: 30100 },
            ],
        },
    });
    assert.equal(negRes.status, 400);

    const dupRes = await call(coursesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            title: 'Advanced Mathematics',
            code: 'MATH-ADV',
            category: 'Tuition',
            tuitionAmount: 10000,
            subjects: [
                { name: 'Algebra', feeAmount: 5000 },
                { name: 'algebra', feeAmount: 5000 },
            ],
        },
    });
    assert.equal(dupRes.status, 400);

    const mismatchRes = await call(coursesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            title: 'Advanced Mathematics',
            code: 'MATH-ADV',
            category: 'Tuition',
            tuitionAmount: 30000,
            subjects: [
                { name: 'Algebra', feeAmount: 5000 },
                { name: 'Geometry', feeAmount: 5000 },
            ],
        },
    });
    assert.equal(mismatchRes.status, 400);

    const okRes = await call(coursesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            title: 'Advanced Mathematics',
            code: 'MATH-ADV',
            category: 'Tuition',
            branchId,
            durationMonths: 12,
            tuitionAmount: 30000,
            billingPeriod: 'annual',
            subjects: [
                { name: 'Algebra', feeAmount: 5000 },
                { name: 'Geometry', feeAmount: 5000 },
                { name: 'Trigonometry', feeAmount: 7000 },
                { name: 'Statistics', feeAmount: 6000 },
                { name: 'Calculus', feeAmount: 7000 },
            ],
        },
    });
    assert.equal(okRes.status, 201);
    mathCourseId = okRes.data.courseId;

    const listRes = await call(coursesApi.GET, 'GET', 'TenantAdmin', adminUserId);
    const mathCourse = listRes.data.find((c: Json) => c.courseId === mathCourseId);
    assert.ok(mathCourse);
    assert.equal(mathCourse.subjects.length, 5);
    mathSubjects = mathCourse.subjects;

    const batchRes = await call(batchesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: { name: 'Math Morning', courseId: mathCourseId, branchId, capacity: 30, startDate: '2026-06-01' },
    });
    assert.equal(batchRes.status, 201);
    mathBatchId = batchRes.data.batchId;

    // Second course for multi-course isolation test
    const phyRes = await call(coursesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            title: 'Applied Physics',
            code: 'PHY-101',
            category: 'Tuition',
            branchId,
            durationMonths: 12,
            tuitionAmount: 12000,
            billingPeriod: 'annual',
            subjects: [
                { name: 'Mechanics', feeAmount: 7000 },
                { name: 'Optics', feeAmount: 5000 },
            ],
        },
    });
    assert.equal(phyRes.status, 201);
    physicsCourseId = phyRes.data.courseId;
    const list2 = await call(coursesApi.GET, 'GET', 'TenantAdmin', adminUserId);
    physicsSubjects = list2.data.find((c: Json) => c.courseId === physicsCourseId).subjects;

    const phyBatch = await call(batchesApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: { name: 'Physics Morning', courseId: physicsCourseId, branchId, capacity: 30, startDate: '2026-06-01' },
    });
    assert.equal(phyBatch.status, 201);
    physicsBatchId = phyBatch.data.batchId;
});

test('Scenario 1: Student enrolls in all 5 subjects (₹30,000)', async () => {
    const res = await call(studentsApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            firstName: 'Aarav',
            lastName: 'All',
            email: `aarav.${randomUUID().slice(0, 6)}@example.com`,
            phone: '+91 9811111111',
            branchId,
            courseId: mathCourseId,
            batchId: mathBatchId,
            subjectIds: mathSubjects.map(s => s.subjectId),
            feeStructure: {
                paymentType: 'one_time',
                courseFee: 30000,
                discountAmount: 0,
                finalFee: 30000,
                installments: [{ installmentNumber: 1, dueDate: '2026-07-01', amount: 30000 }],
            },
        },
    });
    assert.equal(res.status, 201);
    studentAllId = res.data.studentId;

    const detail = await call(studentsApi.GET, 'GET', 'TenantAdmin', adminUserId, {
        search: `?studentId=${studentAllId}`,
    });
    assert.equal(detail.status, 200);
    assert.equal(detail.data.enrollments[0].subjects.length, 5);
    assert.equal(detail.data.feeSummary.totalFee, 30000);
});

test('Scenario 2: Student enrolls in 3 subjects (₹17,000) with 3 installments', async () => {
    const pick3 = mathSubjects.filter(s => ['Algebra', 'Geometry', 'Trigonometry'].includes(s.name));
    assert.equal(pick3.length, 3);

    const res = await call(studentsApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            firstName: 'Bhavya',
            lastName: 'Three',
            email: `bhavya.${randomUUID().slice(0, 6)}@example.com`,
            phone: '+91 9822222222',
            branchId,
            courseId: mathCourseId,
            batchId: mathBatchId,
            subjectIds: pick3.map(s => s.subjectId),
            // Intentionally send inflated frontend fee to verify backend computes ₹17,000
            feeStructure: {
                paymentType: 'installment',
                courseFee: 30000,
                discountAmount: 0,
                finalFee: 30000,
                installments: [
                    { installmentNumber: 1, dueDate: '2026-07-01', amount: 10000 },
                    { installmentNumber: 2, dueDate: '2026-08-01', amount: 10000 },
                    { installmentNumber: 3, dueDate: '2026-09-01', amount: 10000 },
                ],
            },
        },
    });
    assert.equal(res.status, 201);
    studentThreeId = res.data.studentId;

    // Link Bhavya to Guardian
    await query(
        `INSERT INTO academics.student_guardian_links (tenant_id, student_id, guardian_id, is_primary) VALUES ($1, $2, $3, true)`,
        [tenantId, studentThreeId, guardianId]
    );

    const detail = await call(studentsApi.GET, 'GET', 'TenantAdmin', adminUserId, {
        search: `?studentId=${studentThreeId}`,
    });
    assert.equal(detail.status, 200);
    studentThreeEnrollmentId = detail.data.enrollments[0].enrollmentId;
    assert.equal(detail.data.enrollments[0].subjects.length, 3);
    assert.equal(detail.data.feeSummary.totalFee, 17000);
    assert.equal(detail.data.invoices.length, 3);
    studentThreeFirstInvoiceId = detail.data.invoices[2].invoiceId; // oldest due date first or check sum
    const invSum = detail.data.invoices.reduce((s: number, i: Json) => s + Number(i.totalAmount), 0);
    assert.equal(invSum, 17000);
});

test('Scenario 3: Student enrolls in 1 subject (Algebra ₹5,000) and linked as second child', async () => {
    const algebra = mathSubjects.find(s => s.name === 'Algebra')!;
    const res = await call(studentsApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            firstName: 'Chirag',
            lastName: 'One',
            email: `chirag.${randomUUID().slice(0, 6)}@example.com`,
            phone: '+91 9833333333',
            branchId,
            courseId: mathCourseId,
            batchId: mathBatchId,
            subjectIds: [algebra.subjectId],
            feeStructure: {
                paymentType: 'one_time',
                courseFee: 5000,
                discountAmount: 0,
                finalFee: 5000,
                installments: [{ installmentNumber: 1, dueDate: '2026-07-01', amount: 5000 }],
            },
        },
    });
    assert.equal(res.status, 201);
    studentOneId = res.data.studentId;

    await query(
        `INSERT INTO academics.student_guardian_links (tenant_id, student_id, guardian_id, is_primary) VALUES ($1, $2, $3, true)`,
        [tenantId, studentOneId, guardianId]
    );

    const detail = await call(studentsApi.GET, 'GET', 'TenantAdmin', adminUserId, {
        search: `?studentId=${studentOneId}`,
    });
    assert.equal(detail.data.enrollments[0].subjects.length, 1);
    assert.equal(detail.data.feeSummary.totalFee, 5000);
});

test('Scenario 4 & 5: Add Statistics (₹6,000) to existing enrollment & reject duplicate Algebra', async () => {
    const stats = mathSubjects.find(s => s.name === 'Statistics')!;
    const algebra = mathSubjects.find(s => s.name === 'Algebra')!;

    // Scenario 5: duplicate subject rejected
    const dup = await call(studentSubjectsApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: { enrollmentId: studentThreeEnrollmentId, subjectIds: [algebra.subjectId] },
    });
    assert.equal(dup.status, 409);

    // Scenario 4: add Statistics
    const addRes = await call(studentSubjectsApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: { enrollmentId: studentThreeEnrollmentId, subjectIds: [stats.subjectId] },
    });
    assert.equal(addRes.status, 201);
    assert.equal(addRes.data.addedTotal, 6000);

    const detail = await call(studentsApi.GET, 'GET', 'TenantAdmin', adminUserId, {
        search: `?studentId=${studentThreeId}`,
    });
    assert.equal(detail.data.enrollments[0].subjects.length, 4);
    assert.equal(detail.data.feeSummary.totalFee, 23000);
    assert.equal(detail.data.invoices.length, 4);
});

test('Scenario 6: Changing course subject fee after enrollment does not alter historical snapshots or invoices', async () => {
    const updRes = await call(coursesApi.PUT, 'PUT', 'TenantAdmin', adminUserId, {
        body: {
            courseId: mathCourseId,
            title: 'Advanced Mathematics',
            code: 'MATH-ADV',
            category: 'Tuition',
            branchId,
            durationMonths: 12,
            tuitionAmount: 33000,
            billingPeriod: 'annual',
            isActive: true,
            subjects: [
                { name: 'Algebra', feeAmount: 8000 }, // increased from 5000
                { name: 'Geometry', feeAmount: 5000 },
                { name: 'Trigonometry', feeAmount: 7000 },
                { name: 'Statistics', feeAmount: 6000 },
                { name: 'Calculus', feeAmount: 7000 },
            ],
        },
    });
    assert.equal(updRes.status, 200);

    const detail = await call(studentsApi.GET, 'GET', 'TenantAdmin', adminUserId, {
        search: `?studentId=${studentThreeId}`,
    });
    const algebraSnap = detail.data.enrollments[0].subjects.find((s: Json) => s.subjectName === 'Algebra');
    assert.equal(algebraSnap.subjectFee, 5000); // Snapshot preserved!
    assert.equal(detail.data.feeSummary.totalFee, 23000);
});

test('Scenario 7: Partial installment payment updates balances accurately', async () => {
    const invs = await call(studentsApi.GET, 'GET', 'TenantAdmin', adminUserId, {
        search: `?studentId=${studentThreeId}`,
    });
    const firstInv = invs.data.invoices.find((i: Json) => i.designation.includes('Installment 1'));
    assert.ok(firstInv);
    studentThreeFirstInvoiceId = firstInv.invoiceId;

    const payRes = await call(paymentsApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        key: `pay-${randomUUID()}`,
        body: {
            invoiceId: studentThreeFirstInvoiceId,
            amount: 2000,
            paymentMethod: 'UPI',
            paymentReference: 'UPI-PARTIAL-01',
        },
    });
    assert.equal(payRes.status, 200);

    const afterPay = await call(studentsApi.GET, 'GET', 'TenantAdmin', adminUserId, {
        search: `?studentId=${studentThreeId}`,
    });
    assert.equal(afterPay.data.feeSummary.paidAmount, 2000);
    assert.equal(afterPay.data.feeSummary.balanceAmount, 21000);
});

test('Scenario 8: Subject withdrawal preserves history and posts credit without altering existing invoices', async () => {
    const beforeDetail = await call(studentsApi.GET, 'GET', 'TenantAdmin', adminUserId, {
        search: `?studentId=${studentThreeId}`,
    });
    const geom = beforeDetail.data.enrollments[0].subjects.find((s: Json) => s.subjectName === 'Geometry');
    assert.ok(geom);

    const wRes = await call(studentSubjectsApi.PUT, 'PUT', 'TenantAdmin', adminUserId, {
        body: {
            action: 'withdraw',
            enrollmentSubjectId: geom.enrollmentSubjectId,
            reason: 'Schedule conflict',
            refundAmount: 5000,
            approveImmediately: true,
        },
    });
    assert.equal(wRes.status, 200);
    assert.equal(wRes.data.status, 'withdrawn');
    assert.equal(wRes.data.withdrawalStatus, 'approved');
    assert.equal(wRes.data.creditBalance, 5000);

    const afterDetail = await call(studentsApi.GET, 'GET', 'TenantAdmin', adminUserId, {
        search: `?studentId=${studentThreeId}`,
    });
    const geomAfter = afterDetail.data.enrollments[0].subjects.find((s: Json) => s.subjectName === 'Geometry');
    assert.equal(geomAfter.status, 'withdrawn');
    assert.equal(geomAfter.withdrawalReason, 'Schedule conflict');
    // Existing invoices & paid amount remain untouched
    assert.equal(afterDetail.data.feeSummary.paidAmount, 2000);
    assert.equal(afterDetail.data.creditBalance, 5000);
});

test('Scenario 9 & 10: Guardian Portal shows multiple children and multi-course payment isolation + subject reports', async () => {
    // Enroll Student 3 (Bhavya) in a second course (Physics: Mechanics ₹7,000 only)
    const mechanics = physicsSubjects.find(s => s.name === 'Mechanics')!;
    const addCourse = await call(studentsApi.POST, 'POST', 'TenantAdmin', adminUserId, {
        body: {
            action: 'add-course',
            studentId: studentThreeId,
            branchId,
            courseId: physicsCourseId,
            batchId: physicsBatchId,
            enrollmentDate: '2026-06-15',
            feeStatus: 'pending',
            subjectIds: [mechanics.subjectId],
        },
    });
    assert.equal(addCourse.status, 201);

    // Guardian Portal checks both children
    const portalRes = await call(portalApi.GET, 'GET', 'Guardian', guardianUserId);
    assert.equal(portalRes.status, 200);
    assert.equal(portalRes.data.wards.length, 2);

    const bhavya = portalRes.data.wards.find((w: Json) => w.id === studentThreeId);
    const chirag = portalRes.data.wards.find((w: Json) => w.id === studentOneId);
    assert.equal(bhavya.courses.length, 2);
    const bhavyaMath = bhavya.courses.find((c: Json) => c.courseId === mathCourseId);
    const bhavyaPhy = bhavya.courses.find((c: Json) => c.courseId === physicsCourseId);
    assert.equal(bhavyaMath.subjects.length, 4);
    assert.equal(bhavyaMath.paidAmount, 2000);
    assert.equal(bhavyaPhy.subjects.length, 1);
    assert.equal(bhavyaPhy.totalFee, 7000);
    assert.equal(bhavyaPhy.paidAmount, 0); // Payment on Math did not affect Physics!

    assert.equal(chirag.courses.length, 1);
    assert.equal(chirag.courses[0].subjects.length, 1);
    assert.equal(chirag.courses[0].totalFee, 5000);

    // Invoices include subject line items
    const invRes = await call(invoicesApi.GET, 'GET', 'TenantAdmin', adminUserId);
    assert.equal(invRes.status, 200);
    assert.ok(invRes.data.invoices.some((i: Json) => Array.isArray(i.items) && i.items.some((it: Json) => it.subjectId)));

    // Reports include subject-wise analytics
    const repRes = await call(reportsApi.GET, 'GET', 'TenantAdmin', adminUserId, { search: '?type=subjects' });
    assert.equal(repRes.status, 200);
    const algReport = repRes.data.find((r: Json) => r.subjectName === 'Algebra');
    assert.ok(algReport);
    assert.equal(algReport.activeEnrollments, 3);
});
