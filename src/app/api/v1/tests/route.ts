import { NextRequest } from 'next/server';
import { callFn, withTransaction } from '@/lib/db/db';
import { authorize } from '@/lib/api/context';
import { ok, fail, problem } from '@/lib/api/respond';
import { batchInScope, staffScope } from '@/lib/api/scope';

/**
 * Tests: schedule tests for a batch across course subjects — branch-scoped
 */
export async function GET(req: NextRequest) {
    const context = await authorize(req, 'academics.read');
    if (context instanceof Response) return context;
    try {
        await callFn('academics.fn_tests_auto_complete', context.tenantId);
        const tests = await callFn<Array<{ batchId: string }>>('academics.fn_test_list', context.tenantId, context.branchId);
        const scope = await staffScope(context);
        return ok(context, scope ? tests.filter(t => scope.batchIds.includes(t.batchId)) : tests);
    } catch (err) {
        return fail(err, context, req);
    }
}

export async function POST(req: NextRequest) {
    const context = await authorize(req, 'tests.write');
    if (context instanceof Response) return context;
    try {
        const { batchId, title, testType, testDate, subjects, startTime, endTime } = await req.json();
        if (!batchId || !title || !testDate || !Array.isArray(subjects)) {
            return problem(context, req, 400, 'Validation Error', 'batchId, title, testDate and subjects are required.');
        }
        const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
        if (!startTime || !endTime || !TIME.test(startTime) || !TIME.test(endTime)) {
            return problem(context, req, 400, 'Validation Error', 'Start time and end time are required (HH:MM).');
        }
        if (endTime <= startTime) {
            return problem(context, req, 400, 'Validation Error', 'End time must be after the start time.');
        }
        if (!(await batchInScope(context, batchId))) {
            return problem(context, req, 403, 'Forbidden', 'This batch belongs to another branch.');
        }
        const result = await withTransaction(async tx => {
            const [{ result: created }] = await tx.query<{ result: { success: boolean; testId: string } }>(
                'SELECT academics.fn_test_schedule($1, $2, $3, $4, $5, $6, $7) AS result',
                [context.tenantId, batchId, title, testType || null, testDate, JSON.stringify(subjects), context.actorId]);
            await tx.query('UPDATE academics.tests SET start_time = $1, end_time = $2 WHERE test_id = $3 AND tenant_id = $4',
                [startTime, endTime, created.testId, context.tenantId]);
            return created;
        });
        return ok(context, result, 201);
    } catch (err) {
        return fail(err, context, req);
    }
}
