'use client';

import { amountInWords, card as docCard, cards, chip, field, fieldHtml, hero, openPrint, printShell, section, summary, type PrintBrand, type Tone } from '@/lib/print-theme';
import { receiptHtml, STATUS_LABEL, type DocContext, type DocCourse, type DocInstallment } from '@/lib/fee-documents';
import { downloadInvoicePdf } from '@/lib/invoice-pdf';
import { reportCardHtml } from '@/lib/report-card';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
    LayoutDashboard, CalendarCheck, Wallet, GraduationCap, CalendarDays, Music, Bell, Award,
    Download, Printer, CreditCard, ArrowLeft, Flame, Send, Calendar, CheckCircle, User, X, Building, Clock, Menu,
    ChevronLeft, ChevronRight, Check, AlertCircle, ShieldCheck, RefreshCw, Loader2, FileText, Zap,
    Megaphone, Info, AlertTriangle, Video, MapPin, Link2, MessageSquare,
    Trophy, Users, Package, Star, Medal, Dumbbell, Search, BellRing, KeyRound, Settings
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
    /** The last 12 months, oldest first, for the weekly and monthly views */
    attendanceLog?: AttendanceRecord[];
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
    /** Sports / activity modules: teams, fixtures & events (last 12 months and next 90 days), memberships, skill reports, equipment */
    activities?: WardActivities;
    /** Profile and enrollments as the academy keeps them (lib/portal-extras.ts) */
    profile?: {
        dateOfBirth: string | null; age: number | null; admissionDate: string | null; status: string;
        enrollments: Array<{ enrollmentId: string; course: string; code: string | null; category: string | null; level: string | null; ageGroup: string | null;
            durationMonths: number | null; batch: string; batchStart: string | null; batchEnd: string | null; room: string | null; instructor: string | null; enrolledAt: string; status: string }>;
    } | null;
    /** Classes of the coming weeks, with sessions the academy cancelled */
    sessions?: Array<{ date: string; start: string; end: string; batch: string; course: string; instructor: string | null; room: string | null; type: string; cancelled: boolean; reason: string | null }>;
    refunds?: Array<{ refundNumber: string; invoiceNumber: string; receipt: string; amount: number; reason: string; status: string; requestedAt: string; processedOn: string | null; method: string | null }>;
}
interface WardActivities {
    teams: Array<{ name: string; discipline: string | null; position: string | null; jerseyNumber: number | null; isCaptain: boolean; coach: string | null }>;
    events: Array<{
        eventId: string; kind: string; title: string; date: string; startTime: string | null; venue: string | null; status: string;
        opponent: string | null; score: string | null; result: string | null; myResult: string | null; winner?: string | null;
        teamName?: string | null; homeAway?: string | null; entryStatus?: string;
    }>;
    memberships: Array<{ planName: string; startDate: string; endDate: string; status: 'active' | 'expiring' | 'expired' | 'upcoming' | 'paused' | 'cancelled' | string; amount: number; daysLeft: number | null; paymentStatus?: 'paid' | 'unpaid' | null; paymentMethod?: string | null }>;
    assessments: Array<{ kind?: string; title: string; date: string; overallScore: number | null; level: string | null; targetLevel?: string | null; result: string | null; scores: Array<{ skill: string; score: number | null }>; remarks?: string | null; assessor?: string | null }>;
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
    /** The academy's today (its time zone) */
    today?: string;
    /** Academies where this parent has another, separate sign-in */
    otherAcademies?: Array<{ name: string; academyType: string; slug: string }>;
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
    /** When the notice stops showing (null = no expiry) */
    expiresAt?: string | null;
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

type Page = 'overview' | 'profile' | 'id-card' | 'attendance' | 'fees' | 'results' | 'timetable' | 'practice' | 'notices' | 'achievements' | 'activities' | 'advisory'
    | 'matches' | 'tournaments' | 'progress' | 'membership' | 'equipment' | 'notifications' | 'account';
type ModalKind = 'practice' | 'absence' | 'advisory' | 'pay' | null;

const PAGES: Array<{ id: Page; label: string; icon: React.ElementType }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'profile', label: 'My Child', icon: User },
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
    { id: 'notifications', label: 'Notifications', icon: BellRing },
    { id: 'account', label: 'Account', icon: Settings },
];
const PORTAL_PAGES: Page[] = PAGES.map(p => p.id);
const SPORTS_ONLY: Page[] = ['matches', 'tournaments', 'progress', 'membership', 'equipment'];
/** Menu of a sports academy's parent portal, in the order parents use it. Test Results is added only when there are tests. */
const SPORTS_MENU: Page[] = ['overview', 'profile', 'timetable', 'attendance', 'tournaments', 'matches', 'progress', 'achievements', 'membership', 'fees', 'equipment', 'notices', 'advisory', 'id-card', 'practice', 'notifications', 'account'];
const SPORTS_LABELS: Partial<Record<Page, string>> = { timetable: 'Training Schedule', practice: 'Training Log', advisory: 'Requests', results: 'Test Results' };

const MEMBERSHIP_PAID_BY: Record<string, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', bank_transfer: 'Bank transfer', cheque: 'Cheque', online: 'Online' };

