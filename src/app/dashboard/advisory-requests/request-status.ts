export type RequestStatusFilter = 'all' | 'pending' | 'cancelled' | 'confirmed';
export type RequestCategory = 'advisory' | 'absence';
export type NormalizedRequestStatus = Exclude<RequestStatusFilter, 'all'> | 'unknown';

export function normalizeAbsenceDateRange(request: {
    fromDate?: unknown;
    toDate?: unknown;
    absenceDate?: unknown;
}) {
    const firstDate = [request.fromDate, request.absenceDate].find(
        (value): value is string => typeof value === 'string' && Boolean(value.trim())
    );
    const fromDate = firstDate?.trim() ?? '';
    const toDate = typeof request.toDate === 'string' && request.toDate.trim() ? request.toDate.trim() : fromDate;
    if (!fromDate) return null;
    return { fromDate: fromDate.slice(0, 10), toDate: toDate.slice(0, 10) };
}

export function normalizedStatus(category: RequestCategory, status: string): NormalizedRequestStatus {
    if (category === 'advisory') {
        if (status === 'requested') return 'pending';
        if (status === 'cancelled') return 'cancelled';
        if (status === 'confirmed') return 'confirmed';
    } else {
        if (status === 'submitted') return 'pending';
        if (status === 'rejected') return 'cancelled';
        if (status === 'approved') return 'confirmed';
    }
    return 'unknown';
}

export function filterRequestsByStatus<T extends { status: string }>(
    records: T[],
    category: RequestCategory,
    filter: RequestStatusFilter
): T[] {
    if (filter === 'all') return records;
    return records.filter(record => normalizedStatus(category, record.status) === filter);
}

export function countRequestsByStatus<T extends { status: string }>(records: T[], category: RequestCategory) {
    return {
        all: records.length,
        pending: records.filter(record => normalizedStatus(category, record.status) === 'pending').length,
        cancelled: records.filter(record => normalizedStatus(category, record.status) === 'cancelled').length,
        confirmed: records.filter(record => normalizedStatus(category, record.status) === 'confirmed').length,
    };
}
