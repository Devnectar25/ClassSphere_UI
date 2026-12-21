'use client';

import { amountInWords, card as docCard, cards, chip, field, fieldHtml, hero, note, openPrint, printShell, section, summary, type PrintBrand, type Tone } from '@/lib/print-theme';
import { receiptHtml, STATUS_LABEL, type DocContext } from '@/lib/fee-documents';
import { reportCardHtml } from '@/lib/report-card';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
    LayoutDashboard, CalendarCheck, Wallet, GraduationCap, CalendarDays, Music, Bell, Award,
    Download, Printer, CreditCard, ArrowLeft, Flame, Send, Calendar, CheckCircle, User, X, Building, Clock,
    ChevronLeft, ChevronRight, Check, AlertCircle, ShieldCheck, RefreshCw, Loader2, FileText, Zap,
    Megaphone, Info, AlertTriangle, Video, MapPin, Link2, Pin, MessageSquare,
    Trophy, Users, Package, Star, Medal, Dumbbell
 } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { api, formatDate, formatMoney, NOTIFICATIONS_EVENT } from '@/lib/api';
import StudentIdCard, { type StudentIdCardData } from '@/components/StudentIdCard';
import SignOutButton from '@/components/SignOutButton';
import NotificationCenter from '@/components/NotificationCenter';
import { useSession } from '@/lib/session';
import { gradeClass } from '@/lib/academy';
import { mapAcademyTypeToCategory } from '@/academy-categories/config';
import { localToday } from '@/lib/installments';

interface CourseInstallment {
    invoiceId: string;
    invoiceNumber: string;
    installmentNumber: number;
    designation: string;
    dueDate: string;
    amount: number;
    paidAmount: number;
    balanceAmount: number;
    originalAmount: number;
    creditApplied: number;
    carriedForward: number;
    pendingVerification: number;
    status: 'pending' | 'partially_paid' | 'paid' | 'overdue' | 'verification_pending' | 'failed';
    lateFeeAmount?: number;
    daysOverdue?: number;
    receiptNumber?: string;
    paymentMethod?: string;
    payments?: Array<{
        paymentId: string;
        amount: number;
        receiptNumber: string;
        paymentMethod: string;
        reference: string;
        status: string;
        createdAt: string;
    }>;
}

interface StudentCourseBreakdown {
    enrollmentId: string | null;
    enrollmentStatus: string | null;
    creditApplied: number;
    pendingVerification: number;
    feePlanPending: boolean;
    courseId: string;
    courseTitle: string;
    courseCode: string;
    batchId?: string;
    batchName?: string;
    branchId?: string;
    branchName?: string;
    totalFee: number;
    paidAmount: number;
    balanceAmount: number;
    advanceCredit: number;
    status: 'paid' | 'partially_paid' | 'pending' | 'overdue' | 'verification_pending';
    isFullyPaid?: boolean;
    finalInvoiceNumber?: string;
    finalInvoiceDate?: string;
    subjects?: Array<{
        enrollmentSubjectId: string;
        subjectId: string;
        subjectName: string;
        subjectFee: number;
        status: 'active' | 'withdrawn' | 'completed';
        withdrawalReason?: string | null;
    }>;
    installments: CourseInstallment[];
    payments: Array<{
        paymentId: string;
        receiptNumber: string;
        amount: number;
        paymentMethod: string;
        reference: string;
        status: string;
        paidAt: string;
        invoiceNumber: string;
        designation: string;
    }>;
}

interface Invoice {
    id: string; invoiceNumber: string; billingPeriod: string; designation: string; subtitle: string;
    amount: number; balance: number; late_fee_amount?: number; overdue_status?: string; days_overdue?: number; due_date?: string; paymentMethod: string; status: 'settled' | 'pending' | 'overdue' | 'waived' | 'in_grace'; receiptNumber: string;
}
interface Payment {
    paymentId: string; receiptNumber: string; paidAt: string; amount: number; paymentMethod: string;
    reference: string; status: string; invoiceNumber: string; designation: string; billingPeriod?: string;
}
interface TestResult {
    test: { testId: string; title: string; testType: string; testDate: string; batchName: string; courseTitle: string };
    subjects: Array<{ subjectId: string; name: string; maxMarks: number }>;
    maxTotal: number;
    summary: { classSize: number; averagePercentage: number | null; highestPercentage: number | null };
    result: {
        total: number | null; percentage: number | null; grade: string | null; rank: number | null;
        marks: Record<string, { marks: number | null; absent: boolean; grade: string | null; remarks: string | null }>;
    } | null;
}
interface Ward {
    id: string; name: string; preferredName: string; phone?: string | null; division: string; track: string; matriculationYear: string;
    enrollmentNumber?: string | null;
    academy?: { name: string; logoUrl: string | null; address: string | null; phone: string | null; email: string | null };
    standing: string; branchName: string | null; enrolledUnits: string; enrolledSubjects: string;
    practiceHours: number; practiceCohortDiff: string; practiceStreakDays: number; practiceSuite: { room: string; schedule: string };
    weeklyPractice: Array<{ day: string; shortDay: string; hours: number }>;
    practiceLogs?: Array<{ logId: string; date: string; hours: number; piece: string | null; notes: string | null }>;
    balance: number; nextDraftAmount: number; nextDraftDate: string; paymentMethod: string;
    attendanceRate: number; sessionsCompleted: number; sessionsTotal: number; excusedAbsences: number; absenceNote: string; nextClassTime: string;
    primaryMentor: { name: string; title: string; office: string; distinction: string; email: string | null } | null;
    featuredEvent: { eventId: string; title: string; date: string; venue: string; description: string; soloist: string; program: string; box: string; guaranteedSeats: number; seatsClaimed: boolean } | null;
    timetable: Array<{ id: string; day: string; dateNum: number; time: string; studio: string; subject: string; faculty: string; type: string }>;
    distinctions: Array<{ id: string; title: string; issuer: string; grade: string; type: 'gold' | 'primary'; photoUrl?: string | null; bannerUrl?: string | null }>;
    invoices: Invoice[];
    payments: Payment[];
    courses?: StudentCourseBreakdown[];
    creditBalance?: number;
    attendanceHistory: Array<{ date: string; batch: string; status: string; remarks: string | null }>;
    testResults: TestResult[];
    scheduledTests?: Array<{
        testId: string;
        title: string;
        testType: string;
        testDate: string;
        batchName: string;
        courseTitle: string;
        subjects: Array<{ name: string; maxMarks: number }>;
        state: 'upcoming' | 'awaiting_results';
    }>;
    idCard?: StudentIdCardData | null;
    /** Sports / activity modules: teams, fixtures & events (last 60 and next 90 days), memberships, skill reports, equipment */
    activities?: WardActivities;
}
interface WardActivities {
    teams: Array<{ name: string; discipline: string | null; position: string | null; jerseyNumber: number | null; isCaptain: boolean; coach: string | null }>;
    events: Array<{
        eventId: string; kind: string; title: string; date: string; startTime: string | null; venue: string | null; status: string;
        opponent: string | null; score: string | null; result: string | null; myResult: string | null;
    }>;
    memberships: Array<{ planName: string; startDate: string; endDate: string; status: 'active' | 'expiring' | 'expired' | 'upcoming' | 'paused' | 'cancelled' | string; amount: number; daysLeft: number | null }>;
    assessments: Array<{ title: string; date: string; overallScore: number | null; level: string | null; result: string | null; scores: Array<{ skill: string; score: number | null }> }>;
    equipment: Array<{ name: string; quantity: number; issuedOn: string; dueOn: string | null }>;
}
const hasAnyActivity = (a?: WardActivities) => Boolean(a && (a.teams.length || a.events.length || a.memberships.length || a.assessments.length || a.equipment.length));
interface Household {
    guardianId: string; householdId: string; academicSession: string; guardianName: string; guardianEmail: string;
    organizationName: string; academyType: string; currency: string; logoUrl: string | null;
    notices: PortalNotice[];
    advisoryRequests: AdvisoryRequest[];
    absenceRequests?: ParentAbsenceRequest[];
    achievementBoard: Array<{ achievementId: string; studentName: string; title: string; level: string; awardDate: string; issuer: string; photoUrl?: string | null; bannerUrl?: string | null }>;
    wards: Ward[];
}

interface ParentAbsenceRequest {
    requestId: string;
    studentId: string;
    fromDate: string;
    toDate: string;
    reason: string;
    makeupRequested?: boolean;
    status: 'submitted' | 'approved' | 'rejected' | string;
    createdAt: string;
}

interface AdvisoryRequest {
    bookingId: string;
    studentId: string;
    studentName: string;
    mentorName: string | null;
    slotAt: string;
    topic: string;
    status: 'requested' | 'confirmed' | 'cancelled' | string;
    createdAt: string;
}

interface PortalNotice {
    noticeId: string; title: string; content: string; noticeType?: string; priority: string; publishedAt: string; isPinned: boolean; branchName: string;
    eventStartAt?: string | null; eventEndAt?: string | null; venue?: string | null; meetingLink?: string | null;
}

/** How each notice type looks to parents, so a notice, an alert or an event can be told apart at a glance. */
const NOTICE_TYPES: Record<string, { label: string; icon: React.ElementType; accent: string; tile: string; pill: string; detail: string }> = {
    announcement: { label: 'Announcement', icon: Megaphone, accent: 'border-l-indigo-500', tile: 'bg-indigo-50 text-indigo-600', pill: 'bg-indigo-50 text-indigo-700 border-indigo-200', detail: 'bg-indigo-50/60 border-indigo-100' },
    notice: { label: 'Notice', icon: Info, accent: 'border-l-sky-500', tile: 'bg-sky-50 text-sky-600', pill: 'bg-sky-50 text-sky-700 border-sky-200', detail: 'bg-sky-50/60 border-sky-100' },
    alert: { label: 'Alert', icon: AlertTriangle, accent: 'border-l-red-500', tile: 'bg-red-50 text-red-600', pill: 'bg-red-50 text-red-700 border-red-200', detail: 'bg-red-50/60 border-red-100' },
    event: { label: 'Event', icon: Calendar, accent: 'border-l-emerald-500', tile: 'bg-emerald-50 text-emerald-600', pill: 'bg-emerald-50 text-emerald-700 border-emerald-200', detail: 'bg-emerald-50/60 border-emerald-100' },
    meeting: { label: 'Meeting', icon: Video, accent: 'border-l-violet-500', tile: 'bg-violet-50 text-violet-600', pill: 'bg-violet-50 text-violet-700 border-violet-200', detail: 'bg-violet-50/60 border-violet-100' },
};
const noticeStyle = (type?: string) => NOTICE_TYPES[type ?? 'notice'] ?? NOTICE_TYPES.notice;
const formatDateTime = (v: string) => new Date(v).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

type Page = 'overview' | 'id-card' | 'attendance' | 'fees' | 'results' | 'timetable' | 'practice' | 'notices' | 'achievements' | 'activities' | 'advisory'
    | 'matches' | 'tournaments' | 'progress' | 'membership' | 'equipment';
type ModalKind = 'practice' | 'absence' | 'advisory' | 'pay' | null;

const PAGES: Array<{ id: Page; label: string; icon: React.ElementType }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'id-card', label: 'ID Card', icon: CreditCard },
    { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
    { id: 'fees', label: 'Fees & Payments', icon: Wallet },
    { id: 'results', label: 'Test Results', icon: GraduationCap },
    { id: 'timetable', label: 'Timetable', icon: CalendarDays },
    { id: 'practice', label: 'Practice Log', icon: Music },
    { id: 'notices', label: 'Notices', icon: Bell },
    { id: 'achievements', label: 'Achievements', icon: Award },
    // Label follows the academy type (see activitiesLabel); hidden when no child has any activity
    { id: 'activities', label: 'Activities', icon: Trophy },
    { id: 'advisory', label: 'Advisory Requests', icon: MessageSquare },
    // Sports academies only (see SPORTS_MENU)
    { id: 'matches', label: 'Team & Matches', icon: Trophy },
    { id: 'tournaments', label: 'Tournaments', icon: Medal },
    { id: 'progress', label: 'Progress', icon: Star },
    { id: 'membership', label: 'Membership', icon: ShieldCheck },
    { id: 'equipment', label: 'Equipment', icon: Package },
];
const PORTAL_PAGES: Page[] = PAGES.map(p => p.id);
const SPORTS_ONLY: Page[] = ['matches', 'tournaments', 'progress', 'membership', 'equipment'];
/** Menu of a sports academy's parent portal, in the order parents use it. Test Results is added only when there are tests. */
const SPORTS_MENU: Page[] = ['overview', 'timetable', 'attendance', 'matches', 'tournaments', 'progress', 'achievements', 'membership', 'fees', 'equipment', 'notices', 'advisory', 'id-card', 'practice'];
const SPORTS_LABELS: Partial<Record<Page, string>> = { timetable: 'Training Schedule', practice: 'Training Log', advisory: 'Requests', results: 'Test Results' };

const ATTENDANCE_STYLE: Record<string, string> = {
    present: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    late: 'bg-amber-50 text-amber-700 border-amber-200',
    excused: 'bg-sky-50 text-sky-700 border-sky-200',
    absent: 'bg-red-50 text-red-700 border-red-200',
};
const PAYMENT_METHODS = ['Card', 'UPI', 'BankWire'];
const REQUESTS_PER_PAGE = 4;
const card = 'bg-white rounded-xl border border-slate-200 p-4';
const eyebrow = 'text-[10px] uppercase tracking-wider text-slate-500 font-semibold';
const th = 'text-left text-[11px] uppercase text-slate-500';

const escapeHtml = (value: unknown) => String(value ?? '—').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// Staff preview a specific household with ?guardianId=…; guardians see their own
const guardianId = () => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('guardianId'));
const fetchHousehold = () => {
    const id = guardianId();
    return api<Household>(`/portal${id ? `?guardianId=${encodeURIComponent(id)}` : ''}`);
};

function loadRazorpayScript(): Promise<boolean> {
    return new Promise((resolve) => {
        if (typeof window === 'undefined') return resolve(false);
        if ((window as any).Razorpay) return resolve(true);
        const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
        if (existing) {
            existing.addEventListener('load', () => resolve(true));
            existing.addEventListener('error', () => resolve(false));
            return;
        }
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
    });
}

/** Header details of printed documents: the academy of this child (branch address when it has one). */
function portalBrand(household: Household, ward?: Ward | null): PrintBrand {
    return ward?.academy ? { ...ward.academy } : { name: household.organizationName || 'Academy', logoUrl: household.logoUrl };
}

/** A titled row of cards that slides sideways; a round arrow sits on each edge while there are more cards that way. */
function CardSlider({ title, label, children }: { title: string; label: string; children: React.ReactNode }) {
    const row = useRef<HTMLDivElement>(null);
    const [more, setMore] = useState({ left: false, right: false });
    const measure = useCallback(() => {
        const el = row.current;
        if (!el) return;
        const left = el.scrollLeft > 4;
        const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
        setMore(m => (m.left === left && m.right === right ? m : { left, right }));
    }, []);
    const count = React.Children.count(children);
    useEffect(() => {
        const el = row.current;
        if (!el) return;
        const observer = new ResizeObserver(measure); // reports once on start, then on every resize
        observer.observe(el);
        return () => observer.disconnect();
    }, [measure, count]);
    const move = (direction: 1 | -1) => {
        const el = row.current;
        const step = (el?.firstElementChild as HTMLElement | null)?.offsetWidth;
        if (el && step) el.scrollBy({ left: direction * (step + 16), behavior: 'smooth' });
    };
    // Centred on the cards (the row has 1rem of space below them for the shadow)
    const arrow = 'absolute top-[calc(50%-0.5rem)] -translate-y-1/2 z-10 h-10 w-10 rounded-full bg-white text-[#1e3a8a] ring-1 ring-slate-200 shadow-[0_6px_18px_-4px_rgba(15,23,42,0.35)] flex items-center justify-center cursor-pointer transition hover:bg-[#1e3a8a] hover:text-white hover:ring-[#1e3a8a]';
    return (
        <>
            <div className={eyebrow}>{title}</div>
            <div className="relative mt-3 -mb-2">
                {more.left && <button type="button" onClick={() => move(-1)} aria-label={`Previous ${label}`} className={`${arrow} -left-3`}><ChevronLeft size={20} /></button>}
                <div ref={row} onScroll={measure} role="group" aria-label={label} tabIndex={0}
                    className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:snap-start [&>*]:shrink-0 [&>*]:w-[88%] sm:[&>*]:w-[calc((100%-1rem)/1.6)] lg:[&>*]:w-[calc((100%-2rem)/2.5)]">
                    {children}
                </div>
                {more.right && <button type="button" onClick={() => move(1)} aria-label={`Next ${label}`} className={`${arrow} -right-3`}><ChevronRight size={20} /></button>}
            </div>
        </>
    );
}