type AttendanceRecord = { date: string; batch: string; status: string; remarks: string | null };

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
/** An event entry fee is invoiced as "<Kind> Entry: <event>" (events API): tournaments, recitals, performances, exhibitions, gradings */
const isTournamentFee = (row: { designation?: string | null }) => /^(Tournament|Recital|Performance|Exhibition|Grading) Entry:/i.test(String(row.designation ?? ''));
/** What the entry-fee tab is called in each kind of academy (the music portal shows recital and performance fees there) */
const ENTRY_FEE_WORDS: Record<string, { tab: string; heading: string; empty: string }> = {
    music: { tab: 'Performance & Shows', heading: 'Performance & show fees', empty: 'No performance or show fees for this student.' },
    dance: { tab: 'Performance fees', heading: 'Performance entry fees', empty: 'No performance entry fees for this student.' },
    creative: { tab: 'Exhibition fees', heading: 'Exhibition entry fees', empty: 'No exhibition entry fees for this student.' },
    tuition: { tab: 'Event fees', heading: 'Event entry fees', empty: 'No event entry fees for this student.' },
};
const SPORTS_ENTRY_FEE_WORDS = { tab: 'Tournament fees', heading: 'Tournament entry fees', empty: 'No tournament entry fees for this student.' };
/** Table cells with room between columns, so values never run into each other */
const FEE_TABLE = 'w-full text-[13px] [&_th]:px-3 [&_th]:py-2 [&_td]:px-3 [&_td]:py-2.5 [&_td]:align-middle';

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
                    className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:snap-start [&>*]:shrink-0 [&>*]:w-[78%] sm:[&>*]:w-[calc((100%-1rem)/2.2)] lg:[&>*]:w-[calc((100%-2.625rem)/3.4)]">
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
    if (bannerUrl) {
        return (
            <div className="relative rounded-xl border border-slate-200/80 bg-slate-900 overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.06),0_6px_18px_-14px_rgba(15,23,42,0.22)] flex flex-col justify-end min-h-[180px]">
                {/* eslint-disable-next-line @next/next/no-img-element -- uploaded banner is a data URL */}
                <img src={bannerUrl} alt="" className="absolute inset-0 h-full w-full object-cover object-center" />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/65 to-slate-900/25" aria-hidden />
                <div className="relative z-10 flex items-center gap-2.5 px-3.5 pt-10 pb-2.5 flex-1">
                    {photoUrl ? (
                        <button type="button" onClick={() => onView(photoUrl)} aria-label={`View photo: ${title}`}
                            className="h-10 w-10 shrink-0 overflow-hidden rounded-full border-2 border-white/90 bg-slate-200 shadow cursor-zoom-in">
                            {/* eslint-disable-next-line @next/next/no-img-element -- uploaded photo is a data URL */}
                            <img src={photoUrl} alt={footer} className="h-full w-full object-cover" style={{ objectPosition: 'center 20%' }} />
                        </button>
                    ) : (
                        <div className="h-10 w-10 shrink-0 rounded-full flex items-center justify-center text-white text-sm font-extrabold shadow border border-white/30"
                            style={{ background: `linear-gradient(135deg, ${accent}, ${accent}CC)` }}>
                            {footer.trim().charAt(0).toUpperCase()}
                        </div>
                    )}
                    <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold text-white/80 truncate">{footer}</div>
                        <div className="font-bold text-[13.5px] text-white leading-snug line-clamp-2 drop-shadow-xs" title={title}>{title}</div>
                    </div>
                    {meta[0] && <span className={`self-start shrink-0 max-w-[40%] truncate px-2 py-0.5 rounded-full text-[10px] font-bold ${gold ? 'bg-amber-400 text-slate-950' : 'bg-white/90 text-indigo-900'}`}>{meta[0]}</span>}
                </div>
                <div className="relative z-10 flex items-center justify-between gap-2 border-t border-white/15 px-3.5 py-1.5 text-[10.5px] text-white/85">
                    <span className="truncate inline-flex items-center gap-1">{meta[1] ? <><Award size={11} /> {meta[1].replace(/^by /, '')}</> : null}</span>
                    {date && <span className="whitespace-nowrap">{date}</span>}
                </div>
            </div>
        );
    }
    return (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.06),0_6px_18px_-14px_rgba(15,23,42,0.22)] flex flex-col">
            <div className="relative w-full h-24 overflow-hidden"
                style={{ background: `repeating-linear-gradient(135deg, rgba(255,255,255,0.08) 0 12px, transparent 12px 24px), linear-gradient(135deg, ${accent}, ${accent}B3)` }}>
                <Award size={56} className="absolute -right-2 -bottom-2 rotate-[-12deg] text-white/15" />
            </div>
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 flex-1">
                {photoUrl ? (
                    <button type="button" onClick={() => onView(photoUrl)} aria-label={`View photo: ${title}`}
                        className="h-10 w-10 shrink-0 overflow-hidden rounded-full border-2 border-white bg-slate-200 shadow ring-1 ring-slate-200 cursor-zoom-in">
                        {/* eslint-disable-next-line @next/next/no-img-element -- uploaded photo is a data URL */}
                        <img src={photoUrl} alt={footer} className="h-full w-full object-cover" style={{ objectPosition: 'center 20%' }} />
                    </button>
                ) : (
                    <div className="h-10 w-10 shrink-0 rounded-full flex items-center justify-center text-white text-sm font-extrabold shadow"
                        style={{ background: `linear-gradient(135deg, ${accent}, ${accent}CC)` }}>
                        {footer.trim().charAt(0).toUpperCase()}
                    </div>
                )}
                <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold text-slate-500 truncate">{footer}</div>
                    <div className="font-bold text-[13.5px] text-slate-900 leading-snug line-clamp-2" title={title}>{title}</div>
                </div>
                {meta[0] && <span className={`self-start shrink-0 max-w-[40%] truncate px-2 py-0.5 rounded-full text-[10px] font-bold ${gold ? 'bg-amber-100 text-amber-800' : 'bg-indigo-50 text-indigo-700'}`}>{meta[0]}</span>}
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3.5 py-1.5 text-[10.5px] text-slate-500">
                <span className="truncate inline-flex items-center gap-1">{meta[1] ? <><Award size={11} /> {meta[1].replace(/^by /, '')}</> : null}</span>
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
    // On phones and tablets the menu slides in over the page instead of taking a column
    const [navOpen, setNavOpen] = useState(false);
    const [attendancePage, setAttendancePage] = useState(1);
    const [attendanceView, setAttendanceView] = useState<'week' | 'month' | 'list'>('week');
    const [practicePage, setPracticePage] = useState(1);
    const [noticeFilter, setNoticeFilter] = useState<string>('all');
    const [modal, setModal] = useState<ModalKind>(null);
    const [requestCategory, setRequestCategory] = useState<'advisory' | 'absence'>('advisory');
    const [requestStatusFilter, setRequestStatusFilter] = useState<'all' | 'pending' | 'confirmed' | 'cancelled'>('all');
    const [feeFilter, setFeeFilter] = useState<'all' | 'course' | 'tournament'>('all');
    const [pdfBusy, setPdfBusy] = useState(false);
    const [requestPage, setRequestPage] = useState(1);
    const [highlightedAbsenceRequestId, setHighlightedAbsenceRequestId] = useState<string | null>(null);
    const handledAbsenceDeepLink = useRef<string | null>(null);

    // Pay Modal state
    const [payTarget, setPayTarget] = useState<{
        type: 'installment' | 'course' | 'invoice';
        installment?: CourseInstallment;
        invoice?: Invoice;
        course?: StudentCourseBreakdown;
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

    // A notification about one child names it (?ward=<id>): open the portal on that child
    const wardParam = searchParams.get('ward');
    const [appliedWardParam, setAppliedWardParam] = useState<string | null>(null);
    if (household && wardParam && wardParam !== appliedWardParam && household.wards.some(w => w.id === wardParam)) {
        setAppliedWardParam(wardParam);
        setWardId(wardParam);
    }

    // A notification link names the record it is about (?focus=<id>): scroll to it and highlight it for a moment
    const focusId = searchParams.get('focus');
    useEffect(() => {
        if (!focusId || !household) return;
        const timer = window.setTimeout(() => {
            const el = document.getElementById(`focus-${focusId}`);
            if (!el) return;
            el.scrollIntoView({ block: 'center', behavior: 'smooth' });
            const mark = ['ring-2', 'ring-[#1e3a8a]/40', 'bg-indigo-50/70', 'rounded-xl', 'transition'];
            el.classList.add(...mark);
            window.setTimeout(() => el.classList.remove(...mark), 3500);
        }, 400);
        return () => window.clearTimeout(timer);
    }, [focusId, household, page]);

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
                    {isStaffPreview ? (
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
                    ) : loadError ? (
                        // Parents only get a retry: the staff pages are not theirs (QA BUG-C19)
                        <div className="pt-2 flex flex-col gap-2">
                            <button
                                type="button"
                                onClick={() => window.location.reload()}
                                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer shadow-xs"
                            >
                                Try again
                            </button>
                        </div>
                    ) : null}
                </div>
            </div>
        );
    }

    const ward = household.wards.find(w => w.id === wardId) ?? household.wards[0];
    // A child who has left the academy: shown as such, and no new requests or practice entries (the API refuses them, QA BUG-P-07)
    const wardLeft = ward?.standing === 'Withdrawn' || ward?.standing === 'Completed';
    const money = (value: number) => formatMoney(value, household.currency, 2);
    const portalCategory = mapAcademyTypeToCategory(household.academyType);
    const activitiesLabel = portalCategory === 'sports' ? 'Sports & Activities' : 'Activities';
    const showActivities = household.wards.some(w => hasAnyActivity(w.activities));
    const isSports = portalCategory === 'sports';
    const entryFeeWords = ENTRY_FEE_WORDS[portalCategory] ?? SPORTS_ENTRY_FEE_WORDS;
    const hasTests = household.wards.some(w => (w.testResults ?? []).length > 0 || (w.scheduledTests ?? []).length > 0);
    const navPages = isSports
        ? [...SPORTS_MENU, ...(hasTests ? ['results' as Page] : [])].map(id => PAGES.find(p => p.id === id)!).filter(Boolean)
            .map(p => (p.id === 'practice' ? { ...p, icon: Dumbbell } : p))
        : PAGES.filter(p => !SPORTS_ONLY.includes(p.id) && (p.id !== 'activities' || showActivities)
            // Practice logs are for performing arts and karate; Results only where tests exist (always for tuition)
            && (p.id !== 'practice' || portalCategory !== 'tuition')
            && (p.id !== 'results' || portalCategory === 'tuition' || hasTests));
    // A link to a page this academy's menu does not have (e.g. a sports page in a music academy) opens the overview
    if (ward && !navPages.some(p => p.id === page)) setPage('overview');
    const portalToday = household.today ?? localToday();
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
    const courseInvoiceIds = new Set(courses.flatMap(c => c.installments.map(i => i.invoiceId)));
    const standaloneInvoices = (ward.invoices || []).filter(i => !courseInvoiceIds.has(i.id));
    const shownStandalone = standaloneInvoices.filter(i => feeFilter === 'all' || (feeFilter === 'tournament') === isTournamentFee(i));
    const totalCourseFees = courses.reduce((sum, c) => sum + c.totalFee, 0) || (ward.invoices || []).reduce((sum, i) => sum + i.amount, 0);
    const totalPaid = (ward.payments || []).filter(p => !['verification_pending', 'rejected', 'refunded'].includes(p.status)).reduce((acc, p) => acc + p.amount, 0);

    const openPayModalForInvoice = (inv: Invoice) => {
        setPayTarget({
            type: 'invoice',
            invoice: inv,
        });
        setPayAmount(String(inv.balance > 0 ? inv.balance : inv.amount));
        setPayError(null);
        setModal('pay');
    };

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
        const courseTitle = payTarget.course?.courseTitle ?? payTarget.invoice?.designation ?? 'Invoice';
        const enrollmentId = payTarget.course?.enrollmentId || undefined;
        const invoiceId = payTarget.type === 'installment'
            ? payTarget.installment?.invoiceId
            : payTarget.type === 'invoice'
                ? payTarget.invoice?.id
                : undefined;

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
    // The installment invoice is downloaded as a PDF file (the same document the academy downloads), not printed
    const downloadInstallmentPdf = async (inst: CourseInstallment, course: StudentCourseBreakdown) => {
        setPdfBusy(true);
        try {
            const doc = {
                issuedAt: inst.dueDate, scheduledAmount: inst.amount, scheduledDueDate: inst.dueDate,
                carriedIn: 0, carriedOut: 0, scheduleAdjustment: 0, lateFeeAmount: 0, payments: [], ...inst,
            } as unknown as DocInstallment;
            await downloadInvoicePdf(doc, { ...course, installments: course.installments as unknown as DocInstallment[] } as unknown as DocCourse, docCtx);
        } catch (err) {
            showToast(`Could not download the invoice PDF: ${(err as Error).message || 'please try again'}`);
        } finally {
            setPdfBusy(false);
        }
    };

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
        printOrWarn(receiptHtml({
            paymentId: p.receiptNumber, receiptNumber: p.receiptNumber, amount: p.amount, paymentMethod: p.paymentMethod, reference: p.reference,
            status: 'posted', createdAt: p.paidAt, designation: p.designation, invoiceNumber: p.invoiceNumber
        }, docCtx), 'payment receipt');
    };

    const printFeeStatement = () => {
        const rows = courses.length > 0
            ? courses.flatMap(c => c.installments.map(i => `<tr><td class="mono">${escapeHtml(i.invoiceNumber)}</td><td><b>${escapeHtml(c.courseTitle)}</b><div class="sub">${escapeHtml(i.designation)}</div></td>
<td class="nw">${escapeHtml(formatDate(i.dueDate))}</td><td class="n">${escapeHtml(money(i.amount))}</td><td class="n ok">${escapeHtml(money(i.paidAmount))}</td><td class="n ${i.balanceAmount > 0 ? 'bad' : ''}">${escapeHtml(money(i.balanceAmount))}</td><td>${chip(instLabel(i.status), instTone(i.status))}</td></tr>`)).join('')
            : ward.invoices.map(i => `<tr><td class="mono">${escapeHtml(i.invoiceNumber)}</td><td>${escapeHtml(i.designation)}</td><td>${escapeHtml(i.billingPeriod)}</td><td class="n">${escapeHtml(money(i.amount))}</td><td class="n">—</td>
<td class="n ${i.balance > 0 ? 'bad' : ''}">${escapeHtml(money(i.balance))}</td><td>${chip(instLabel(i.status), instTone(i.status))}</td></tr>`).join('');
        const clear = ward.balance <= 0;
        const body = `${hero({
            label: clear ? 'All fees paid' : 'Outstanding balance', value: money(clear ? totalPaid : ward.balance), sub: clear ? 'No balance due' : `${money(totalPaid)} paid of ${money(totalCourseFees)}`,
            tone: clear ? 'ok' : 'due', stamp: clear ? { text: 'PAID', sub: 'NO DUES' } : { text: 'DUE' }
        })}
${cards(docCard('Student', field('Name', ward.name, 'big') + field('Enrollment no.', ward.enrollmentNumber, 'mono') + field('Guardian', household.guardianName) + field('Branch', ward.branchName)),
            docCard('Summary', field('Total fees', money(totalCourseFees)) + field('Total paid', money(totalPaid), 'ok') + field('Outstanding', money(ward.balance), clear ? 'ok' : 'bad')))}
${section('Invoices')}<table class="tbl"><thead><tr><th>Invoice</th><th>Course &amp; installment</th><th>Due</th><th class="n">Total</th><th class="n">Paid</th><th class="n">Balance</th><th>Status</th></tr></thead><tbody>${rows || '<tr><td colspan="7" class="empty">No invoices yet.</td></tr>'}</tbody></table>
${summary([['Total fees', money(totalCourseFees)], ['Total paid', money(totalPaid), 'ok'], ['Outstanding balance', money(ward.balance), clear ? 'ok' : 'bad']])}`;
        printOrWarn(printShell({ title: `Fee Statement — ${ward.name}`, docType: 'Fee statement', number: ward.enrollmentNumber || null, date: formatDate(new Date().toISOString()), brand, body }), 'fee statement');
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
        <div className="min-h-screen grid grid-cols-1 lg:grid-cols-[14rem_minmax(0,1fr)] grid-rows-[89px_minmax(0,1fr)] bg-slate-50 text-slate-900 text-sm">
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

            <header className="sticky top-0 z-30 lg:col-span-2 flex h-[89px] min-h-0 items-center justify-between gap-3 lg:gap-4 border-b border-slate-200 border-l-0 bg-white/95 px-3 sm:px-6 backdrop-blur-xl" style={{ borderLeft: "none", boxShadow: "none" }}>
                {/* Same sizes as the academy panel header (components/Topbar.tsx); the logo is clipped to the bar's height */}
                <button type="button" onClick={() => setNavOpen(o => !o)} aria-label={navOpen ? 'Close menu' : 'Open menu'} aria-expanded={navOpen}
                    className="lg:hidden shrink-0 rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 cursor-pointer">
                    {navOpen ? <X size={18} /> : <Menu size={18} />}
                </button>
                <div className="flex h-[88px] min-w-0 flex-1 items-center gap-3 lg:gap-[22px]" style={{ clipPath: 'inset(0 -100vw)' }}>
                    {household.logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- academy logo is a data URL
                        <img src={household.logoUrl} alt={household.organizationName} className="mr-3 shrink-0 object-contain"
                            style={{ height: 79.65, width: 'auto', maxWidth: 'min(254px, 28vw)', transform: 'scale(1.2)', transformOrigin: 'left center' }} />
                    ) : (
                        <div className="flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br from-indigo-600 to-cyan-500 text-2xl font-bold text-white shadow-md shadow-indigo-200">
                            {household.organizationName.charAt(0)}
                        </div>
                    )}
                    <div className="mt-[5px] min-w-0">
                        <div className="truncate text-slate-900" title={household.organizationName}
                            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 800, fontSize: 'clamp(16px, 4.5vw, 23px)', letterSpacing: '-0.025em', lineHeight: 1.15 }}>{household.organizationName}</div>
                        <div className="mt-0.5 text-[12.5px] font-semibold text-slate-500">Parent Portal</div>
                    </div>
                </div>
                <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
                    {ward.branchName && <span className="hidden sm:flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600"><Building size={12} /> {ward.branchName}</span>}
                    <NotificationCenter />
                    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-2 py-1.5 sm:px-3 sm:py-2">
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
            {navOpen && <div className="fixed inset-0 top-[89px] z-20 bg-slate-900/30 lg:hidden" onClick={() => setNavOpen(false)} aria-hidden />}
            <aside className={`w-56 shrink-0 border-0 border-r-0 bg-white flex flex-col h-[calc(100vh-89px)] fixed left-0 top-[89px] z-30 shadow-xl transition-transform lg:sticky lg:z-auto lg:shadow-none lg:translate-x-0 ${navOpen ? 'translate-x-0' : '-translate-x-full'}`} style={{ borderRight: "none" }}>
                <div className="p-3 border-b border-slate-100">
                    <div className={`${eyebrow} px-1 mb-1.5`}>{household.wards.length > 1 ? 'Your children' : 'Your child'}</div>
                    <div className="flex flex-col gap-1">
                        {household.wards.map(w => (
                            <button key={w.id} onClick={() => { setWardId(w.id); setRequestPage(1); setNavOpen(false); }}
                                className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-left cursor-pointer transition ${w.id === ward.id ? 'bg-blue-50 text-[#1e3a8a] font-semibold' : 'hover:bg-slate-50 text-slate-700'}`}>
                                <span className="h-6 w-6 rounded-full bg-[#1e3a8a]/10 text-[#1e3a8a] text-[11px] font-bold flex items-center justify-center shrink-0">{w.preferredName.charAt(0)}</span>
                                <span className="truncate text-[13px]">{w.name}</span>
                            </button>
                        ))}
                    </div>
                </div>

                <nav className="flex-1 overflow-y-auto p-3 flex flex-col gap-0.5">
                    {navPages.map(p => (
                        <button key={p.id} onClick={() => { setPage(p.id); setNavOpen(false); }}
                            className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] cursor-pointer transition ${page === p.id ? 'bg-[#1e3a8a] text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                            <p.icon size={15} /> {pageLabel(p.id)}
                        </button>
                    ))}
                </nav>

                {/* The parent's name is in the account card at the top right, not repeated here */}
                <div className="p-3 border-t border-slate-100 text-xs flex flex-col gap-2">
                    {isStaffPreview
                        ? <Link href="/dashboard/guardians" className="flex items-center gap-1.5 text-slate-500 hover:text-[#1e3a8a]"><ArrowLeft size={13} /> Staff console</Link>
                        : <SignOutButton className="text-slate-500 hover:text-[#1e3a8a]" />}
                </div>
            </aside>

            <main className="flex-1 min-w-0">
                {wardLeft && (
                    <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                        <b>{ward.preferredName}</b> is {ward.standing === 'Withdrawn' ? 'withdrawn from' : 'no longer studying at'} the academy. Their records stay visible here; new requests and practice entries are closed.
                    </div>
                )}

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

                <div className="p-3 sm:p-5 max-w-6xl flex flex-col gap-4">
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
                                <div className="min-w-0">
                                    <h2 className="text-base font-bold">Welcome, {household.guardianName}</h2>
                                    <p className="text-xs text-slate-500">
                                        {ward.name}
                                        {(() => { const active = (ward.profile?.enrollments ?? []).filter(e => ['enrolled', 'active', 'confirmed', 'approved'].includes(e.status)).map(e => e.course); return active.length > 0 ? ` · ${[...new Set(active)].join(', ')}` : ward.enrolledSubjects ? ` · ${ward.enrolledSubjects}` : ''; })()}
                                        {ward.branchName ? ` · ${ward.branchName}` : ''} · {household.organizationName} ({household.academyType})
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    {!wardLeft && portalCategory !== 'tuition' && <button onClick={() => setModal('practice')} className="px-3 py-2 rounded-lg bg-[#1e3a8a] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"><Flame size={14} /> {isSports ? 'Log Training' : 'Log Practice'}</button>}
                                    {!wardLeft && <button onClick={() => setModal('absence')} className="px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"><Send size={13} /> Request Absence</button>}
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
                                        {portalCategory === 'tuition' || hasTests
                                            ? <Stat label="Latest result" value={latestResult?.result?.grade ?? '—'} sub={latestResult ? `${latestResult.test.title} • ${latestResult.result?.percentage}%` : 'No results yet'} onClick={() => setPage('results')} />
                                            : (() => {
                                                const latest = ward.activities?.assessments?.[0];
                                                return <Stat label="Latest assessment" value={latest ? titleCase(latest.result ?? latest.level ?? 'Recorded') : '—'} sub={latest ? `${latest.title} • ${formatDate(latest.date)}` : 'Nothing recorded yet'} onClick={showActivities ? () => setPage('activities') : undefined} />;
                                            })()}
                                        {portalCategory === 'tuition'
                                            ? (() => {
                                                const next = (ward.sessions ?? []).find(s => !s.cancelled && s.date >= portalToday);
                                                return <Stat label="Next class" value={next ? (next.date === portalToday ? `Today ${next.start}` : formatDate(next.date)) : '—'} sub={next ? `${next.course} • ${next.start}–${next.end}` : 'No class scheduled'} onClick={() => setPage('timetable')} />;
                                            })()
                                            : <Stat label="Practice" value={`${ward.practiceHours} h`} sub={`${ward.practiceStreakDays}-day streak`} onClick={() => setPage('practice')} />}
                                    </>
                                )}
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                {ward.primaryMentor && (
                                    <section className={card}>
                                        <div className={eyebrow}>Mentor</div>
                                        <div className="flex flex-wrap items-center gap-3 mt-2">
                                            <div className="h-10 w-10 rounded-full bg-[#1e3a8a]/10 text-[#1e3a8a] font-bold flex items-center justify-center shrink-0">
                                                {ward.primaryMentor.name.charAt(0)}
                                            </div>
                                            <div className="min-w-0">
                                                <h3 className="font-semibold text-[13px]">{ward.primaryMentor.name}</h3>
                                                <p className="text-xs text-slate-500">{ward.primaryMentor.title} • {ward.primaryMentor.office}</p>
                                            </div>
                                            {!wardLeft && <button onClick={() => setModal('advisory')} className="ml-auto px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-50 cursor-pointer">Meeting</button>}
                                        </div>
                                    </section>
                                )}

                                {/* Full width when there is no mentor card beside it */}
                                <div className={ward.primaryMentor ? 'min-w-0' : 'min-w-0 lg:col-span-2'}>
                                    <OverviewUpcoming ward={ward} today={portalToday} category={portalCategory} onOpen={setPage} />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                <PendingActions ward={ward} household={household} today={portalToday} money={money} onOpen={p => setPage(navPages.some(n => n.id === p) ? p : 'fees')} />
                                {!isStaffPreview && <RecentNotifications onOpenAll={() => setPage('notifications')} />}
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
                                            : household.notices.slice(0, 2).map(n => <NoticeCard key={n.noticeId} notice={n} compact />)}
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

                    {page === 'profile' && <ChildProfile ward={ward} household={household} category={portalCategory} readOnly={isStaffPreview || wardLeft} onIdCard={() => setPage('id-card')} action={action} />}
                    {page === 'notifications' && (isStaffPreview ? <section className={card}><p className="text-xs text-slate-500">The parent sees their notifications here.</p></section> : <ParentNotifications />)}
                    {page === 'account' && <ParentAccount household={household} readOnly={isStaffPreview} onOpenChild={id => { setWardId(id); setPage('profile'); }} />}
                    {page === 'timetable' && <UpcomingSessions ward={ward} today={portalToday} />}

                    {page === 'attendance' && (
                        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Attendance view">
                            {([['week', 'Weekly'], ['month', 'Monthly'], ['list', 'All records']] as const).map(([id, label]) => (
                                <button key={id} type="button" role="tab" aria-selected={attendanceView === id} onClick={() => setAttendanceView(id)}
                                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${attendanceView === id ? 'bg-[#1e3a8a] text-white border-[#1e3a8a]' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>{label}</button>
                            ))}
                        </div>
                    )}
                    {page === 'attendance' && attendanceView !== 'list' && (
                        <AttendanceCalendar key={`${ward.id}-${attendanceView}`} log={ward.attendanceLog ?? [...ward.attendanceHistory].reverse()} view={attendanceView} />
                    )}
                    {page === 'attendance' && attendanceView === 'list' && (() => {
                        const pageSize = 7;
                        const total = ward.attendanceHistory.length;
                        const totalPages = Math.max(1, Math.ceil(total / pageSize));
                        const safePage = Math.min(attendancePage, totalPages);
                        const start = (safePage - 1) * pageSize;
                        const rows = ward.attendanceHistory.slice(start, start + pageSize);
                        return (
                            <section className={card}>
                                <div className={eyebrow}>Attendance History</div>
                                {/* On a phone the table scrolls inside its card instead of the whole page */}
                                <div className="overflow-x-auto">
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
                                </div>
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
                                    <button onClick={printFeeStatement} className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition text-center">
                                        <Printer size={13} /> Official Statement
                                    </button>
                                </div>
                            </div>

                            {/* Course-Wise Breakdown */}
                            <div className="flex flex-col gap-4">
                                <div className="flex flex-wrap items-end justify-between gap-3">
                                    <div>
                                        <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Course-Wise Fee Plans & Installments</h2>
                                        <p className="text-xs text-slate-500">Each enrolled course maintains its own independent installment schedule. Payments are strictly course-isolated.</p>
                                    </div>
                                    {/* Same pills as the attendance Weekly / Monthly / All records switch */}
                                    <div className="flex flex-wrap gap-2.5" role="tablist" aria-label="Show fees">
                                        {([['all', 'All fees'], ['course', 'Course fees'], ['tournament', entryFeeWords.tab]] as const).map(([id, label]) => (
                                            <button key={id} type="button" role="tab" aria-selected={feeFilter === id} onClick={() => setFeeFilter(id)}
                                                className={`px-5 py-2 rounded-full text-sm font-semibold border cursor-pointer transition-colors ${feeFilter === id ? 'bg-[#1e3a8a] text-white border-[#1e3a8a] shadow-sm' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>{label}</button>
                                        ))}
                                    </div>
                                </div>
                                {feeFilter !== 'all' && courses.every(c => !c.installments.some(i => (feeFilter === 'tournament') === isTournamentFee(i)))
                                    && shownStandalone.length === 0 && (
                                        <div className={`${card} text-center py-8 text-slate-500 text-xs`}>
                                            {feeFilter === 'tournament' ? entryFeeWords.empty : 'No course fees for this student.'}
                                        </div>
                                    )}

                                {courses.length === 0 && standaloneInvoices.length === 0 && (
                                    <div className={`${card} text-center py-8 text-slate-500 text-xs`}>
                                        No course enrollments or fee plans recorded yet for this student.
                                    </div>
                                )}

                                {courses.map((course) => {
                                    const shownInstallments = course.installments.filter(i => feeFilter === 'all' || (feeFilter === 'tournament') === isTournamentFee(i));
                                    if (feeFilter !== 'all' && shownInstallments.length === 0) return null;
                                    const isPaid = course.status === 'paid' || course.balanceAmount <= 0;
                                    const isOverdue = course.status === 'overdue';
                                    const isPartial = course.status === 'partially_paid';

                                    return (
                                        <section key={course.courseId} className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                                            {/* Course Header Banner */}
                                            <div className="px-5 py-4 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                                                <div className="space-y-2.5">
                                                    <div className="flex flex-wrap items-center gap-2.5">
                                                        <h3 className="font-bold text-base text-slate-900">{course.courseTitle}</h3>
                                                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-200 text-slate-700">{course.courseCode}</span>
                                                        {course.batchName && (
                                                            <span className="text-xs text-slate-500">• {course.batchName}</span>
                                                        )}
                                                        {course.enrollmentStatus === 'transferred' && (
                                                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-200 text-slate-600">Previous course</span>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                                                        <span>Course Fee: <b className="text-slate-700">{money(course.totalFee)}</b></span>
                                                        {course.creditApplied > 0 && (
                                                            <>
                                                                <span className="text-slate-300">•</span>
                                                                <span>Credit Applied: <b className="text-blue-700">−{money(course.creditApplied)}</b></span>
                                                            </>
                                                        )}
                                                        <span className="text-slate-300">•</span>
                                                        <span>Paid: <b className="text-emerald-700">{money(course.paidAmount)}</b></span>
                                                        <span className="text-slate-300">•</span>
                                                        <span>Remaining: <b className={course.balanceAmount > 0 ? 'text-red-600' : 'text-slate-700'}>{money(course.balanceAmount)}</b></span>
                                                    </div>
                                                    {course.subjects && course.subjects.length > 0 && (
                                                        <div className="flex flex-wrap gap-2 pt-0.5">
                                                            {course.subjects.map(sub => (
                                                                <span
                                                                    key={sub.enrollmentSubjectId}
                                                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border ${sub.status === 'withdrawn'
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

                                                    {feeFilter === 'all' && course.balanceAmount > 0 && course.enrollmentId && (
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
                                                <div className={`${eyebrow} mb-2`}>{course.installments.length === 0 ? 'No installments yet' : feeFilter === 'tournament' ? entryFeeWords.heading : 'Installment Schedule'}</div>
                                                <div className="overflow-x-auto">
                                                    <table className={FEE_TABLE}>
                                                        <thead>
                                                            <tr className={th}>
                                                                <th className="w-8">#</th>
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
                                                            {shownInstallments.map((inst, idx) => {
                                                                const isInstPaid = inst.status === 'paid' || inst.balanceAmount <= 0;
                                                                const isInstOverdue = inst.status === 'overdue';
                                                                const isInstPartial = inst.status === 'partially_paid';

                                                                return (
                                                                    <tr key={inst.invoiceId || idx} className="hover:bg-slate-50/50">
                                                                        <td className="text-xs text-slate-500 font-mono">
                                                                            {isTournamentFee(inst) ? '—' : inst.installmentNumber || idx + 1}
                                                                        </td>
                                                                        <td className="min-w-[240px]">
                                                                            <div className="font-medium text-slate-800">{inst.designation}</div>
                                                                            <div className="text-[11px] text-slate-500 font-mono">{inst.invoiceNumber}</div>
                                                                        </td>
                                                                        <td className="whitespace-nowrap text-slate-600 text-xs">
                                                                            {formatDate(inst.dueDate)}
                                                                        </td>
                                                                        <td className="font-medium text-slate-800 min-w-[150px]">
                                                                            <div className="whitespace-nowrap">{money(inst.amount)}</div>
                                                                            {inst.creditApplied > 0 && <div className="text-[11px] font-normal text-blue-700 leading-snug max-w-[200px]">{money(inst.originalAmount)} − {money(inst.creditApplied)} credit</div>}
                                                                            {inst.carriedForward !== 0 && <div className="text-[11px] font-normal text-amber-700 leading-snug max-w-[200px]">{inst.carriedForward > 0 ? `Includes ${money(inst.carriedForward)} carried forward` : `${money(-inst.carriedForward)} moved to later installments`}</div>}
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

                            {shownStandalone.length > 0 && (
                                <section className={card}>
                                    <div className="mb-3">
                                        <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Other fees &amp; charges</h2>
                                        <p className="text-xs text-slate-500">Additional event, tournament entry, and standalone fee invoices.</p>
                                    </div>
                                    <div className="overflow-x-auto">
                                        <table className={FEE_TABLE}>
                                            <thead>
                                                <tr className="border-b border-slate-200 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                                    <th>Invoice</th>
                                                    <th>Due Date</th>
                                                    <th>Amount</th>
                                                    <th>Balance</th>
                                                    <th>Status</th>
                                                    <th className="text-right">Action</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {shownStandalone.map(inv => {
                                                    const isSettled = inv.status === 'settled' || inv.balance <= 0;
                                                    const isOverdue = inv.status === 'overdue';
                                                    return (
                                                        <tr key={inv.id} className="hover:bg-slate-50/50">
                                                            <td className="py-2.5">
                                                                <div className="font-medium text-slate-800">{inv.designation}</div>
                                                                <div className="text-[11px] text-slate-500 font-mono">{inv.invoiceNumber}</div>
                                                            </td>
                                                            <td className="whitespace-nowrap text-slate-600 text-xs">
                                                                {inv.due_date ? formatDate(inv.due_date) : '—'}
                                                            </td>
                                                            <td className="whitespace-nowrap font-medium text-slate-800">{money(inv.amount)}</td>
                                                            <td className="whitespace-nowrap font-bold">
                                                                <span className={inv.balance > 0 ? 'text-red-600' : 'text-slate-400'}>{money(inv.balance)}</span>
                                                            </td>
                                                            <td>
                                                                {isSettled ? (
                                                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">Paid</span>
                                                                ) : isOverdue ? (
                                                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                                                                        Overdue {inv.days_overdue ? `(${inv.days_overdue}d)` : ''}
                                                                    </span>
                                                                ) : (
                                                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">Pending</span>
                                                                )}
                                                            </td>
                                                            <td className="text-right whitespace-nowrap">
                                                                {inv.balance > 0 ? (
                                                                    <button
                                                                        onClick={() => openPayModalForInvoice(inv)}
                                                                        className="px-3 py-1 rounded-lg bg-[#1e3a8a] hover:bg-[#1e40af] text-white text-xs font-semibold cursor-pointer shadow-xs transition"
                                                                    >
                                                                        Pay {money(inv.balance)}
                                                                    </button>
                                                                ) : (
                                                                    <span className="text-xs text-slate-400">Settled</span>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            )}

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

                    {page === 'fees' && <FeesExtras ward={ward} money={money} readOnly={isStaffPreview} action={action} />}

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
                                            {!wardLeft && <button onClick={() => setModal('practice')} className="px-3 py-2 rounded-lg bg-[#1e3a8a] text-white text-xs font-semibold self-start cursor-pointer flex items-center gap-1.5"><Flame size={14} /> Add Practice Entry</button>}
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
                                {requestCategory === 'advisory' && ward.primaryMentor && !wardLeft && <button onClick={() => setModal('advisory')} className="rounded-xl bg-[#1e3a8a] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1e40af]">Request a meeting</button>}
                                {requestCategory === 'absence' && !wardLeft && <button onClick={() => setModal('absence')} className="inline-flex items-center gap-2 rounded-xl bg-[#1e3a8a] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1e40af] cursor-pointer"><Send size={15} /> Apply for leave</button>}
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
                                    if (status === 'mixed') return { label: 'Partly confirmed', style: 'border-sky-200 bg-sky-50 text-sky-700' };
                                    return { label: 'Pending', style: 'border-amber-200 bg-amber-50 text-amber-800' };
                                };
                                return (
                                    <>
                                        <div className="mt-5 inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1" role="tablist" aria-label="Request type">
                                            {([{ id: 'advisory', label: 'Meeting Requests' }, { id: 'absence', label: 'Leave Requests' }] as const).map(item => (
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
                                            {visible.length === 0 && <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500 md:col-span-2">No {requestCategory === 'advisory' ? 'meeting' : 'leave'} requests in this filter.</div>}
                                            {requestCategory === 'advisory' && (pageItems as AdvisoryRequest[]).map(request => {
                                                const state = badge(request.status);
                                                return (
                                                    <article key={request.bookingId} className={`rounded-2xl border border-l-4 border-slate-200 border-l-[#1e3a8a] bg-white p-5 shadow-sm transition hover:shadow-md ${pageItems.length === 1 ? 'md:col-span-2' : ''}`}>
                                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                                            <div>
                                                                <div className="font-semibold text-slate-900">{formatDateTime(request.slotAt)}</div>
                                                                <div className="mt-3 text-base leading-relaxed text-slate-700">{request.topic}</div>
                                                                {request.mentorName && <div className="mt-3 text-sm text-slate-500">With: {request.mentorName}</div>}
                                                                <div className="mt-3 text-sm text-slate-500">Submitted: {formatDateTime(request.createdAt)}</div>
                                                            </div>
                                                            <div className="flex flex-col items-end gap-2">
                                                                <span className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${state.style}`}>{state.label}</span>
                                                                {!isStaffPreview && request.status === 'requested' && (
                                                                    <button type="button" onClick={() => action({ action: 'cancel_request', kind: 'advisory', wardId: ward.id, requestId: request.bookingId })} className="text-xs font-semibold text-red-600 hover:underline cursor-pointer">Cancel request</button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </article>
                                                );
                                            })}
                                            {requestCategory === 'absence' && (pageItems as ParentAbsenceRequest[]).map(request => {
                                                const state = badge(request.status);
                                                // Same layout as the advisory card: date, text, a detail line, submitted, status
                                                const days = Math.round((Date.parse(`${request.toDate.slice(0, 10)}T00:00:00Z`) - Date.parse(`${request.fromDate.slice(0, 10)}T00:00:00Z`)) / 86_400_000) + 1;
                                                return (
                                                    <article id={`absence-request-${request.requestId}`} key={request.requestId} className={`rounded-2xl border border-l-4 p-5 shadow-sm transition hover:shadow-md ${pageItems.length === 1 ? 'md:col-span-2' : ''} ${highlightedAbsenceRequestId === request.requestId ? 'border-indigo-400 border-l-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-100' : 'border-slate-200 border-l-[#1e3a8a] bg-white'}`}>
                                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                                            <div>
                                                                <div className="font-semibold text-slate-900">{request.fromDate === request.toDate ? formatDate(request.fromDate) : `${formatDate(request.fromDate)} – ${formatDate(request.toDate)}`}</div>
                                                                <div className="mt-3 text-base leading-relaxed text-slate-700">{request.reason}</div>
                                                                <div className="mt-3 text-sm text-slate-500">Duration: {days > 0 ? `${days} day${days === 1 ? '' : 's'}` : '—'}{request.makeupRequested ? ' · Make-up session requested' : ''}</div>
                                                                <div className="mt-3 text-sm text-slate-500">Submitted: {formatDateTime(request.createdAt)}</div>
                                                            </div>
                                                            <div className="flex flex-col items-end gap-2">
                                                                <span className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${state.style}`}>{state.label}</span>
                                                                {!isStaffPreview && request.status === 'submitted' && (
                                                                    <button type="button" onClick={() => action({ action: 'cancel_request', kind: 'absence', wardId: ward.id, requestId: request.requestId })} className="text-xs font-semibold text-red-600 hover:underline cursor-pointer">Withdraw request</button>
                                                                )}
                                                            </div>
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

                    {page === 'activities' && <ActivitiesSection ward={ward} money={money} category={portalCategory} />}
                    {page === 'matches' && <MatchesView ward={ward} focusId={focusId} />}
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
                <PortalModal title={`Log practice for ${ward.preferredName}`} onClose={() => setModal(null)} width="max-w-xl">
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
                <PortalModal title="Book a meeting" onClose={() => setModal(null)}>
                    <SimpleForm fields={[{ name: 'slotDate', label: 'Preferred time', type: 'datetime-local', required: true, min: `${localIso(new Date())}T${new Date().toTimeString().slice(0, 5)}` },
                    { name: 'topic', label: 'Topic', required: true, minLength: 3, maxLength: 300 }]}
                        submitLabel="Request meeting" onSubmit={v => action({ action: 'book_advisory', wardId: ward.id, ...v })} />
                </PortalModal>
            )}

            {/* Complete Fee & Installment Payment Modal with Razorpay */}
            {modal === 'pay' && payTarget && (
                <PortalModal
                    title={payTarget.type === 'course'
                        ? `Clear Course Balance: ${payTarget.course?.courseTitle}`
                        : payTarget.type === 'invoice'
                            ? `Pay Invoice: ${payTarget.invoice?.designation}`
                            : `Pay Installment: ${payTarget.course?.courseTitle}`}
                    onClose={() => setModal(null)}
                >
                    <div className="flex flex-col gap-3.5">
                        <div className="p-3 bg-blue-50/60 border border-blue-100 rounded-xl text-xs space-y-1">
                            <div className="flex justify-between">
                                <span className="text-slate-500">Student:</span>
                                <span className="font-semibold text-slate-800">{ward.name}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">{payTarget.type === 'invoice' ? 'Invoice:' : 'Course:'}</span>
                                <span className="font-semibold text-slate-800">{payTarget.course?.courseTitle ?? payTarget.invoice?.designation}</span>
                            </div>
                            {payTarget.type === 'invoice' && payTarget.invoice && (
                                <div className="flex justify-between">
                                    <span className="text-slate-500">Invoice No:</span>
                                    <span className="font-mono font-medium text-slate-700">{payTarget.invoice.invoiceNumber}</span>
                                </div>
                            )}
                            {payTarget.type === 'installment' && payTarget.installment && (
                                <div className="flex justify-between">
                                    <span className="text-slate-500">Installment:</span>
                                    <span className="font-medium text-slate-700">{payTarget.installment.designation}</span>
                                </div>
                            )}
                            <div className="flex justify-between border-t border-blue-100 pt-1 mt-1 font-bold">
                                <span className="text-slate-700">Scheduled Amount Due:</span>
                                <span className="text-blue-900">
                                    {money(payTarget.type === 'course'
                                        ? (payTarget.course?.balanceAmount || 0)
                                        : payTarget.type === 'invoice'
                                            ? (payTarget.invoice?.balance || 0)
                                            : (payTarget.installment?.balanceAmount || 0))}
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
                            {payTarget.type === 'installment' && payTarget.installment && payTarget.course && Number(payAmount) < payTarget.installment.balanceAmount && Number(payAmount) > 0 && (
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
                                onClick={() => void downloadInstallmentPdf(viewingInstallmentInvoice.inst, viewingInstallmentInvoice.course)}
                                disabled={pdfBusy}
                                className="px-4 py-1.5 rounded-lg bg-[#1e3a8a] hover:bg-[#1e40af] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition disabled:opacity-60 disabled:cursor-wait"
                            >
                                {pdfBusy ? <><Loader2 size={13} className="animate-spin" /> Preparing PDF…</> : <><Download size={13} /> Download PDF</>}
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
/** A time of day as shown in India: "19:00:00" → "7:00 PM" (match times are the academy's local time) */
const clock12 = (t: string) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m ?? 0).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const titleCase = (v: string) => v.charAt(0).toUpperCase() + v.slice(1).replace(/_/g, ' ');

type WardEvent = WardActivities['events'][number];
const dayDiff = (iso: string, today: string) => Math.round((Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
const whenLabel = (n: number) => n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`;
const monthShort = (iso: string) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, 1).toLocaleDateString(undefined, { month: 'short' });
const weekday = (iso: string) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))).toLocaleDateString(undefined, { weekday: 'short' });
/** won / lost / drawn as said by the academy for this child (their entry) or the match */
const outcomeOf = (e: WardEvent) => (e.myResult || e.result || '').toLowerCase();
const OUTCOME_STYLE: Record<string, { bar: string; chip: string; label: string }> = {
    won: { bar: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'Won' },
    lost: { bar: 'bg-red-500', chip: 'bg-red-50 text-red-700 border-red-200', label: 'Lost' },
    drawn: { bar: 'bg-slate-400', chip: 'bg-slate-100 text-slate-700 border-slate-200', label: 'Draw' },
    draw: { bar: 'bg-slate-400', chip: 'bg-slate-100 text-slate-700 border-slate-200', label: 'Draw' },
};

/** Team & Matches page: the next match up front, then the fixture list and results beside the child's teams. */
function MatchesView({ ward, focusId }: { ward: Ward; focusId?: string | null }) {
    const all = ward.activities ?? { teams: [], events: [], memberships: [], assessments: [], equipment: [] };
    // Main filter (Matches | Teams), then its own sub-filters
    const [main, setMain] = useState<'matches' | 'teams'>('matches');
    const [matchSub, setMatchSub] = useState<'all' | 'upcoming' | 'results' | 'cancelled'>('all');
    const [teamFilter, setTeamFilter] = useState<string>('all');
    const [search, setSearch] = useState('');
    const q = search.trim().toLowerCase();
    const today = localToday();
    const name = ward.preferredName || ward.name;
    const [skillPage, setSkillPage] = useState(1);
    const SKILLS_PER_PAGE = 5;
    const matchEvents = all.events.filter(e => e.kind !== 'tournament');
    const events = matchEvents
        .filter(e => teamFilter === 'all' || e.teamName === teamFilter)
        .filter(e => !q || `${e.title} ${e.opponent ?? ''} ${e.venue ?? ''} ${e.teamName ?? ''}`.toLowerCase().includes(q));
    const shownTeams = (teamFilter === 'all' ? all.teams : all.teams.filter(t => t.name === teamFilter))
        .filter(t => !q || `${t.name} ${t.discipline ?? ''} ${t.position ?? ''} ${t.coach ?? ''}`.toLowerCase().includes(q));
    const isCancelled = (e: WardEvent) => e.status === 'cancelled';
    const isUpcoming = (e: WardEvent) => e.date.slice(0, 10) >= today && e.status !== 'completed' && !isCancelled(e);
    const isResult = (e: WardEvent) => e.status === 'completed' || (e.date.slice(0, 10) < today && !isCancelled(e));
    const byTime = (x: WardEvent, y: WardEvent) => `${x.date}${x.startTime ?? ''}`.localeCompare(`${y.date}${y.startTime ?? ''}`);
    const upcoming = events.filter(isUpcoming).sort(byTime);
    const results = events.filter(isResult).sort((x, y) => y.date.localeCompare(x.date));
    const cancelled = events.filter(isCancelled).sort((x, y) => y.date.localeCompare(x.date));
    const next = upcoming.find(e => e.status !== 'cancelled');
    const decided = results.filter(e => e.status === 'completed');
    const tally = (o: string[]) => decided.filter(e => o.includes(outcomeOf(e))).length;
    const record = { won: tally(['won']), drawn: tally(['drawn', 'draw']), lost: tally(['lost']) };
    const RECENT = 2;
    const [allResults, setAllResults] = useState(false);
    const focusHidden = !!focusId && results.slice(RECENT).some(e => e.eventId === focusId);
    const shownResults = (allResults || matchSub === 'results' || focusHidden) ? results : results.slice(0, RECENT);
    const ours = (e: WardEvent) => e.teamName || (all.teams.length === 1 ? all.teams[0].name : '');
    const when = (e: WardEvent) => [`${weekday(e.date)}, ${formatDate(e.date)}`, e.startTime ? clock12(e.startTime) : '', e.venue ?? ''].filter(Boolean).join(' · ');
    const nextFor = (team: string) => matchEvents.filter(e => e.teamName === team && isUpcoming(e) && e.status !== 'cancelled').sort(byTime)[0];
    const dateBox = (iso: string) => (
        <div className="w-12 shrink-0 text-center rounded-lg border border-slate-200 py-1">
            <div className="text-[10px] font-semibold uppercase text-slate-500 leading-none">{monthShort(iso)}</div>
            <div className="text-base font-bold text-slate-900 leading-tight">{Number(iso.slice(8, 10))}</div>
        </div>
    );
    const chip = (on: boolean) => `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${on ? 'border-[#1e3a8a] bg-indigo-50 text-[#1e3a8a]' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`;
    const count = (n: number, on: boolean) => <span className={`rounded-full px-1.5 text-[10.5px] ${on ? 'bg-[#1e3a8a] text-white' : 'bg-slate-100 text-slate-500'}`}>{n}</span>;
    const showNext = main === 'matches' && (matchSub === 'all' || matchSub === 'upcoming');
    const showResults = main === 'matches' && (matchSub === 'all' || matchSub === 'results');
    const showCancelled = main === 'matches' && (matchSub === 'all' || matchSub === 'cancelled');

    return (
        <div className="space-y-4">
            {/* Filters: main (Matches | Teams), then the sub-filters of the chosen one */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="flex border-b border-slate-200" role="tablist" aria-label="Show">
                    {([['matches', 'Matches', matchEvents.length], ['teams', 'Teams', all.teams.length]] as const).map(([id, label, n]) => (
                        <button key={id} type="button" role="tab" aria-selected={main === id}
                            onClick={() => { setMain(id); setTeamFilter('all'); setSearch(''); }}
                            className={`relative flex-1 sm:flex-none sm:min-w-[160px] px-5 py-3 text-sm font-semibold transition-colors cursor-pointer ${main === id ? 'text-[#1e3a8a]' : 'text-slate-500 hover:text-slate-800'}`}>
                            {label} <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[11px] ${main === id ? 'bg-indigo-50 text-[#1e3a8a]' : 'bg-slate-100 text-slate-500'}`}>{n}</span>
                            {main === id && <span className="absolute left-0 right-0 bottom-0 h-0.5 bg-[#1e3a8a]" />}
                        </button>
                    ))}
                </div>
                <div className="px-3.5 py-2.5 flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={main === 'matches' ? 'Match filter' : 'Team filter'}>
                        {main === 'matches'
                            ? ([
                                ['all', 'All', upcoming.length + results.length + cancelled.length],
                                ['upcoming', 'Upcoming', upcoming.length],
                                ['results', 'Results', results.length],
                                ['cancelled', 'Cancelled', cancelled.length],
                            ] as const).map(([id, label, n]) => (
                                <button key={id} type="button" aria-pressed={matchSub === id} onClick={() => setMatchSub(id)} className={chip(matchSub === id)}>{label} {count(n, matchSub === id)}</button>
                            ))
                            : [['all', 'All teams'] as const, ...all.teams.map(t => [t.name, t.name] as const)].map(([id, label]) => (
                                <button key={id} type="button" aria-pressed={teamFilter === id} onClick={() => setTeamFilter(id)} className={chip(teamFilter === id)}>{label}</button>
                            ))}
                    </div>
                    <div className="flex flex-1 flex-wrap items-center justify-end gap-2 min-w-[200px]">
                        <div className="relative flex-1 min-w-[280px] max-w-2xl">
                            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input type="text" value={search} onChange={e => setSearch(e.target.value)}
                                placeholder={main === 'matches' ? 'Search matches…' : 'Search teams…'} aria-label={main === 'matches' ? 'Search matches' : 'Search teams'}
                                className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-1.5 text-xs text-slate-700 placeholder:text-slate-400 focus:border-[#1e3a8a] focus:outline-none" />
                        </div>
                        {main === 'matches' && all.teams.length > 1 && (
                            <select value={teamFilter} onChange={e => setTeamFilter(e.target.value)} aria-label="Filter by team"
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#1e3a8a] focus:outline-none">
                                <option value="all">All teams</option>
                                {all.teams.map((t, i) => <option key={`${t.name}-${i}`} value={t.name}>{t.name}</option>)}
                            </select>
                        )}
                    </div>
                </div>
            </div>

            {/* Next match */}
            {showNext && (
                <section className={card} id={next ? `focus-${next.eventId}` : undefined}>
                    <div className="flex items-center justify-between gap-2">
                        <div className={eyebrow}>Next match</div>
                        {next && <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#1e3a8a]">{whenLabel(dayDiff(next.date, today))}</span>}
                    </div>
                    {next ? (
                        <div className="mt-3 flex items-center gap-3">
                            {dateBox(next.date)}
                            <div className="min-w-0">
                                <div className="text-[15px] font-bold text-slate-900">{ours(next) ? `${ours(next)} vs ` : 'vs '}{next.opponent || 'TBC'}</div>
                                <div className="text-[12.5px] text-slate-500">{next.title}</div>
                                <div className="text-[12.5px] text-slate-600 mt-0.5">{when(next)}</div>
                            </div>
                        </div>
                    ) : <div className="mt-3"><ActivityEmpty text={q || teamFilter !== 'all' ? 'No upcoming match matches this filter.' : 'No matches scheduled in the next 90 days.'} /></div>}
                </section>
            )}

            {/* Upcoming */}
            {showNext && upcoming.length > (next ? 1 : 0) && (
                <section className={card}>
                    <div className={eyebrow}>Upcoming matches</div>
                    <div className="mt-2 divide-y divide-slate-100">
                        {upcoming.filter(e => e !== next).map(e => (
                            <div key={e.eventId} id={`focus-${e.eventId}`} className="flex items-center gap-3 py-2.5">
                                {dateBox(e.date)}
                                <div className="min-w-0 flex-1">
                                    <div className="text-[13.5px] font-semibold truncate text-slate-900">vs {e.opponent || 'TBC'}</div>
                                    <div className="text-xs text-slate-500 truncate">{e.title} · {when(e)}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {/* Cancelled */}
            {showCancelled && (cancelled.length > 0 || matchSub === 'cancelled') && (
                <section className={card}>
                    <div className="flex items-center justify-between gap-2">
                        <div className={eyebrow}>Cancelled matches</div>
                        {cancelled.length > 0 && <span className="text-xs text-slate-500">{cancelled.length} cancelled</span>}
                    </div>
                    <div className="mt-2 divide-y divide-slate-100">
                        {cancelled.length === 0 && <div className="py-2"><ActivityEmpty text={q || teamFilter !== 'all' ? 'No cancelled match matches this filter.' : 'No cancelled matches.'} /></div>}
                        {cancelled.map(e => (
                            <div key={e.eventId} id={`focus-${e.eventId}`} className="flex items-center gap-3 py-2.5 opacity-85">
                                {dateBox(e.date)}
                                <div className="min-w-0 flex-1">
                                    <div className="text-[13.5px] font-semibold truncate text-slate-700">{ours(e) ? `${ours(e)} vs ` : 'vs '}{e.opponent || 'TBC'}</div>
                                    <div className="text-xs text-slate-500 truncate">{e.title} · {when(e)}</div>
                                </div>
                                <span className="px-2.5 py-0.5 rounded-full border text-[10.5px] font-semibold bg-rose-50 text-rose-700 border-rose-200 shrink-0">Cancelled</span>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {/* Results */}
            {showResults && (
                <section className={card}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className={eyebrow}>Results</div>
                        {decided.length > 0 && <span className="text-xs text-slate-500">{decided.length} played · {record.won} won · {record.drawn} drawn · {record.lost} lost</span>}
                    </div>
                    <div className="mt-2 divide-y divide-slate-100">
                        {results.length === 0 && <div className="py-2"><ActivityEmpty text={q || teamFilter !== 'all' ? 'No result matches this filter.' : 'No results in the last 12 months.'} /></div>}
                        {shownResults.map(e => {
                            const pending = e.status !== 'completed';
                            const style = OUTCOME_STYLE[outcomeOf(e)];
                            return (
                                <div key={e.eventId} id={`focus-${e.eventId}`} className="flex items-center gap-3 py-2.5">
                                    {dateBox(e.date)}
                                    <div className="min-w-0 flex-1">
                                        <div className="text-[13.5px] font-semibold text-slate-900 truncate">vs {e.opponent || '—'}</div>
                                        <div className="text-xs text-slate-500 truncate">{e.title}{e.winner ? ` · Winner ${e.winner}` : ''}</div>
                                    </div>
                                    {e.score && <span className="text-[15px] font-bold text-slate-900 tabular-nums shrink-0">{e.score}</span>}
                                    {pending
                                        ? <span className="px-2 py-0.5 rounded-full border text-[10.5px] font-semibold bg-amber-50 text-amber-700 border-amber-200 shrink-0">Awaited</span>
                                        : <span className={`px-2 py-0.5 rounded-full border text-[10.5px] font-semibold shrink-0 ${style?.chip ?? 'bg-slate-100 text-slate-600 border-slate-200'}`}>{style?.label ?? (outcomeOf(e) ? titleCase(outcomeOf(e)) : 'Completed')}</span>}
                                </div>
                            );
                        })}
                    </div>
                    {matchSub === 'all' && results.length > RECENT && (
                        <button type="button" onClick={() => setAllResults(v => !v)} aria-expanded={allResults}
                            className="mt-2 text-xs font-semibold text-[#1e3a8a] hover:underline cursor-pointer">
                            {allResults ? 'Show less' : `View all results (${results.length})`}
                        </button>
                    )}
                </section>
            )}

            {/* Teams */}
            {main === 'teams' && (
                <section className={card}>
                    <div className={eyebrow}>{teamFilter === 'all' ? `${name}'s teams` : teamFilter}</div>
                    <div className="mt-2 divide-y divide-slate-100">
                        {shownTeams.length === 0 && <div className="py-2"><ActivityEmpty text={all.teams.length === 0 ? `${name} isn't in a team yet.` : 'No team matches this search.'} /></div>}
                        {shownTeams.map((t, i) => {
                            const n = nextFor(t.name);
                            return (
                                <div key={`${t.name}-${i}`} className="py-3">
                                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                                        <div className="min-w-0">
                                            <div className="text-[13.5px] font-semibold text-slate-900">
                                                {t.name}
                                                {t.isCaptain && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">Captain</span>}
                                            </div>
                                            <div className="text-xs text-slate-500">{[t.discipline, t.position, t.jerseyNumber !== null && t.jerseyNumber !== undefined ? `No. ${t.jerseyNumber}` : ''].filter(Boolean).join(' · ') || 'Player'}</div>
                                        </div>
                                        {t.coach && <div className="text-xs text-slate-500">Coach <span className="font-medium text-slate-700">{t.coach}</span></div>}
                                    </div>
                                    <div className="mt-1.5 text-xs text-slate-500">
                                        {n ? <>Next match: <span className="font-medium text-slate-700">vs {n.opponent || 'TBC'}</span> · {when(n)}</> : 'No upcoming match'}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}
        </div>
    );
}

function ActivityEmpty({ text }: { text: string }) {
    return <p className="col-span-full py-4 text-center text-slate-500 text-xs">{text}</p>;
}

/** Parent view of the sports / activity modules for one child (GET /portal → wards[].activities). */
type ActivityBlock = 'teams' | 'fixtures' | 'results' | 'memberships' | 'skills' | 'equipment';
/** Activity blocks and headings per academy type (QA BUG-C20: a music academy's parents saw Teams, Matches and Memberships). */
const PORTAL_BLOCKS: Record<string, ActivityBlock[]> = {
    sports: ['teams', 'fixtures', 'results', 'memberships', 'skills', 'equipment'],
    karate: ['teams', 'fixtures', 'results', 'skills', 'equipment'],
};
const PORTAL_WORDS: Record<string, { fixtures: string; skills: string; equipment: string; noEquipment: string }> = {
    sports: { fixtures: 'Upcoming matches & events', skills: 'Skill reports', equipment: 'Equipment on loan', noEquipment: 'No academy equipment is on loan.' },
    karate: { fixtures: 'Upcoming tournaments & events', skills: 'Belt gradings', equipment: 'Uniforms & gear issued', noEquipment: 'No uniform or gear is issued.' },
    music: { fixtures: 'Upcoming performances', skills: 'Grade exams & practice reviews', equipment: 'Instruments on rental', noEquipment: 'No instrument is rented out.' },
    dance: { fixtures: 'Upcoming performances', skills: 'Grade exams & performance reviews', equipment: 'Costumes issued', noEquipment: 'No costume is issued.' },
    creative: { fixtures: 'Upcoming exhibitions', skills: 'Portfolio reviews', equipment: 'Material kits issued', noEquipment: 'No material kit is issued.' },
};
const ASSESSMENT_KIND_LABEL: Record<string, string> = {
    'grade-exam': 'Grade exam', practice: 'Practice review', 'belt-grading': 'Belt grading', video: 'Performance review', portfolio: 'Portfolio review',
};
function ActivitiesSection({ ward, money, show: showProp, kinds, category = 'sports' }: {
    ward: Ward; money: (v: number) => string; category?: string;
    /** Blocks to show (all when left out) and the event kinds for fixtures / results (all when left out). */
    show?: ActivityBlock[]; kinds?: (kind: string) => boolean;
}) {
    const all: WardActivities = ward.activities ?? { teams: [], events: [], memberships: [], assessments: [], equipment: [] };
    const a: WardActivities = kinds ? { ...all, events: all.events.filter(e => kinds(e.kind)) } : all;
    const show = showProp ?? PORTAL_BLOCKS[category] ?? ['fixtures', 'results', 'skills', 'equipment'];
    const words = PORTAL_WORDS[category] ?? { fixtures: 'Upcoming events', skills: 'Assessments', equipment: 'Items issued', noEquipment: 'Nothing is issued.' };
    const sporty = category === 'sports' || category === 'karate';
    const on = (b: ActivityBlock) => !show || show.includes(b);
    const tournamentsOnly = Boolean(kinds && !kinds('match') && kinds('tournament'));
    const today = localToday();
    const name = ward.preferredName || ward.name;
    const [skillPage, setSkillPage] = useState(1);
    const SKILLS_PER_PAGE = 5;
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
                    <div className={eyebrow}>{tournamentsOnly ? 'Upcoming tournaments' : words.fixtures}</div>
                    <div className="mt-3 flex flex-col gap-2">
                        {upcoming.length === 0 && <ActivityEmpty text={tournamentsOnly ? `${name} isn't entered in an upcoming tournament.` : sporty ? 'No matches or events scheduled in the next 90 days.' : 'No events scheduled in the next 90 days.'} />}
                        {upcoming.map(e => {
                            const Icon = kindIcon(e.kind);
                            return (
                                <div key={e.eventId} id={`focus-${e.eventId}`} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/60">
                                    <div className="h-11 w-11 rounded-xl bg-white border border-slate-200 flex flex-col items-center justify-center shrink-0">
                                        <span className="text-[13px] font-bold text-[#1e3a8a] leading-none">{Number(e.date.slice(8, 10))}</span>
                                        <span className="text-[9px] uppercase font-semibold text-slate-500">{new Date(Number(e.date.slice(0, 4)), Number(e.date.slice(5, 7)) - 1, 1).toLocaleDateString(undefined, { month: 'short' })}</span>
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="font-semibold text-[13px] text-slate-900 truncate flex items-center gap-1.5"><Icon size={13} className="text-[#1e3a8a] shrink-0" /> {e.title}</div>
                                        <div className="mt-0.5 flex items-center gap-2 flex-wrap text-[11px] text-slate-500">
                                            <span>{titleCase(e.kind)}</span>
                                            {e.opponent && <span>• vs {e.opponent}</span>}
                                            <span>• {formatDate(e.date)}{e.startTime ? `, ${clock12(e.startTime)}` : ''}</span>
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
                        {results.length === 0 && <ActivityEmpty text="No results in the last 12 months." />}
                        {results.map(e => {
                            const outcome = e.myResult || e.result;
                            const pending = e.status !== 'completed';
                            return (
                                <div key={e.eventId} id={`focus-${e.eventId}`} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200">
                                    <div className="min-w-0">
                                        <div className="font-semibold text-[13px] text-slate-900 truncate">{e.title}</div>
                                        <div className="mt-0.5 text-[11px] text-slate-500 flex flex-wrap gap-2">
                                            <span>{titleCase(e.kind)}</span>
                                            {e.opponent && <span>• vs {e.opponent}</span>}
                                            <span>• {formatDate(e.date)}</span>
                                            {e.score && <span className="font-semibold text-slate-700">• Score {e.score}</span>}
                                            {e.winner && <span className="font-semibold text-slate-700">• Winner {e.winner}</span>}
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
                                            <div className="mt-1 text-[11px] text-slate-500">{formatDate(m.startDate)} – {formatDate(m.endDate)} • {money(m.amount)}
                                                {m.amount > 0 && m.paymentStatus && m.status !== 'cancelled' && <span className={m.paymentStatus === 'paid' ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}> • {m.paymentStatus === 'paid' ? `Paid${m.paymentMethod ? ` · ${MEMBERSHIP_PAID_BY[m.paymentMethod] ?? m.paymentMethod}` : ''}` : 'Payment due'}</span>}</div>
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

            {on('skills') && (() => {
                const totalPages = Math.max(1, Math.ceil(assessments.length / SKILLS_PER_PAGE));
                const currentPage = Math.min(skillPage, totalPages);
                const startIdx = (currentPage - 1) * SKILLS_PER_PAGE;
                const pagedAssessments = assessments.slice(startIdx, startIdx + SKILLS_PER_PAGE);
                return (
                <section className={card}>
                    <div className="flex items-center justify-between gap-2">
                        <div className={eyebrow}>{words.skills}</div>
                        {assessments.length > 0 && <span className="text-[11px] text-slate-400">{assessments.length} total</span>}
                    </div>
                    <div className="mt-3 flex flex-col gap-3">
                        {assessments.length === 0 && <ActivityEmpty text={category === 'sports' ? 'No skill assessments recorded yet.' : 'Nothing recorded yet.'} />}
                        {pagedAssessments.map((s, i) => (
                            <div key={`${s.title}-${s.date}-${i}`} className="p-3.5 rounded-xl border border-slate-200">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <div className="font-bold text-[13.5px] text-slate-900 truncate">{s.title}</div>
                                        <div className="mt-1 text-[11px] text-slate-500">
                                            {s.kind && ASSESSMENT_KIND_LABEL[s.kind] && <span className="font-semibold text-slate-600">{ASSESSMENT_KIND_LABEL[s.kind]}{s.date.slice(0, 10) > today ? ' · upcoming' : ''} • </span>}
                                            {formatDate(s.date)}{s.level ? ` • ${s.level}` : ''}{s.targetLevel ? ` → ${s.targetLevel}` : ''}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        {s.overallScore !== null && s.overallScore !== undefined && <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70 font-semibold text-[10.5px]">{s.overallScore}/10</span>}
                                        {s.result && <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${RESULT_BADGE[s.result.toLowerCase()] ?? 'bg-slate-100 text-slate-600 border-slate-200'}`}>{s.result === 'fail' ? 'Needs work' : titleCase(s.result)}</span>}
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
                                {s.remarks && (
                                    <div className="mt-2.5 rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2">
                                        <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#1e3a8a]">{s.assessor ? `Feedback from ${s.assessor}` : 'Feedback'}</div>
                                        <p className="mt-0.5 whitespace-pre-line break-words text-[12.5px] leading-relaxed text-slate-700">{s.remarks}</p>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                    {assessments.length > 0 && (
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
                            <span>
                                Showing <strong className="text-slate-900">{startIdx + 1}</strong>–<strong className="text-slate-900">{Math.min(startIdx + SKILLS_PER_PAGE, assessments.length)}</strong> of <strong className="text-slate-900">{assessments.length}</strong> reports
                            </span>
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    disabled={currentPage <= 1}
                                    onClick={() => setSkillPage(p => Math.max(1, p - 1))}
                                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                                >
                                    Previous
                                </button>
                                {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => (
                                    <button
                                        key={n}
                                        type="button"
                                        onClick={() => setSkillPage(n)}
                                        className={`min-w-[30px] rounded-lg px-2 py-1.5 font-semibold transition-colors cursor-pointer ${n === currentPage ? 'bg-[#1e3a8a] text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
                                    >
                                        {n}
                                    </button>
                                ))}
                                <button
                                    type="button"
                                    disabled={currentPage >= totalPages}
                                    onClick={() => setSkillPage(p => Math.min(totalPages, p + 1))}
                                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                                >
                                    Next
                                </button>
                            </div>
                        </div>
                    )}
                </section>
                );
            })()}

            {on('equipment') && (
                <section className={card}>
                    <div className={eyebrow}>{words.equipment}</div>
                    <div className="mt-3 flex flex-col gap-2">
                        {a.equipment.length === 0 && <ActivityEmpty text={words.noEquipment} />}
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
        <article className={`flex gap-3 rounded-lg border border-slate-200 border-l-4 border-l-[#1e3a8a] bg-white ${compact ? 'p-3' : 'p-4'}`}>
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
                {n.expiresAt && (() => {
                    // Days left by the parent's calendar: today and tomorrow are shown with the time, in amber
                    const end = new Date(n.expiresAt);
                    const left = Math.round((Date.parse(`${localIso(end)}T00:00:00Z`) - Date.parse(`${localIso(new Date())}T00:00:00Z`)) / 86_400_000);
                    const time = end.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
                    const soon = left <= 1;
                    return (
                        <p className={`mt-2 inline-flex items-center gap-1 text-[11px] font-semibold ${soon ? 'rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-700' : 'text-slate-500'}`}>
                            <Clock size={11} className="shrink-0" />
                            {left <= 0 ? `Expires today at ${time}` : left === 1 ? `Expires tomorrow at ${time}` : `Expires ${formatDate(n.expiresAt)}`}
                        </p>
                    );
                })()}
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
            <div className={`no-scrollbar bg-white rounded-xl ${width} w-full p-5 shadow-xl max-h-[90vh] overflow-y-auto`} onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-2">
                    <h3 className="font-semibold text-slate-900">{title}</h3>
                    <button onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-700 cursor-pointer"><X size={16} /></button>
                </div>
                {children}
            </div>
        </div>
    );
}

interface Field { name: string; label: string; type?: string; defaultValue?: string; options?: string[]; required?: boolean; min?: string; minLength?: number; maxLength?: number }

/**
 * Sessions that count as attended: present and late (and half a day). Excused sessions count as sessions held, as on the
 * overview and in the academy's attendance screens, so every view shows the same rate (QA BUG-P-05: 67% vs 100%).
 */
function attendanceSummary(records: AttendanceRecord[]) {
    const count = (s: string) => records.filter(r => r.status === s).length;
    const present = count('present'), late = count('late'), absent = count('absent'), excused = count('excused') + count('on_leave'), half = count('half_day');
    const counted = present + late + absent + half + excused;
    // An excused (approved) absence is left out of the rate, as in the staff panel (QA DQ-4)
    const rated = counted - excused;
    return { present, late, absent, excused, half, counted, rate: rated ? Math.round(((present + late + half / 2) / rated) * 100) : null };
}
/** The status that matters most on a day with several sessions */
const dayStatus = (records: AttendanceRecord[]) => ['absent', 'late', 'half_day', 'excused', 'on_leave', 'present'].find(s => records.some(r => r.status === s)) ?? null;
const DAY_DOT: Record<string, string> = { present: 'bg-emerald-500', late: 'bg-amber-500', half_day: 'bg-amber-400', excused: 'bg-sky-500', on_leave: 'bg-sky-500', absent: 'bg-red-500' };
const DAY_CELL: Record<string, string> = {
    present: 'bg-emerald-50 border-emerald-200', late: 'bg-amber-50 border-amber-200', half_day: 'bg-amber-50 border-amber-200',
    excused: 'bg-sky-50 border-sky-200', on_leave: 'bg-sky-50 border-sky-200', absent: 'bg-red-50 border-red-200',
};
const MONTH_CELL: Record<string, string> = { present: 'bg-emerald-50/70', late: 'bg-amber-50/80', half_day: 'bg-amber-50/80', excused: 'bg-sky-50/80', on_leave: 'bg-sky-50/80', absent: 'bg-red-50/80' };
const MONTH_TEXT: Record<string, string> = { present: 'text-emerald-700', late: 'text-amber-700', half_day: 'text-amber-700', excused: 'text-sky-700', on_leave: 'text-sky-700', absent: 'text-red-700' };
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Weekly and monthly attendance, with the totals for the period shown; goes back up to 12 months. */
function AttendanceCalendar({ log, view }: { log: AttendanceRecord[]; view: 'week' | 'month' }) {
    const today = localIso(new Date());
    const parse = (iso: string) => new Date(`${iso}T00:00:00`);
    const mondayOf = (iso: string) => { const d = parse(iso); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return localIso(d); };
    const addDays = (iso: string, n: number) => { const d = parse(iso); d.setDate(d.getDate() + n); return localIso(d); };
    const [anchor, setAnchor] = useState(view === 'week' ? mondayOf(today) : `${today.slice(0, 7)}-01`);
    const earliest = (() => { const d = parse(today); d.setFullYear(d.getFullYear() - 1); return localIso(d); })();

    const byDay = new Map<string, AttendanceRecord[]>();
    for (const r of log) byDay.set(r.date.slice(0, 10), [...(byDay.get(r.date.slice(0, 10)) ?? []), r]);

    let days: string[]; let title: string; let prev: string; let next: string;
    if (view === 'week') {
        days = Array.from({ length: 7 }, (_, i) => addDays(anchor, i));
        const f = (iso: string, withYear: boolean) => parse(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
        title = `${f(days[0], false)} – ${f(days[6], true)}`;
        prev = addDays(anchor, -7); next = addDays(anchor, 7);
    } else {
        const first = parse(anchor), last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
        days = Array.from({ length: last.getDate() }, (_, i) => localIso(new Date(first.getFullYear(), first.getMonth(), i + 1)));
        title = first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
        prev = localIso(new Date(first.getFullYear(), first.getMonth() - 1, 1)); next = localIso(new Date(first.getFullYear(), first.getMonth() + 1, 1));
    }
    const records = days.flatMap(d => byDay.get(d) ?? []);
    const s = attendanceSummary(records);
    const canPrev = (view === 'week' ? addDays(prev, 6) : localIso(new Date(parse(prev).getFullYear(), parse(prev).getMonth() + 1, 0))) >= earliest;
    const canNext = next <= today;
    const navButton = 'h-8 w-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer';

    return (
        <section className={card}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <button type="button" className={navButton} disabled={!canPrev} onClick={() => setAnchor(prev)} aria-label={view === 'week' ? 'Previous week' : 'Previous month'}><ChevronLeft size={16} /></button>
                    <div className="min-w-[170px] text-center text-sm font-bold text-slate-900">{title}</div>
                    <button type="button" className={navButton} disabled={!canNext} onClick={() => setAnchor(next)} aria-label={view === 'week' ? 'Next week' : 'Next month'}><ChevronRight size={16} /></button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                    <span className="px-2 py-0.5 rounded-full bg-[#1e3a8a] text-white">{s.rate === null ? 'No sessions' : `${s.rate}% attended`}</span>
                    <span className="px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200">{s.present} present</span>
                    <span className="px-2 py-0.5 rounded-full border bg-amber-50 text-amber-700 border-amber-200">{s.late + s.half} late</span>
                    <span className="px-2 py-0.5 rounded-full border bg-red-50 text-red-700 border-red-200">{s.absent} absent</span>
                    {s.excused > 0 && <span className="px-2 py-0.5 rounded-full border bg-sky-50 text-sky-700 border-sky-200">{s.excused} excused</span>}
                </div>
            </div>

            {view === 'week' ? (
                <>
                    <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2.5">
                        {days.map((d, i) => {
                            const rows = byDay.get(d) ?? [];
                            const st = dayStatus(rows);
                            const future = d > today;
                            return (
                                <div key={d} title={rows.map(r => `${r.batch}: ${r.status.replace('_', ' ')}${r.remarks ? ` (${r.remarks})` : ''}`).join('\n') || undefined}
                                    className={`relative flex flex-col items-center rounded-xl border px-1 py-2 text-center sm:min-h-[150px] sm:px-2.5 sm:py-3 ${st ? DAY_CELL[st] : future ? 'border-dashed border-slate-200 bg-white' : 'border-slate-200 bg-slate-50/60'} ${d === today ? 'ring-2 ring-[#1e3a8a]/50 ring-offset-1' : ''}`}>
                                    <span className={`text-[10px] sm:text-[11px] font-bold uppercase tracking-wide ${d === today ? 'text-[#1e3a8a]' : 'text-slate-400'}`}>{d === today ? 'Today' : WEEKDAYS[i]}</span>
                                    <span className={`mt-0.5 text-lg sm:text-2xl font-bold leading-tight ${future ? 'text-slate-300' : 'text-slate-800'}`}>{Number(d.slice(8, 10))}</span>
                                    <span className="hidden sm:block text-[11px] text-slate-400">{parse(d).toLocaleDateString('en-IN', { month: 'short' })}</span>
                                    {st ? <span className={`mt-1.5 h-2 w-2 rounded-full sm:hidden ${DAY_DOT[st]}`} /> : <span className="mt-1.5 h-2 sm:hidden" />}
                                    <div className="mt-2 hidden w-full flex-1 flex-col items-center gap-1.5 sm:flex">
                                        {rows.length === 0
                                            ? <span className="mt-auto text-[11px] text-slate-400">{future ? 'Upcoming' : 'No session'}</span>
                                            : rows.map((r, k) => (
                                                <div key={k} className="flex w-full flex-col items-center gap-0.5">
                                                    <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border capitalize ${ATTENDANCE_STYLE[r.status] || 'bg-slate-100 text-slate-700'}`}>{r.status.replace('_', ' ')}</span>
                                                    <span className="w-full truncate text-[11px] text-slate-600">{r.batch}</span>
                                                    {r.remarks && <span className="w-full truncate text-[10.5px] italic text-slate-500">{r.remarks}</span>}
                                                </div>
                                            ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    {/* Phones: the tiles only carry a dot, so the sessions are listed underneath */}
                    <div className="mt-3 space-y-1.5 sm:hidden">
                        {days.filter(d => byDay.has(d)).length === 0
                            ? <p className="text-center text-xs text-slate-400 py-2">No sessions this week</p>
                            : days.filter(d => byDay.has(d)).flatMap(d => (byDay.get(d) ?? []).map((r, k) => (
                                <div key={`${d}${k}`} className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50/60 px-2.5 py-1.5 text-[12.5px]">
                                    <span className="w-14 shrink-0 font-semibold text-slate-700">{WEEKDAYS[(parse(d).getDay() + 6) % 7]} {Number(d.slice(8, 10))}</span>
                                    <span className="min-w-0 flex-1 truncate text-slate-600">{r.batch}{r.remarks ? ` · ${r.remarks}` : ''}</span>
                                    <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border capitalize ${ATTENDANCE_STYLE[r.status] || 'bg-slate-100 text-slate-700'}`}>{r.status.replace('_', ' ')}</span>
                                </div>
                            )))}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-500">
                        {[['present', 'Present'], ['late', 'Late'], ['absent', 'Absent'], ['excused', 'Excused']].map(([k, l]) => (
                            <span key={k} className="inline-flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${DAY_DOT[k]}`} />{l}</span>
                        ))}
                    </div>
                </>
            ) : (
                <>
                    <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                        <div className="grid grid-cols-7 gap-px bg-slate-200">
                            {WEEKDAYS.map((w, i) => (
                                <div key={w} className={`py-2 text-center text-[10.5px] font-bold uppercase tracking-wider ${i > 4 ? 'bg-slate-100/80 text-slate-400' : 'bg-slate-50 text-slate-500'}`}>{w}</div>
                            ))}
                            {Array.from({ length: (parse(days[0]).getDay() + 6) % 7 }, (_, i) => <div key={`pad${i}`} className="bg-slate-50/70" />)}
                            {days.map(d => {
                                const rows = byDay.get(d) ?? [];
                                const st = dayStatus(rows);
                                const isToday = d === today, future = d > today;
                                return (
                                    <div key={d} title={rows.map(r => `${r.batch}: ${r.status.replace('_', ' ')}${r.remarks ? ` (${r.remarks})` : ''}`).join('\n') || undefined}
                                        className={`relative flex h-12 flex-col p-1.5 sm:h-[74px] sm:p-2 ${st ? MONTH_CELL[st] : 'bg-white'}`}>
                                        <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[12.5px] font-semibold self-center sm:self-start ${isToday ? 'bg-[#1e3a8a] text-white' : future ? 'text-slate-300' : 'text-slate-700'}`}>{Number(d.slice(8, 10))}</span>
                                        {st && (
                                            <>
                                                <span className={`mt-auto h-1.5 w-1.5 self-center rounded-full sm:hidden ${DAY_DOT[st]}`} />
                                                <span className="mt-auto hidden items-center gap-1.5 text-[11px] font-semibold sm:flex">
                                                    <span className={`h-2 w-2 shrink-0 rounded-full ${DAY_DOT[st]}`} />
                                                    <span className={`truncate capitalize ${MONTH_TEXT[st]}`}>{st.replace('_', ' ')}</span>
                                                    {rows.length > 1 && <span className="ml-auto text-[10px] font-medium text-slate-400">{rows.length} sessions</span>}
                                                </span>
                                            </>
                                        )}
                                    </div>
                                );
                            })}
                            {Array.from({ length: (7 - ((((parse(days[0]).getDay() + 6) % 7) + days.length) % 7)) % 7 }, (_, i) => <div key={`end${i}`} className="bg-slate-50/70" />)}
                        </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <div className="flex flex-wrap gap-3">
                            {[['present', 'Present'], ['late', 'Late'], ['absent', 'Absent'], ['excused', 'Excused']].map(([k, l]) => (
                                <span key={k} className="inline-flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${DAY_DOT[k]}`} />{l}</span>
                            ))}
                        </div>
                    </div>
                </>
            )}
        </section>
    );
}

/** YYYY-MM-DD of a date in the browser's own time zone (toISOString would give the UTC date, a day off in India before 05:30). */
const localIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function PracticeLogForm({ onSubmit }: { onSubmit: (payload: Record<string, unknown>) => Promise<void> }) {
    const todayStr = localIso(new Date());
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
        return localIso(d);
    };
    const [weekStart, setWeekStart] = useState(() => getMonday(todayStr));

    const weekDays = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(`${weekStart}T00:00:00`);
        d.setDate(d.getDate() + i);
        const iso = localIso(d);
        const label = d.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' });
        return { iso, label };
    });

    // Days still to come can't be logged: they start at 0 and are locked
    const [weekHours, setWeekHours] = useState<Record<number, string>>(() => Object.fromEntries(
        weekDays.map((d, i) => [i, d.iso > todayStr || i === 6 ? '0' : '1'])));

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
                        <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" max={todayStr} value={singleDate} onChange={e => setSingleDate(e.target.value)} required />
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
                            max={todayStr}
                            value={weekStart}
                            onChange={e => {
                                if (!e.target.value) return;
                                // Any day picked means its week (Monday to Sunday); days still to come start at 0
                                const monday = getMonday(e.target.value > todayStr ? todayStr : e.target.value);
                                setWeekStart(monday);
                                setWeekHours(Object.fromEntries(Array.from({ length: 7 }, (_, i) => {
                                    const d = new Date(`${monday}T00:00:00`); d.setDate(d.getDate() + i);
                                    return [i, localIso(d) > todayStr || i === 6 ? '0' : '1'];
                                })));
                            }}
                        />
                    </div>
                    {/* One row of day tiles: hours per day; days still to come are locked */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                        <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                            {weekDays.map((wd, idx) => {
                                const future = wd.iso > todayStr;
                                const d = new Date(`${wd.iso}T00:00:00`);
                                return (
                                    <label key={wd.iso} className={`flex flex-col items-center rounded-lg border px-1 pt-1.5 pb-1.5 text-center ${future ? 'border-dashed border-slate-200 bg-transparent' : 'border-slate-200 bg-white'}`}
                                        title={future ? 'This day has not come yet' : undefined}>
                                        <span className={`text-[10px] font-bold uppercase ${future ? 'text-slate-300' : 'text-slate-500'}`}>{d.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
                                        <span className={`text-sm font-bold leading-tight ${future ? 'text-slate-300' : 'text-slate-900'}`}>{d.getDate()}</span>
                                        <input
                                            type="number"
                                            min="0"
                                            max="24"
                                            step="0.5"
                                            disabled={future}
                                            aria-label={`Hours on ${wd.label}`}
                                            className="mt-1 w-full rounded-md border border-slate-200 px-1 py-1 text-xs text-center font-semibold disabled:bg-slate-100 disabled:text-slate-300 disabled:border-transparent [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                            value={weekHours[idx] ?? '0'}
                                            onChange={e => setWeekHours(prev => ({ ...prev, [idx]: e.target.value }))}
                                        />
                                    </label>
                                );
                            })}
                        </div>
                        <div className="mt-2 flex items-center justify-between text-xs">
                            <span className="text-slate-500">Hours per day · days still to come are locked</span>
                            <span className="font-semibold text-[#1e3a8a]">Total: {totalWeekHours} hrs</span>
                        </div>
                    </div>
                </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Drill / Topic <span className="font-normal text-slate-400">(optional)</span></label>
                <input
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    placeholder="e.g. Batting drills"
                    maxLength={120}
                    value={piece}
                    onChange={e => setPiece(e.target.value)}
                />
            </div>
            <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Notes <span className="font-normal text-slate-400">(optional)</span></label>
                <input
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    placeholder="e.g. Practised at home"
                    maxLength={500}
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                />
            </div>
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
                            <label className="block text-xs font-semibold text-slate-600 mb-1">{f.label}{f.required && <span className="text-red-500"> *</span>}</label>
                            {f.options ? (
                                <select value={String(values[f.name] ?? '')} onChange={e => setValues({ ...values, [f.name]: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-xs">
                                    {f.options.map(o => <option key={o} value={o}>{o}</option>)}
                                </select>
                            ) : (
                                <input type={f.type ?? 'text'} required={f.required} min={f.min} minLength={f.minLength} maxLength={f.maxLength} value={String(values[f.name] ?? '')} onChange={e => setValues({ ...values, [f.name]: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-xs" />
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
    const [makeup, setMakeup] = useState(false);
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
            await onSubmit({ fromDate: start, toDate: end, reason: reason.trim(), makeupRequested: makeup });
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
                <input required minLength={3} maxLength={300} value={reason} onChange={event => setReason(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900" />
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
                <input type="checkbox" checked={makeup} onChange={e => setMakeup(e.target.checked)} className="h-4 w-4 accent-[#1e3a8a]" />
                Ask for a make-up class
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

// ---------------------------------------------------------------------------------------------------------------------
// Parent portal sections added in the portal audit (2026-12-29): child profile, upcoming schedule and pending actions on
// the overview, notifications, account, fee extras (refunds, fee query). All read the data GET /portal already returns
// (or /notifications); requests go through POST /portal, where the academy decides.
// ---------------------------------------------------------------------------------------------------------------------

/** What the academy calls the person teaching the child */
const TEACHER_WORD: Record<string, string> = { tuition: 'Teacher', sports: 'Coach', karate: 'Coach', dance: 'Choreographer', music: 'Instructor', creative: 'Mentor' };
const ACTIVE_ENROLLMENT = ['enrolled', 'active', 'confirmed', 'approved'];

function SectionCard({ title, icon: Icon, action, children }: { title: string; icon?: React.ElementType; action?: React.ReactNode; children: React.ReactNode }) {
    return (
        <section className={`${card} flex flex-col`}>
            <div className="flex items-center justify-between gap-2 mb-3">
                <div className={`${eyebrow} flex items-center gap-1.5`}>{Icon && <Icon size={12} />} {title}</div>
                {action}
            </div>
            {children}
        </section>
    );
}

/** Overview: today's class / attendance and what is coming up in the next 7 days (classes, events, tests) */
function OverviewUpcoming({ ward, today, category, onOpen }: { ward: Ward; today: string; category: string; onOpen: (p: Page) => void }) {
    const sessions = ward.sessions ?? [];
    const todays = sessions.filter(s => s.date === today);
    const marked = (ward.attendanceLog ?? []).filter(a => a.date === today);
    const week = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86400000).toISOString().slice(0, 10);
    const items: Array<{ key: string; date: string; time: string; title: string; detail: string; page: Page; cancelled?: boolean }> = [
        ...sessions.filter(s => s.date > today && s.date <= week).slice(0, 6).map(s => ({
            key: `s-${s.date}-${s.start}-${s.batch}`, date: s.date, time: s.start, title: s.course, detail: [s.batch, s.instructor, s.room].filter(Boolean).join(' · '),
            page: 'timetable' as Page, cancelled: s.cancelled,
        })),
        ...(ward.activities?.events ?? []).filter(e => e.date.slice(0, 10) >= today && e.date.slice(0, 10) <= week && e.status === 'scheduled').map(e => ({
            key: `e-${e.eventId}`, date: e.date.slice(0, 10), time: e.startTime ?? '', title: e.title, detail: [titleCase(e.kind), e.venue, e.entryStatus === 'pending' ? 'entry awaiting confirmation' : null].filter(Boolean).join(' · '),
            page: (category === 'sports' ? (e.kind === 'tournament' ? 'tournaments' : 'matches') : 'activities') as Page,
        })),
        ...(ward.scheduledTests ?? []).filter(t => t.state === 'upcoming' && t.testDate.slice(0, 10) >= today && t.testDate.slice(0, 10) <= week).map(t => ({
            key: `t-${t.testId}`, date: t.testDate.slice(0, 10), time: '', title: t.title, detail: `${titleCase(t.testType)} · ${t.courseTitle}`, page: 'results' as Page,
        })),
    ].sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)).slice(0, 6);
    return (
        <SectionCard title="Today & coming up" icon={CalendarDays}>
            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700 mb-3">
                <b>Today:</b>{' '}
                {todays.length === 0 ? 'No class scheduled.' : todays.map(s => `${s.course} ${s.start}–${s.end}${s.cancelled ? ' (cancelled)' : ''}`).join(', ')}
                {marked.length > 0 && <> · Attendance: <b>{marked.map(m => titleCase(m.status)).join(', ')}</b></>}
                {todays.length > 0 && marked.length === 0 && <> · Attendance not marked yet</>}
            </div>
            {items.length === 0
                ? <p className="py-4 text-center text-slate-500 text-xs">Nothing else in the next 7 days.</p>
                : (
                    <ul className="flex flex-col divide-y divide-slate-100">
                        {items.map(i => (
                            <li key={i.key}>
                                <button type="button" onClick={() => onOpen(i.page)} className="w-full flex items-start gap-3 py-2 text-left hover:bg-slate-50 rounded-lg px-1 cursor-pointer">
                                    <span className="w-14 shrink-0 text-[11px] font-semibold text-slate-500">{formatDate(i.date).replace(/,? \d{4}$/, '')}{i.time ? <><br />{i.time}</> : null}</span>
                                    <span className="min-w-0">
                                        <span className={`block text-[13px] font-semibold ${i.cancelled ? 'line-through text-slate-400' : 'text-slate-800'}`}>{i.title}</span>
                                        <span className="block text-[11.5px] text-slate-500 truncate">{i.cancelled ? 'Cancelled' : i.detail}</span>
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
        </SectionCard>
    );
}

/** Overview: what needs the parent (fees due or overdue, payments waiting, requests, renewals, refunds) */
function PendingActions({ ward, household, today, money, onOpen }: { ward: Ward; household: Household; today: string; money: (v: number) => string; onOpen: (p: Page) => void }) {
    const installments = (ward.courses ?? []).flatMap(c => c.installments);
    const overdue = installments.filter(i => i.balanceAmount > 0 && String(i.dueDate).slice(0, 10) < today);
    const week = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86400000).toISOString().slice(0, 10);
    const dueSoon = installments.filter(i => i.balanceAmount > 0 && String(i.dueDate).slice(0, 10) >= today && String(i.dueDate).slice(0, 10) <= week);
    const waiting = (ward.payments ?? []).filter(p => p.status === 'verification_pending');
    const absences = (household.absenceRequests ?? []).filter(r => r.studentId === ward.id && r.status === 'submitted');
    const meetings = (household.advisoryRequests ?? []).filter(r => r.studentId === ward.id && r.status === 'requested');
    const renew = (ward.activities?.memberships ?? []).filter(m => m.status === 'expiring');
    const refunds = (ward.refunds ?? []).filter(r => r.status === 'requested' || r.status === 'approved');
    const sum = (rows: Array<{ balanceAmount: number }>) => money(rows.reduce((a, r) => a + r.balanceAmount, 0));
    const rows = [
        overdue.length > 0 && { key: 'overdue', tone: 'text-red-700', text: `${overdue.length} fee installment${overdue.length === 1 ? '' : 's'} overdue (${sum(overdue)})`, page: 'fees' as Page },
        dueSoon.length > 0 && { key: 'due', tone: 'text-amber-700', text: `${sum(dueSoon)} due in the next 7 days`, page: 'fees' as Page },
        waiting.length > 0 && { key: 'waiting', tone: 'text-slate-700', text: `${waiting.length} payment${waiting.length === 1 ? '' : 's'} waiting for the academy to confirm`, page: 'fees' as Page },
        absences.length > 0 && { key: 'absence', tone: 'text-slate-700', text: `${absences.length} leave request${absences.length === 1 ? '' : 's'} waiting for an answer`, page: 'advisory' as Page },
        meetings.length > 0 && { key: 'meeting', tone: 'text-slate-700', text: `${meetings.length} meeting request${meetings.length === 1 ? '' : 's'} waiting for an answer`, page: 'advisory' as Page },
        renew.length > 0 && { key: 'renew', tone: 'text-amber-700', text: `Membership ${renew[0].planName} ends in ${Math.max(0, renew[0].daysLeft ?? 0)} days`, page: 'membership' as Page },
        refunds.length > 0 && { key: 'refund', tone: 'text-slate-700', text: `${refunds.length} refund${refunds.length === 1 ? '' : 's'} in progress`, page: 'fees' as Page },
    ].filter(Boolean) as Array<{ key: string; tone: string; text: string; page: Page }>;
    return (
        <SectionCard title="Needs your attention" icon={AlertCircle}>
            {rows.length === 0
                ? <p className="py-4 text-center text-slate-500 text-xs flex items-center justify-center gap-1.5"><CheckCircle size={14} className="text-emerald-600" /> Nothing needs your attention.</p>
                : (
                    <ul className="flex flex-col gap-1.5">
                        {rows.map(r => (
                            <li key={r.key}>
                                <button type="button" onClick={() => onOpen(r.page)} className={`w-full flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-left text-xs font-semibold hover:bg-slate-50 cursor-pointer ${r.tone}`}>
                                    <span>{r.text}</span><ChevronRight size={14} className="shrink-0 text-slate-400" />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
        </SectionCard>
    );
}

type PortalNotification = { notificationId: string; title: string; message: string; link: string | null; isRead: boolean; createdAt: string };

/** The parent's latest notifications (their own records only, from GET /notifications) */
/** The parent's notifications, one page at a time (`total` = all of them, for the pager) */
function useParentNotifications(limit: number, page = 1) {
    const [items, setItems] = useState<PortalNotification[] | null>(null);
    const [total, setTotal] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [version, setVersion] = useState(0);
    useEffect(() => {
        let active = true;
        api<{ items: PortalNotification[]; total?: number }>(`/notifications?page=${page}&limit=${limit}`)
            .then(r => { if (active) { setItems(Array.isArray(r?.items) ? r.items : []); setTotal(Number(r?.total ?? 0)); setError(null); } })
            .catch(e => { if (active) setError((e as Error).message); });
        const refresh = () => setVersion(v => v + 1);
        window.addEventListener(NOTIFICATIONS_EVENT, refresh);
        return () => { active = false; window.removeEventListener(NOTIFICATIONS_EVENT, refresh); };
    }, [limit, page, version]);
    return { items, total, error, reload: () => setVersion(v => v + 1) };
}

function NotificationRows({ items }: { items: PortalNotification[] }) {
    return (
        <ul className="flex flex-col divide-y divide-slate-100">
            {items.map(n => {
                const body = (
                    <>
                        <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.isRead ? 'bg-slate-200' : 'bg-[#1e3a8a]'}`} />
                        <span className="min-w-0">
                            <span className={`block text-[13px] ${n.isRead ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>{n.title}</span>
                            <span className="block text-[11.5px] text-slate-500">{n.message}</span>
                            <span className="block text-[10.5px] text-slate-400 mt-0.5">{formatDateTime(n.createdAt)}</span>
                        </span>
                    </>
                );
                return (
                    <li key={n.notificationId}>
                        {n.link
                            ? <Link href={n.link} className="flex gap-2.5 py-2.5 px-1 rounded-lg hover:bg-slate-50">{body}</Link>
                            : <div className="flex gap-2.5 py-2.5 px-1">{body}</div>}
                    </li>
                );
            })}
        </ul>
    );
}

function RecentNotifications({ onOpenAll }: { onOpenAll: () => void }) {
    const { items, error } = useParentNotifications(5);
    return (
        <SectionCard title="Recent notifications" icon={BellRing} action={<button onClick={onOpenAll} className="text-xs font-semibold text-[#1e3a8a] hover:underline cursor-pointer flex items-center gap-0.5">View all <ChevronRight size={13} /></button>}>
            {error ? <p className="py-4 text-center text-red-600 text-xs">{error}</p>
                : !items ? <p className="py-4 text-center text-slate-500 text-xs">Loading…</p>
                    : items.length === 0 ? <p className="py-4 text-center text-slate-500 text-xs">No notifications yet.</p>
                        : <NotificationRows items={items} />}
        </SectionCard>
    );
}

function ParentNotifications() {
    const PAGE_SIZE = 8;
    const [page, setPage] = useState(1);
    const { items, total, error, reload } = useParentNotifications(PAGE_SIZE, page);
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const first = Math.max(1, Math.min(page - 2, pages - 4));
    const numbers = Array.from({ length: Math.min(5, pages) }, (_, i) => first + i);
    const markAll = async () => {
        try {
            await api('/notifications', { method: 'PATCH', body: JSON.stringify({ action: 'mark_all_read' }) });
            reload();
        } catch { /* the list stays as it was */ }
    };
    return (
        <section className={card}>
            <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="text-base font-bold text-slate-900">Notifications</h2>
                {items && items.some(n => !n.isRead) && <button onClick={markAll} className="text-xs font-semibold text-[#1e3a8a] hover:underline cursor-pointer">Mark all as read</button>}
            </div>
            <p className="text-xs text-slate-500 mb-3">Fee reminders and payments, attendance, results, events and answers to your requests. Open one to go to it.</p>
            {error ? <p className="py-6 text-center text-red-600 text-xs">{error}</p>
                : !items ? <p className="py-6 text-center text-slate-500 text-xs">Loading…</p>
                    : items.length === 0 ? (page > 1
                        ? <p className="py-6 text-center text-slate-500 text-xs">No more notifications. <button type="button" onClick={() => setPage(1)} className="font-semibold text-[#1e3a8a] hover:underline cursor-pointer">Back to the first page</button></p>
                        : <p className="py-6 text-center text-slate-500 text-xs">No notifications yet.</p>)
                        : <NotificationRows items={items} />}
            {items && items.length > 0 && total > 0 && (
                <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>Showing <b className="text-slate-800">{(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)}</b> of <b className="text-slate-800">{total}</b> notifications</span>
                    {pages > 1 && (
                        <div className="flex items-center gap-1.5">
                            <button type="button" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"><ChevronLeft size={14} /> Previous</button>
                            {numbers.map(n => (
                                <button key={n} type="button" onClick={() => setPage(n)} aria-current={n === page ? 'page' : undefined}
                                    className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-semibold cursor-pointer border ${n === page ? 'bg-[#1e3a8a] text-white border-[#1e3a8a]' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}>{n}</button>
                            ))}
                            <button type="button" disabled={page >= pages} onClick={() => setPage(p => Math.min(pages, p + 1))}
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed">Next <ChevronRight size={14} /></button>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}

/** My Child: the child's details, enrollments and teachers as the academy keeps them, and a correction request */
function ChildProfile({ ward, household, category, readOnly, onIdCard, action }: {
    ward: Ward; household: Household; category: string; readOnly: boolean; onIdCard: () => void; action: (payload: Record<string, unknown>) => Promise<void>;
}) {
    const p = ward.profile;
    const teacher = TEACHER_WORD[category] ?? 'Instructor';
    const [field, setField] = useState('contact');
    const [details, setDetails] = useState('');
    const [busy, setBusy] = useState(false);
    const enrollments = p?.enrollments ?? [];
    const teachers = [...new Set([...enrollments.filter(e => ACTIVE_ENROLLMENT.includes(e.status)).map(e => e.instructor), ...(ward.activities?.teams ?? []).map(t => t.coach)].filter(Boolean))] as string[];
    const row = (label: string, value: React.ReactNode) => (
        <div className="flex flex-col"><dt className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">{label}</dt><dd className="text-[13px] text-slate-900 font-medium mt-0.5">{value || '—'}</dd></div>
    );
    return (
        <div className="flex flex-col gap-4">
            <section className={`${card} flex flex-wrap items-center gap-5`}>
                {/* Passport-shaped photo filling its frame (anchored at the top, so the head is never cut) */}
                <div className="h-[124px] w-24 shrink-0 overflow-hidden rounded-xl ring-1 ring-slate-200 shadow-sm bg-slate-100">
                    {ward.idCard?.student?.photoUrl
                        // eslint-disable-next-line @next/next/no-img-element -- uploaded photo is a data URL
                        ? <img src={ward.idCard.student.photoUrl} alt={ward.name} className="block h-full w-full object-cover object-top" />
                        : <div className="h-full w-full bg-[#1e3a8a]/10 text-[#1e3a8a] text-3xl font-bold flex items-center justify-center">{ward.preferredName.charAt(0)}</div>}
                </div>
                <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                    <h2 className="text-xl font-bold text-slate-900 leading-tight">{ward.name}</h2>
                    <p className="text-[13px] text-slate-500">{household.organizationName} · {household.academyType} · {ward.branchName ?? 'All branches'}</p>
                    {(ward.enrollmentNumber ?? ward.idCard?.cardNumber) && (
                        <span className="self-start rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-indigo-700">Student ID {ward.enrollmentNumber ?? ward.idCard?.cardNumber}</span>
                    )}
                </div>
                <button type="button" onClick={onIdCard} className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-50 cursor-pointer flex items-center gap-1.5"><CreditCard size={14} /> ID card</button>
            </section>
            <SectionCard title="Details" icon={User}>
                <dl className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {row('Student ID', ward.enrollmentNumber ?? ward.idCard?.cardNumber)}
                    {row('Date of birth', p?.dateOfBirth ? `${formatDate(p.dateOfBirth)}${p.age !== null ? ` (${p.age} yrs)` : ''}` : null)}
                    {row('Joined the academy', p?.admissionDate ? formatDate(p.admissionDate) : null)}
                    {row('Status', titleCase(ward.standing || p?.status || 'active'))}
                    {row('Branch', ward.branchName)}
                    {row('Academy type', household.academyType)}
                    {row(teachers.length > 1 ? `${teacher}s` : teacher, teachers.join(', '))}
                    {row('Parent', household.guardianName)}
                </dl>
            </SectionCard>
            <SectionCard title={category === 'tuition' ? 'Courses & batches' : 'Programs & batches'} icon={GraduationCap}>
                {enrollments.length === 0 ? <p className="py-4 text-center text-slate-500 text-xs">No enrollment recorded.</p> : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-[13px] [&_th]:px-3 [&_th]:py-2 [&_td]:px-3 [&_td]:py-2.5">
                            <thead><tr className={th}><th>{category === 'tuition' ? 'Course' : 'Program'}</th><th>Batch</th><th>{teacher}</th><th>Duration</th><th>Joined</th><th>Status</th></tr></thead>
                            <tbody className="divide-y divide-slate-100">
                                {enrollments.map(e => (
                                    <tr key={e.enrollmentId}>
                                        <td><div className="font-semibold">{e.course}</div><div className="text-[11.5px] text-slate-500">{[e.code, e.category, e.level, e.ageGroup].filter(Boolean).join(' · ')}</div></td>
                                        <td>{e.batch}<div className="text-[11.5px] text-slate-500">{[e.room, e.batchStart ? `from ${formatDate(e.batchStart)}` : null].filter(Boolean).join(' · ')}</div></td>
                                        <td>{e.instructor ?? '—'}</td>
                                        <td>{e.durationMonths ? `${e.durationMonths} months` : '—'}</td>
                                        <td>{formatDate(e.enrolledAt)}</td>
                                        <td><span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${ACTIVE_ENROLLMENT.includes(e.status) ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-100 text-slate-600'}`}>{titleCase(e.status)}</span></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </SectionCard>
            {!readOnly && (
                <SectionCard title="Ask the academy to correct something" icon={Send}>
                    <p className="text-xs text-slate-500 mb-3">Details, fees, attendance and results are kept by the academy. Tell them what is wrong and they will update it.</p>
                    <form className="flex flex-col gap-3" onSubmit={async e => {
                        e.preventDefault();
                        if (details.trim().length < 5) return;
                        setBusy(true);
                        await action({ action: 'request_profile_update', wardId: ward.id, field, details: details.trim() });
                        setBusy(false);
                        setDetails('');
                    }}>
                        <label className="block text-xs font-semibold text-slate-600">What should change
                            <select value={field} onChange={e => setField(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900 bg-white">
                                <option value="contact">Phone or email</option><option value="address">Address</option><option value="name">Name spelling</option>
                                <option value="dateOfBirth">Date of birth</option><option value="medical">Medical or allergy information</option><option value="other">Something else</option>
                            </select>
                        </label>
                        <label className="block text-xs font-semibold text-slate-600">Details
                            <textarea required minLength={5} maxLength={1000} rows={3} value={details} onChange={e => setDetails(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900" placeholder="e.g. New mobile number is 98xxxxxx10" />
                        </label>
                        <div className="flex justify-end"><button type="submit" disabled={busy || details.trim().length < 5} className="rounded-lg bg-[#1e3a8a] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{busy ? 'Sending…' : 'Send request'}</button></div>
                    </form>
                </SectionCard>
            )}
        </div>
    );
}

/** Account: the parent's details, children, password and sign-ins at other academies */
function ParentAccount({ household, readOnly, onOpenChild }: { household: Household; readOnly: boolean; onOpenChild: (id: string) => void }) {
    const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
    const [state, setState] = useState<{ busy: boolean; message: string | null; ok: boolean }>({ busy: false, message: null, ok: false });
    const change = async (e: React.FormEvent) => {
        e.preventDefault();
        setState({ busy: true, message: null, ok: false });
        try {
            const r = await api<{ message: string }>('/auth/change-password', { method: 'POST', body: JSON.stringify(form) });
            setState({ busy: false, message: r.message, ok: true });
            setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
        } catch (err) {
            setState({ busy: false, message: (err as Error).message, ok: false });
        }
    };
    const input = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900';
    return (
        <div className="flex flex-col gap-4">
            <SectionCard title="Your details" icon={User}>
                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
                    <div><dt className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Name</dt><dd className="font-medium mt-0.5">{household.guardianName}</dd></div>
                    <div><dt className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Sign-in email</dt><dd className="font-medium mt-0.5 break-all">{household.guardianEmail || '—'}</dd></div>
                    <div><dt className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">Academy</dt><dd className="font-medium mt-0.5">{household.organizationName} · {household.academyType}</dd></div>
                </dl>
                <p className="text-xs text-slate-500 mt-3">To change your contact details, ask the academy (My Child → Ask the academy to correct something).</p>
            </SectionCard>
            <SectionCard title="Your children" icon={Users}>
                <ul className="flex flex-col gap-2">
                    {household.wards.map(w => (
                        <li key={w.id}>
                            <button type="button" onClick={() => onOpenChild(w.id)} className="w-full flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-left hover:bg-slate-50 cursor-pointer">
                                <span className="min-w-0"><span className="block text-[13px] font-semibold">{w.name}</span><span className="block text-[11.5px] text-slate-500">{[w.enrolledSubjects, w.branchName].filter(Boolean).join(' · ')}</span></span>
                                <ChevronRight size={14} className="text-slate-400 shrink-0" />
                            </button>
                        </li>
                    ))}
                </ul>
            </SectionCard>
            {(household.otherAcademies ?? []).length > 0 && (
                <SectionCard title="Your other academies" icon={Building}>
                    <p className="text-xs text-slate-500 mb-3">You have a separate parent sign-in at these academies, each with its own password.</p>
                    <ul className="flex flex-col gap-2">
                        {household.otherAcademies!.map(a => (
                            <li key={a.slug} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2">
                                <span className="min-w-0"><span className="block text-[13px] font-semibold">{a.name}</span><span className="block text-[11.5px] text-slate-500">{a.academyType}</span></span>
                                <a href={`/login?academy=${encodeURIComponent(a.slug)}&identifier=${encodeURIComponent(household.guardianEmail ?? '')}`} className="shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#1e3a8a] hover:bg-slate-50">Sign in there</a>
                            </li>
                        ))}
                    </ul>
                </SectionCard>
            )}
            {!readOnly && (
                <SectionCard title="Change password" icon={KeyRound}>
                    <form onSubmit={change} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                        <label className="block text-xs font-semibold text-slate-600">Current password<input type="password" autoComplete="current-password" required value={form.currentPassword} onChange={e => setForm(f => ({ ...f, currentPassword: e.target.value }))} className={input} /></label>
                        <label className="block text-xs font-semibold text-slate-600">New password<input type="password" autoComplete="new-password" required minLength={8} value={form.newPassword} onChange={e => setForm(f => ({ ...f, newPassword: e.target.value }))} className={input} /></label>
                        <label className="block text-xs font-semibold text-slate-600">Confirm new password<input type="password" autoComplete="new-password" required value={form.confirmPassword} onChange={e => setForm(f => ({ ...f, confirmPassword: e.target.value }))} className={input} /></label>
                        <p className="sm:col-span-2 text-[11.5px] text-slate-500">8+ characters with upper and lower case letters, a number and a symbol. Only this academy&apos;s sign-in changes.</p>
                        <button type="submit" disabled={state.busy} className="rounded-lg bg-[#1e3a8a] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{state.busy ? 'Saving…' : 'Change password'}</button>
                    </form>
                    {state.message && <div role={state.ok ? 'status' : 'alert'} className={`mt-3 text-xs font-medium ${state.ok ? 'text-emerald-700' : 'text-red-600'}`}>{state.message}</div>}
                </SectionCard>
            )}
        </div>
    );
}

/** Timetable: the coming weeks' classes, date by date, with sessions the academy cancelled */
/** 12-hour time ("16:00" → "4:00 PM") */
const time12 = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return Number.isFinite(h) ? `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` : t;
};
const plusDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00`); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Timetable: the next class, then the class schedule as a week grid (this week / next week) or one day in detail */
function UpcomingSessions({ ward, today }: { ward: Ward; today: string }) {
    const [view, setView] = useState<'week' | 'day' | 'month'>('week');
    const [weekOffset, setWeekOffset] = useState(0);
    const [monthOffset, setMonthOffset] = useState(0);
    const [monthPick, setMonthPick] = useState<string | null>(null);
    // Month view: every class of the month (the API sends this month and next month), past days included
    const allSessions = ward.sessions ?? [];
    const [ty, tm] = today.split('-').map(Number);
    const monthFirst = new Date(ty, tm - 1 + monthOffset, 1);
    const monthKey = `${monthFirst.getFullYear()}-${String(monthFirst.getMonth() + 1).padStart(2, '0')}`;
    const gridStart = plusDays(`${monthKey}-01`, -((monthFirst.getDay() + 6) % 7));
    const monthCells = Array.from({ length: 42 }, (_, i) => plusDays(gridStart, i));
    const monthWeeks = Array.from({ length: 6 }, (_, w) => monthCells.slice(w * 7, w * 7 + 7)).filter(w => w.some(d => d.startsWith(monthKey)));
    const monthOf = (d: string) => allSessions.filter(s => s.date === d);
    const monthCount = allSessions.filter(s => !s.cancelled && s.date.startsWith(monthKey)).length;
    const monthSelected = monthPick && monthPick.startsWith(monthKey) ? monthPick : (monthKey === today.slice(0, 7) ? today : `${monthKey}-01`);
    const sessions = (ward.sessions ?? []).filter(s => s.date >= today);
    const firstWithClass = sessions.find(s => !s.cancelled)?.date ?? today;
    const [picked, setPicked] = useState<string | null>(null);
    const tomorrow = plusDays(today, 1);
    const week = Array.from({ length: 7 }, (_, i) => plusDays(today, weekOffset * 7 + i));
    const selected = picked && week.includes(picked) ? picked : (week.includes(firstWithClass) ? firstWithClass : week[0]);
    const next = sessions.find(s => !s.cancelled);
    const weekCount = sessions.filter(s => !s.cancelled && s.date >= week[0] && s.date <= week[6]).length;
    const label = (d: string) => d === today ? 'Today' : d === tomorrow ? 'Tomorrow' : new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long' });
    const part = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, o);
    const ofDay = (d: string) => sessions.filter(s => s.date === d);
    const openDay = (d: string) => { setPicked(d); setView('day'); };
    const slots = [...new Set(sessions.filter(s => s.date >= week[0] && s.date <= week[6]).map(s => `${s.start}|${s.end}`))].sort();
    const range = `${part(week[0], { day: 'numeric', month: 'short' })} – ${part(week[6], { day: 'numeric', month: 'short' })}`;
    return (
        <div className="flex flex-col gap-4">
            {next && (
                <div className="rounded-2xl px-5 py-4 text-white bg-gradient-to-r from-[#1e3a8a] to-[#2d4f9e] flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex items-center gap-3">
                        <span className="grid place-items-center w-10 h-10 rounded-xl bg-white/15 shrink-0"><Clock size={18} /></span>
                        <div className="min-w-0">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-white/80">Next class · {label(next.date)}</div>
                            <div className="text-base sm:text-lg font-bold truncate">{time12(next.start)} – {time12(next.end)} · {next.course}</div>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                        {next.instructor && <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1"><User size={13} /> {next.instructor}</span>}
                        {next.room && <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1"><MapPin size={13} /> {next.room}</span>}
                    </div>
                </div>
            )}

            <section className="bg-white rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2">
                        <span className="grid place-items-center w-8 h-8 rounded-lg bg-blue-50 text-[#1e3a8a]"><CalendarDays size={16} /></span>
                        <div>
                            <div className="text-sm font-bold text-slate-900">Class schedule</div>
                            <div className="text-[11.5px] text-slate-500">{view === 'month'
                                ? `${monthFirst.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })} · ${monthCount} class${monthCount === 1 ? '' : 'es'}`
                                : `${range} · ${weekCount} class${weekCount === 1 ? '' : 'es'}`}</div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="group" aria-label="View">
                            {(['week', 'day', 'month'] as const).map(v => (
                                <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                                    className={`rounded-md px-3 py-1.5 text-xs font-semibold ${view === v ? 'bg-white text-[#1e3a8a] shadow-sm' : 'text-slate-500'}`}>{v === 'week' ? 'Week' : v === 'day' ? 'Day' : 'Month'}</button>
                            ))}
                        </div>
                        {view === 'month' ? (
                            <div className="inline-flex items-center gap-1">
                                <button type="button" aria-label="This month" disabled={monthOffset === 0} onClick={() => setMonthOffset(0)} className="grid place-items-center w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40"><ChevronLeft size={15} /></button>
                                <span className="px-1 text-xs font-semibold text-slate-600 whitespace-nowrap">{monthOffset === 0 ? 'This month' : 'Next month'}</span>
                                <button type="button" aria-label="Next month" disabled={monthOffset === 1} onClick={() => setMonthOffset(1)} className="grid place-items-center w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40"><ChevronRight size={15} /></button>
                            </div>
                        ) : (
                            <div className="inline-flex items-center gap-1">
                                <button type="button" aria-label="This week" disabled={weekOffset === 0} onClick={() => setWeekOffset(0)} className="grid place-items-center w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40"><ChevronLeft size={15} /></button>
                                <span className="px-1 text-xs font-semibold text-slate-600 whitespace-nowrap">{weekOffset === 0 ? 'This week' : 'Next week'}</span>
                                <button type="button" aria-label="Next week" disabled={weekOffset === 1} onClick={() => setWeekOffset(1)} className="grid place-items-center w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40"><ChevronRight size={15} /></button>
                            </div>
                        )}
                    </div>
                </div>

                {view === 'month' ? (
                    <>
                        {/* Month calendar (compact) with the chosen day's classes beside it on wide screens, below it on narrow ones */}
                        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] gap-4 items-start">
                        <div className="grid grid-cols-7 gap-px rounded-xl border border-slate-200 bg-slate-200 overflow-hidden">
                            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(w => (
                                <div key={w} className="bg-slate-50 py-1.5 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500">{w}</div>
                            ))}
                            {monthWeeks.flat().map(d => {
                                const inMonth = d.startsWith(monthKey);
                                const list = inMonth ? monthOf(d) : [];
                                const past = d < today;
                                return (
                                    <button key={d} type="button" onClick={() => inMonth && setMonthPick(d)} disabled={!inMonth} aria-label={`${part(d, { weekday: 'long', day: 'numeric', month: 'long' })}: ${list.length} class${list.length === 1 ? '' : 'es'}`}
                                        className={`min-h-[48px] sm:min-h-[58px] p-1 text-left align-top flex flex-col gap-0.5 ${!inMonth ? 'bg-slate-50/70' : d === monthSelected ? 'bg-blue-50 ring-2 ring-inset ring-[#1e3a8a]' : 'bg-white hover:bg-slate-50'}`}>
                                        <span className={`self-start grid place-items-center w-5 h-5 rounded-full text-[11px] font-semibold ${d === today ? 'bg-[#1e3a8a] text-white' : !inMonth ? 'text-slate-300' : past ? 'text-slate-400' : 'text-slate-700'}`}>{part(d, { day: 'numeric' })}</span>
                                        {/* Phones: a dot per day with classes; larger screens: the classes */}
                                        {list.length > 0 && <span className="sm:hidden flex gap-0.5 px-1">{list.slice(0, 3).map((s, i) => <span key={i} className={`w-1.5 h-1.5 rounded-full ${s.cancelled ? 'bg-red-400' : 'bg-blue-500'}`} />)}</span>}
                                        <span className="hidden sm:flex flex-col gap-1 w-full min-w-0">
                                            {list.slice(0, 1).map(s => (
                                                <span key={`${s.start}-${s.batch}`} title={`${time12(s.start)} · ${s.course}`} className={`block w-full truncate rounded px-1 py-px text-[10px] font-semibold ${s.cancelled ? 'bg-red-50 text-red-700 line-through' : past ? 'bg-slate-100 text-slate-500' : 'bg-blue-50 text-[#1e3a8a]'}`}>
                                                    {time12(s.start)}
                                                </span>
                                            ))}
                                            {list.length > 1 && <span className="px-1 text-[10px] font-semibold text-slate-500">+{list.length - 1} more</span>}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                        <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-500">{label(monthSelected)}, {part(monthSelected, { day: 'numeric', month: 'long' })}{monthSelected < today ? ' (past)' : ''}</div>
                        {monthOf(monthSelected).length === 0 ? <p className="mt-2 rounded-xl border border-dashed border-slate-200 py-6 text-center text-slate-500 text-sm">No class on this day.</p> : (
                            <div className="mt-2 flex flex-col gap-2">
                                {monthOf(monthSelected).map(s => (
                                    <div key={`${s.date}-${s.start}-${s.batch}`} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${s.cancelled ? 'border-red-200 bg-red-50/50' : 'border-slate-200 bg-white'}`}>
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className={`shrink-0 rounded-lg px-2.5 py-1.5 text-center ${s.cancelled ? 'bg-red-100 text-red-700' : 'bg-blue-50 text-[#1e3a8a]'}`}>
                                                <div className="text-sm font-bold leading-tight">{time12(s.start)}</div>
                                                <div className="text-[10.5px]">to {time12(s.end)}</div>
                                            </div>
                                            <div className="min-w-0">
                                                <div className={`font-semibold ${s.cancelled ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{s.course}</div>
                                                <div className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                                                    {s.batch && <span className="inline-flex items-center gap-1"><Users size={12} /> {s.batch}</span>}
                                                    {s.instructor && <span className="inline-flex items-center gap-1"><User size={12} /> {s.instructor}</span>}
                                                    {s.room && <span className="inline-flex items-center gap-1"><MapPin size={12} /> {s.room}</span>}
                                                </div>
                                            </div>
                                        </div>
                                        {s.cancelled && <span className="rounded-full border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700">Cancelled{s.reason ? `: ${s.reason}` : ''}</span>}
                                    </div>
                                ))}
                            </div>
                        )}
                        </div>
                        </div>
                    </>
                ) : view === 'week' ? (
                    <>
                    {/* Timetable: time slots down the side, the days across; each class in its cell (phones: the days stacked below) */}
                    <div className="hidden sm:block overflow-hidden rounded-xl border border-slate-200">
                        <table className="w-full table-fixed border-collapse text-left">
                            <thead>
                                <tr className="bg-slate-50">
                                    <th className="w-[112px] px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200">Time</th>
                                    {week.map(d => (
                                        <th key={d} className={`px-2 py-2 text-center border-b border-l border-slate-200 ${d === today ? 'bg-blue-50' : ''}`}>
                                            <button type="button" onClick={() => openDay(d)} title="Open this day" className="w-full">
                                                <div className="text-[10.5px] font-semibold uppercase text-slate-500">{part(d, { weekday: 'short' })}</div>
                                                <div className={`text-base font-bold leading-tight ${d === today ? 'text-[#1e3a8a]' : 'text-slate-800'}`}>{part(d, { day: 'numeric', month: 'short' })}</div>
                                                {d === today && <div className="text-[10px] font-semibold text-[#1e3a8a]">Today</div>}
                                            </button>
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {slots.length === 0 && (
                                    <tr><td colSpan={8} className="py-8 text-center text-sm text-slate-500">No classes this week.</td></tr>
                                )}
                                {slots.map(slot => (
                                    <tr key={slot} className="align-top">
                                        <td className="px-3 py-3 border-t border-slate-200 bg-slate-50/60">
                                            <div className="text-[13px] font-bold text-slate-800">{time12(slot.split('|')[0])}</div>
                                            <div className="text-[11px] text-slate-500">to {time12(slot.split('|')[1])}</div>
                                        </td>
                                        {week.map(d => {
                                            const cell = ofDay(d).filter(s => `${s.start}|${s.end}` === slot);
                                            return (
                                                <td key={d} className={`p-1.5 border-t border-l border-slate-200 ${d === today ? 'bg-blue-50/50' : ''}`}>
                                                    {cell.length === 0 ? <div className="h-full min-h-[56px] grid place-items-center text-slate-300 text-sm">—</div> : cell.map(s => (
                                                        <button type="button" key={`${s.date}-${s.start}-${s.batch}`} onClick={() => openDay(d)} title={[s.course, s.batch, s.instructor, s.room].filter(Boolean).join(' · ')}
                                                            className={`mb-1 last:mb-0 w-full text-left rounded-lg px-2 py-1.5 ${s.cancelled ? 'bg-red-50 ring-1 ring-red-200' : 'bg-blue-50 text-[#1e3a8a] border-l-[3px] border-[#1e3a8a] hover:bg-blue-100'}`}>
                                                            <div className={`text-[12px] font-semibold leading-snug break-words ${s.cancelled ? 'text-red-700 line-through' : ''}`}>{s.course}</div>
                                                            <div className={`text-[10.5px] leading-snug break-words ${s.cancelled ? 'text-red-600' : 'text-slate-600'}`}>{s.cancelled ? 'Cancelled' : [s.room, s.instructor].filter(Boolean).join(' · ')}</div>
                                                        </button>
                                                    ))}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:hidden">
                        {week.map(d => {
                            const list = ofDay(d);
                            return (
                                <div key={d} className={`rounded-xl border min-w-0 ${d === today ? 'border-[#1e3a8a] bg-blue-50/50' : 'border-slate-200 bg-slate-50/40'}`}>
                                    <button type="button" onClick={() => openDay(d)} title="Open this day"
                                        className={`w-full flex sm:flex-col items-center sm:items-stretch justify-between sm:justify-start gap-1 px-3 py-2 border-b text-left sm:text-center ${d === today ? 'border-blue-200' : 'border-slate-200'}`}>
                                        <span className="text-[10.5px] font-semibold uppercase text-slate-500">{part(d, { weekday: 'short' })}</span>
                                        <span className={`text-lg font-bold leading-none ${d === today ? 'text-[#1e3a8a]' : 'text-slate-800'}`}>{part(d, { day: 'numeric' })} <span className="sm:hidden text-xs font-medium text-slate-500">{part(d, { month: 'short' })}</span></span>
                                    </button>
                                    <div className="flex flex-col gap-1.5 p-2 min-h-[64px]">
                                        {list.length === 0 && <span className="text-[11px] text-slate-400 text-center py-2">No class</span>}
                                        {list.map(s => (
                                            <button type="button" key={`${s.date}-${s.start}-${s.batch}`} onClick={() => openDay(d)} title={[s.course, s.batch, s.instructor, s.room].filter(Boolean).join(' · ')}
                                                className={`w-full text-left rounded-lg border-l-[3px] px-2 py-1.5 ${s.cancelled ? 'border-red-400 bg-red-50' : 'border-[#1e3a8a] bg-white shadow-[0_1px_2px_rgba(15,23,42,.06)]'}`}>
                                                <div className={`text-[11px] font-semibold ${s.cancelled ? 'text-red-700 line-through' : 'text-[#1e3a8a]'}`}>{time12(s.start)}</div>
                                                <div className={`text-[12px] font-semibold truncate ${s.cancelled ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{s.course}</div>
                                                {s.room && <div className="text-[10.5px] text-slate-500 truncate">{s.room}</div>}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    </>
                ) : (
                    <>
                        <div className="grid grid-cols-7 gap-1.5 mb-3" role="tablist" aria-label="Day">
                            {week.map(d => {
                                const has = ofDay(d).some(s => !s.cancelled);
                                return (
                                    <button key={d} type="button" role="tab" aria-selected={d === selected} onClick={() => setPicked(d)}
                                        className={`rounded-xl border px-1 py-2 text-center ${d === selected ? 'border-[#1e3a8a] bg-[#1e3a8a] text-white' : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'}`}>
                                        <div className={`text-[10.5px] font-semibold uppercase ${d === selected ? 'text-white/80' : 'text-slate-500'}`}>{part(d, { weekday: 'short' })}</div>
                                        <div className="text-base font-bold">{part(d, { day: 'numeric' })}</div>
                                        <div className="h-1.5 flex justify-center">{has && <span className={`w-1.5 h-1.5 rounded-full ${d === selected ? 'bg-white' : 'bg-blue-500'}`} />}</div>
                                    </button>
                                );
                            })}
                        </div>
                        <div className="text-xs font-semibold text-slate-500 mb-2">{label(selected)}, {part(selected, { day: 'numeric', month: 'long' })}</div>
                        {ofDay(selected).length === 0 ? <p className="py-6 text-center text-slate-500 text-sm">No class on this day.</p> : (
                            <div className="flex flex-col gap-2">
                                {ofDay(selected).map(s => (
                                    <div key={`${s.date}-${s.start}-${s.batch}`} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${s.cancelled ? 'border-red-200 bg-red-50/50' : 'border-slate-200 bg-white'}`}>
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className={`shrink-0 rounded-lg px-2.5 py-1.5 text-center ${s.cancelled ? 'bg-red-100 text-red-700' : 'bg-blue-50 text-[#1e3a8a]'}`}>
                                                <div className="text-sm font-bold leading-tight">{time12(s.start)}</div>
                                                <div className="text-[10.5px]">to {time12(s.end)}</div>
                                            </div>
                                            <div className="min-w-0">
                                                <div className={`font-semibold ${s.cancelled ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{s.course}{s.type && s.type !== 'Class' && <span className="ml-2 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-800 align-middle">{s.type}</span>}</div>
                                                <div className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                                                    {s.batch && <span className="inline-flex items-center gap-1"><Users size={12} /> {s.batch}</span>}
                                                    {s.instructor && <span className="inline-flex items-center gap-1"><User size={12} /> {s.instructor}</span>}
                                                    {s.room && <span className="inline-flex items-center gap-1"><MapPin size={12} /> {s.room}</span>}
                                                </div>
                                            </div>
                                        </div>
                                        {s.cancelled && <span className="rounded-full border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700">Cancelled{s.reason ? `: ${s.reason}` : ''}</span>}
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </section>
        </div>
    );
}

const REFUND_LABEL: Record<string, string> = { requested: 'Requested', approved: 'Approved, to be paid back', rejected: 'Not approved', processed: 'Paid back' };

/** Fees: refunds of this child's payments, and a question about fees to the academy's accounts team */
function FeesExtras({ ward, money, readOnly, action }: { ward: Ward; money: (v: number) => string; readOnly: boolean; action: (payload: Record<string, unknown>) => Promise<void> }) {
    const [message, setMessage] = useState('');
    const [invoiceId, setInvoiceId] = useState('');
    const [busy, setBusy] = useState(false);
    const invoices = (ward.courses ?? []).flatMap(c => c.installments).filter(i => i.invoiceId);
    const refunds = ward.refunds ?? [];
    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="Refunds" icon={RefreshCw}>
                {refunds.length === 0 ? <p className="py-4 text-center text-slate-500 text-xs">No refunds.</p> : (
                    <ul className="flex flex-col gap-2">
                        {refunds.map(r => (
                            <li key={r.refundNumber} className="rounded-lg border border-slate-200 px-3 py-2 text-[13px]">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-semibold">{money(r.amount)} · {r.refundNumber}</span>
                                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${r.status === 'processed' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : r.status === 'rejected' ? 'border-slate-200 bg-slate-100 text-slate-600' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>{REFUND_LABEL[r.status] ?? r.status}</span>
                                </div>
                                <div className="text-[11.5px] text-slate-500 mt-0.5">{r.reason} · invoice {r.invoiceNumber} · receipt {r.receipt}</div>
                                <div className="text-[11.5px] text-slate-500">{r.processedOn ? `Paid back on ${formatDate(r.processedOn)}${r.method ? ` by ${r.method}` : ''}` : `Requested on ${formatDate(r.requestedAt)}`}</div>
                            </li>
                        ))}
                    </ul>
                )}
            </SectionCard>
            {!readOnly && (
                <SectionCard title="A question about fees?" icon={MessageSquare}>
                    <form className="flex flex-col gap-3" onSubmit={async e => {
                        e.preventDefault();
                        if (message.trim().length < 5) return;
                        setBusy(true);
                        await action({ action: 'payment_query', wardId: ward.id, message: message.trim(), ...(invoiceId ? { invoiceId } : {}) });
                        setBusy(false);
                        setMessage(''); setInvoiceId('');
                    }}>
                        <label className="block text-xs font-semibold text-slate-600">About (optional)
                            <select value={invoiceId} onChange={e => setInvoiceId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900 bg-white">
                                <option value="">Fees in general</option>
                                {invoices.map(i => <option key={i.invoiceId} value={i.invoiceId!}>{i.invoiceNumber} · {i.designation}</option>)}
                            </select>
                        </label>
                        <label className="block text-xs font-semibold text-slate-600">Your question
                            <textarea required minLength={5} maxLength={1000} rows={3} value={message} onChange={e => setMessage(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900" placeholder="e.g. I paid by UPI yesterday but it still shows pending" />
                        </label>
                        <div className="flex justify-end"><button type="submit" disabled={busy || message.trim().length < 5} className="rounded-lg bg-[#1e3a8a] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{busy ? 'Sending…' : 'Send to accounts'}</button></div>
                    </form>
                </SectionCard>
            )}
        </div>
    );
}
