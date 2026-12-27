/** Tournament Management (API: /tournaments, /tournaments/matches, /entries, /teams, /expenses, /report). */
import { useSession } from '@/lib/session';

/** Academy admins and branch managers manage tournaments; front desk registers students; coaches draft results. */
export function useTournamentManager() {
    const session = useSession();
    const role = session?.session?.role;
    return Boolean(session?.user?.isPlatformAdmin) || role === 'TenantAdmin' || role === 'BranchManager';
}

export type DisplayStatus = 'draft' | 'upcoming' | 'registration_open' | 'ongoing' | 'completed' | 'cancelled';

export interface Tournament {
    tournamentId: string; code: string | null; title: string; branchId: string | null; branchName: string | null; discipline: string | null;
    tournamentType: 'individual' | 'team'; ageGroup: string | null; skillLevel: string | null; startDate: string; endDate: string;
    registrationStart: string | null; registrationDeadline: string | null; venue: string | null; capacity: number | null; entryFee: number;
    description: string | null; notes: string | null; status: 'scheduled' | 'completed' | 'cancelled'; isDraft: boolean; winner: string | null;
    displayStatus: DisplayStatus; matches: number; completedMatches: number; entries: number; pending: number; teams: number; placesTaken: number; canEdit: boolean;
}

export interface TournamentDetail extends Tournament {
    today: string;
    fees: { invoiced: number; collected: number; outstanding: number };
    expensesTotal: number;
}

export interface MatchPlayer { matchId: string; studentId: string; name: string; enrollmentNumber: string; side: 'a' | 'b' | null; participationStatus: string }
export interface Match {
    matchId: string; title: string; matchType: string | null; matchDate: string; startTime: string | null; endTime: string | null; venue: string | null;
    facilityId: string | null; facilityName: string | null; teamAId: string | null; teamAName: string | null; teamBId: string | null; teamBName: string | null;
    status: 'scheduled' | 'completed' | 'cancelled'; resultStatus: 'draft' | 'confirmed' | null; scoreA: string | null; scoreB: string | null;
    winnerSide: 'a' | 'b' | 'draw' | null; winnerStudentId: string | null; winnerStudentName: string | null; description: string | null;
    nextMatchId: string | null; nextMatchTitle: string | null; nextSlot: 'a' | 'b' | null; participants: MatchPlayer[];
}

export interface Entry {
    studentId: string; entryNo: number | null; entryId: string | null; name: string; enrollmentNumber: string; branchName: string | null;
    teamId: string | null; teamName: string | null; entryStatus: 'pending' | 'approved' | 'rejected' | 'cancelled'; registeredAt: string;
    reviewedAt: string | null; reviewNote: string | null; sport: string | null;
    payment: { status: string; total?: number; paid?: number; balance?: number; invoiceNumber?: string };
}

export interface Candidate {
    studentId: string; name: string; enrollmentNumber: string; branchName: string | null; batches: string | null; sports: string | null; levels: string | null;
    entryStatus: string | null; eligible: boolean; reason: string | null; ageAtStart: number | null;
    /** Wizard candidates only: the batches and programs the student is enrolled in */
    batchIds?: string[]; courseIds?: string[];
}

export const STATUS_META: Record<DisplayStatus, { label: string; tone: 'green' | 'amber' | 'red' | 'slate' | 'blue' | 'accent' }> = {
    draft: { label: 'Draft', tone: 'slate' },
    upcoming: { label: 'Upcoming', tone: 'blue' },
    registration_open: { label: 'Registration Open', tone: 'green' },
    ongoing: { label: 'Ongoing', tone: 'amber' },
    completed: { label: 'Completed', tone: 'accent' },
    cancelled: { label: 'Cancelled', tone: 'red' },
};

export const MATCH_TYPES: Array<{ id: string; label: string }> = [
    { id: 'league', label: 'League' }, { id: 'round', label: 'Round' }, { id: 'quarter_final', label: 'Quarter-Final' },
    { id: 'semi_final', label: 'Semi-Final' }, { id: 'final', label: 'Final' }, { id: 'friendly', label: 'Friendly' },
];
export const matchTypeLabel = (id: string | null) => MATCH_TYPES.find(m => m.id === id)?.label ?? (id && id !== 'other' ? id : 'Match');

export const ENTRY_TONE: Record<string, 'green' | 'amber' | 'red' | 'slate'> = { approved: 'green', pending: 'amber', rejected: 'red', cancelled: 'slate' };
export const PAYMENT_LABEL: Record<string, { label: string; tone: 'green' | 'amber' | 'red' | 'slate' | 'blue' }> = {
    paid: { label: 'Paid', tone: 'green' }, partially_paid: { label: 'Part paid', tone: 'amber' }, pending: { label: 'Unpaid', tone: 'red' },
    not_required: { label: 'No fee', tone: 'slate' }, not_invoiced: { label: 'On approval', tone: 'slate' }, void: { label: 'Voided', tone: 'slate' },
};

export function time12(t: string | null | undefined) {
    if (!t) return '';
    const [h, m] = t.split(':').map(Number);
    return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}
export function dateLabel(d: string | null | undefined) {
    if (!d) return '—';
    return new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