/** One achievement: the whole banner (3:1, never cropped) or a pattern, then photo, name, title and level in one row. */
function AchievementTile({ title, photoUrl, bannerUrl, meta, footer, date, tone, onView }: {
    title: string; photoUrl?: string | null; bannerUrl?: string | null; meta: Array<string | null | undefined>; footer: string; date?: string | null;
    tone: 'gold' | 'navy'; onView: (src: string) => void;
}) {
    const gold = tone === 'gold';
    const accent = gold ? '#F59E0B' : '#1E3A8A';
    return (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.06),0_8px_24px_-16px_rgba(15,23,42,0.25)] flex flex-col">
            {bannerUrl ? (
                <div className="relative block w-full aspect-[3/1] overflow-hidden bg-slate-900">
                    {/* Blurred copy fills the frame; the banner itself is shown whole */}
                    {/* eslint-disable-next-line @next/next/no-img-element -- uploaded banner is a data URL */}
                    <img src={bannerUrl} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover scale-110 blur-md opacity-60" />
                    {/* eslint-disable-next-line @next/next/no-img-element -- uploaded banner is a data URL */}
                    <img src={bannerUrl} alt="" className="relative h-full w-full object-contain" />
                </div>
            ) : (
                <div className="relative w-full aspect-[3/1] overflow-hidden"
                    style={{ background: `repeating-linear-gradient(135deg, rgba(255,255,255,0.08) 0 12px, transparent 12px 24px), linear-gradient(135deg, ${accent}, ${accent}B3)` }}>
                    <Award size={72} className="absolute -right-2 -bottom-3 rotate-[-12deg] text-white/15" />
                </div>
            )}
            <div className="flex items-center gap-3 px-4 py-3.5 flex-1">
                {photoUrl ? (
                    <button type="button" onClick={() => onView(photoUrl)} aria-label={`View photo: ${title}`}
                        className="h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 border-white bg-slate-200 shadow ring-1 ring-slate-200 cursor-zoom-in">
                        {/* eslint-disable-next-line @next/next/no-img-element -- uploaded photo is a data URL */}
                        <img src={photoUrl} alt={footer} className="h-full w-full object-cover" style={{ objectPosition: 'center 20%' }} />
                    </button>
                ) : (
                    <div className="h-12 w-12 shrink-0 rounded-full flex items-center justify-center text-white text-base font-extrabold shadow"
                        style={{ background: `linear-gradient(135deg, ${accent}, ${accent}CC)` }}>
                        {footer.trim().charAt(0).toUpperCase()}
                    </div>
                )}
                <div className="min-w-0 flex-1">
                    <div className="text-[11.5px] font-semibold text-slate-500 truncate">{footer}</div>
                    <div className="font-extrabold text-[14.5px] text-slate-900 leading-snug line-clamp-2" title={title}>{title}</div>
                </div>
                {meta[0] && <span className={`self-start shrink-0 max-w-[40%] truncate px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${gold ? 'bg-amber-100 text-amber-800' : 'bg-indigo-50 text-indigo-700'}`}>{meta[0]}</span>}
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-2 text-[11px] text-slate-500">
                <span className="truncate inline-flex items-center gap-1">{meta[1] ? <><Award size={12} /> {meta[1].replace(/^by /, '')}</> : null}</span>
                {date && <span className="whitespace-nowrap">{date}</span>}
            </div>
        </div>
    );
}

export default function ParentPortalPage() {
    const session = useSession();
    const [household, setHousehold] = useState<Household | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [wardId, setWardId] = useState<string | null>(null);
    const [page, setPage] = useState<Page>('overview');
    const [attendancePage, setAttendancePage] = useState(1);
    const [timetablePage, setTimetablePage] = useState(1);
    const [practicePage, setPracticePage] = useState(1);
    const [noticeFilter, setNoticeFilter] = useState<string>('all');
    const [modal, setModal] = useState<ModalKind>(null);
    const [requestCategory, setRequestCategory] = useState<'advisory' | 'absence'>('advisory');
    const [requestStatusFilter, setRequestStatusFilter] = useState<'all' | 'pending' | 'confirmed' | 'cancelled'>('all');
    const [requestPage, setRequestPage] = useState(1);
    const [highlightedAbsenceRequestId, setHighlightedAbsenceRequestId] = useState<string | null>(null);
    const handledAbsenceDeepLink = useRef<string | null>(null);

    // Pay Modal state
    const [payTarget, setPayTarget] = useState<{
        type: 'installment' | 'course';
        installment?: CourseInstallment;
        course: StudentCourseBreakdown;
    } | null>(null);
    const [payAmount, setPayAmount] = useState<string>('');
    const [isProcessingPay, setIsProcessingPay] = useState(false);
    const [payError, setPayError] = useState<string | null>(null);

    const [toast, setToast] = useState<string | null>(null);
    const [photoView, setPhotoView] = useState<{ src: string; title: string } | null>(null);

    // Invoice viewing state
    const [viewingFinalInvoiceCourse, setViewingFinalInvoiceCourse] = useState<StudentCourseBreakdown | null>(null);
    const [viewingInstallmentInvoice, setViewingInstallmentInvoice] = useState<{ inst: CourseInstallment; course: StudentCourseBreakdown } | null>(null);

    const showToast = useCallback((msg: string) => {
        setToast(msg);
        setTimeout(() => setToast(null), 5000);
    }, []);

    const reloadData = async () => {
        try {
            const data = await fetchHousehold();
            setHousehold(data);
        } catch (err) {
            console.error('[Portal reload failed]', err);
        }
    };

    useEffect(() => {
        let active = true;
        const refresh = () => fetchHousehold()
            .then(data => { if (active) setHousehold(data); })
            .catch((err: Error) => { if (active) setLoadError(err.message); });
        void refresh();
        const interval = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 30_000);
        window.addEventListener('focus', refresh);
        // A new notification (notice, result, payment, absence…) means the household data changed: refetch now
        window.addEventListener(NOTIFICATIONS_EVENT, refresh);
        return () => {
            active = false;
            window.clearInterval(interval);
            window.removeEventListener('focus', refresh);
            window.removeEventListener(NOTIFICATIONS_EVENT, refresh);
        };
    }, []);

    // Deep links from notifications: /portal?page=fees opens that section
    const searchParams = useSearchParams();
    const requestedPage = searchParams.get('page');
    const [appliedPageParam, setAppliedPageParam] = useState<string | null>(null);
    if (requestedPage !== appliedPageParam) {
        // Adjusting state while rendering (React's pattern for reacting to a changed input, no extra effect)
        setAppliedPageParam(requestedPage);
        if (requestedPage && PORTAL_PAGES.includes(requestedPage as Page)) setPage(requestedPage as Page);
    }

    useEffect(() => {
        if (!household) return;
        const params = new URLSearchParams(window.location.search);
        const requestId = params.get('absenceRequestId');
        if (!requestId || handledAbsenceDeepLink.current === requestId) return;
        const requestedStudentId = params.get('studentId');
        const request = household.absenceRequests?.find(item => item.requestId === requestId
            && (!requestedStudentId || item.studentId === requestedStudentId));
        if (!request) return;
        handledAbsenceDeepLink.current = requestId;
        setWardId(request.studentId);
        setPage('advisory');
        setRequestCategory('absence');
        setRequestStatusFilter('all');
        const requestIndex = (household.absenceRequests ?? []).filter(item => item.studentId === request.studentId).findIndex(item => item.requestId === request.requestId);
        setRequestPage(Math.floor(Math.max(requestIndex, 0) / REQUESTS_PER_PAGE) + 1);
        setHighlightedAbsenceRequestId(request.requestId);
    }, [household]);

    useEffect(() => {
        const openRequest = async (event: Event) => {
            const detail = (event as CustomEvent<{ requestId?: string; studentId?: string }>).detail;
            if (!detail?.requestId) return;
            try {
                const latest = await fetchHousehold();
                setHousehold(latest);
                const request = latest.absenceRequests?.find(item => item.requestId === detail.requestId
                    && (!detail.studentId || item.studentId === detail.studentId));
                if (!request) return;
                handledAbsenceDeepLink.current = request.requestId;
                setWardId(request.studentId);
                setPage('advisory');
                setRequestCategory('absence');
                setRequestStatusFilter('all');
                const requestIndex = (latest.absenceRequests ?? []).filter(item => item.studentId === request.studentId).findIndex(item => item.requestId === request.requestId);
                setRequestPage(Math.floor(Math.max(requestIndex, 0) / REQUESTS_PER_PAGE) + 1);
                setHighlightedAbsenceRequestId(request.requestId);
            } catch (err) {
                console.error('[Portal absence request navigation failed]', err);
            }
        };
        window.addEventListener('portal-absence-request', openRequest);
        return () => window.removeEventListener('portal-absence-request', openRequest);
    }, []);

    useEffect(() => {
        if (page !== 'advisory' || requestCategory !== 'absence' || !highlightedAbsenceRequestId) return;
        const timeout = window.setTimeout(() => {
            document.getElementById(`absence-request-${highlightedAbsenceRequestId}`)
                ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 100);
        return () => window.clearTimeout(timeout);
    }, [page, requestCategory, wardId, highlightedAbsenceRequestId]);

    // Pre-load Razorpay checkout script
    useEffect(() => {
        void loadRazorpayScript();
    }, []);

    const action = async (payload: Record<string, unknown>) => {
        try {
            const data = await api<{ message: string }>('/portal', {
                method: 'POST',
                headers: { 'Idempotency-Key': crypto.randomUUID() },
                body: JSON.stringify({ ...payload, guardianId: guardianId() }),
            });
            showToast(data.message);
            setModal(null);
            setHousehold(await fetchHousehold());
        } catch (err) {
            showToast((err as Error).message);
        }
    };

    const isStaffPreview = session?.session.role !== 'Guardian';

    if (!household) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
                <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-md w-full shadow-lg text-center space-y-4">
                    <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
                        <User size={24} />
                    </div>
                    <div>
                        <h2 className="text-base font-bold text-slate-900">Parent Portal Notice</h2>
                        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                            {loadError ?? 'Loading your family portal…'}
                        </p>
                    </div>
                    <div className="pt-2 flex flex-col gap-2">
                        <Link
                            href="/dashboard"
                            className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors inline-block text-center shadow-xs"
                        >
                            Return to Dashboard
                        </Link>
                        <Link
                            href="/dashboard/guardians"
                            className="w-full py-2.5 px-4 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors inline-block text-center"
                        >
                            Manage Guardians & Students
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    const ward = household.wards.find(w => w.id === wardId) ?? household.wards[0];
    const money = (value: number) => formatMoney(value, household.currency, 2);
    const portalCategory = mapAcademyTypeToCategory(household.academyType);
    const activitiesLabel = portalCategory === 'sports' ? 'Sports & Activities' : 'Activities';
    const showActivities = household.wards.some(w => hasAnyActivity(w.activities));
    const isSports = portalCategory === 'sports';
    const hasTests = household.wards.some(w => (w.testResults ?? []).length > 0 || (w.scheduledTests ?? []).length > 0);
    const navPages = isSports
        ? [...SPORTS_MENU, ...(hasTests ? ['results' as Page] : [])].map(id => PAGES.find(p => p.id === id)!).filter(Boolean)
            .map(p => (p.id === 'practice' ? { ...p, icon: Dumbbell } : p))
        : PAGES.filter(p => !SPORTS_ONLY.includes(p.id) && (p.id !== 'activities' || showActivities));
    const pageLabel = (id: Page) => (isSports && SPORTS_LABELS[id]) || (id === 'activities' ? activitiesLabel
        : id === 'results' && portalCategory !== 'tuition' ? 'Results'
        : PAGES.find(p => p.id === id)?.label);

    if (!ward) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
                <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-md w-full shadow-lg text-center space-y-4">
                    <div className="w-12 h-12 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center mx-auto">
                        <User size={24} />
                    </div>
                    <div>
                        <h2 className="text-base font-bold text-slate-900">No Children Linked</h2>
                        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                            {isStaffPreview
                                ? 'No children are currently linked to this guardian record.'
                                : 'No children are linked to this parent account yet. Please contact the academy administration.'}
                        </p>
                    </div>
                    <div className="pt-2 flex justify-center gap-2">
                        <Link
                            href={isStaffPreview ? '/dashboard/guardians' : '/dashboard'}
                            className="py-2.5 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors inline-block text-center shadow-xs"
                        >
                            Back to Staff Console
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    // Aggregate course-wise fee summaries
    const courses = ward.courses || [];
    const totalCourseFees = courses.reduce((sum, c) => sum + c.totalFee, 0) || (ward.invoices || []).reduce((sum, i) => sum + i.amount, 0);
    const totalPaid = (ward.payments || []).filter(p => !['verification_pending', 'rejected', 'refunded'].includes(p.status)).reduce((acc, p) => acc + p.amount, 0);

    const openPayModalForInstallment = (inst: CourseInstallment, course: StudentCourseBreakdown) => {
        setPayTarget({
            type: 'installment',
            installment: inst,
            course
        });
        setPayAmount(String(inst.balanceAmount > 0 ? inst.balanceAmount : inst.amount));
        setPayError(null);
        setModal('pay');
    };

    const openPayModalForCourse = (course: StudentCourseBreakdown) => {
        setPayTarget({
            type: 'course',
            course
        });
        setPayAmount(String(course.balanceAmount));
        setPayError(null);
        setModal('pay');
    };

    // Fees are paid online through Razorpay only. The payment is captured automatically and, once the
    // signature is verified on the server, the installment is marked paid and the receipt is generated.
    const handleExecutePayment = async () => {
        if (!payTarget || !ward) return;
        setPayError(null);

        const amountToPay = Number(payAmount);
        if (!Number.isFinite(amountToPay) || amountToPay <= 0) {
            setPayError('Please enter a positive amount to pay.');
            return;
        }

        setIsProcessingPay(true);
        const courseTitle = payTarget.course.courseTitle;
        const enrollmentId = payTarget.course.enrollmentId;
        const invoiceId = payTarget.type === 'installment' && payTarget.installment ? payTarget.installment.invoiceId : undefined;

        type PayResult = { success: boolean; message: string; receipts: Array<{ receiptNumber: string; amount: number }> };
        const recordPayment = (orderId: string, paymentId: string, signature: string, subscriptionId?: string) => api<PayResult>('/portal', {
            method: 'POST',
            headers: { 'Idempotency-Key': crypto.randomUUID() },
            body: JSON.stringify({
                action: 'pay_installment',
                wardId: ward.id,
                razorpayOrderId: subscriptionId || orderId,
                razorpaySubscriptionId: subscriptionId,
                razorpayPaymentId: paymentId,
                razorpaySignature: signature,
                guardianId: guardianId(),
            }),
        });
        const finish = async (message: string) => {
            showToast(message);
            setModal(null);
            setPayTarget(null);
            await reloadData();
        };

        try {
            const scriptLoaded = await loadRazorpayScript().catch(() => false);

            // 1. Create the order / autopay subscription on the server (amount is checked against the course dues there)
            const orderRes = await api<{ orderId: string; subscriptionId?: string; isAutopay?: boolean; amount: number; currency: string; keyId: string; isSimulation?: boolean }>('/portal', {
                method: 'POST',
                headers: { 'Idempotency-Key': crypto.randomUUID() },
                body: JSON.stringify({
                    action: 'create_payment_order',
                    wardId: ward.id,
                    amount: amountToPay,
                    enrollmentId,
                    invoiceId,
                    autopay: payTarget.type === 'installment',
                    guardianId: guardianId(),
                }),
            });

            // Local development without Razorpay keys only; the server refuses this in production
            if (orderRes.isSimulation) {
                const res = await recordPayment(orderRes.orderId, `sim_pay_${Date.now()}`, '');
                await finish(res.message || 'Payment recorded (test mode).');
                setIsProcessingPay(false);
                return;
            }

            const RazorpayCheckout = (window as any).Razorpay;
            if (!scriptLoaded || !RazorpayCheckout) {
                throw new Error('Could not load the Razorpay checkout. Check your internet connection and try again.');
            }

            // 2. Open the Razorpay checkout (Autopay subscription when available, otherwise standard order)
            const rzpOptions: Record<string, any> = {
                key: orderRes.keyId,
                name: household.organizationName || 'ClassSphere Academy',
                description: `Fee Payment for ${ward.name} - ${courseTitle}`,
                prefill: { name: household.guardianName, email: household.guardianEmail, contact: ward.phone || '' },
                theme: { color: '#1e3a8a' },
                handler: async (response: any) => {
                    setIsProcessingPay(true);
                    try {
                        const subId = response.razorpay_subscription_id || orderRes.subscriptionId;
                        const ordId = response.razorpay_order_id || orderRes.orderId;
                        const res = await recordPayment(ordId, response.razorpay_payment_id, response.razorpay_signature, subId);
                        await finish(res.message || 'Payment successful. Your receipt is ready.');
                    } catch (verifyErr) {
                        setPayError(`Payment received but could not be confirmed yet: ${(verifyErr as Error).message} It will be confirmed automatically shortly.`);
                    } finally {
                        setIsProcessingPay(false);
                    }
                },
                modal: { ondismiss: () => setIsProcessingPay(false) },
            };
            if (orderRes.subscriptionId) {
                rzpOptions.subscription_id = orderRes.subscriptionId;
            } else {
                rzpOptions.order_id = orderRes.orderId;
                rzpOptions.amount = orderRes.amount;
                rzpOptions.currency = orderRes.currency;
            }

            const rzp = new RazorpayCheckout(rzpOptions);
            rzp.on('payment.failed', (resp: any) => {
                void api('/portal', {
                    method: 'POST',
                    body: JSON.stringify({ action: 'payment_failed', wardId: ward.id, razorpayOrderId: orderRes.orderId, reason: resp.error?.description, guardianId: guardianId() }),
                }).then(reloadData).catch(() => { });
                setPayError(resp.error?.description || 'Payment was declined or failed. No money was deducted for this attempt.');
                setIsProcessingPay(false);
            });
            rzp.open();
            // The button stays busy until the checkout succeeds, fails or is closed.
        } catch (err) {
            setPayError((err as Error).message);
            setIsProcessingPay(false);
        }
    };

    const brand = portalBrand(household, ward);
    const docCtx: DocContext = {
        academy: { name: brand.name, logoUrl: brand.logoUrl ?? null, address: brand.address ?? null, phone: brand.phone ?? null, email: brand.email ?? null },
        studentName: ward.name, studentCode: ward.enrollmentNumber || '—', branchName: ward.branchName, guardianName: household.guardianName, currency: household.currency,
    };
    const instTone = (status: string): Tone => (status === 'paid' ? 'ok' : status === 'overdue' || status === 'failed' ? 'bad' : status === 'verification_pending' ? 'info' : 'due');
    const instLabel = (status: string) => STATUS_LABEL[status] ?? status;
    const printOrWarn = (html: string, what: string) => { if (!openPrint(html)) showToast(`Allow pop-ups for this site to print the ${what}.`); };

    const downloadSlip = (p: {
        receiptNumber: string;
        paidAt: string;
        amount: number;
        paymentMethod: string;
        reference: string;
        designation: string;
        invoiceNumber?: string;
    }) => {
        // The same receipt the academy prints
        printOrWarn(receiptHtml({ paymentId: p.receiptNumber, receiptNumber: p.receiptNumber, amount: p.amount, paymentMethod: p.paymentMethod, reference: p.reference,
            status: 'posted', createdAt: p.paidAt, designation: p.designation, invoiceNumber: p.invoiceNumber }, docCtx), 'payment receipt');
    };

    const printFeeStatement = () => {
        const rows = courses.length > 0
            ? courses.flatMap(c => c.installments.map(i => `<tr><td class="mono">${escapeHtml(i.invoiceNumber)}</td><td><b>${escapeHtml(c.courseTitle)}</b><div class="sub">${escapeHtml(i.designation)}</div></td>
<td class="nw">${escapeHtml(formatDate(i.dueDate))}</td><td class="n">${escapeHtml(money(i.amount))}</td><td class="n ok">${escapeHtml(money(i.paidAmount))}</td><td class="n ${i.balanceAmount > 0 ? 'bad' : ''}">${escapeHtml(money(i.balanceAmount))}</td><td>${chip(instLabel(i.status), instTone(i.status))}</td></tr>`)).join('')
            : ward.invoices.map(i => `<tr><td class="mono">${escapeHtml(i.invoiceNumber)}</td><td>${escapeHtml(i.designation)}</td><td>${escapeHtml(i.billingPeriod)}</td><td class="n">${escapeHtml(money(i.amount))}</td><td class="n">—</td>
<td class="n ${i.balance > 0 ? 'bad' : ''}">${escapeHtml(money(i.balance))}</td><td>${chip(instLabel(i.status), instTone(i.status))}</td></tr>`).join('');
        const clear = ward.balance <= 0;
        const body = `${hero({ label: clear ? 'All fees paid' : 'Outstanding balance', value: money(clear ? totalPaid : ward.balance), sub: clear ? 'No balance due' : `${money(totalPaid)} paid of ${money(totalCourseFees)}`,
            tone: clear ? 'ok' : 'due', stamp: clear ? { text: 'PAID', sub: 'NO DUES' } : { text: 'DUE' } })}
${cards(docCard('Student', field('Name', ward.name, 'big') + field('Enrollment no.', ward.enrollmentNumber, 'mono') + field('Guardian', household.guardianName) + field('Branch', ward.branchName)),
            docCard('Summary', field('Total fees', money(totalCourseFees)) + field('Total paid', money(totalPaid), 'ok') + field('Outstanding', money(ward.balance), clear ? 'ok' : 'bad')))}
${section('Invoices')}<table class="tbl"><thead><tr><th>Invoice</th><th>Course &amp; installment</th><th>Due</th><th class="n">Total</th><th class="n">Paid</th><th class="n">Balance</th><th>Status</th></tr></thead><tbody>${rows || '<tr><td colspan="7" class="empty">No invoices yet.</td></tr>'}</tbody></table>
${summary([['Total fees', money(totalCourseFees)], ['Total paid', money(totalPaid), 'ok'], ['Outstanding balance', money(ward.balance), clear ? 'ok' : 'bad']])}`;
        printOrWarn(printShell({ title: `Fee Statement — ${ward.name}`, docType: 'Fee statement', number: ward.enrollmentNumber || null, date: formatDate(new Date().toISOString()), brand, body }), 'fee statement');
    };

    const paymentsTable = (payments: CourseInstallment['payments']) => (payments && payments.length > 0
        ? `<table class="tbl"><thead><tr><th>Receipt</th><th>Date</th><th>Method</th><th>Reference</th><th class="n">Amount</th></tr></thead><tbody>${payments.map(p =>
            `<tr><td class="mono">${escapeHtml(p.receiptNumber)}</td><td class="nw">${escapeHtml(formatDate(p.createdAt))}</td><td>${escapeHtml(p.paymentMethod || 'Online')}</td><td class="mono">${escapeHtml(p.reference || '—')}</td><td class="n ok"><b>${escapeHtml(money(p.amount))}</b></td></tr>`).join('')}</tbody></table>`
        : '<div class="empty">No payment received yet.</div>');

    const printInstallmentInvoice = (inst: CourseInstallment, course: StudentCourseBreakdown) => {
        const settled = inst.balanceAmount <= 0;
        const count = (course.installments || []).length;
        const body = `${settled
            ? hero({ label: 'Installment paid', value: money(inst.paidAmount || inst.amount), sub: amountInWords(inst.paidAmount || inst.amount, household.currency), tone: 'ok', stamp: { text: 'PAID', sub: 'IN FULL' } })
            : hero({ label: 'Balance due', value: money(inst.balanceAmount), sub: `Due on ${formatDate(inst.dueDate)}`, tone: inst.status === 'overdue' ? 'bad' : 'due',
                stamp: { text: inst.status === 'overdue' ? 'OVER DUE' : 'DUE', sub: instLabel(inst.status).toUpperCase() } })}
${cards(docCard('Billed to', field('Student', ward.name, 'big') + field('Enrollment no.', ward.enrollmentNumber, 'mono') + field('Guardian', household.guardianName) + field('Branch', ward.branchName)),
            docCard('Invoice details', field('Course', `${course.courseTitle} (${course.courseCode})`) + field('Installment', count > 1 ? `${inst.installmentNumber || 1} of ${count}` : 'One-time payment')
                + field('Due date', formatDate(inst.dueDate)) + fieldHtml('Status', chip(instLabel(inst.status), instTone(inst.status)))))}
<table class="tbl"><thead><tr><th>Description</th><th class="n">Amount</th></tr></thead><tbody>
<tr><td><b>${escapeHtml(inst.designation)}</b><div class="sub">${escapeHtml(course.courseTitle)}</div></td><td class="n">${escapeHtml(money(inst.originalAmount || inst.amount))}</td></tr>
${inst.creditApplied > 0 ? `<tr><td>Credit applied</td><td class="n">−${escapeHtml(money(inst.creditApplied))}</td></tr>` : ''}
${inst.lateFeeAmount ? `<tr><td>Late fee</td><td class="n">${escapeHtml(money(inst.lateFeeAmount))}</td></tr>` : ''}
<tr class="total"><td>Installment total</td><td class="n">${escapeHtml(money(inst.amount))}</td></tr>
<tr><td>Amount received</td><td class="n ok"><b>${escapeHtml(money(inst.paidAmount))}</b></td></tr>
<tr class="total"><td>Balance due</td><td class="n ${settled ? 'ok' : 'bad'}">${escapeHtml(money(inst.balanceAmount))}</td></tr></tbody></table>
${section('Payments received')}${paymentsTable(inst.payments)}
${inst.pendingVerification > 0 ? note(`<b>${escapeHtml(money(inst.pendingVerification))}</b> submitted and awaiting verification. It is not counted as received.`, 'info') : ''}`;
        printOrWarn(printShell({ title: `Invoice ${inst.invoiceNumber}`, docType: 'Fee invoice', number: inst.invoiceNumber, date: `Due ${formatDate(inst.dueDate)}`, brand, body }), 'invoice');
    };

    const printFinalCourseInvoice = (course: StudentCourseBreakdown) => {
        const settled = course.balanceAmount <= 0;
        const number = course.finalInvoiceNumber || `${course.courseCode} / ${ward.enrollmentNumber || '—'}`;
        const date = course.finalInvoiceDate || new Date().toISOString();
        const rows = (course.installments || []).map((inst, idx) => {
            const first = inst.payments?.[0];
            const paidDate = first?.createdAt ? formatDate(first.createdAt) : '—';
            const receipt = inst.receiptNumber || first?.receiptNumber || '—';
            return `<tr><td class="c">${inst.installmentNumber || idx + 1}</td><td><b>${escapeHtml(inst.designation)}</b><div class="sub mono">${escapeHtml(inst.invoiceNumber)}</div></td>
<td class="nw">${escapeHtml(formatDate(inst.dueDate))}</td><td class="n">${escapeHtml(money(inst.amount))}</td><td class="n ok"><b>${escapeHtml(money(inst.paidAmount))}</b></td>
<td>${escapeHtml(paidDate)}<div class="sub mono">${escapeHtml(receipt)}</div></td><td>${chip(instLabel(inst.status), instTone(inst.status))}</td></tr>`;
        }).join('');
        const body = `${settled
            ? hero({ label: 'Course fee fully paid', value: money(course.paidAmount), sub: amountInWords(course.paidAmount, household.currency), tone: 'ok', stamp: { text: 'PAID', sub: 'IN FULL' } })
            : hero({ label: 'Outstanding balance', value: money(course.balanceAmount), sub: `${money(course.paidAmount)} paid`, tone: 'due', stamp: { text: 'DUE' } })}
${cards(docCard('Billed to', field('Student', ward.name, 'big') + field('Enrollment no.', ward.enrollmentNumber, 'mono') + field('Guardian', household.guardianName) + field('Branch', ward.branchName)),
            docCard('Course details', field('Course', `${course.courseTitle} (${course.courseCode})`) + field('Batch', course.batchName) + field('Installments', (course.installments || []).length)
                + fieldHtml('Status', chip(settled ? 'Fully paid' : 'Balance due', settled ? 'ok' : 'due'))))}
${section('Installments')}<table class="tbl"><thead><tr><th class="c">#</th><th>Installment</th><th>Due</th><th class="n">Amount</th><th class="n">Paid</th><th>Paid on / receipt</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>
${summary([['Course fee', money(course.totalFee)], ...(course.creditApplied > 0 ? [['Credit applied', `−${money(course.creditApplied)}`] as [string, string]] : []),
            ['Total paid', money(course.paidAmount), 'ok'], ['Balance', money(course.balanceAmount), settled ? 'ok' : 'bad']])}`;
        printOrWarn(printShell({ title: `Course invoice — ${course.courseTitle}`, docType: 'Course fee invoice', number, date: formatDate(date), brand, body }), 'invoice');
    };

    const printReportCard = (r: TestResult) => {
        const result = r.result;
        if (!result) return;
        printOrWarn(reportCardHtml({
            studentName: ward.name, enrollmentNumber: ward.enrollmentNumber, batchName: r.test.batchName, testTitle: r.test.title, testType: r.test.testType,
            testDate: r.test.testDate, total: result.total, maxTotal: r.maxTotal, percentage: result.percentage, grade: result.grade, rank: result.rank,
            classSize: r.summary.classSize, subjects: r.subjects.map(s => ({ name: s.name, maxMarks: s.maxMarks, ...result.marks[s.subjectId] })),
        }, brand), 'report card');
    };

    const latestResult = ward.testResults.find(r => r.result?.grade);

    return (
        <div className="min-h-screen grid grid-cols-[14rem_minmax(0,1fr)] grid-rows-[89px_minmax(0,1fr)] bg-slate-50 text-slate-900 text-sm">
            {photoView && (
                <div role="dialog" aria-modal="true" aria-label={photoView.title} onClick={() => setPhotoView(null)}
                    className="fixed inset-0 z-[10050] flex cursor-zoom-out flex-col items-center justify-center bg-slate-900/80 p-6">
                    {/* eslint-disable-next-line @next/next/no-img-element -- uploaded photo is a data URL */}
                    <img src={photoView.src} alt={photoView.title} className="max-h-[calc(100vh-110px)] max-w-[min(960px,100%)] rounded-xl object-contain shadow-2xl" />
                    <div className="mt-3.5 text-center text-sm font-semibold text-white">{photoView.title}</div>
                    <div className="mt-1 text-xs text-white/70">Click anywhere to close</div>
                </div>
            )}
            {toast && (
                <div className="fixed bottom-4 right-4 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg shadow-lg text-xs flex items-center gap-2">
                    <CheckCircle size={14} className="text-emerald-400" /> {toast}
                </div>
            )}

                <header className="sticky top-0 z-20 col-span-2 flex h-[89px] min-h-0 items-center justify-between gap-4 border-b border-slate-200 border-l-0 bg-white/95 px-6 backdrop-blur-xl" style={{ borderLeft: "none", boxShadow: "none" }}>
                    {/* Same sizes as the academy panel header (components/Topbar.tsx); the logo is clipped to the bar's height */}
                    <div className="flex h-[88px] min-w-0 flex-1 items-center gap-[22px]" style={{ clipPath: 'inset(0 -100vw)' }}>
                        {household.logoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element -- academy logo is a data URL
                            <img src={household.logoUrl} alt={household.organizationName} className="mr-3 shrink-0 object-contain"
                                style={{ height: 79.65, width: 'auto', maxWidth: 254, transform: 'scale(1.2)', transformOrigin: 'left center' }} />
                        ) : (
                            <div className="flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br from-indigo-600 to-cyan-500 text-2xl font-bold text-white shadow-md shadow-indigo-200">
                                {household.organizationName.charAt(0)}
                            </div>
                        )}
                        <div className="mt-[5px] min-w-0">
                            <div className="truncate text-slate-900" title={household.organizationName}
                                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: '23px', letterSpacing: '-0.025em', lineHeight: 1.15 }}>{household.organizationName}</div>
                            <div className="mt-0.5 text-[12.5px] font-semibold text-slate-500">Parent Portal</div>
                        </div>
                    </div>
                    <div className="ml-auto flex shrink-0 items-center gap-3">
                        <NotificationCenter />
                        {ward.branchName && <span className="flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600"><Building size={12} /> {ward.branchName}</span>}
                        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2">
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-700">
                                {household.guardianName.trim().charAt(0).toUpperCase()}
                            </div>
                            <div className="hidden min-w-0 sm:block">
                                <div className="max-w-48 truncate text-sm font-semibold text-slate-800">{household.guardianName}</div>
                                <div className="text-[11px] text-slate-500">Parent account</div>
                            </div>
                        </div>
                    </div>
                </header>
            <aside className="w-56 shrink-0 border-0 border-r-0 bg-white flex flex-col sticky top-[89px] h-[calc(100vh-89px)]" style={{ borderRight: "none" }}>
                <div className="p-3 border-b border-slate-100">
                    <div className={`${eyebrow} px-1 mb-1.5`}>{household.wards.length > 1 ? 'Your children' : 'Your child'}</div>
                    <div className="flex flex-col gap-1">
                        {household.wards.map(w => (
                            <button key={w.id} onClick={() => { setWardId(w.id); setRequestPage(1); }}
                                className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-left cursor-pointer transition ${w.id === ward.id ? 'bg-blue-50 text-[#1e3a8a] font-semibold' : 'hover:bg-slate-50 text-slate-700'}`}>
                                <span className="h-6 w-6 rounded-full bg-[#1e3a8a]/10 text-[#1e3a8a] text-[11px] font-bold flex items-center justify-center shrink-0">{w.preferredName.charAt(0)}</span>
                                <span className="truncate text-[13px]">{w.name}</span>
                            </button>
                        ))}
                    </div>
                </div>

                <nav className="flex-1 overflow-y-auto p-3 flex flex-col gap-0.5">
                    {navPages.map(p => (
                        <button key={p.id} onClick={() => setPage(p.id)}
                            className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] cursor-pointer transition ${page === p.id ? 'bg-[#1e3a8a] text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                            <p.icon size={15} /> {pageLabel(p.id)}
                        </button>
                    ))}
                </nav>

                <div className="p-3 border-t border-slate-100 text-xs flex flex-col gap-2">
                    <div>
                        <div className="font-semibold text-slate-800 truncate">{household.guardianName}</div>
                    </div>
                    {isStaffPreview
                        ? <Link href="/dashboard/guardians" className="flex items-center gap-1.5 text-slate-500 hover:text-[#1e3a8a]"><ArrowLeft size={13} /> Staff console</Link>
                        : <SignOutButton className="text-slate-500 hover:text-[#1e3a8a]" />}
                </div>
            </aside>

            <main className="flex-1 min-w-0">

                {isStaffPreview && household.householdId === 'PREVIEW' && (
                    <div className="bg-indigo-600 text-white px-6 py-2.5 text-xs font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
                        <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-indigo-500 font-bold uppercase tracking-wider text-[10px]">Staff Preview</span>
                            <span>No live guardian households in {household.organizationName} yet. Showing interactive sample student data.</span>
                        </div>
                        <Link href="/dashboard/guardians" className="underline hover:text-indigo-200 font-bold shrink-0">
                            + Add Guardians & Students &rarr;
                        </Link>
                    </div>
                )}

                <div className="p-5 max-w-6xl flex flex-col gap-4">
                    {/* In-page Header (Title, Student/Program Subtitle, Branch & Session) */}
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                        <div className="min-w-0">
                            <h1 className="text-lg font-bold text-slate-900">{pageLabel(page)}</h1>
                            <p className="text-xs text-slate-500 truncate">{ward.name} • {ward.enrolledSubjects}</p>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-600 shrink-0">
                            {household.academicSession && <span className="hidden lg:block px-2.5 py-1 rounded-full bg-blue-50 text-[#1e3a8a] max-w-xs truncate">{household.academicSession}</span>}
                        </div>
                    </div>
                    {/* Multi-Child Selector Banner (when guardian has 2+ children) */}
                    {household.wards.length > 1 && (
                        <div className="bg-white rounded-xl p-3 border border-slate-200 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Select Child:</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {household.wards.map(w => (
                                        <button
                                            key={w.id}
                                            onClick={() => setWardId(w.id)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer transition ${w.id === ward.id
                                                ? 'bg-[#1e3a8a] text-white shadow-xs'
                                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                                }`}
                                        >
                                            <span className={`h-4 w-4 rounded-full flex items-center justify-center font-bold text-[9px] ${w.id === ward.id ? 'bg-white/20 text-white' : 'bg-slate-300 text-slate-700'}`}>
                                                {w.preferredName.charAt(0)}
                                            </span>
                                            {w.name}
                                            {w.balance > 0 && (
                                                <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${w.id === ward.id ? 'bg-white/20 text-white' : 'bg-red-100 text-red-700'}`}>
                                                    {money(w.balance)}
                                                </span>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="text-xs text-slate-500">
                                Viewing fee & academic profile for <b>{ward.name}</b>
                            </div>
                        </div>
                    )}

                    {page === 'overview' && (
                        <>
                            <section className={`${card} flex flex-wrap items-center justify-between gap-3`}>
                                <div>
                                    <div className={eyebrow}>Current Track</div>
                                    <h2 className="text-base font-bold mt-0.5">{ward.track}</h2>
                                    <p className="text-xs text-slate-500">{ward.division} • Joined {ward.matriculationYear}</p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button onClick={() => setModal('practice')} className="px-3 py-2 rounded-lg bg-[#1e3a8a] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"><Flame size={14} /> {isSports ? 'Log Training' : 'Log Practice'}</button>
                                    <button onClick={() => setModal('absence')} className="px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"><Send size={13} /> Request Absence</button>
                                </div>
                            </section>

                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                                <Stat label="Attendance" value={ward.sessionsTotal ? `${ward.attendanceRate}%` : '—'} sub={`${ward.sessionsCompleted} of ${ward.sessionsTotal} sessions`} onClick={() => setPage('attendance')} />
                                <Stat
                                    label="Fees due"
                                    value={money(ward.balance)}
                                    sub={(() => {
                                        const wardLateFee = (ward.invoices || []).reduce((acc, i) => acc + (Number(i.late_fee_amount) || 0), 0);
                                        if (wardLateFee > 0) return `Includes ${money(wardLateFee)} late fee`;
                                        return ward.balance > 0 ? `Next due ${ward.nextDraftDate}` : 'All settled';
                                    })()}
                                    tone={ward.balance > 0 ? 'text-red-600' : 'text-emerald-700'}
                                    onClick={() => setPage('fees')}
                                />
                                {isSports ? (() => {
                                    const acts = ward.activities;
                                    const today = localToday();
                                    const plan = (acts?.memberships ?? []).find(m => m.status === 'active' || m.status === 'expiring') ?? (acts?.memberships ?? [])[0];
                                    const next = (acts?.events ?? []).filter(e => e.date.slice(0, 10) >= today && e.status === 'scheduled')
                                        .sort((x, y) => `${x.date}${x.startTime ?? ''}`.localeCompare(`${y.date}${y.startTime ?? ''}`))[0];
                                    return (
                                        <>
                                            <Stat label="Membership"
                                                value={!plan ? '—' : plan.status === 'active' || plan.status === 'expiring' ? (plan.daysLeft !== null && plan.daysLeft !== undefined ? `${Math.max(0, plan.daysLeft)} days left` : 'Active') : titleCase(plan.status)}
                                                sub={plan ? `${plan.planName}${plan.status === 'expiring' ? ' • renew soon' : ''}` : 'No membership plan'}
                                                tone={!plan ? 'text-slate-900' : plan.status === 'expiring' || plan.status === 'expired' ? 'text-amber-700' : 'text-emerald-700'}
                                                onClick={() => setPage('membership')} />
                                            <Stat label={next?.kind === 'match' ? 'Next match' : 'Next event'}
                                                value={next ? formatDate(next.date) : '—'}
                                                sub={next ? `${next.title}${next.opponent ? ` vs ${next.opponent}` : ''}` : 'Nothing scheduled'}
                                                onClick={() => setPage(next?.kind === 'tournament' ? 'tournaments' : 'matches')} />
                                        </>
                                    );
                                })() : (
                                    <>
                                        <Stat label="Latest result" value={latestResult?.result?.grade ?? '—'} sub={latestResult ? `${latestResult.test.title} • ${latestResult.result?.percentage}%` : 'No results yet'} onClick={() => setPage('results')} />
                                        <Stat label="Practice" value={`${ward.practiceHours} h`} sub={`${ward.practiceStreakDays}-day streak`} onClick={() => setPage('practice')} />
                                    </>
                                )}
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                {ward.primaryMentor && (
                                    <section className={card}>
                                        <div className={eyebrow}>Mentor</div>
                                        <div className="flex items-center gap-3 mt-2">
                                            <div className="h-10 w-10 rounded-full bg-[#1e3a8a]/10 text-[#1e3a8a] font-bold flex items-center justify-center shrink-0">
                                                {ward.primaryMentor.name.charAt(0)}
                                            </div>
                                            <div className="min-w-0">
                                                <h3 className="font-semibold text-[13px]">{ward.primaryMentor.name}</h3>
                                                <p className="text-xs text-slate-500">{ward.primaryMentor.title} • {ward.primaryMentor.office}</p>
                                            </div>
                                            <button onClick={() => setModal('advisory')} className="ml-auto px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-50 cursor-pointer">Advisory</button>
                                        </div>
                                    </section>
                                )}

                                <section className={card}>
                                    <div className={eyebrow}>Timetable & Next Session</div>
                                    <div className="mt-2 text-xs flex flex-col gap-1.5">
                                        <div className="font-semibold text-slate-800">{ward.nextClassTime}</div>
                                        <p className="text-slate-500">{ward.practiceSuite?.room ? `Room ${ward.practiceSuite.room}` : 'Regular Studio'}</p>
                                    </div>
                                </section>
                            </div>

                            {/* Latest notices & achievements */}
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                                <section className={`${card} flex flex-col`}>
                                    <div className="flex items-center justify-between gap-2">
                                        <div className={`${eyebrow} flex items-center gap-1.5`}><Bell size={12} /> Latest notices</div>
                                        {household.notices.length > 0 && (
                                            <button onClick={() => setPage('notices')} className="text-xs font-semibold text-[#1e3a8a] hover:underline cursor-pointer flex items-center gap-0.5">
                                                View all ({household.notices.length}) <ChevronRight size={13} />
                                            </button>
                                        )}
                                    </div>
                                    <div className="mt-3 flex flex-col gap-2 flex-1">
                                        {household.notices.length === 0
                                            ? <p className="m-auto py-6 text-center text-slate-500 text-xs">No notices published.</p>
                                            : household.notices.slice(0, 3).map(n => <NoticeCard key={n.noticeId} notice={n} compact />)}
                                    </div>
                                </section>

                                <section className={`${card} flex flex-col`}>
                                    <div className="flex items-center justify-between gap-2">
                                        <div className={`${eyebrow} flex items-center gap-1.5`}><Award size={12} /> Achievements</div>
                                        {(ward.distinctions.length > 0 || household.achievementBoard.length > 0) && (
                                            <button onClick={() => setPage('achievements')} className="text-xs font-semibold text-[#1e3a8a] hover:underline cursor-pointer flex items-center gap-0.5">
                                                View all <ChevronRight size={13} />
                                            </button>
                                        )}
                                    </div>
                                    <div className="mt-3 flex flex-col gap-2 flex-1">
                                        {(() => {
                                            const ownIds = new Set(ward.distinctions.map(d => d.id));
                                            const boardOthers = household.achievementBoard.filter(a => !ownIds.has(a.achievementId));
                                            if (ward.distinctions.length === 0 && boardOthers.length === 0) {
                                                return <p className="m-auto py-6 text-center text-slate-500 text-xs">No achievements yet.</p>;
                                            }
                                            const rows = [
                                                ...ward.distinctions.slice(0, 3).map(d => ({ key: d.id, own: true, title: d.title, photoUrl: d.photoUrl, bannerUrl: d.bannerUrl, name: ward.preferredName, level: d.grade, date: null as string | null })),
                                                ...boardOthers.map(a => ({ key: a.achievementId, own: false, title: a.title, photoUrl: a.photoUrl, bannerUrl: a.bannerUrl, name: a.studentName, level: a.level, date: a.awardDate })),
                                            ].slice(0, 4);
                                            return (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                    {rows.map(r => {
                                                        const accent = r.own ? '#F59E0B' : '#1E3A8A';
                                                        return (
                                                            <div key={r.key} className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs hover:shadow-sm transition flex flex-col">
                                                                {r.bannerUrl ? (
                                                                    <div className="relative block w-full aspect-[3/1] overflow-hidden bg-slate-900">
                                                                        {/* eslint-disable-next-line @next/next/no-img-element -- uploaded banner is a data URL */}
                                                                        <img src={r.bannerUrl} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover scale-110 blur-md opacity-60" />
                                                                        {/* eslint-disable-next-line @next/next/no-img-element -- uploaded banner is a data URL */}
                                                                        <img src={r.bannerUrl} alt="" className="relative h-full w-full object-contain" />
                                                                    </div>
                                                                ) : (
                                                                    <div className="relative w-full aspect-[3/1] overflow-hidden"
                                                                        style={{ background: `repeating-linear-gradient(135deg, rgba(255,255,255,0.08) 0 10px, transparent 10px 20px), linear-gradient(135deg, ${accent}, ${accent}B3)` }}>
                                                                        <Award size={48} className="absolute -right-1 -bottom-2 rotate-[-12deg] text-white/20" />
                                                                    </div>
                                                                )}
                                                                <div className="flex items-center gap-2.5 px-3 py-2.5 flex-1">
                                                                    {r.photoUrl ? (
                                                                        <button type="button" onClick={() => setPhotoView({ src: r.photoUrl!, title: `${r.title} · ${r.name}` })} aria-label={`View photo: ${r.title}`}
                                                                            className="h-9 w-9 shrink-0 overflow-hidden rounded-full border-2 border-white bg-slate-200 shadow ring-1 ring-slate-200 cursor-zoom-in">
                                                                            {/* eslint-disable-next-line @next/next/no-img-element -- uploaded photo is a data URL */}
                                                                            <img src={r.photoUrl} alt={r.name} className="h-full w-full object-cover" style={{ objectPosition: 'center 20%' }} />
                                                                        </button>
                                                                    ) : (
                                                                        <div className="h-9 w-9 shrink-0 rounded-full flex items-center justify-center text-white text-sm font-extrabold shadow"
                                                                            style={{ background: `linear-gradient(135deg, ${accent}, ${accent}CC)` }}>
                                                                            {r.name.trim().charAt(0).toUpperCase()}
                                                                        </div>
                                                                    )}
                                                                    <div className="min-w-0 flex-1">
                                                                        <div className="font-bold text-[13px] text-slate-900 leading-snug truncate" title={r.title}>{r.title}</div>
                                                                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[10.5px] text-slate-500 min-w-0">
                                                                            <span className="font-semibold text-slate-600 max-w-full truncate">{r.name}</span>
                                                                            {r.own && <span className="shrink-0 px-1.5 py-px rounded bg-amber-100 text-amber-800 font-semibold">Your child</span>}
                                                                            {r.level && <span className="shrink-0 px-1.5 py-px rounded bg-slate-100 text-slate-600 font-semibold">{r.level}</span>}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            );
                                        })()}
                                    </div>
                                </section>
                            </div>
                        </>
                    )}

                    {page === 'attendance' && (() => {
                        const pageSize = 7;
                        const total = ward.attendanceHistory.length;
                        const totalPages = Math.max(1, Math.ceil(total / pageSize));
                        const safePage = Math.min(attendancePage, totalPages);
                        const start = (safePage - 1) * pageSize;
                        const rows = ward.attendanceHistory.slice(start, start + pageSize);
                        return (
                            <section className={card}>
                                <div className={eyebrow}>Attendance History</div>
                                <table className="w-full mt-2 text-[13px]">
                                    <thead><tr className={th}><th className="py-1.5">Date</th><th>Batch</th><th>Status</th><th>Remarks</th></tr></thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {total === 0 && <tr><td colSpan={4} className="py-4 text-center text-slate-500 text-xs">No records available yet.</td></tr>}
                                        {rows.map((att, idx) => (
                                            <tr key={`${att.date}-${start + idx}`}>
                                                <td className="py-2 whitespace-nowrap">{formatDate(att.date)}</td>
                                                <td>{att.batch}</td>
                                                <td><span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${ATTENDANCE_STYLE[att.status] || 'bg-slate-100 text-slate-700'}`}>{att.status}</span></td>
                                                <td className="text-slate-500">{att.remarks || '—'}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                {total > 0 && (
                                    <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                                        <span>Showing {start + 1}–{Math.min(start + pageSize, total)} of {total} records</span>
                                        {totalPages > 1 && (
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    disabled={safePage <= 1}
                                                    onClick={() => setAttendancePage(Math.max(1, safePage - 1))}
                                                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                                >
                                                    Previous
                                                </button>
                                                {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                                                    <button
                                                        key={p}
                                                        type="button"
                                                        onClick={() => setAttendancePage(p)}
                                                        className={`min-w-[28px] h-7 px-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${p === safePage ? 'bg-[#1e3a8a] text-white border-[#1e3a8a]' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
                                                    >
                                                        {p}
                                                    </button>
                                                ))}
                                                <button
                                                    type="button"
                                                    disabled={safePage >= totalPages}
                                                    onClick={() => setAttendancePage(Math.min(totalPages, safePage + 1))}
                                                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                                >
                                                    Next
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </section>
                        );
                    })()}

                    {/* Fees & Payments Section (Full Multi-Course & Installment Schedule System) */}
                    {page === 'fees' && (
                        <>
                            {/* Summary Cards */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                                <Stat
                                    label="Outstanding balance"
                                    value={money(ward.balance)}
                                    sub={ward.balance > 0 ? `For ${ward.name}` : 'All fees fully settled'}
                                    tone={ward.balance > 0 ? 'text-red-600' : 'text-emerald-700'}
                                />
                                <Stat
                                    label="Total course fees"
                                    value={money(totalCourseFees)}
                                    sub={`${courses.length || (ward.invoices || []).length} course stream(s)`}
                                />
                                <Stat
                                    label="Total paid"
                                    value={money(totalPaid)}
                                    sub={(ward.creditBalance ?? 0) > 0 ? `Credit balance ${money(ward.creditBalance ?? 0)}` : `${(ward.payments || []).length} payment records on file`}
                                />
                                <div className={`${card} flex items-center justify-center`}>
                                    <button onClick={printFeeStatement} className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition">
                                        <Printer size={13} /> Official Statement
                                    </button>
                                </div>
                            </div>

                            {/* Course-Wise Breakdown */}
                            <div className="flex flex-col gap-4">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Course-Wise Fee Plans & Installments</h2>
                                        <p className="text-xs text-slate-500">Each enrolled course maintains its own independent installment schedule. Payments are strictly course-isolated.</p>
                                    </div>
                                </div>

                                {courses.length === 0 && (
                                    <div className={`${card} text-center py-8 text-slate-500 text-xs`}>
                                        No course enrollments or fee plans recorded yet for this student.
                                    </div>
                                )}

                                {courses.map((course) => {
                                    const isPaid = course.status === 'paid' || course.balanceAmount <= 0;
                                    const isOverdue = course.status === 'overdue';
                                    const isPartial = course.status === 'partially_paid';

                                    return (
                                        <section key={course.courseId} className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                                            {/* Course Header Banner */}
                                            <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <h3 className="font-bold text-base text-slate-900">{course.courseTitle}</h3>
                                                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-200 text-slate-700">{course.courseCode}</span>
                                                        {course.batchName && (
                                                            <span className="text-xs text-slate-500">• {course.batchName}</span>
                                                        )}
                                                        {course.enrollmentStatus === 'transferred' && (
                                                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-200 text-slate-600">Previous course</span>
                                                        )}
                                                    </div>
                                                    <div className="text-xs text-slate-500 mt-0.5">
                                                        Course Fee: <b>{money(course.totalFee)}</b>{course.creditApplied > 0 && <> &nbsp;•&nbsp; Credit Applied: <b className="text-blue-700">−{money(course.creditApplied)}</b></>} &nbsp;•&nbsp; Paid: <b className="text-emerald-700">{money(course.paidAmount)}</b> &nbsp;•&nbsp; Remaining: <b className={course.balanceAmount > 0 ? 'text-red-600' : 'text-slate-700'}>{money(course.balanceAmount)}</b>
                                                    </div>
                                                    {course.subjects && course.subjects.length > 0 && (
                                                        <div className="flex flex-wrap gap-1.5 mt-2">
                                                            {course.subjects.map(sub => (
                                                                <span
                                                                    key={sub.enrollmentSubjectId}
                                                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border ${sub.status === 'withdrawn'
                                                                            ? 'bg-red-50 text-red-700 border-red-200 line-through'
                                                                            : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                                                        }`}
                                                                >
                                                                    {sub.subjectName}
                                                                    {sub.subjectFee > 0 && <span className="font-bold">· {money(sub.subjectFee)}</span>}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="flex items-center gap-2">
                                                    {course.feePlanPending ? (
                                                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 flex items-center gap-1">
                                                            <Clock size={13} /> Fee plan being prepared
                                                        </span>
                                                    ) : course.installments.length === 0 ? null : isPaid ? (
                                                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 flex items-center gap-1">
                                                            <Check size={13} /> Fully Settled
                                                        </span>
                                                    ) : isOverdue ? (
                                                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-red-100 text-red-800 flex items-center gap-1">
                                                            <AlertCircle size={13} /> Dues Overdue
                                                        </span>
                                                    ) : isPartial ? (
                                                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 flex items-center gap-1">
                                                            <Clock size={13} /> Partially Paid
                                                        </span>
                                                    ) : (
                                                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                                                            Pending Installments
                                                        </span>
                                                    )}

                                                    {course.installments.length > 0 && (course.status === 'paid' || course.balanceAmount <= 0) && (
                                                        <button
                                                            onClick={() => setViewingFinalInvoiceCourse(course)}
                                                            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs transition"
                                                            title="View & Download Final Course Invoice (All Installments Included)"
                                                        >
                                                            <FileText size={13} /> Final Course Invoice
                                                        </button>
                                                    )}

                                                    {course.balanceAmount > 0 && course.enrollmentId && (
                                                        <button
                                                            onClick={() => openPayModalForCourse(course)}
                                                            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs transition"
                                                        >
                                                            <CreditCard size={13} /> Clear Balance ({money(course.balanceAmount)})
                                                        </button>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Installment Schedule Table */}
                                            <div className="p-4">
                                                {course.pendingVerification > 0 && (
                                                    <div className="mb-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                                                        {money(course.pendingVerification)} submitted and awaiting verification by the academy.
                                                    </div>
                                                )}
                                                <div className={`${eyebrow} mb-2`}>{course.installments.length === 0 ? 'No installments yet' : 'Installment Schedule'}</div>
                                                <div className="overflow-x-auto">
                                                    <table className="w-full text-[13px]">
                                                        <thead>
                                                            <tr className={th}>
                                                                <th className="py-1.5">#</th>
                                                                <th>Installment / Invoice</th>
                                                                <th>Due Date</th>
                                                                <th>Amount</th>
                                                                <th>Paid</th>
                                                                <th>Balance</th>
                                                                <th>Status</th>
                                                                <th className="text-right">Action</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-slate-100">
                                                            {course.installments.map((inst, idx) => {
                                                                const isInstPaid = inst.status === 'paid' || inst.balanceAmount <= 0;
                                                                const isInstOverdue = inst.status === 'overdue';
                                                                const isInstPartial = inst.status === 'partially_paid';

                                                                return (
                                                                    <tr key={inst.invoiceId || idx} className="hover:bg-slate-50/50">
                                                                        <td className="py-2.5 text-xs text-slate-500 font-mono">
                                                                            {inst.installmentNumber || idx + 1}
                                                                        </td>
                                                                        <td>
                                                                            <div className="font-medium text-slate-800">{inst.designation}</div>
                                                                            <div className="text-[11px] text-slate-500 font-mono">{inst.invoiceNumber}</div>
                                                                        </td>
                                                                        <td className="whitespace-nowrap text-slate-600 text-xs">
                                                                            {formatDate(inst.dueDate)}
                                                                        </td>
                                                                        <td className="whitespace-nowrap font-medium text-slate-800">
                                                                            {money(inst.amount)}
                                                                            {inst.creditApplied > 0 && <div className="text-[11px] font-normal text-blue-700">{money(inst.originalAmount)} − {money(inst.creditApplied)} credit</div>}
                                                                            {inst.carriedForward !== 0 && <div className="text-[11px] font-normal text-amber-700">{inst.carriedForward > 0 ? `Includes ${money(inst.carriedForward)} carried forward` : `${money(-inst.carriedForward)} moved to later installments`}</div>}
                                                                        </td>
                                                                        <td className="whitespace-nowrap text-emerald-700 font-medium">
                                                                            {money(inst.paidAmount)}
                                                                        </td>
                                                                        <td className="whitespace-nowrap font-bold">
                                                                            <span className={inst.balanceAmount > 0 ? 'text-red-600' : 'text-slate-400'}>
                                                                                {money(inst.balanceAmount)}
                                                                            </span>
                                                                        </td>
                                                                        <td>
                                                                            {isInstPaid ? (
                                                                                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                                    {inst.paidAmount > 0 ? 'Paid' : inst.creditApplied > 0 ? 'Covered by credit' : 'Settled'}
                                                                                </span>
                                                                            ) : inst.status === 'verification_pending' ? (
                                                                                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                                                                    Awaiting verification
                                                                                </span>
                                                                            ) : isInstOverdue ? (
                                                                                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                                                                                    Overdue {inst.daysOverdue ? `(${inst.daysOverdue}d)` : ''}
                                                                                </span>
                                                                            ) : isInstPartial ? (
                                                                                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                                                                    Partially Paid
                                                                                </span>
                                                                            ) : (
                                                                                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                                                                    Pending
                                                                                </span>
                                                                            )}
                                                                        </td>
                                                                        <td className="text-right whitespace-nowrap">
                                                                            <div className="flex items-center justify-end gap-1.5">
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => setViewingInstallmentInvoice({ inst, course })}
                                                                                    className="px-2 py-1 rounded text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-[#1e3a8a] flex items-center gap-1 cursor-pointer transition"
                                                                                    title="View & Print Installment Tax Invoice"
                                                                                >
                                                                                    <FileText size={11} /> Invoice
                                                                                </button>
                                                                                {inst.balanceAmount > 0 && inst.pendingVerification >= inst.balanceAmount ? (
                                                                                    <span className="text-xs text-slate-400">Submitted</span>
                                                                                ) : inst.balanceAmount > 0 ? (
                                                                                    <button
                                                                                        onClick={() => openPayModalForInstallment(inst, course)}
                                                                                        className="px-3 py-1 rounded-lg bg-[#1e3a8a] hover:bg-[#1e40af] text-white text-xs font-semibold cursor-pointer shadow-xs transition"
                                                                                    >
                                                                                        Pay {money(inst.balanceAmount)}
                                                                                    </button>
                                                                                ) : inst.receiptNumber ? (
                                                                                    <button
                                                                                        onClick={() => downloadSlip({
                                                                                            receiptNumber: inst.receiptNumber!,
                                                                                            paidAt: inst.payments?.find(p => p.receiptNumber === inst.receiptNumber)?.createdAt ?? '',
                                                                                            amount: inst.payments?.find(p => p.receiptNumber === inst.receiptNumber)?.amount ?? inst.paidAmount,
                                                                                            paymentMethod: inst.paymentMethod || '—',
                                                                                            reference: inst.payments?.find(p => p.receiptNumber === inst.receiptNumber)?.reference ?? inst.receiptNumber!,
                                                                                            designation: `${course.courseTitle} - ${inst.designation}`,
                                                                                            invoiceNumber: inst.invoiceNumber
                                                                                        })}
                                                                                        className="px-2 py-1 rounded text-[11px] font-medium bg-emerald-50 hover:bg-emerald-100 text-emerald-700 flex items-center gap-1 cursor-pointer transition border border-emerald-200"
                                                                                        title="Download Payment Receipt"
                                                                                    >
                                                                                        <Download size={11} /> Receipt
                                                                                    </button>
                                                                                ) : (
                                                                                    <span className="text-xs text-slate-400">Settled</span>
                                                                                )}
                                                                            </div>
                                                                        </td>
                                                                    </tr>
                                                                );
                                                            })}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>
                                        </section>
                                    );
                                })}
                            </div>

                            {/* Payment Receipts & Slips History */}
                            <section className={card}>
                                <div className="flex items-center justify-between mb-2">
                                    <div className={eyebrow}>Payment Receipts & History</div>
                                    <span className="text-xs text-slate-500">Receipts are issued for received payments</span>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-[13px]">
                                        <thead>
                                            <tr className={th}>
                                                <th className="py-2 pr-3 text-left whitespace-nowrap">Date</th>
                                                <th className="py-2 px-3 text-left whitespace-nowrap">Receipt #</th>
                                                <th className="py-2 px-3 text-left">Course / Installment</th>
                                                <th className="py-2 px-3 text-left whitespace-nowrap">Method</th>
                                                <th className="py-2 px-3 text-right whitespace-nowrap">Amount Paid</th>
                                                <th className="py-2 px-3 text-center whitespace-nowrap">Status</th>
                                                <th className="py-2 pl-3 text-right whitespace-nowrap">Receipt Slip</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {(ward.payments || []).length === 0 && (
                                                <tr>
                                                    <td colSpan={7} className="py-4 text-center text-slate-500 text-xs">
                                                        No payment records found yet.
                                                    </td>
                                                </tr>
                                            )}
                                            {(ward.payments || []).map((p) => (
                                                <tr key={p.paymentId} className="hover:bg-slate-50/50 align-middle">
                                                    <td className="py-2.5 pr-3 whitespace-nowrap text-slate-600 text-xs">
                                                        {formatDate(p.paidAt)}
                                                    </td>
                                                    <td className="py-2.5 px-3 whitespace-nowrap font-mono text-xs font-semibold text-slate-800">
                                                        {p.receiptNumber}
                                                    </td>
                                                    <td className="py-2.5 px-3 max-w-[260px] whitespace-normal break-words">
                                                        <div className="font-medium text-slate-800 leading-snug">{p.designation}</div>
                                                        {p.invoiceNumber && <div className="text-[11px] text-slate-500 font-mono mt-0.5">{p.invoiceNumber}</div>}
                                                    </td>
                                                    <td className="py-2.5 px-3 whitespace-nowrap">
                                                        <span className={`px-2 py-0.5 rounded text-[11px] font-medium inline-flex items-center gap-1 ${p.paymentMethod === 'AutoPay' || p.paymentMethod === 'Razorpay AutoPay'
                                                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold'
                                                            : 'bg-slate-100 text-slate-700'
                                                            }`}>
                                                            {(p.paymentMethod === 'AutoPay' || p.paymentMethod === 'Razorpay AutoPay') && <Zap size={11} className="fill-emerald-600 text-emerald-600" />}
                                                            {p.paymentMethod || 'Razorpay'}
                                                        </span>
                                                    </td>
                                                    <td className="py-2.5 px-3 whitespace-nowrap text-right font-bold text-emerald-700">
                                                        {money(p.amount)}
                                                    </td>
                                                    <td className="py-2.5 px-3 whitespace-nowrap text-center">
                                                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${p.status === 'verification_pending' ? 'bg-amber-50 text-amber-700 border-amber-200' : ['rejected', 'refunded'].includes(p.status) ? 'bg-red-50 text-red-700 border-red-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                                                            {({ verification_pending: 'Awaiting verification', rejected: 'Rejected', refunded: 'Refunded' } as Record<string, string>)[p.status] ?? 'Received'}
                                                        </span>
                                                    </td>
                                                    <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                                                        {!['verification_pending', 'rejected'].includes(p.status) && <button
                                                            onClick={() => downloadSlip(p)}
                                                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#1e3a8a] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                                                        >
                                                            <Download size={12} /> Download Slip
                                                        </button>}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        </>
                    )}

                    {page === 'results' && (
                        <>
                            {(ward.scheduledTests ?? []).length > 0 && (
                                <section className={card}>
                                    <div className={eyebrow}>Scheduled &amp; Upcoming Tests</div>
                                    <div className="mt-3 space-y-2.5">
                                        {(ward.scheduledTests ?? []).map(t => (
                                            <div key={t.testId} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 flex flex-wrap items-start justify-between gap-3">
                                                <div>
                                                    <div className="text-[11px] font-semibold text-slate-500">
                                                        {t.testType} • {formatDate(t.testDate)} • {t.courseTitle} ({t.batchName})
                                                    </div>
                                                    <div className="font-semibold text-slate-900 mt-0.5">{t.title}</div>
                                                    {t.subjects && t.subjects.length > 0 && (
                                                        <div className="flex flex-wrap gap-1.5 mt-2">
                                                            {t.subjects.map((sub, idx) => (
                                                                <span key={`${t.testId}-${sub.name}-${idx}`} className="inline-flex items-center rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                                                    {sub.name} (Max: {sub.maxMarks})
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                                <span className={`badge ${t.state === 'upcoming' ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                                                    {t.state === 'upcoming' ? 'Upcoming' : 'Awaiting Results'}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}
                            {ward.testResults.length === 0 && (ward.scheduledTests ?? []).length === 0 && (
                                <section className={`${card} text-center text-slate-500 text-xs py-8`}>No scheduled tests or published results yet.</section>
                            )}
                            {ward.testResults.map(r => (
                                <section key={r.test.testId} className={card}>
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div>
                                            <div className={eyebrow}>{r.test.testType} • {formatDate(r.test.testDate)} • {r.test.batchName}</div>
                                            <h3 className="font-semibold">{r.test.title}</h3>
                                        </div>
                                        {r.result?.grade && (
                                            <div className="flex flex-wrap items-center gap-3 text-xs">
                                                <span className={`badge ${gradeClass(r.result.grade)}`}>{r.result.grade}</span>
                                                <span><b>{r.result.percentage}%</b> ({r.result.total}/{r.maxTotal})</span>
                                                <span>Rank <b>{r.result.rank}</b> of {r.summary.classSize}</span>
                                                <button onClick={() => printReportCard(r)} className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 inline-flex items-center gap-1 cursor-pointer"><Printer size={12} /> Report card</button>
                                            </div>
                                        )}
                                    </div>
                                    <table className="w-full mt-3 text-[13px]">
                                        <thead><tr className={th}><th className="py-1.5">Subject</th><th>Marks</th><th>Max</th><th>Grade</th><th>Remarks</th></tr></thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {r.subjects.map(s => {
                                                const m = r.result?.marks[s.subjectId];
                                                return (
                                                    <tr key={s.subjectId}>
                                                        <td className="py-1.5 font-medium">{s.name}</td>
                                                        <td>{m?.absent ? <span className="text-red-600 font-semibold">Absent</span> : m?.marks ?? '—'}</td>
                                                        <td>{s.maxMarks}</td>
                                                        <td>{m?.grade ? <span className={`badge ${gradeClass(m.grade)}`}>{m.grade}</span> : '—'}</td>
                                                        <td className="text-slate-500">{m?.remarks || '—'}</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </section>
                            ))}
                        </>
                    )}

                    {page === 'timetable' && (
                        <>
                            {(ward.scheduledTests ?? []).length > 0 && (
                                <section className={card}>
                                    <div className={eyebrow}>Scheduled Tests &amp; Assessments</div>
                                    <div className="mt-2 divide-y divide-slate-100">
                                        {(ward.scheduledTests ?? []).map(t => (
                                            <div key={t.testId} className="py-2.5 flex items-center justify-between gap-3">
                                                <div>
                                                    <div className="font-medium text-sm text-slate-900">{t.title}</div>
                                                    <div className="text-xs text-slate-500">{t.testType} • {t.courseTitle} ({t.batchName})</div>
                                                </div>
                                                <div className="text-right shrink-0">
                                                    <div className="text-xs font-semibold text-slate-800">{formatDate(t.testDate)}</div>
                                                    <span className={`badge ${t.state === 'upcoming' ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                                                        {t.state === 'upcoming' ? 'Upcoming' : 'Awaiting Results'}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}
                            <section className={card}>
                                <div className={eyebrow}>{ward.preferredName}&apos;s weekly class schedule</div>
                                {(() => {
                                    const pageSize = 6;
                                    const total = ward.timetable.length;
                                    const totalPages = Math.max(1, Math.ceil(total / pageSize));
                                    const safePage = Math.min(timetablePage, totalPages);
                                    const start = (safePage - 1) * pageSize;
                                    const rows = ward.timetable.slice(start, start + pageSize);
                                    return (
                                        <>
                                            <div className="mt-2 divide-y divide-slate-100">
                                                {total === 0 && <p className="py-4 text-center text-slate-500 text-xs">No scheduled sessions this week.</p>}
                                                {rows.map(t => (
                                                    <div key={t.id} className="py-2.5 flex items-center justify-between gap-3 flex-wrap">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-12 text-center py-1 rounded-lg bg-blue-50 text-[#1e3a8a] font-bold text-xs">
                                                                <div>{t.day}</div>
                                                                <div className="text-base leading-none">{t.dateNum}</div>
                                                            </div>
                                                            <div>
                                                                <div className="font-semibold text-[13px]">{t.subject}</div>
                                                                <div className="text-xs text-slate-500">{t.time} • {t.studio}</div>
                                                            </div>
                                                        </div>
                                                        <div className="text-xs text-slate-500 font-medium">{t.faculty}</div>
                                                    </div>
                                                ))}
                                            </div>
                                            {total > 0 && (
                                                <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                                                    <span>Showing {start + 1}–{Math.min(start + pageSize, total)} of {total} sessions</span>
                                                    {totalPages > 1 && (
                                                        <div className="flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                disabled={safePage <= 1}
                                                                onClick={() => setTimetablePage(Math.max(1, safePage - 1))}
                                                                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                                            >
                                                                Previous
                                                            </button>
                                                            {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                                                                <button
                                                                    key={p}
                                                                    type="button"
                                                                    onClick={() => setTimetablePage(p)}
                                                                    className={`min-w-[28px] h-7 px-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${p === safePage ? 'bg-[#1e3a8a] text-white border-[#1e3a8a]' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
                                                                >
                                                                    {p}
                                                                </button>
                                                            ))}
                                                            <button
                                                                type="button"
                                                                disabled={safePage >= totalPages}
                                                                onClick={() => setTimetablePage(Math.min(totalPages, safePage + 1))}
                                                                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                                            >
                                                                Next
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </>
                                    );
                                })()}
                            </section>
                        </>
                    )}

                    {page === 'practice' && (() => {
                        const logs = ward.practiceLogs ?? [];
                        const pageSize = 7;
                        const total = logs.length;
                        const totalPages = Math.max(1, Math.ceil(total / pageSize));
                        const safePage = Math.min(practicePage, totalPages);
                        const start = (safePage - 1) * pageSize;
                        const pagedLogs = logs.slice(start, start + pageSize);
                        return (
                            <div className="space-y-4">
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                    <section className={card}>
                                        <div className={eyebrow}>Weekly practice log</div>
                                        <div className="mt-4 grid grid-cols-7 gap-2 text-center">
                                            {ward.weeklyPractice.map((d, idx) => (
                                                <div key={idx} className="flex flex-col items-center">
                                                    <div className="h-20 w-full bg-slate-100 rounded-lg flex items-end justify-center p-1">
                                                        <div className="w-full bg-[#1e3a8a] rounded-sm transition-all" style={{ height: `${Math.min(100, (d.hours / 4) * 100)}%` }} />
                                                    </div>
                                                    <div className="text-xs font-semibold mt-1">{d.shortDay}</div>
                                                    <div className="text-[10px] text-slate-500">{d.hours}h</div>
                                                </div>
                                            ))}
                                        </div>
                                    </section>
                                    <section className={card}>
                                        <div className={eyebrow}>Cohort comparison</div>
                                        <div className="mt-4 flex flex-col gap-3">
                                            <div className="text-2xl font-bold text-[#1e3a8a]">{ward.practiceHours} hours logged</div>
                                            <p className="text-xs text-slate-600">{ward.practiceHours > 0 ? ward.practiceCohortDiff : 'No practice logged yet'}</p>
                                            <button onClick={() => setModal('practice')} className="px-3 py-2 rounded-lg bg-[#1e3a8a] text-white text-xs font-semibold self-start cursor-pointer flex items-center gap-1.5"><Flame size={14} /> Add Practice Entry</button>
                                        </div>
                                    </section>
                                </div>

                                <section className={card}>
                                    <div className={eyebrow}>Practice Log Details</div>
                                    <table className="w-full mt-2 text-[13px]">
                                        <thead>
                                            <tr className={th}>
                                                <th className="py-1.5">Date</th>
                                                <th>Hours</th>
                                                <th>Drill / Topic</th>
                                                <th>Notes</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {total === 0 && (
                                                <tr>
                                                    <td colSpan={4} className="py-6 text-center text-slate-500 text-xs">
                                                        No practice entries logged yet.
                                                    </td>
                                                </tr>
                                            )}
                                            {pagedLogs.map(log => (
                                                <tr key={log.logId}>
                                                    <td className="py-2 whitespace-nowrap">{formatDate(log.date)}</td>
                                                    <td className="font-semibold text-[#1e3a8a]">{log.hours} hrs</td>
                                                    <td>{log.piece || '—'}</td>
                                                    <td className="text-slate-500">{log.notes || '—'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                    {total > 0 && (
                                        <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                                            <span>Showing {start + 1}–{Math.min(start + pageSize, total)} of {total} entries</span>
                                            {totalPages > 1 && (
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        disabled={safePage <= 1}
                                                        onClick={() => setPracticePage(Math.max(1, safePage - 1))}
                                                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                                    >
                                                        Previous
                                                    </button>
                                                    {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                                                        <button
                                                            key={p}
                                                            type="button"
                                                            onClick={() => setPracticePage(p)}
                                                            className={`min-w-[28px] h-7 px-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${p === safePage ? 'bg-[#1e3a8a] text-white border-[#1e3a8a]' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
                                                        >
                                                            {p}
                                                        </button>
                                                    ))}
                                                    <button
                                                        type="button"
                                                        disabled={safePage >= totalPages}
                                                        onClick={() => setPracticePage(Math.min(totalPages, safePage + 1))}
                                                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                                    >
                                                        Next
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </section>
                            </div>
                        );
                    })()}

                    {page === 'notices' && (
                        <section className={card}>
                            <div className="flex items-center justify-between gap-3 flex-wrap">
                                <div className={eyebrow}>Notices & circulars</div>
                                {/* Type filter with counts, colour-matched to the cards */}
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    {(['all', ...Object.keys(NOTICE_TYPES)] as string[]).map(type => {
                                        const count = type === 'all' ? household.notices.length : household.notices.filter(n => (n.noticeType ?? 'notice') === type).length;
                                        if (type !== 'all' && count === 0) return null;
                                        const active = noticeFilter === type;
                                        const t = type === 'all' ? null : NOTICE_TYPES[type];
                                        const Icon = t?.icon;
                                        return (
                                            <button key={type} onClick={() => setNoticeFilter(type)}
                                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer transition ${active ? (t ? t.pill : 'bg-[#1e3a8a] text-white border-[#1e3a8a]') : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>
                                                {Icon && <Icon size={12} />} {t ? t.label : 'All'} <span className="opacity-70">{count}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                            <div className="mt-3 flex flex-col gap-2.5">
                                {(() => {
                                    const list = household.notices.filter(n => noticeFilter === 'all' || (n.noticeType ?? 'notice') === noticeFilter);
                                    if (list.length === 0) return <p className="py-6 text-center text-slate-500 text-xs">No notices published.</p>;
                                    return list.map(n => <NoticeCard key={n.noticeId} notice={n} />);
                                })()}
                            </div>
                        </section>
                    )}

                    {page === 'advisory' && (
                        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
                            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                                <div>
                                    <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#1e3a8a]">Requests</div>
                                    <h2 className="mt-1 text-lg font-bold tracking-tight text-slate-900">{ward.name}&apos;s requests</h2>
                                    <p className="mt-1 text-sm text-slate-500">View meeting and leave request details and status.</p>
                                </div>
                                {requestCategory === 'advisory' && ward.primaryMentor && <button onClick={() => setModal('advisory')} className="rounded-xl bg-[#1e3a8a] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1e40af]">Request a meeting</button>}
                            </div>
                            {(() => {
                                const advisory = household.advisoryRequests.filter(request => request.studentId === ward.id);
                                const absences = (household.absenceRequests ?? []).filter(request => request.studentId === ward.id);
                                const records = requestCategory === 'advisory' ? advisory : absences;
                                const getStatus = (status: string) => {
                                    if (status === 'confirmed' || status === 'approved') return 'confirmed';
                                    if (status === 'cancelled' || status === 'rejected') return 'cancelled';
                                    return 'pending';
                                };
                                const counts = {
                                    all: records.length,
                                    pending: records.filter(request => getStatus(request.status) === 'pending').length,
                                    confirmed: records.filter(request => getStatus(request.status) === 'confirmed').length,
                                    cancelled: records.filter(request => getStatus(request.status) === 'cancelled').length,
                                };
                                const visible = requestStatusFilter === 'all'
                                    ? records
                                    : records.filter(request => getStatus(request.status) === requestStatusFilter);
                                const totalPages = Math.max(1, Math.ceil(visible.length / REQUESTS_PER_PAGE));
                                const currentPage = Math.min(requestPage, totalPages);
                                const pageItems = visible.slice((currentPage - 1) * REQUESTS_PER_PAGE, currentPage * REQUESTS_PER_PAGE);
                                const badge = (status: string) => {
                                    const normalized = getStatus(status);
                                    if (normalized === 'confirmed') return { label: 'Confirmed', style: 'border-emerald-200 bg-emerald-50 text-emerald-700' };
                                    if (normalized === 'cancelled') return { label: 'Cancelled', style: 'border-slate-200 bg-slate-100 text-slate-600' };
                                    return { label: 'Pending', style: 'border-amber-200 bg-amber-50 text-amber-800' };
                                };
                                return (
                                    <>
                                        <div className="mt-5 inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1" role="tablist" aria-label="Request type">
                                            {([{ id: 'advisory', label: 'Advisory Requests' }, { id: 'absence', label: 'Leave Requests' }] as const).map(item => (
                                                <button key={item.id} type="button" role="tab" aria-selected={requestCategory === item.id}
                                                    onClick={() => { setRequestCategory(item.id); setRequestStatusFilter('all'); setRequestPage(1); }}
                                                    className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition ${requestCategory === item.id ? 'bg-[#1e3a8a] text-white shadow-sm' : 'text-slate-600 hover:bg-white hover:text-slate-900'}`}>
                                                    {item.label} ({item.id === 'advisory' ? advisory.length : absences.length})
                                                </button>
                                            ))}
                                        </div>
                                        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filter requests by status">
                                            {(['all', 'pending', 'confirmed', 'cancelled'] as const).map(status => (
                                                <button key={status} type="button" aria-pressed={requestStatusFilter === status}
                                                    onClick={() => { setRequestStatusFilter(status); setRequestPage(1); }}
                                                    className={`rounded-lg border px-3.5 py-2 text-xs font-semibold capitalize transition ${requestStatusFilter === status ? 'border-[#1e3a8a] bg-[#1e3a8a] text-white shadow-sm' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'}`}>
                                                    {status === 'all' ? 'All' : status} ({counts[status]})
                                                </button>
                                            ))}
                                        </div>
                                        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                                            {visible.length === 0 && <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500 md:col-span-2">No {requestCategory === 'advisory' ? 'advisory' : 'leave'} requests in this filter.</div>}
                                            {requestCategory === 'advisory' && (pageItems as AdvisoryRequest[]).map(request => {
                                                const state = badge(request.status);
                                                return (
                                                    <article key={request.bookingId} className={`rounded-2xl border border-l-4 border-slate-200 border-l-[#1e3a8a] bg-white p-5 shadow-sm transition hover:shadow-md ${pageItems.length === 1 ? 'md:col-span-2' : ''}`}>
                                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                                            <div>
                                                                <div className="font-semibold text-slate-900">{formatDateTime(request.slotAt)}</div>
                                                                <div className="mt-3 text-base leading-relaxed text-slate-700">{request.topic}</div>
                                                                {request.mentorName && <div className="mt-3 text-sm text-slate-500">Coach: {request.mentorName}</div>}
                                                                <div className="mt-3 text-sm text-slate-500">Submitted: {formatDateTime(request.createdAt)}</div>
                                                            </div>
                                                            <span className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${state.style}`}>{state.label}</span>
                                                        </div>
                                                    </article>
                                                );
                                            })}
                                            {requestCategory === 'absence' && (pageItems as ParentAbsenceRequest[]).map(request => {
                                                const state = badge(request.status);
                                                return (
                                                    <article id={`absence-request-${request.requestId}`} key={request.requestId} className={`rounded-xl border border-l-4 p-4 shadow-xs transition ${pageItems.length === 1 ? 'md:col-span-2' : ''} ${highlightedAbsenceRequestId === request.requestId ? 'border-indigo-400 border-l-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-100' : 'border-slate-200 border-l-[#1e3a8a] bg-gradient-to-r from-slate-50/80 to-white hover:shadow-sm'}`}>
                                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                                            <div>
                                                                <div className="font-semibold text-slate-900">Leave · {request.fromDate === request.toDate ? formatDate(request.fromDate) : `${formatDate(request.fromDate)} – ${formatDate(request.toDate)}`}</div>
                                                                <div className="mt-2 text-sm leading-relaxed text-slate-700">{request.reason}</div>
                                                                <div className="mt-3 text-xs text-slate-500">Submitted: {formatDateTime(request.createdAt)}</div>
                                                            </div>
                                                            <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${state.style}`}>{state.label}</span>
                                                        </div>
                                                    </article>
                                                );
                                            })}
                                        </div>
                                        {visible.length > REQUESTS_PER_PAGE && (
                                            <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                                                <span className="text-xs text-slate-500">Page {currentPage} of {totalPages} · {visible.length} requests</span>
                                                <div className="flex items-center gap-2">
                                                    <button type="button" disabled={currentPage === 1} onClick={() => setRequestPage(currentPage - 1)}
                                                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Previous</button>
                                                    <button type="button" disabled={currentPage === totalPages} onClick={() => setRequestPage(currentPage + 1)}
                                                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Next</button>
                                                </div>
                                            </div>
                                        )}
                                    </>
                                );
                            })()}
                        </section>
                    )}

                    {page === 'activities' && <ActivitiesSection ward={ward} money={money} />}
                    {page === 'matches' && <ActivitiesSection ward={ward} money={money} show={['teams', 'fixtures', 'results']} kinds={k => k !== 'tournament'} />}
                    {page === 'tournaments' && <ActivitiesSection ward={ward} money={money} show={['fixtures', 'results']} kinds={k => k === 'tournament'} />}
                    {page === 'progress' && (
                        <>
                            <ActivitiesSection ward={ward} money={money} show={['skills']} />
                            {(ward.testResults ?? []).length > 0 && (
                                <button type="button" onClick={() => setPage('results')} className={`${card} mt-4 w-full text-left flex items-center justify-between text-sm font-semibold text-[#1e3a8a] hover:bg-slate-50`}>
                                    See test results <ChevronRight size={15} />
                                </button>
                            )}
                        </>
                    )}
                    {page === 'membership' && <ActivitiesSection ward={ward} money={money} show={['memberships']} />}
                    {page === 'equipment' && <ActivitiesSection ward={ward} money={money} show={['equipment']} />}

                    {page === 'achievements' && (() => {
                        const ownIds = new Set(ward.distinctions.map(d => d.id));
                        const boardOthers = (household.achievementBoard ?? []).filter(a => !ownIds.has(a.achievementId));
                        return (
                            <div className="grid grid-cols-1 gap-4">
                                <section className={card}>
                                    {ward.distinctions.length === 0 ? (
                                        <>
                                            <div className={eyebrow}>{ward.preferredName}&apos;s achievements</div>
                                            <p className="mt-3 py-4 text-center text-slate-500 text-xs">No personal achievements yet.</p>
                                        </>
                                    ) : (
                                    <CardSlider key={ward.id} title={`${ward.preferredName}'s achievements`} label={`${ward.preferredName}'s achievements`}>
                                        {ward.distinctions.map(d => (
                                            <AchievementTile key={d.id} tone="gold" title={d.title} photoUrl={d.photoUrl} bannerUrl={d.bannerUrl}
                                                meta={[d.grade, d.issuer ? `by ${d.issuer}` : null]} footer={ward.preferredName}
                                                onView={src => setPhotoView({ src, title: `${d.title} · ${ward.preferredName}` })} />
                                        ))}
                                    </CardSlider>
                                    )}
                                </section>

                                {boardOthers.length > 0 && (
                                    <section className={card}>
                                        <CardSlider title="Academy Achievement Board" label="academy achievements">
                                            {boardOthers.map(a => (
                                                <AchievementTile key={a.achievementId} tone="navy" title={a.title} photoUrl={a.photoUrl} bannerUrl={a.bannerUrl}
                                                    meta={[a.level, a.issuer ? `by ${a.issuer}` : null]} footer={a.studentName} date={a.awardDate ? formatDate(a.awardDate) : null}
                                                    onView={src => setPhotoView({ src, title: `${a.title} · ${a.studentName}` })} />
                                            ))}
                                        </CardSlider>
                                    </section>
                                )}
                            </div>
                        );
                    })()}

                    {page === 'id-card' && (
                        <div className="space-y-4">
                            <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
                                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                                    <div>
                                        <div className={eyebrow}>Digital Identity Card</div>
                                        <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                                            {ward.name} — Student ID Card
                                        </h2>
                                        <p className="text-xs text-slate-500 mt-0.5">
                                            Official academy identity card with front &amp; back QR verification, CR80 PDF, PNG, and print support.
                                        </p>
                                    </div>
                                </div>

                                {ward.idCard ? (
                                    <div className="flex justify-center py-2">
                                        <StudentIdCard card={ward.idCard} compact />
                                    </div>
                                ) : (
                                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                                        <CreditCard className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                                        <div className="text-sm font-semibold text-slate-700">
                                            Digital ID Card Not Generated Yet
                                        </div>
                                        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                                            Once your enrollment is approved and student photograph is on file, your Digital Student ID Card will appear here automatically.
                                        </p>
                                    </div>
                                )}
                            </section>
                        </div>
                    )}
                </div>
            </main>

            {/* Other Portals Modals (Practice, Absence, Advisory) */}
            {modal === 'practice' && (
                <PortalModal title={`Log practice for ${ward.preferredName}`} onClose={() => setModal(null)}>
                    <PracticeLogForm
                        onSubmit={payload => action({ action: 'submit_practice_log', wardId: ward.id, ...payload })}
                    />
                </PortalModal>
            )}
            {modal === 'absence' && (
                <PortalModal title={`Request absence for ${ward.preferredName}`} onClose={() => setModal(null)}>
                    <AbsenceRequestForm onSubmit={values => action({ action: 'request_absence', wardId: ward.id, ...values })} />
                </PortalModal>
            )}
            {modal === 'advisory' && (
                <PortalModal title="Book an advisory meeting" onClose={() => setModal(null)}>
                    <SimpleForm fields={[{ name: 'slotDate', label: 'Preferred time', type: 'datetime-local' }, { name: 'topic', label: 'Topic' }]}
                        submitLabel="Request meeting" onSubmit={v => action({ action: 'book_advisory', wardId: ward.id, ...v })} />
                </PortalModal>
            )}

            {/* Complete Fee & Installment Payment Modal with Razorpay */}
            {modal === 'pay' && payTarget && (
                <PortalModal
                    title={payTarget.type === 'course'
                        ? `Clear Course Balance: ${payTarget.course.courseTitle}`
                        : `Pay Installment: ${payTarget.course.courseTitle}`}
                    onClose={() => setModal(null)}
                >
                    <div className="flex flex-col gap-3.5">
                        <div className="p-3 bg-blue-50/60 border border-blue-100 rounded-xl text-xs space-y-1">
                            <div className="flex justify-between">
                                <span className="text-slate-500">Student:</span>
                                <span className="font-semibold text-slate-800">{ward.name}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Course:</span>
                                <span className="font-semibold text-slate-800">{payTarget.course.courseTitle}</span>
                            </div>
                            {payTarget.type === 'installment' && payTarget.installment && (
                                <div className="flex justify-between">
                                    <span className="text-slate-500">Installment:</span>
                                    <span className="font-medium text-slate-700">{payTarget.installment.designation}</span>
                                </div>
                            )}
                            <div className="flex justify-between border-t border-blue-100 pt-1 mt-1 font-bold">
                                <span className="text-slate-700">Scheduled Amount Due:</span>
                                <span className="text-blue-900">
                                    {money(payTarget.type === 'course' ? payTarget.course.balanceAmount : (payTarget.installment?.balanceAmount || 0))}
                                </span>
                            </div>
                        </div>

                        {/* Payment Amount Input */}
                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                Amount to Pay ({household.currency || 'INR'})
                            </label>
                            <input
                                type="number"
                                min="1"
                                step="any"
                                value={payAmount}
                                onChange={(e) => setPayAmount(e.target.value)}
                                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1e3a8a] font-semibold"
                                placeholder="Enter amount"
                            />
                            {/* Dynamic Excess Rollover Explanation */}
                            {payTarget.type === 'installment' && payTarget.installment && Number(payAmount) > payTarget.installment.balanceAmount && (
                                <div className="mt-1.5 p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 flex items-start gap-1.5">
                                    <CheckCircle size={13} className="shrink-0 mt-0.5 text-emerald-600" />
                                    <span>
                                        <b>Advance Credit Rollover:</b> Excess amount of <b>{money(Number(payAmount) - payTarget.installment.balanceAmount)}</b> will automatically be credited to the next unpaid installment of this course.
                                    </span>
                                </div>
                            )}
                            {payTarget.type === 'installment' && payTarget.installment && Number(payAmount) < payTarget.installment.balanceAmount && Number(payAmount) > 0 && (
                                <div className="mt-1.5 text-[11px] text-blue-700">
                                    <b>Partial Payment:</b> {payTarget.course.installments.some(i => i.installmentNumber > payTarget.installment!.installmentNumber && i.balanceAmount > 0)
                                        ? <>The remaining <b>{money(payTarget.installment.balanceAmount - Number(payAmount))}</b> will be added equally to your remaining installments.</>
                                        : <>The remaining <b>{money(payTarget.installment.balanceAmount - Number(payAmount))}</b> will stay due on this installment.</>}
                                </div>
                            )}
                        </div>

                        {/* Payment method: Razorpay only, settled automatically */}
                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1.5">
                                Payment Method
                            </label>
                            <div className="p-3 rounded-lg border border-[#1e3a8a] bg-blue-50/50 ring-1 ring-[#1e3a8a] flex items-start gap-3">
                                <div className="h-9 w-9 rounded-lg bg-[#1e3a8a] text-white flex items-center justify-center shrink-0">
                                    <CreditCard size={17} />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-bold text-sm text-[#1e3a8a]">Razorpay</span>
                                        <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                                            <Zap size={10} className="fill-emerald-600 text-emerald-600" /> AutoPay
                                        </span>
                                    </div>
                                    <div className="text-[11px] text-slate-600 mt-0.5">UPI, cards, net banking and wallets</div>
                                </div>
                                <CheckCircle size={16} className="text-[#1e3a8a] shrink-0" />
                            </div>
                        </div>

                        {payError && (
                            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                                {payError}
                            </div>
                        )}

                        <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setModal(null)}
                                disabled={isProcessingPay}
                                className="px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleExecutePayment}
                                disabled={isProcessingPay || Number(payAmount) <= 0}
                                className="px-4 py-2 rounded-lg text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition disabled:opacity-50 bg-[#1e3a8a] hover:bg-[#1e40af]"
                            >
                                {isProcessingPay ? <Loader2 size={13} className="animate-spin" /> : <CreditCard size={13} />}
                                {isProcessingPay ? 'Processing…' : `Pay ${money(Number(payAmount) || 0)} with Razorpay`}
                            </button>
                        </div>
                    </div>
                </PortalModal>
            )}

            {/* Final Course Invoice Modal (Consolidated All Installments) */}
            {viewingFinalInvoiceCourse && (
                <PortalModal title="Consolidated Final Course Tax Invoice" onClose={() => setViewingFinalInvoiceCourse(null)} width="max-w-2xl">
                    <div className="space-y-4 text-xs">
                        {/* Header info */}
                        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between flex-wrap gap-2">
                            <div>
                                <div className="font-bold text-sm text-slate-900">{viewingFinalInvoiceCourse.courseTitle}</div>
                                <div className="text-slate-500 text-[11px] font-mono mt-0.5">
                                    {viewingFinalInvoiceCourse.finalInvoiceNumber || `FINAL-INV-${viewingFinalInvoiceCourse.courseCode}-${ward.enrollmentNumber || 'ENR'}`}
                                </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                                <CheckCircle size={13} /> 100% PAID IN FULL
                            </span>
                        </div>

                        {/* Student & Course Details */}
                        <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50/50 border border-slate-100 rounded-lg text-slate-600">
                            <div>
                                <div>Student: <b className="text-slate-800">{ward.name}</b></div>
                                <div>Enrollment ID: <b className="font-mono text-slate-800">{ward.enrollmentNumber || '—'}</b></div>
                                <div>Parent / Guardian: <b className="text-slate-800">{household.guardianName}</b></div>
                            </div>
                            <div>
                                <div>Campus Branch: <b className="text-slate-800">{ward.branchName || 'Main Branch'}</b></div>
                                <div>Batch: <b className="text-slate-800">{viewingFinalInvoiceCourse.batchName || 'General Stream'}</b></div>
                                <div>Completion Date: <b className="text-slate-800">{formatDate(viewingFinalInvoiceCourse.finalInvoiceDate || new Date().toISOString())}</b></div>
                            </div>
                        </div>

                        {/* Financial Summary */}
                        <div className="grid grid-cols-3 gap-2">
                            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-center">
                                <div className="text-[10px] text-slate-500 uppercase font-semibold">Total Course Fee</div>
                                <div className="font-bold text-sm text-slate-900 mt-0.5">{money(viewingFinalInvoiceCourse.totalFee)}</div>
                            </div>
                            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-center">
                                <div className="text-[10px] text-emerald-700 uppercase font-semibold">Total Paid (100%)</div>
                                <div className="font-bold text-sm text-emerald-700 mt-0.5">{money(viewingFinalInvoiceCourse.paidAmount)}</div>
                            </div>
                            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-center">
                                <div className="text-[10px] text-slate-500 uppercase font-semibold">Outstanding Balance</div>
                                <div className="font-bold text-sm text-slate-700 mt-0.5">{money(viewingFinalInvoiceCourse.balanceAmount)}</div>
                            </div>
                        </div>

                        {/* Installments Table */}
                        <div>
                            <div className="font-bold text-slate-800 mb-2">Itemized Schedule of All Installments</div>
                            <div className="overflow-x-auto border border-slate-200 rounded-lg">
                                <table className="w-full text-left text-[12px]">
                                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase">
                                        <tr>
                                            <th className="p-2">#</th>
                                            <th className="p-2">Installment / Invoice</th>
                                            <th className="p-2">Due Date</th>
                                            <th className="p-2 text-right">Scheduled</th>
                                            <th className="p-2 text-right">Paid</th>
                                            <th className="p-2">Receipt</th>
                                            <th className="p-2 text-center">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {viewingFinalInvoiceCourse.installments.map((inst, idx) => (
                                            <tr key={inst.invoiceId || idx} className="hover:bg-slate-50/50">
                                                <td className="p-2 text-slate-400 font-mono text-[11px]">{inst.installmentNumber || idx + 1}</td>
                                                <td className="p-2">
                                                    <div className="font-semibold text-slate-800">{inst.designation}</div>
                                                    <div className="text-[10px] text-slate-500 font-mono">{inst.invoiceNumber}</div>
                                                </td>
                                                <td className="p-2 whitespace-nowrap text-slate-600">{formatDate(inst.dueDate)}</td>
                                                <td className="p-2 text-right font-medium">{money(inst.amount)}</td>
                                                <td className="p-2 text-right font-semibold text-emerald-700">{money(inst.paidAmount)}</td>
                                                <td className="p-2 text-slate-600 font-mono text-[11px]">{inst.receiptNumber || '—'}</td>
                                                <td className="p-2 text-center">
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                        PAID
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Official Certification Stamp */}
                        <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg text-center text-emerald-900">
                            <div className="font-bold text-xs uppercase tracking-wide">Course Fee Reconciled & Paid in Full</div>
                            <div className="text-[11px] text-emerald-700 mt-0.5">All {viewingFinalInvoiceCourse.installments.length} installments settled. This document serves as official course fee clearance.</div>
                        </div>

                        {/* Footer buttons */}
                        <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setViewingFinalInvoiceCourse(null)}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                onClick={() => printFinalCourseInvoice(viewingFinalInvoiceCourse)}
                                className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition"
                            >
                                <Printer size={13} /> Print / Save as PDF
                            </button>
                        </div>
                    </div>
                </PortalModal>
            )}

            {/* Installment Tax Invoice Preview Modal */}
            {viewingInstallmentInvoice && (
                <PortalModal title="Installment Tax Invoice" onClose={() => setViewingInstallmentInvoice(null)} width="max-w-lg">
                    <div className="space-y-3.5 text-xs">
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between">
                            <div>
                                <div className="font-bold text-sm text-slate-900">{viewingInstallmentInvoice.course.courseTitle}</div>
                                <div className="text-slate-500 text-[11px] font-mono mt-0.5">{viewingInstallmentInvoice.inst.invoiceNumber}</div>
                            </div>
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${viewingInstallmentInvoice.inst.balanceAmount <= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                                {viewingInstallmentInvoice.inst.balanceAmount <= 0 ? 'PAID' : 'PENDING'}
                            </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 p-2.5 bg-slate-50/50 border border-slate-100 rounded-lg text-slate-600">
                            <div>Student: <b className="text-slate-800">{ward.name}</b></div>
                            <div>Due Date: <b className="text-slate-800">{formatDate(viewingInstallmentInvoice.inst.dueDate)}</b></div>
                            <div>Installment: <b className="text-slate-800">Part {viewingInstallmentInvoice.inst.installmentNumber || 1}</b></div>
                            <div>Course: <b className="text-slate-800">{viewingInstallmentInvoice.course.courseCode}</b></div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                            <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-center">
                                <div className="text-[10px] text-slate-500 uppercase">Scheduled</div>
                                <div className="font-bold text-sm text-slate-900">{money(viewingInstallmentInvoice.inst.amount)}</div>
                            </div>
                            <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-center">
                                <div className="text-[10px] text-emerald-700 uppercase">Paid</div>
                                <div className="font-bold text-sm text-emerald-700">{money(viewingInstallmentInvoice.inst.paidAmount)}</div>
                            </div>
                            <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-center">
                                <div className="text-[10px] text-slate-500 uppercase">Balance</div>
                                <div className="font-bold text-sm text-slate-900">{money(viewingInstallmentInvoice.inst.balanceAmount)}</div>
                            </div>
                        </div>

                        {viewingInstallmentInvoice.inst.payments && viewingInstallmentInvoice.inst.payments.length > 0 && (
                            <div>
                                <div className="font-bold text-slate-800 mb-1.5">Payment Transactions</div>
                                <div className="border border-slate-200 rounded-lg overflow-hidden">
                                    <table className="w-full text-left text-[11.5px]">
                                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                            <tr>
                                                <th className="p-2">Receipt</th>
                                                <th className="p-2">Date</th>
                                                <th className="p-2">Method</th>
                                                <th className="p-2 text-right">Amount</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {viewingInstallmentInvoice.inst.payments.map((p, idx) => (
                                                <tr key={p.paymentId || idx}>
                                                    <td className="p-2 font-mono font-medium">{p.receiptNumber}</td>
                                                    <td className="p-2">{formatDate(p.createdAt)}</td>
                                                    <td className="p-2">{p.paymentMethod}</td>
                                                    <td className="p-2 text-right font-bold text-emerald-700">{money(p.amount)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setViewingInstallmentInvoice(null)}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                onClick={() => printInstallmentInvoice(viewingInstallmentInvoice.inst, viewingInstallmentInvoice.course)}
                                className="px-4 py-1.5 rounded-lg bg-[#1e3a8a] hover:bg-[#1e40af] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition"
                            >
                                <Printer size={13} /> Print / Save PDF
                            </button>
                        </div>
                    </div>
                </PortalModal>
            )}
        </div>
    );
}

const MEMBERSHIP_BADGE: Record<string, { label: string; cls: string }> = {
    active: { label: 'Active', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    expiring: { label: 'Expiring soon', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    expired: { label: 'Expired', cls: 'bg-red-50 text-red-700 border-red-200' },
    upcoming: { label: 'Starts soon', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
    paused: { label: 'Paused', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
    cancelled: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-500 border-slate-200' },
};
const RESULT_BADGE: Record<string, string> = {
    won: 'bg-emerald-50 text-emerald-700 border-emerald-200', pass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    lost: 'bg-red-50 text-red-700 border-red-200', fail: 'bg-red-50 text-red-700 border-red-200',
    drawn: 'bg-slate-100 text-slate-700 border-slate-200',
};
const titleCase = (v: string) => v.charAt(0).toUpperCase() + v.slice(1).replace(/_/g, ' ');

function ActivityEmpty({ text }: { text: string }) {
    return <p className="col-span-full py-4 text-center text-slate-500 text-xs">{text}</p>;
}

/** Parent view of the sports / activity modules for one child (GET /portal → wards[].activities). */
type ActivityBlock = 'teams' | 'fixtures' | 'results' | 'memberships' | 'skills' | 'equipment';
function ActivitiesSection({ ward, money, show, kinds }: {
    ward: Ward; money: (v: number) => string;
    /** Blocks to show (all when left out) and the event kinds for fixtures / results (all when left out). */
    show?: ActivityBlock[]; kinds?: (kind: string) => boolean;
}) {
    const all: WardActivities = ward.activities ?? { teams: [], events: [], memberships: [], assessments: [], equipment: [] };
    const a: WardActivities = kinds ? { ...all, events: all.events.filter(e => kinds(e.kind)) } : all;
    const on = (b: ActivityBlock) => !show || show.includes(b);
    const tournamentsOnly = Boolean(kinds && !kinds('match') && kinds('tournament'));
    const today = localToday();
    const name = ward.preferredName || ward.name;
    const upcoming = a.events
        .filter(e => e.date.slice(0, 10) >= today && e.status !== 'completed')
        .sort((x, y) => `${x.date}${x.startTime ?? ''}`.localeCompare(`${y.date}${y.startTime ?? ''}`));
    const results = a.events
        .filter(e => e.status === 'completed' || (e.date.slice(0, 10) < today && e.status !== 'cancelled'))
        .sort((x, y) => y.date.localeCompare(x.date));
    const assessments = [...a.assessments].sort((x, y) => y.date.localeCompare(x.date));
    const kindIcon = (kind: string) => kind === 'match' ? Trophy : kind === 'tournament' ? Medal : Calendar;

    return (
        <div className="grid grid-cols-1 gap-4">
            {on('teams') && (
                <section className={card}>
                    <div className={eyebrow}>{name}&apos;s teams</div>
                    <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                        {a.teams.length === 0 && <ActivityEmpty text={`${name} isn't in a team yet.`} />}
                        {a.teams.map((t, i) => (
                            <div key={`${t.name}-${i}`} className="flex items-center gap-3.5 p-3.5 rounded-xl bg-gradient-to-r from-indigo-50/60 via-white to-white border border-slate-200 border-l-4 border-l-[#1e3a8a] shadow-xs">
                                <div className="h-10 w-10 rounded-xl bg-[#1e3a8a] text-white flex items-center justify-center shrink-0 shadow-xs">
                                    {t.jerseyNumber !== null && t.jerseyNumber !== undefined ? <span className="text-sm font-bold">#{t.jerseyNumber}</span> : <Users size={19} />}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="font-bold text-[13.5px] text-slate-900 truncate">{t.name}</div>
                                    <div className="mt-1 flex items-center gap-1.5 flex-wrap text-[11px] text-slate-500">
                                        {t.discipline && <span className="font-medium text-slate-600">{t.discipline}</span>}
                                        {t.position && <span>• {t.position}</span>}
                                        {t.isCaptain && <span className="px-2 py-0.5 rounded-full bg-amber-100/80 text-amber-800 font-semibold text-[10px]">Captain</span>}
                                        {t.coach && <span>• Coach {t.coach}</span>}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {on('fixtures') && (
                <section className={card}>
                    <div className={eyebrow}>{tournamentsOnly ? 'Upcoming tournaments' : 'Upcoming fixtures & events'}</div>
                    <div className="mt-3 flex flex-col gap-2">
                        {upcoming.length === 0 && <ActivityEmpty text={tournamentsOnly ? `${name} isn't entered in an upcoming tournament.` : 'No matches or events scheduled in the next 90 days.'} />}
                        {upcoming.map(e => {
                            const Icon = kindIcon(e.kind);
                            return (
                                <div key={e.eventId} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/60">
                                    <div className="h-11 w-11 rounded-xl bg-white border border-slate-200 flex flex-col items-center justify-center shrink-0">
                                        <span className="text-[13px] font-bold text-[#1e3a8a] leading-none">{Number(e.date.slice(8, 10))}</span>
                                        <span className="text-[9px] uppercase font-semibold text-slate-500">{new Date(Number(e.date.slice(0, 4)), Number(e.date.slice(5, 7)) - 1, 1).toLocaleDateString(undefined, { month: 'short' })}</span>
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="font-semibold text-[13px] text-slate-900 truncate flex items-center gap-1.5"><Icon size={13} className="text-[#1e3a8a] shrink-0" /> {e.title}</div>
                                        <div className="mt-0.5 flex items-center gap-2 flex-wrap text-[11px] text-slate-500">
                                            <span>{titleCase(e.kind)}</span>
                                            {e.opponent && <span>• vs {e.opponent}</span>}
                                            <span>• {formatDate(e.date)}{e.startTime ? `, ${e.startTime.slice(0, 5)}` : ''}</span>
                                            {e.venue && <span className="flex items-center gap-0.5"><MapPin size={11} /> {e.venue}</span>}
                                        </div>
                                    </div>
                                    {e.status === 'cancelled'
                                        ? <span className="px-2 py-0.5 rounded-full border text-[10px] font-semibold bg-slate-100 text-slate-500 border-slate-200">Cancelled</span>
                                        : e.date.slice(0, 10) === today && <span className="px-2 py-0.5 rounded-full border text-[10px] font-semibold bg-amber-50 text-amber-700 border-amber-200">Today</span>}
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {on('results') && (
                <section className={card}>
                    <div className={eyebrow}>{tournamentsOnly ? 'Tournament results' : 'Recent results'}</div>
                    <div className="mt-3 flex flex-col gap-2">
                        {results.length === 0 && <ActivityEmpty text="No results from the last 60 days." />}
                        {results.map(e => {
                            const outcome = e.myResult || e.result;
                            const pending = e.status !== 'completed';
                            return (
                                <div key={e.eventId} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200">
                                    <div className="min-w-0">
                                        <div className="font-semibold text-[13px] text-slate-900 truncate">{e.title}</div>
                                        <div className="mt-0.5 text-[11px] text-slate-500 flex flex-wrap gap-2">
                                            <span>{titleCase(e.kind)}</span>
                                            {e.opponent && <span>• vs {e.opponent}</span>}
                                            <span>• {formatDate(e.date)}</span>
                                            {e.score && <span className="font-semibold text-slate-700">• Score {e.score}</span>}
                                        </div>
                                    </div>
                                    {pending
                                        ? <span className="px-2 py-0.5 rounded-full border text-[10px] font-semibold bg-amber-50 text-amber-700 border-amber-200 shrink-0">Result awaited</span>
                                        : outcome
                                            ? <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${RESULT_BADGE[outcome.toLowerCase()] ?? 'bg-indigo-50 text-indigo-700 border-indigo-200'}`}>{titleCase(outcome)}</span>
                                            : <span className="px-2 py-0.5 rounded-full border text-[10px] font-semibold bg-slate-100 text-slate-600 border-slate-200 shrink-0">Completed</span>}
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {on('memberships') && (
                <section className={card}>
                    <div className={eyebrow}>Memberships</div>
                    <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                        {a.memberships.length === 0 && <ActivityEmpty text={`${name} has no membership plans.`} />}
                        {a.memberships.map((m, i) => {
                            const badge = MEMBERSHIP_BADGE[m.status] ?? { label: titleCase(m.status), cls: 'bg-slate-100 text-slate-600 border-slate-200' };
                            const live = m.status === 'active' || m.status === 'expiring';
                            return (
                                <div key={`${m.planName}-${m.startDate}-${i}`} className="p-3.5 rounded-xl border border-slate-200">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="font-bold text-[13.5px] text-slate-900 truncate flex items-center gap-1.5"><ShieldCheck size={14} className="text-[#1e3a8a] shrink-0" /> {m.planName}</div>
                                            <div className="mt-1 text-[11px] text-slate-500">{formatDate(m.startDate)} – {formatDate(m.endDate)} • {money(m.amount)}</div>
                                        </div>
                                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${badge.cls}`}>{badge.label}</span>
                                    </div>
                                    {live && m.daysLeft !== null && m.daysLeft !== undefined && (
                                        <div className={`mt-2 text-[11.5px] font-semibold ${m.status === 'expiring' ? 'text-amber-700' : 'text-emerald-700'}`}>
                                            {m.daysLeft <= 0 ? 'Ends today' : `${m.daysLeft} day${m.daysLeft === 1 ? '' : 's'} left`}
                                            {m.status === 'expiring' && ' — please renew with the academy'}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {on('skills') && (
                <section className={card}>
                    <div className={eyebrow}>Skill reports</div>
                    <div className="mt-3 flex flex-col gap-3">
                        {assessments.length === 0 && <ActivityEmpty text="No skill assessments recorded yet." />}
                        {assessments.map((s, i) => (
                            <div key={`${s.title}-${s.date}-${i}`} className="p-3.5 rounded-xl border border-slate-200">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <div className="font-bold text-[13.5px] text-slate-900 truncate flex items-center gap-1.5"><Star size={14} className="text-amber-500 shrink-0" /> {s.title}</div>
                                        <div className="mt-1 text-[11px] text-slate-500">{formatDate(s.date)}{s.level ? ` • ${s.level}` : ''}</div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        {s.overallScore !== null && s.overallScore !== undefined && <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70 font-semibold text-[10.5px]">{s.overallScore}/10</span>}
                                        {s.result && <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${RESULT_BADGE[s.result.toLowerCase()] ?? 'bg-slate-100 text-slate-600 border-slate-200'}`}>{titleCase(s.result)}</span>}
                                    </div>
                                </div>
                                {s.scores.length > 0 && (
                                    <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2">
                                        {s.scores.map((sc, j) => (
                                            <div key={`${sc.skill}-${j}`} className="rounded-lg bg-slate-50 border border-slate-100 px-2.5 py-1.5">
                                                <div className="text-[10.5px] text-slate-500 truncate">{sc.skill}</div>
                                                <div className="text-[13px] font-bold text-slate-900">{sc.score ?? '—'}<span className="text-[10px] font-medium text-slate-400">/10</span></div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {on('equipment') && (
                <section className={card}>
                    <div className={eyebrow}>Equipment on loan</div>
                    <div className="mt-3 flex flex-col gap-2">
                        {a.equipment.length === 0 && <ActivityEmpty text="No academy equipment is on loan." />}
                        {a.equipment.map((q, i) => {
                            const overdue = Boolean(q.dueOn && q.dueOn.slice(0, 10) < today);
                            return (
                                <div key={`${q.name}-${q.issuedOn}-${i}`} className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${overdue ? 'border-red-200 bg-red-50/60' : 'border-slate-200'}`}>
                                    <div className="min-w-0 flex items-center gap-2.5">
                                        <Package size={16} className={overdue ? 'text-red-600 shrink-0' : 'text-slate-500 shrink-0'} />
                                        <div className="min-w-0">
                                            <div className="font-semibold text-[13px] text-slate-900 truncate">{q.name} × {q.quantity}</div>
                                            <div className="text-[11px] text-slate-500">Issued {formatDate(q.issuedOn)}{q.dueOn ? ` • Return by ${formatDate(q.dueOn)}` : ''}</div>
                                        </div>
                                    </div>
                                    {overdue
                                        ? <span className="px-2 py-0.5 rounded-full border text-[10px] font-semibold bg-red-50 text-red-700 border-red-200 shrink-0">Overdue — please return</span>
                                        : q.dueOn && <span className="px-2 py-0.5 rounded-full border text-[10px] font-semibold bg-slate-100 text-slate-600 border-slate-200 shrink-0">Due {formatDate(q.dueOn)}</span>}
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}
        </div>
    );
}

function NoticeCard({ notice: n, compact = false }: { notice: PortalNotice; compact?: boolean }) {
    const t = noticeStyle(n.noticeType);
    const Icon = t.icon;
    const urgent = n.priority === 'urgent' || n.priority === 'high';
    const hasSchedule = (n.noticeType === 'event' || n.noticeType === 'meeting') && n.eventStartAt;
    return (
        <article className={`flex gap-3 rounded-lg border border-slate-200 border-l-4 ${t.accent} bg-white ${compact ? 'p-3' : 'p-4'}`}>
            <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${t.tile}`}>
                <Icon size={17} />
            </div>
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide ${t.pill}`}>{t.label}</span>
                    {urgent && (
                        <span className="px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide bg-red-600 text-white border-red-600">
                            {n.priority === 'urgent' ? 'Urgent' : 'Important'}
                        </span>
                    )}
                    {n.isPinned && <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase text-[#1e3a8a]"><Pin size={11} /> Pinned</span>}
                    <span className="ml-auto text-[11px] text-slate-400 whitespace-nowrap">{formatDate(n.publishedAt)}</span>
                </div>
                <h3 className="font-semibold text-[13.5px] text-slate-900 mt-1.5">{n.title}</h3>
                <p className={`text-xs text-slate-600 mt-1 whitespace-pre-line ${compact ? 'line-clamp-2' : ''}`}>{n.content}</p>
                {hasSchedule && (
                    <div className={`mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border px-2.5 py-2 text-xs text-slate-700 ${t.detail}`}>
                        <span className="inline-flex items-center gap-1.5">
                            <Clock size={13} className="shrink-0" />
                            {formatDateTime(n.eventStartAt!)}{n.eventEndAt ? ` – ${formatDateTime(n.eventEndAt)}` : ''}
                        </span>
                        {n.venue && <span className="inline-flex items-center gap-1.5"><MapPin size={13} className="shrink-0" /> {n.venue}</span>}
                        {n.meetingLink && (
                            <a href={n.meetingLink} target="_blank" rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 font-semibold text-violet-700 hover:underline">
                                <Link2 size={13} className="shrink-0" /> Join meeting
                            </a>
                        )}
                    </div>
                )}
                {!compact && <p className="text-[11px] text-slate-400 mt-2">{n.branchName}</p>}
            </div>
        </article>
    );
}

function Stat({ label, value, sub, tone = 'text-slate-900', onClick }: { label: string; value: string; sub?: string; tone?: string; onClick?: () => void }) {
    return (
        <button onClick={onClick} disabled={!onClick} className={`${card} text-left min-w-0 ${onClick ? 'hover:border-[#1e3a8a]/40 cursor-pointer' : 'cursor-default'}`}>
            <div className={eyebrow}>{label}</div>
            <div className={`text-xl font-semibold mt-1 truncate ${tone}`}>{value}</div>
            {sub && <div className="text-[11px] text-slate-500 mt-0.5 truncate">{sub}</div>}
        </button>
    );
}

function PortalModal({ title, onClose, children, width = 'max-w-md' }: { title: string; onClose: () => void; children: React.ReactNode; width?: string }) {
    // Esc closes the dialog, like the dashboard's Modal
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);
    return (
        <div className="scroll-lock fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
            <div className={`bg-white rounded-xl ${width} w-full p-5 shadow-xl max-h-[90vh] overflow-y-auto`} onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-2">
                    <h3 className="font-semibold text-slate-900">{title}</h3>
                    <button onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-700 cursor-pointer"><X size={16} /></button>
                </div>
                {children}
            </div>
        </div>
    );
}

interface Field { name: string; label: string; type?: string; defaultValue?: string; options?: string[] }

function PracticeLogForm({ onSubmit }: { onSubmit: (payload: Record<string, unknown>) => Promise<void> }) {
    const todayStr = new Date().toISOString().split('T')[0];
    const [mode, setMode] = useState<'single' | 'week'>('week');
    const [singleDate, setSingleDate] = useState(todayStr);
    const [singleHours, setSingleHours] = useState('1');
    const [piece, setPiece] = useState('');
    const [notes, setNotes] = useState('');
    const [busy, setBusy] = useState(false);

    const getMonday = (iso: string) => {
        const d = new Date(`${iso}T00:00:00`);
        const day = d.getDay();
        const diff = day === 0 ? -6 : 1 - day;
        d.setDate(d.getDate() + diff);
        return d.toISOString().split('T')[0];
    };
    const [weekStart, setWeekStart] = useState(() => getMonday(todayStr));

    const weekDays = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(`${weekStart}T00:00:00`);
        d.setDate(d.getDate() + i);
        const iso = d.toISOString().split('T')[0];
        const label = d.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' });
        return { iso, label };
    });

    const [weekHours, setWeekHours] = useState<Record<number, string>>({
        0: '1', 1: '1', 2: '1', 3: '1', 4: '1', 5: '1', 6: '0',
    });

    const totalWeekHours = Object.values(weekHours).reduce((s, v) => s + Math.max(0, Number(v) || 0), 0);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        try {
            if (mode === 'single') {
                await onSubmit({ date: singleDate, hours: Number(singleHours) || 0, piece, notes });
            } else {
                const entries = weekDays
                    .map((wd, i) => ({
                        date: wd.iso,
                        hours: Math.max(0, Number(weekHours[i]) || 0),
                        piece,
                        notes,
                    }))
                    .filter(en => en.hours > 0);
                await onSubmit({ entries, piece, notes });
            }
        } finally {
            setBusy(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-3">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
                <button
                    type="button"
                    onClick={() => setMode('week')}
                    className={`px-3 py-1 rounded-md cursor-pointer transition ${mode === 'week' ? 'bg-white text-[#1e3a8a] shadow-xs' : 'text-slate-600'}`}
                >
                    Whole Week (Mon–Sun)
                </button>
                <button
                    type="button"
                    onClick={() => setMode('single')}
                    className={`px-3 py-1 rounded-md cursor-pointer transition ${mode === 'single' ? 'bg-white text-[#1e3a8a] shadow-xs' : 'text-slate-600'}`}
                >
                    Single Day
                </button>
            </div>

            {mode === 'single' ? (
                <div className="grid grid-cols-2 gap-2.5">
                    <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
                        <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={singleDate} onChange={e => setSingleDate(e.target.value)} required />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Hours</label>
                        <input type="number" min="0.5" step="0.5" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={singleHours} onChange={e => setSingleHours(e.target.value)} required />
                    </div>
                </div>
            ) : (
                <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-medium text-slate-600">Week Starting</label>
                        <input
                            type="date"
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
                            value={weekStart}
                            onChange={e => setWeekStart(e.target.value)}
                        />
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5">
                        {weekDays.map((wd, idx) => (
                            <div key={wd.iso} className="flex items-center justify-between gap-2 bg-white rounded-lg border border-slate-200/80 px-2.5 py-1.5">
                                <span className="text-xs font-semibold text-slate-700">{wd.label}</span>
                                <div className="flex items-center gap-1.5">
                                    <input
                                        type="number"
                                        min="0"
                                        max="12"
                                        step="0.5"
                                        className="w-16 rounded-md border border-slate-200 px-2 py-1 text-xs text-right font-semibold"
                                        value={weekHours[idx] ?? '0'}
                                        onChange={e => setWeekHours(prev => ({ ...prev, [idx]: e.target.value }))}
                                    />
                                    <span className="text-[11px] text-slate-500">hrs</span>
                                </div>
                            </div>
                        ))}
                        <div className="flex items-center justify-between pt-1 text-xs font-semibold text-[#1e3a8a]">
                            <span>Total Weekly Hours</span>
                            <span>{totalWeekHours} hrs</span>
                        </div>
                    </div>
                </div>
            )}

            <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Drill / Piece / Topic</label>
                <input
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    placeholder="e.g. Revision, exercises, drills"
                    value={piece}
                    onChange={e => setPiece(e.target.value)}
                />
            </div>
            <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
                <input
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    placeholder="Optional notes"
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                />
            </div>
            <button
                disabled={busy || (mode === 'week' && totalWeekHours <= 0)}
                className="w-full rounded-lg bg-[#1e3a8a] text-white py-2 text-sm font-semibold hover:bg-[#1e3a8a]/90 disabled:opacity-50 cursor-pointer"
            >
                {busy ? 'Saving…' : mode === 'week' ? `Save Weekly Practice (${totalWeekHours} hrs)` : 'Save practice'}
            </button>
        </form>
    );
}

function SimpleForm({ fields, submitLabel, onSubmit }: { fields: Field[]; submitLabel: string; onSubmit: (values: Record<string, unknown>) => void }) {
    const [values, setValues] = useState<Record<string, unknown>>(() => {
        const init: Record<string, unknown> = {};
        for (const f of fields) {
            init[f.name] = f.defaultValue ?? (f.type === 'checkbox' ? false : f.options ? f.options[0] : '');
        }
        return init;
    });

    return (
        <form onSubmit={e => { e.preventDefault(); onSubmit(values); }} className="space-y-3">
            {fields.map(f => (
                <div key={f.name}>
                    {f.type === 'checkbox' ? (
                        <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                            <input type="checkbox" checked={Boolean(values[f.name])} onChange={e => setValues({ ...values, [f.name]: e.target.checked })} className="rounded" />
                            {f.label}
                        </label>
                    ) : (
                        <>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">{f.label}</label>
                            {f.options ? (
                                <select value={String(values[f.name] ?? '')} onChange={e => setValues({ ...values, [f.name]: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-xs">
                                    {f.options.map(o => <option key={o} value={o}>{o}</option>)}
                                </select>
                            ) : (
                                <input type={f.type ?? 'text'} value={String(values[f.name] ?? '')} onChange={e => setValues({ ...values, [f.name]: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-xs" />
                            )}
                        </>
                    )}
                </div>
            ))}
            <div className="pt-2 flex justify-end gap-2">
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#1e3a8a] text-white text-xs font-semibold hover:bg-[#1e40af] cursor-pointer">
                    {submitLabel}
                </button>
            </div>
        </form>
    );
}

function AbsenceRequestForm({ onSubmit }: { onSubmit: (values: Record<string, unknown>) => Promise<void> }) {
    const localToday = () => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    };
    const [mode, setMode] = useState<'today' | 'single' | 'range'>('today');
    const [date, setDate] = useState(localToday);
    const [fromDate, setFromDate] = useState(localToday);
    const [toDate, setToDate] = useState(localToday);
    const [reason, setReason] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setError(null);
        if (!reason.trim()) {
            setError('Please enter a reason for the absence.');
            return;
        }
        const start = mode === 'today' ? localToday() : mode === 'single' ? date : fromDate;
        const end = mode === 'range' ? toDate : start;
        if (!start || !end || end < start) {
            setError('Choose a valid date range. The end date must be on or after the start date.');
            return;
        }
        const dayCount = Math.floor((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;
        if (dayCount > 31) {
            setError('An absence request can cover up to 31 days at a time.');
            return;
        }
        setBusy(true);
        try {
            await onSubmit({ fromDate: start, toDate: end, reason: reason.trim() });
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    };

    const choiceClass = (active: boolean) => `rounded-lg border px-3 py-2 text-xs font-semibold transition ${active ? 'border-[#1e3a8a] bg-blue-50 text-[#1e3a8a]' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`;

    return (
        <form onSubmit={submit} className="space-y-3.5">
            <div>
                <div className="mb-2 text-xs font-semibold text-slate-600">Absence dates</div>
                <div className="grid grid-cols-3 gap-2">
                    <button type="button" className={choiceClass(mode === 'today')} onClick={() => setMode('today')}>Today only</button>
                    <button type="button" className={choiceClass(mode === 'single')} onClick={() => setMode('single')}>One date</button>
                    <button type="button" className={choiceClass(mode === 'range')} onClick={() => setMode('range')}>Date range</button>
                </div>
            </div>
            {mode === 'today' && <div className="rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-600">Requesting absence for today, {formatDate(localToday())}.</div>}
            {mode === 'single' && (
                <label className="block text-xs font-semibold text-slate-600">
                    Date
                    <input required type="date" value={date} onChange={event => setDate(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900" />
                </label>
            )}
            {mode === 'range' && (
                <div className="grid grid-cols-2 gap-3">
                    <label className="block text-xs font-semibold text-slate-600">
                        From
                        <input required type="date" value={fromDate} onChange={event => setFromDate(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900" />
                    </label>
                    <label className="block text-xs font-semibold text-slate-600">
                        To
                        <input required type="date" min={fromDate} value={toDate} onChange={event => setToDate(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900" />
                    </label>
                </div>
            )}
            <label className="block text-xs font-semibold text-slate-600">
                Reason
                <input required value={reason} onChange={event => setReason(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900" />
            </label>
            {error && <div role="alert" className="text-xs font-medium text-red-600">{error}</div>}
            <div className="flex justify-end pt-1">
                <button type="submit" disabled={busy} className="rounded-lg bg-[#1e3a8a] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50">
                    {busy ? 'Submitting…' : 'Submit request'}
                </button>
            </div>
        </form>
    );
}
