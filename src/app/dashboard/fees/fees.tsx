'use client';
import { useState, useRef, useEffect, useCallback, useSyncExternalStore } from 'react';
import Topbar from '@/components/Topbar';
import PageState from '@/components/PageState';
import Modal from '@/components/Modal';
import Pagination from '@/components/Pagination';
import {
    Percent, Tag, Pencil, Users, Check, ChevronLeft, ChevronRight, Plus, Layers,
    Calendar, DollarSign, AlertCircle, Search, RefreshCw, Shield, Download, Printer,
    CreditCard, CheckCircle, User, ArrowRight, Loader2, FileText, Trash2, Power, HelpCircle
} from 'lucide-react';
import { api, useApi, formatMoney, formatDate, initials } from '@/lib/api';
import { useWorkspace } from '@/lib/workspace';
import { can, useSession } from '@/lib/session';
import { confirmDialog, errorDialog, promptDialog } from '@/lib/dialogs';
import { dateInDays, localToday } from '@/lib/installments';
import { useLabels, formatFeeDesignation } from '@/academy-categories/labels';
import { useAcademyCategory } from '@/academy-categories/CategoryContext';
import { courseInvoiceHtml, docDesignation, installmentInvoiceHtml, printDocument, receiptHtml, type DocContext } from '@/lib/fee-documents';
import { CourseInvoicePreview, InstallmentInvoicePreview } from '@/components/InvoicePreview';
import FieldError from '@/components/FieldError';
import ScheduleDialog, { CreatePlanDialog } from './schedule-dialog';
import TransfersTab, { StudentCreditPanel } from './transfers-tab';
import RazorpayTestCheckout, { RAZORPAY_TEST_ENABLED, type TestGatewayResult } from './razorpay-test-checkout';

/** Methods paid through the Razorpay checkout (test mode outside production). */
const ONLINE_METHODS = ['Razorpay', 'Razorpay AutoPay'];

interface FeeHead {
    feeHeadId: string;
    code: string;
    name: string;
    description?: string | null;
    feeType?: string;
    frequency: string;
    isActive: boolean;
    branchIds?: string[] | null;
    inUse?: boolean;
}

interface FeePlan {
    planId: string;
    name: string;
    courseId?: string | null;
    courseName?: string | null;
    branchId?: string | null;
    branchName?: string | null;
    batchId?: string | null;
    batchName?: string | null;
    subjectApplicability?: string;
    paymentMode?: string;
    installmentFrequency?: string | null;
    installmentCount?: number;
    dueDayOfMonth?: number;
    effectiveStartDate?: string | null;
    effectiveEndDate?: string | null;
    appliedTo: string;
    discountType?: 'percent' | 'flat';
    discountAmount?: number;
    discountPercent: number;
    taxPercent?: number;
    isActive: boolean;
    items: Array<{ feeHeadId: string; code?: string; name: string; feeType?: string; frequency?: string; amount: number }>;
}

interface FeeStructure {
    feeHeads: FeeHead[];
    feePlans: FeePlan[];
}

interface OverdueItem {
    invoice_id: string;
    invoice_number: string;
    student_id: string;
    student_name: string;
    student_email?: string;
    student_phone?: string;
    branch_id?: string;
    branch_name?: string;
    course_id?: string;
    course_name?: string;
    batch_id?: string;
    batch_name?: string;
    billing_period: string;
    designation: string;
    original_amount: number;
    late_fee_amount: number;
    paid_amount: number;
    balance_amount: number;
    due_date: string;
    days_overdue: number;
    overdue_status: 'upcoming' | 'due' | 'in_grace' | 'overdue' | 'paid' | 'waived' | 'cancelled';
    status: string;
    waived_reason?: string | null;
    waived_at?: string | null;
}

interface OverdueData {
    items: OverdueItem[];
    summary: {
        total_overdue_count: number;
        total_overdue_amount: number;
        total_late_fees: number;
        total_waived_count?: number;
        total_in_grace_count?: number;
    };
}

/** "How this page works" can be hidden; the choice is kept in this browser. */
const GUIDE_KEY = 'cs.duesGuideHidden';
const GUIDE_EVENT = 'cs:dues-guide';
const subscribeGuide = (cb: () => void) => { window.addEventListener(GUIDE_EVENT, cb); return () => window.removeEventListener(GUIDE_EVENT, cb); };
const readGuideHidden = () => localStorage.getItem(GUIDE_KEY) === '1';

/** Whole days from a YYYY-MM-DD due date to today (0 when not past due). */
function daysSince(due: string): number {
    if (!/^\d{4}-\d{2}-\d{2}/.test(due)) return 0;
    const diff = (Date.parse(`${localToday()}T00:00:00Z`) - Date.parse(`${due.slice(0, 10)}T00:00:00Z`)) / 86_400_000;
    return Number.isFinite(diff) ? Math.max(0, Math.round(diff)) : 0;
}

// Form rules mirrored from the API (fees and payments routes); the server checks them again.
const FEE_HEAD_CODE = /^[A-Z0-9-]{2,20}$/;
const MAX_MONEY = 99_999_999.99;
/** Whole number of paise: rejects 10.005 and the like, which the NUMERIC(…,2) columns would round silently. */
const hasTwoDecimals = (n: number) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
const blank = (s: string) => s.trim() === '';

type HeadForm = { name: string; code: string; description: string };
function headFormErrors(f: HeadForm, originalCode?: string) {
    const e: Partial<Record<keyof HeadForm, string>> = {};
    const name = f.name.trim();
    if (!name) e.name = 'Fee head name is required.';
    else if (name.length < 2 || name.length > 150) e.name = 'Fee head name must be 2 to 150 characters.';
    const code = f.code.trim().toUpperCase();
    // A code saved before the format rule may be kept as it is
    if (!code) e.code = 'Code is required.';
    else if (code !== originalCode && !FEE_HEAD_CODE.test(code)) e.code = '2–20 letters, numbers or hyphens.';
    if (f.description.trim().length > 500) e.description = 'Description must be 500 characters or fewer.';
    return e;
}

type PlanFormFields = {
    name: string; discountType: 'percent' | 'flat'; discountPercent: string; discountAmount: string; items: Record<string, string>;
    paymentMode?: 'one_time' | 'installment'; installmentCount?: string; effectiveStartDate?: string; effectiveEndDate?: string;
};
/** Errors by field; fee head amount errors are keyed `item:<feeHeadId>`. */
function planFormErrors(f: PlanFormFields) {
    const e: Record<string, string> = {};
    const name = f.name.trim();
    if (!name) e.name = 'Plan name is required.';
    else if (name.length < 2 || name.length > 150) e.name = 'Plan name must be 2 to 150 characters.';
    let subtotal = 0;
    const entries = Object.entries(f.items);
    if (entries.length === 0) e.items = 'Add at least one fee head with an amount greater than zero.';
    for (const [id, raw] of entries) {
        const n = Number(raw);
        if (blank(raw) || !Number.isFinite(n) || n < 0.01) e[`item:${id}`] = 'Enter an amount above 0.';
        else if (n > MAX_MONEY) e[`item:${id}`] = 'Amount is too large.';
        else if (!hasTwoDecimals(n)) e[`item:${id}`] = 'Up to 2 decimals.';
        else subtotal += Math.round(n * 100);
    }
    if (f.discountType === 'percent' && !blank(f.discountPercent)) {
        const p = Number(f.discountPercent);
        if (!Number.isFinite(p) || p < 0 || p > 100) e.discount = 'Discount must be between 0 and 100%.';
        else if (!hasTwoDecimals(p)) e.discount = 'Discount can have at most 2 decimals.';
    }
    if (f.discountType === 'flat' && !blank(f.discountAmount)) {
        const a = Number(f.discountAmount);
        if (!Number.isFinite(a) || a < 0) e.discount = 'Discount cannot be negative.';
        else if (!hasTwoDecimals(a)) e.discount = 'Discount can have at most 2 decimals.';
        else if (Math.round(a * 100) > subtotal) e.discount = 'Discount cannot be more than the plan total.';
    }
    if (f.paymentMode === 'installment') {
        const c = Number(f.installmentCount);
        if (blank(f.installmentCount ?? '') || !Number.isInteger(c) || c < 2 || c > 36) e.installmentCount = 'Enter a whole number from 2 to 36.';
    }
    if (f.effectiveStartDate && f.effectiveEndDate && f.effectiveEndDate < f.effectiveStartDate) e.effectiveEndDate = 'End date must be on or after the start date.';
    return e;
}

export default function FeesPage() {
    const L = useLabels();
    const { category } = useAcademyCategory();
    const session = useSession();
    const canEdit = can(session, 'billing.write');
    const { currency } = useWorkspace();
    const { data, error, reload } = useApi<FeeStructure>('/fees');
    const { data: courses } = useApi<Array<{ courseId: string; title: string; code: string }>>('/courses');

    const [activeTab, setActiveTab] = useState<'overdue' | 'collection' | 'transfers' | 'plans'>('overdue');
    const guideHidden = useSyncExternalStore(subscribeGuide, readGuideHidden, () => false);
    const setGuideHidden = (hidden: boolean) => { localStorage.setItem(GUIDE_KEY, hidden ? '1' : '0'); window.dispatchEvent(new Event(GUIDE_EVENT)); };
    const [creditVersion, setCreditVersion] = useState(0);
    const [scheduleFor, setScheduleFor] = useState<string | null>(null);
    const [planFor, setPlanFor] = useState<string | null>(null);

    // Fee Collection & Offline Recording state
    const [studentSearch, setStudentSearch] = useState('');
    const [searchingStudents, setSearchingStudents] = useState(false);
    const [studentSearchResults, setStudentSearchResults] = useState<Array<{
        studentId: string;
        fullName: string;
        enrollmentNumber: string;
        phone: string | null;
        email: string | null;
        branchName: string | null;
    }>>([]);
    const [selectedStudent, setSelectedStudent] = useState<any | null>(null);
    const [studentBreakdown, setStudentBreakdown] = useState<any | null>(null);
    const [loadingBreakdown, setLoadingBreakdown] = useState(false);
    const [collectionNotice, setCollectionNotice] = useState<string | null>(null);

    // Record Offline Payment modal state
    const [recordingModal, setRecordingModal] = useState<{
        type: 'installment' | 'course';
        idempotencyKey: string;
        enrollmentId: string | null;
        courseTitle: string;
        invoiceId?: string;
        installmentDesignation?: string;
        balanceAmount: number;
        hasLaterInstallments?: boolean;
    } | null>(null);
    const [offlineAmount, setOfflineAmount] = useState('');
    const [offlineMethod, setOfflineMethod] = useState('Cash');
    const [checkoutOpen, setCheckoutOpen] = useState(false);
    const [offlineReference, setOfflineReference] = useState('');
    const [offlineDate, setOfflineDate] = useState(() => dateInDays());
    const [recordingBusy, setRecordingBusy] = useState(false);
    const [recordError, setRecordError] = useState<string | null>(null);
    // Inline field errors show once Record is pressed
    const [payTried, setPayTried] = useState(false);
    /** Same rules as POST /payments: 2 decimals, a date from a year ago up to today, a reference of up to 100 characters. */
    const offlineErrors = (() => {
        const e: { amount?: string; date?: string; reference?: string } = {};
        const n = Number(offlineAmount);
        if (blank(offlineAmount) || !Number.isFinite(n) || n <= 0) e.amount = 'Enter an amount greater than zero.';
        else if (!hasTwoDecimals(n)) e.amount = 'The amount can have at most 2 decimal places.';
        else if (n > MAX_MONEY) e.amount = 'Payment amount is too large.';
        if (!ONLINE_METHODS.includes(offlineMethod)) {
            if (!offlineDate) e.date = 'Payment date is required.';
            else if (offlineDate > localToday()) e.date = 'Payment date cannot be in the future.';
            else if (offlineDate < dateInDays(-365)) e.date = 'Payment date cannot be more than a year ago.';
            if (offlineReference.trim().length > 100) e.reference = 'Reference must be 100 characters or fewer.';
        }
        return e;
    })();
    const shownPayErrors = payTried ? offlineErrors : {};

    // View Receipt Modal state
    const [viewReceipt, setViewReceipt] = useState<any | null>(null);

    // Invoice Viewing State
    const [viewingFinalCourseInvoice, setViewingFinalCourseInvoice] = useState<{ course: any; student: any } | null>(null);
    const [viewingInstallmentInvoice, setViewingInstallmentInvoice] = useState<{ inst: any; course: any; student: any } | null>(null);

    // Student Search Effect
    useEffect(() => {
        if (!studentSearch.trim() || studentSearch.trim().length < 2) {
            setStudentSearchResults([]);
            return;
        }
        const timer = setTimeout(async () => {
            setSearchingStudents(true);
            try {
                const res = await api<{ students: Array<any> }>(`/students?q=${encodeURIComponent(studentSearch.trim())}&limit=8`);
                const list = (res.students || []).map((s: any) => ({
                    studentId: s.studentId || s.id,
                    fullName: `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.name,
                    enrollmentNumber: s.enrollmentNumber || s.code || '—',
                    phone: s.phone,
                    email: s.email,
                    branchName: s.branchName
                }));
                setStudentSearchResults(list);
            } catch (err) {
                console.error('[Student search failed]', err);
            } finally {
                setSearchingStudents(false);
            }
        }, 250);
        return () => clearTimeout(timer);
    }, [studentSearch]);

    // Load breakdown for selected student
    const loadBreakdownForStudent = useCallback(async (studId: string) => {
        setLoadingBreakdown(true);
        setCollectionNotice(null);
        try {
            const res = await api<any>(`/payments?studentId=${encodeURIComponent(studId)}`);
            setStudentBreakdown(res);
            setSelectedStudent(res.student);
            // Bring the chosen student's fees into view (e.g. after Collect on the Overdue list)
            setTimeout(() => document.getElementById('fee-student-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
            setCreditVersion(v => v + 1);
        } catch (err) {
            setCollectionNotice((err as Error).message);
        } finally {
            setLoadingBreakdown(false);
        }
    }, []);

    const handleSelectStudent = (stud: any) => {
        setStudentSearch('');
        setStudentSearchResults([]);
        loadBreakdownForStudent(stud.studentId);
    };

    const handleRecordPaymentSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!recordingModal || !selectedStudent) return;
        setPayTried(true);
        if (Object.keys(offlineErrors).length > 0) return;
        const numAmt = Number(offlineAmount);
        if (isNaN(numAmt) || numAmt <= 0) {
            setRecordError('Please enter a positive payment amount.');
            return;
        }
        // Paying more than is due is allowed (the excess becomes advance credit), but a typo must not slip through silently
        if (numAmt > recordingModal.balanceAmount) {
            const excess = numAmt - recordingModal.balanceAmount;
            const ok = await confirmDialog(
                'Record more than is due?',
                `${formatMoney(numAmt, currency)} is ${formatMoney(excess, currency)} more than the ${formatMoney(recordingModal.balanceAmount, currency)} due. The excess will be kept as advance credit for this student.`,
                'Yes, record it',
                { icon: 'warning', cancelText: 'Check amount' },
            );
            if (!ok) return;
        }
        // Razorpay: take the payment in the checkout first; it records the payment on success
        if (ONLINE_METHODS.includes(offlineMethod)) {
            setRecordError(null);
            setCheckoutOpen(true);
            return;
        }
        await recordPayment(null);
    };

    /** Posts the payment; `gw` carries the Razorpay (test) ids when paid online. */
    const recordPayment = async (gw: TestGatewayResult | null) => {
        if (!recordingModal || !selectedStudent) return;
        const numAmt = Number(offlineAmount);
        setCheckoutOpen(false);
        setRecordingBusy(true);
        setRecordError(null);
        try {
            const res = await api<{
                success: boolean;
                message: string;
                receipts: Array<{
                    paymentId: string;
                    receiptNumber: string;
                    amount: number;
                    paymentMethod: string;
                    installmentDesignation: string;
                    invoiceNumber: string;
                    createdAt: string;
                }>;
            }>('/payments', {
                method: 'POST',
                headers: { 'Idempotency-Key': recordingModal.idempotencyKey },
                body: JSON.stringify({
                    studentId: selectedStudent.studentId,
                    enrollmentId: recordingModal.enrollmentId,
                    courseTitle: recordingModal.courseTitle,
                    invoiceId: recordingModal.invoiceId,
                    amount: numAmt,
                    paymentMethod: offlineMethod,
                    paymentReference: gw ? (gw.mandateId ? `${gw.mandateId} / ${gw.paymentId}` : gw.paymentId) : (offlineReference.trim() || `OFFLINE-${Date.now()}`),
                    paymentDate: gw ? localToday() : offlineDate,
                    ...(gw ? { gatewayOrderId: gw.orderId, gatewayPaymentId: gw.paymentId } : {})
                })
            });

            setRecordingModal(null);
            if (res.receipts && res.receipts.length > 0) {
                setViewReceipt({
                    receiptNumbers: res.receipts.map(r => r.receiptNumber),
                    installments: res.receipts.map(r => r.installmentDesignation),
                    amount: res.receipts.reduce((sum, r) => sum + Number(r.amount), 0),
                    paymentMethod: res.receipts[0].paymentMethod,
                    studentName: selectedStudent.fullName,
                    enrollmentNumber: selectedStudent.enrollmentNumber,
                    courseTitle: recordingModal.courseTitle
                });
            }
            await loadBreakdownForStudent(selectedStudent.studentId);
            setCollectionNotice(res.message || 'Payment recorded successfully!');
            reloadOverdue();
            reload();
        } catch (err) {
            setRecordError((err as Error).message);
        } finally {
            setRecordingBusy(false);
        }
    };

    const handleVerifyPayment = async (paymentId: string, decision: 'verify' | 'reject' = 'verify') => {
        try {
            const reason = decision === 'reject' ? await promptDialog('Reject payment', 'Reason for rejection', 'Reject') : null;
            if (decision === 'reject' && !reason) return;
            const res = await api<{ message: string }>('/payments/verify', {
                method: 'POST',
                body: JSON.stringify({ paymentId, decision, reason })
            });
            if (selectedStudent) {
                await loadBreakdownForStudent(selectedStudent.studentId);
            }
            setCollectionNotice(res.message);
        } catch (err) {
            setCollectionNotice((err as Error).message);
        }
    };

    // An older invoice that names no course is assigned to one by Finance
    const handleLinkInvoice = async (invoiceId: string, enrollmentId: string) => {
        if (!selectedStudent || !enrollmentId) return;
        try {
            const res = await api<{ invoiceNumber: string; course: string }>('/billing/credits', {
                method: 'POST',
                body: JSON.stringify({ action: 'link_invoice', studentId: selectedStudent.studentId, invoiceId, enrollmentId })
            });
            await loadBreakdownForStudent(selectedStudent.studentId);
            setCollectionNotice(`Invoice ${res.invoiceNumber} linked to ${res.course}.`);
        } catch (err) {
            setCollectionNotice((err as Error).message);
        }
    };

    // Invoices and receipts are built from the student's billing record, the same way as in the Guardian Portal
    const documentContext = (): DocContext => ({
        academy: studentBreakdown.academy,
        studentName: studentBreakdown.student.fullName,
        studentCode: studentBreakdown.student.enrollmentNumber,
        branchName: studentBreakdown.student.branchName,
        guardianName: (studentBreakdown.guardians || [])[0]?.fullName ?? null,
        currency,
    });
    const printHtml = (html: string) => {
        if (!printDocument(html)) void errorDialog('Allow pop-ups for this site, then try again.', 'The print window was blocked');
    };
    const printReceiptByNumber = (receiptNumber: string) => {
        const courseOf = studentBreakdown?.courses?.find((c: any) => (c.payments || []).some((p: any) => p.receiptNumber === receiptNumber));
        const payment = courseOf?.payments.find((p: any) => p.receiptNumber === receiptNumber);
        if (payment) printHtml(receiptHtml({ ...payment, createdAt: payment.paidAt, courseTitle: courseOf.courseTitle }, documentContext(), L));
    };

    // Overdue tab state & API hooks
    const { data: overdueData, error: overdueError, reload: reloadOverdue } = useApi<OverdueData>('/billing/overdue');
    const { data: branches } = useApi<Array<{ branchId: string; name: string }>>('/branches');
    const { data: batches } = useApi<Array<{ batchId: string; name: string; courseId?: string; branchId?: string | null }>>('/batches');

    const branchScoped = !!session?.session.branchId;
    const [overdueSearch, setOverdueSearch] = useState('');
    const [selectedBranch, setSelectedBranch] = useState(() => session?.session.branchId || '');
    const [selectedCourse, setSelectedCourse] = useState('');
    const [selectedBatch, setSelectedBatch] = useState('');
    const [minDaysFilter, setMinDaysFilter] = useState('');

    // Waive Late Fee dialog state
    const [waivingInvoice, setWaivingInvoice] = useState<OverdueItem | null>(null);
    const [waiveReason, setWaiveReason] = useState('');
    const [waiveError, setWaiveError] = useState<string | null>(null);
    const [overduePage, setOverduePage] = useState(1);
    const OVERDUE_PAGE_SIZE = 10;
    const [waiving, setWaiving] = useState(false);
    const [recalculating, setRecalculating] = useState(false);
    const [overdueNotice, setOverdueNotice] = useState<string | null>(null);

    const handleWaiveSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!waivingInvoice) return;
        if (!waiveReason.trim()) {
            setWaiveError('Please provide a reason for waiving this late fee.');
            return;
        }
        setWaiving(true);
        setWaiveError(null);
        try {
            await api('/billing/invoices/waive-late-fee', {
                method: 'POST',
                body: JSON.stringify({
                    invoiceId: waivingInvoice.invoice_id,
                    reason: waiveReason.trim(),
                }),
            });
            setOverdueNotice(`Late fee for Invoice ${waivingInvoice.invoice_number} waived successfully.`);
            setWaivingInvoice(null);
            setWaiveReason('');
            reloadOverdue();
            reload();
        } catch (err) {
            setWaiveError((err as Error).message);
        } finally {
            setWaiving(false);
        }
    };

    const handleRecalculate = async () => {
        setRecalculating(true);
        setOverdueNotice(null);
        try {
            await api('/billing/overdue/recalculate', { method: 'POST' });
            setOverdueNotice('Overdue recalculation executed successfully.');
            reloadOverdue();
            reload();
        } catch (err) {
            setOverdueNotice((err as Error).message);
        } finally {
            setRecalculating(false);
        }
    };

    // Edit Plan modal state
    const [editingPlan, setEditingPlan] = useState<FeePlan | null>(null);
    const [editPlanForm, setEditPlanForm] = useState<{
        planId: string;
        name: string;
        discountType: 'percent' | 'flat';
        discountPercent: string;
        discountAmount: string;
        isActive: boolean;
        items: Record<string, string>; // feeHeadId -> amount string
    }>({ planId: '', name: '', discountType: 'percent', discountPercent: '0', discountAmount: '0', isActive: true, items: {} });

    // Add Plan modal state
    const [showAddPlan, setShowAddPlan] = useState(false);
    const [addPlanForm, setAddPlanForm] = useState<{
        name: string;
        branchId: string;
        courseId: string;
        batchId: string;
        subjectApplicability: string;
        paymentMode: 'one_time' | 'installment';
        installmentFrequency: string;
        installmentCount: string;
        discountType: 'percent' | 'flat';
        discountPercent: string;
        discountAmount: string;
        dueDayOfMonth: string;
        effectiveStartDate: string;
        effectiveEndDate: string;
        isActive: boolean;
        items: Record<string, string>; // feeHeadId -> amount string
    }>({
        name: '', branchId: '', courseId: '', batchId: '', subjectApplicability: 'selected_subjects',
        paymentMode: 'one_time', installmentFrequency: 'monthly', installmentCount: '3',
        discountType: 'percent', discountPercent: '0', discountAmount: '0', dueDayOfMonth: '5', effectiveStartDate: '', effectiveEndDate: '',
        isActive: true, items: {},
    });

    // Fee Head modal state (Add / Edit)
    const [headModalMode, setHeadModalMode] = useState<'create' | 'edit' | null>(null);
    const [headForm, setHeadForm] = useState<{
        feeHeadId?: string;
        name: string;
        code: string;
        description: string;
        feeType: string;
        frequency: string;
        branchIds: string[];
        isActive: boolean;
    }>({ name: '', code: '', description: '', feeType: 'fixed', frequency: 'one-time', branchIds: [], isActive: true });

    const [saving, setSaving] = useState(false);
    const [modalError, setModalError] = useState<string | null>(null);
    // Inline errors of the fee head and fee plan forms show once Save is pressed
    const [headTried, setHeadTried] = useState(false);
    const [headOriginalCode, setHeadOriginalCode] = useState<string | undefined>(undefined);
    const [planTried, setPlanTried] = useState(false);
    const sliderRef = useRef<HTMLDivElement>(null);

    const scrollNext = () => {
        if (!sliderRef.current) return;
        const { scrollLeft, scrollWidth, clientWidth } = sliderRef.current;
        if (scrollWidth > clientWidth + 10) {
            if (scrollLeft + clientWidth >= scrollWidth - 10) {
                sliderRef.current.scrollTo({ left: 0, behavior: 'smooth' });
            } else {
                sliderRef.current.scrollBy({ left: 320, behavior: 'smooth' });
            }
        }
    };

    const scrollPrev = () => {
        if (!sliderRef.current) return;
        const { scrollLeft, scrollWidth, clientWidth } = sliderRef.current;
        if (scrollWidth > clientWidth + 10) {
            if (scrollLeft <= 10) {
                sliderRef.current.scrollTo({ left: scrollWidth, behavior: 'smooth' });
            } else {
                sliderRef.current.scrollBy({ left: -320, behavior: 'smooth' });
            }
        }
    };

    // --- Fee Head Handlers ---
    const openAddHead = () => {
        const nextNum = (data?.feeHeads.length ?? 0) + 1;
        setHeadForm({
            name: '',
            code: `FH-00${nextNum}`,
            description: '',
            feeType: 'fixed',
            frequency: 'one-time',
            branchIds: [],
            isActive: true
        });
        setModalError(null);
        setHeadTried(false);
        setHeadOriginalCode(undefined);
        setHeadModalMode('create');
    };

    const openEditHead = (head: FeeHead) => {
        setHeadForm({
            feeHeadId: head.feeHeadId,
            name: head.name,
            code: head.code,
            description: head.description || '',
            feeType: head.feeType || 'fixed',
            frequency: head.frequency,
            branchIds: head.branchIds ?? [],
            isActive: head.isActive
        });
        setModalError(null);
        setHeadTried(false);
        setHeadOriginalCode(head.code);
        setHeadModalMode('edit');
    };

    const submitHeadForm = async (e: React.FormEvent) => {
        e.preventDefault();
        setHeadTried(true);
        if (Object.keys(headFormErrors(headForm, headOriginalCode)).length > 0) return;
        setSaving(true);
        setModalError(null);
        try {
            const payload = {
                type: 'fee_head',
                name: headForm.name.trim(),
                code: headForm.code.trim().toUpperCase(),
                description: headForm.description.trim() || null,
                feeType: headForm.feeType,
                frequency: headForm.frequency,
                branchIds: headForm.branchIds.length > 0 ? headForm.branchIds : null,
                isActive: headForm.isActive
            };
            if (headModalMode === 'create') {
                await api('/fees', { method: 'POST', body: JSON.stringify(payload) });
            } else {
                await api('/fees', { method: 'PUT', body: JSON.stringify({ ...payload, feeHeadId: headForm.feeHeadId }) });
            }
            setHeadModalMode(null);
            reload();
        } catch (err) {
            setModalError((err as Error).message);
        } finally {
            setSaving(false);
        }
    };

    const toggleFeeHeadActive = async (head: FeeHead) => {
        try {
            await api('/fees', {
                method: 'PUT',
                body: JSON.stringify({ action: 'toggle_fee_head', feeHeadId: head.feeHeadId, isActive: !head.isActive }),
            });
            reload();
        } catch (err) {
            void errorDialog((err as Error).message);
        }
    };

    const deleteFeeHead = async (head: FeeHead) => {
        if (!(await confirmDialog('Delete this fee head?', `"${head.name}" will be deleted. This can't be undone.`, 'Delete', { icon: 'warning', cancelText: 'Keep it' }))) return;
        try {
            await api(`/fees?feeHeadId=${encodeURIComponent(head.feeHeadId)}`, { method: 'DELETE' });
            reload();
        } catch (err) {
            void errorDialog((err as Error).message);
        }
    };

    const toggleFeePlanActive = async (fp: FeePlan) => {
        try {
            await api('/fees', {
                method: 'PUT',
                body: JSON.stringify({ action: 'toggle_fee_plan', planId: fp.planId, isActive: !fp.isActive }),
            });
            reload();
        } catch (err) {
            void errorDialog((err as Error).message);
        }
    };

    // --- Fee Plan Handlers ---
    const openAddPlan = () => {
        const defaultItems: Record<string, string> = {};
        data?.feeHeads.forEach(fh => {
            if (fh.isActive && (fh.code.includes('TUI') || fh.frequency === 'monthly')) {
                defaultItems[fh.feeHeadId] = '2500';
            }
        });
        setAddPlanForm({
            name: '',
            branchId: '',
            courseId: courses?.[0]?.courseId || '',
            batchId: '',
            subjectApplicability: 'selected_subjects',
            paymentMode: 'one_time',
            installmentFrequency: 'monthly',
            installmentCount: '3',
            discountType: 'percent',
            discountPercent: '0',
            discountAmount: '0',
            dueDayOfMonth: '5',
            effectiveStartDate: '',
            effectiveEndDate: '',
            isActive: true,
            items: defaultItems
        });
        setModalError(null);
        setPlanTried(false);
        setShowAddPlan(true);
    };

    const submitAddPlan = async (e: React.FormEvent) => {
        e.preventDefault();
        setPlanTried(true);
        if (Object.keys(planFormErrors(addPlanForm)).length > 0) return;
        setSaving(true);
        setModalError(null);
        try {
            // Every ticked fee head is sent: an amount of 0 is flagged on the form instead of being dropped silently
            const chosenItems = Object.entries(addPlanForm.items)
                .map(([feeHeadId, amt]) => ({ feeHeadId, amount: Number(amt) }));

            await api('/fees', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'fee_plan',
                    name: addPlanForm.name.trim(),
                    branchId: addPlanForm.branchId || null,
                    courseId: addPlanForm.courseId || null,
                    batchId: addPlanForm.batchId || null,
                    subjectApplicability: addPlanForm.subjectApplicability,
                    paymentMode: addPlanForm.paymentMode,
                    installmentFrequency: addPlanForm.paymentMode === 'installment' ? addPlanForm.installmentFrequency : null,
                    installmentCount: addPlanForm.paymentMode === 'installment' ? Number(addPlanForm.installmentCount) : 1,
                    discountType: addPlanForm.discountType,
                    discountPercent: addPlanForm.discountType === 'percent' ? Number(addPlanForm.discountPercent || 0) : 0,
                    discountAmount: addPlanForm.discountType === 'flat' ? Number(addPlanForm.discountAmount || 0) : 0,
                    dueDayOfMonth: Number(addPlanForm.dueDayOfMonth || 5),
                    effectiveStartDate: addPlanForm.effectiveStartDate || null,
                    effectiveEndDate: addPlanForm.effectiveEndDate || null,
                    isActive: addPlanForm.isActive,
                    items: chosenItems
                })
            });
            setShowAddPlan(false);
            reload();
        } catch (err) {
            setModalError((err as Error).message);
        } finally {
            setSaving(false);
        }
    };

    const startEditPlan = (fp: FeePlan) => {
        setEditingPlan(fp);
        const itemMap: Record<string, string> = {};
        fp.items.forEach(it => {
            itemMap[it.feeHeadId] = String(it.amount);
        });
        setEditPlanForm({
            planId: fp.planId,
            name: fp.name,
            discountType: fp.discountType === 'flat' ? 'flat' : 'percent',
            discountPercent: String(fp.discountPercent || 0),
            discountAmount: String(fp.discountAmount || 0),
            isActive: fp.isActive,
            items: itemMap
        });
        setModalError(null);
        setPlanTried(false);
    };

    const submitEditPlan = async (e: React.FormEvent) => {
        e.preventDefault();
        setPlanTried(true);
        if (Object.keys(planFormErrors(editPlanForm)).length > 0) return;
        setSaving(true);
        setModalError(null);
        try {
            const chosenItems = Object.entries(editPlanForm.items)
                .map(([feeHeadId, amt]) => ({ feeHeadId, amount: Number(amt) }));

            await api('/fees', {
                method: 'PUT',
                body: JSON.stringify({
                    type: 'fee_plan',
                    planId: editPlanForm.planId,
                    name: editPlanForm.name.trim(),
                    courseId: editingPlan?.courseId ?? null,
                    branchId: editingPlan?.branchId ?? null,
                    batchId: editingPlan?.batchId ?? null,
                    discountType: editPlanForm.discountType,
                    discountPercent: editPlanForm.discountType === 'percent' ? Number(editPlanForm.discountPercent || 0) : 0,
                    discountAmount: editPlanForm.discountType === 'flat' ? Number(editPlanForm.discountAmount || 0) : 0,
                    isActive: editPlanForm.isActive,
                    items: chosenItems
                })
            });
            setEditingPlan(null);
            reload();
        } catch (err) {
            setModalError((err as Error).message);
        } finally {
            setSaving(false);
        }
    };

    const headErrors = headTried ? headFormErrors(headForm, headOriginalCode) : {};
    const addPlanErrors = planTried ? planFormErrors(addPlanForm) : {};
    const editPlanErrors = planTried ? planFormErrors(editPlanForm) : {};

    // Live preview calculations for Add Plan
    const addPlanSubtotal = Object.values(addPlanForm.items).reduce((acc, val) => acc + (Number(val) || 0), 0);
    const addPlanDiscPct = addPlanForm.discountType === 'percent' ? Math.min(100, Math.max(0, Number(addPlanForm.discountPercent) || 0)) : 0;
    const addPlanDiscFlat = addPlanForm.discountType === 'flat' ? Math.min(addPlanSubtotal, Math.max(0, Number(addPlanForm.discountAmount) || 0)) : 0;
    const addPlanHasDiscount = addPlanDiscPct > 0 || addPlanDiscFlat > 0;
    const addPlanTotal = addPlanForm.discountType === 'flat'
        ? Math.max(0, addPlanSubtotal - addPlanDiscFlat)
        : (addPlanDiscPct > 0 ? Math.round(addPlanSubtotal * (1 - addPlanDiscPct / 100)) : addPlanSubtotal);

    // Live preview calculations for Edit Plan
    const editPlanSubtotal = Object.values(editPlanForm.items).reduce((acc, val) => acc + (Number(val) || 0), 0);
    const editPlanDiscPct = editPlanForm.discountType === 'percent' ? Math.min(100, Math.max(0, Number(editPlanForm.discountPercent) || 0)) : 0;
    const editPlanDiscFlat = editPlanForm.discountType === 'flat' ? Math.min(editPlanSubtotal, Math.max(0, Number(editPlanForm.discountAmount) || 0)) : 0;
    const editPlanHasDiscount = editPlanDiscPct > 0 || editPlanDiscFlat > 0;
    const editPlanTotal = editPlanForm.discountType === 'flat'
        ? Math.max(0, editPlanSubtotal - editPlanDiscFlat)
        : (editPlanDiscPct > 0 ? Math.round(editPlanSubtotal * (1 - editPlanDiscPct / 100)) : editPlanSubtotal);

    return (
        <>
            <Topbar title={L.feesPageTitle} subtitle={L.feesPageSubtitle} />
            <div className="page-body">
                {overdueNotice && (
                    <div className="cs-card" style={{ padding: '12px 16px', fontSize: '13px', display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
                        <span>{overdueNotice}</span>
                        <button className="btn-ghost" style={{ padding: '2px 8px', fontSize: '12px' }} onClick={() => setOverdueNotice(null)}>Dismiss</button>
                    </div>
                )}

                {/* Tabs: who owes money first, then collect, then set up */}
                <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {([
                        { key: 'overdue', label: 'Overdue', icon: <AlertCircle size={14} color="#EF4444" />, count: overdueData?.items?.length ?? 0 },
                        { key: 'collection', label: 'Collect Payment', icon: <DollarSign size={14} /> },
                        // Fee heads, plan templates and discounts/scholarships can be set up from the panel again (QA B-06)
                        { key: 'plans', label: 'Fee Setup', icon: <Layers size={14} /> },
                        { key: 'transfers', label: `${L.course} Changes`, icon: <ArrowRight size={14} /> },
                    ] as const).map(t => (
                        <button
                            key={t.key}
                            type="button"
                            className={`tab-trigger${activeTab === t.key ? ' active' : ''}`}
                            onClick={() => setActiveTab(t.key)}
                            style={{ padding: '8px 18px', fontSize: '13px', fontWeight: 600, borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                        >
                            {t.icon} {t.label}
                            {'count' in t && t.count > 0 && (
                                <span className="badge badge-danger" style={{ fontSize: '10.5px', padding: '1px 6px' }}>{t.count}</span>
                            )}
                        </button>
                    ))}
                </div>

                {collectionNotice && (
                    <div className="cs-card" style={{ padding: '12px 16px', fontSize: '13px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', background: '#F0FDF4', border: '1px solid #BBF7D0', color: '#166534' }}>
                        <span>{collectionNotice}</span>
                        <button className="btn-ghost" style={{ padding: '2px 8px', fontSize: '12px' }} onClick={() => setCollectionNotice(null)}>Dismiss</button>
                    </div>
                )}

                {activeTab === 'transfers' && (
                    <TransfersTab canEdit={canEdit} currency={currency} onOpenStudent={id => { setActiveTab('collection'); loadBreakdownForStudent(id); }} />
                )}

                {activeTab === 'collection' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                        {/* Student Search & Quick Select */}
                        <div className="cs-card" style={{ padding: '20px' }}>
                            <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--cs-text)', marginBottom: '4px' }}>
                                Collect a payment
                            </div>
                            <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)', marginBottom: '14px' }}>
                                Search the {L.studentLower} by name, {L.studentLower} code, phone or guardian. Then click <b>Record payment</b> on the installment they are paying; the receipt is ready to print straight after.
                            </div>

                            <div style={{ position: 'relative', maxWidth: '600px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', border: '1px solid var(--cs-border)', borderRadius: '8px', padding: '0 12px', background: '#fff' }}>
                                    <Search size={16} color="var(--cs-text-secondary)" />
                                    <input
                                        type="text"
                                        placeholder={`Type ${L.studentLower} name, code, phone or email...`}
                                        value={studentSearch}
                                        onChange={(e) => setStudentSearch(e.target.value)}
                                        style={{ border: 'none', outline: 'none', width: '100%', height: '38px', fontSize: '13px' }}
                                    />
                                    {searchingStudents && <Loader2 size={16} className="animate-spin" color="var(--cs-primary)" />}
                                </div>

                                {/* Autocomplete Dropdown */}
                                {studentSearchResults.length > 0 && (
                                    <div style={{
                                        position: 'absolute',
                                        top: '100%',
                                        left: 0,
                                        right: 0,
                                        zIndex: 40,
                                        background: '#fff',
                                        border: '1px solid var(--cs-border)',
                                        borderRadius: '8px',
                                        boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                                        marginTop: '4px',
                                        maxHeight: '280px',
                                        overflowY: 'auto'
                                    }}>
                                        {studentSearchResults.map(s => (
                                            <div
                                                key={s.studentId}
                                                onClick={() => handleSelectStudent(s)}
                                                style={{
                                                    padding: '10px 14px',
                                                    borderBottom: '1px solid #F1F5F9',
                                                    cursor: 'pointer',
                                                    display: 'flex',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    fontSize: '13px',
                                                    transition: 'background 0.15s'
                                                }}
                                                onMouseEnter={(e) => e.currentTarget.style.background = '#F8FAFC'}
                                                onMouseLeave={(e) => e.currentTarget.style.background = '#FFFFFF'}
                                            >
                                                <div>
                                                    <div style={{ fontWeight: 600, color: 'var(--cs-text)' }}>{s.fullName}</div>
                                                    <div style={{ fontSize: '11px', color: 'var(--cs-text-secondary)', fontFamily: 'monospace' }}>
                                                        {s.enrollmentNumber} {s.branchName ? `• ${s.branchName}` : ''}
                                                    </div>
                                                </div>
                                                <div style={{ fontSize: '12px', color: 'var(--cs-primary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                    Select <ArrowRight size={13} />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Before a student is chosen: the steps, and students who owe money, one click away */}
                        {!selectedStudent && !loadingBreakdown && (() => {
                            const owing = new Map<string, { id: string; name: string; amount: number; count: number; days: number }>();
                            for (const raw of overdueData?.items ?? []) {
                                const r = raw as unknown as Record<string, unknown>;
                                const id = String(r.student_id ?? r.studentId ?? '');
                                if (!id) continue;
                                const due = String(r.due_date ?? r.dueDate ?? '');
                                const days = Math.max(Number(r.days_overdue ?? r.daysOverdue ?? 0), daysSince(due));
                                const cur = owing.get(id) ?? { id, name: String(r.student_name ?? r.studentName ?? ''), amount: 0, count: 0, days: 0 };
                                cur.amount += Number(r.balance_amount ?? r.balanceAmount ?? 0);
                                cur.count += 1;
                                cur.days = Math.max(cur.days, days);
                                owing.set(id, cur);
                            }
                            const list = [...owing.values()].sort((a, b) => b.days - a.days || b.amount - a.amount).slice(0, 8);
                            if (list.length === 0) return null;
                            return (
                                <div className="cs-card" style={{ padding: '20px' }}>
                                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--cs-text)', marginBottom: '10px' }}>
                                        {L.students} with overdue fees <span style={{ fontWeight: 500, color: 'var(--cs-text-muted)' }}>· click to collect</span>
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '10px' }}>
                                        {list.map(s => (
                                            <button key={s.id} type="button" onClick={() => loadBreakdownForStudent(s.id)}
                                                style={{ textAlign: 'left', display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--cs-border)', background: '#fff', cursor: 'pointer' }}>
                                                <div className="avatar-placeholder" style={{ width: 32, height: 32, fontSize: '12px', flexShrink: 0 }}>{initials(s.name)}</div>
                                                <div style={{ minWidth: 0, flex: 1 }}>
                                                    <div style={{ fontSize: '13px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</div>
                                                    <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>{s.count} installment{s.count === 1 ? '' : 's'} · {s.days > 0 ? `${s.days} day${s.days === 1 ? '' : 's'} late` : 'due today'}</div>
                                                </div>
                                                <div style={{ fontSize: '13px', fontWeight: 800, color: '#DC2626', whiteSpace: 'nowrap' }}>{formatMoney(s.amount, currency)}</div>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            );
                        })()}

                        {loadingBreakdown && (
                            <div className="cs-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--cs-text-secondary)' }}>
                                <Loader2 size={24} className="animate-spin" style={{ margin: '0 auto 8px auto' }} />
                                Loading {L.studentLower} fee structure and installment schedules...
                            </div>
                        )}

                        {/* Selected Student Details Card */}
                        {selectedStudent && studentBreakdown && !loadingBreakdown && (
                            <>
                                <div id="fee-student-card" className="cs-card" style={{ padding: '20px', scrollMarginTop: '16px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', borderBottom: '1px solid var(--cs-border)', paddingBottom: '16px', marginBottom: '16px' }}>
                                        <div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                <h2 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--cs-text)', margin: 0 }}>
                                                    {selectedStudent.fullName}
                                                </h2>
                                                <span className="badge badge-primary" style={{ fontFamily: 'monospace' }}>
                                                    {selectedStudent.enrollmentNumber}
                                                </span>
                                                <span className={`badge ${selectedStudent.status === 'enrolled' || selectedStudent.status === 'active' ? 'badge-success' : 'badge-secondary'}`}>
                                                    {selectedStudent.status}
                                                </span>
                                            </div>
                                            <div style={{ fontSize: '12.5px', color: 'var(--cs-text-secondary)', marginTop: '4px' }}>
                                                {selectedStudent.branchName || 'Main Branch'} {selectedStudent.phone ? `• Ph: ${selectedStudent.phone}` : ''} {selectedStudent.email ? `• ${selectedStudent.email}` : ''}
                                            </div>
                                        </div>

                                        {/* Linked Guardians */}
                                        <div style={{ background: '#F8FAFC', padding: '10px 14px', borderRadius: '8px', border: '1px solid #E2E8F0', minWidth: '240px' }}>
                                            <div style={{ fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', color: '#64748B', letterSpacing: '0.05em', marginBottom: '4px' }}>
                                                Linked Guardian Information
                                            </div>
                                            {studentBreakdown.guardians && studentBreakdown.guardians.length > 0 ? (
                                                studentBreakdown.guardians.map((g: any) => (
                                                    <div key={g.guardianId} style={{ fontSize: '12.5px', marginBottom: '4px' }}>
                                                        <span style={{ fontWeight: 600, color: '#1E293B' }}>{g.fullName}</span>
                                                        <span style={{ fontSize: '11px', color: '#64748B', marginLeft: '6px' }}>({g.relationship || 'Guardian'})</span>
                                                        <div style={{ fontSize: '11.5px', color: '#475569' }}>
                                                            {g.phone ? `Ph: ${g.phone}` : ''} {g.email ? `• ${g.email}` : ''}
                                                        </div>
                                                    </div>
                                                ))
                                            ) : (
                                                <div style={{ fontSize: '12px', color: '#94A3B8' }}>No linked guardian on record.</div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Overall Fee Metrics */}
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '14px' }}>
                                        <div style={{ padding: '14px', background: '#F8FAFC', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                                            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Total {L.course} Fees</div>
                                            <div style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A', marginTop: '2px' }}>
                                                {formatMoney(studentBreakdown.totalFee, currency)}
                                            </div>
                                        </div>
                                        <div style={{ padding: '14px', background: '#ECFDF5', borderRadius: '8px', border: '1px solid #A7F3D0' }}>
                                            <div style={{ fontSize: '11px', fontWeight: 700, color: '#065F46', textTransform: 'uppercase' }}>Amount Collected</div>
                                            <div style={{ fontSize: '20px', fontWeight: 800, color: '#047857', marginTop: '2px' }}>
                                                {formatMoney(studentBreakdown.totalPaid, currency)}
                                            </div>
                                        </div>
                                        <div style={{ padding: '14px', background: studentBreakdown.totalBalance > 0 ? '#FEF2F2' : '#F8FAFC', borderRadius: '8px', border: studentBreakdown.totalBalance > 0 ? '1px solid #FECACA' : '1px solid #E2E8F0' }}>
                                            <div style={{ fontSize: '11px', fontWeight: 700, color: studentBreakdown.totalBalance > 0 ? '#991B1B' : '#64748B', textTransform: 'uppercase' }}>Outstanding Balance</div>
                                            <div style={{ fontSize: '20px', fontWeight: 800, color: studentBreakdown.totalBalance > 0 ? '#DC2626' : '#0F172A', marginTop: '2px' }}>
                                                {formatMoney(studentBreakdown.totalBalance, currency)}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Course Enrollments and Separate Installment Schedules */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                    <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--cs-text)' }}>
                                        {L.course} Enrollments &amp; Installment Schedules
                                    </div>

                                    {(studentBreakdown.courses || []).map((c: any) => {
                                        const hasBalance = Number(c.balanceAmount) > 0;
                                        return (
                                            <div key={c.enrollmentId || c.courseId} className="cs-card" style={{ overflow: 'hidden' }}>
                                                <div style={{ padding: '16px 20px', background: '#F8FAFC', borderBottom: '1px solid var(--cs-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                                                    <div>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                            <span style={{ fontSize: '16px', fontWeight: 700, color: '#0F172A' }}>{c.courseTitle}</span>
                                                            <span className="badge badge-secondary" style={{ fontFamily: 'monospace' }}>{c.courseCode}</span>
                                                            {c.batchName && <span style={{ fontSize: '12px', color: '#64748B' }}>• {c.batchName}</span>}
                                                            {c.enrollmentStatus === 'transferred' && <span className="badge badge-secondary">Transferred{hasBalance ? ' — old dues' : ''}</span>}
                                                            {c.feePlanPending && <span className="badge badge-warning">Fee plan pending</span>}
                                                        </div>
                                                        <div style={{ fontSize: '12.5px', color: '#64748B', marginTop: '3px' }}>
                                                            Total Fee: <b>{formatMoney(c.totalFee, currency)}</b>{c.creditApplied > 0 && <> &nbsp;|&nbsp; Credit: <b style={{ color: '#1D4ED8' }}>−{formatMoney(c.creditApplied, currency)}</b></>} &nbsp;|&nbsp; Paid: <b style={{ color: '#047857' }}>{formatMoney(c.paidAmount, currency)}</b> &nbsp;|&nbsp; Balance: <b style={{ color: hasBalance ? '#DC2626' : '#0F172A' }}>{formatMoney(c.balanceAmount, currency)}</b>
                                                        </div>
                                                    </div>

                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        {(c.installments || []).length > 0 && (
                                                            <span className={`badge ${!hasBalance ? 'badge-success' : (c.status === 'overdue' ? 'badge-danger' : 'badge-warning')}`}>
                                                                {!hasBalance ? 'Fully Settled' : (c.status === 'overdue' ? 'Overdue' : 'Active Plan')}
                                                            </span>
                                                        )}
                                                        {!hasBalance && (c.installments || []).length > 0 && (
                                                            <button
                                                                type="button"
                                                                className="btn-secondary"
                                                                style={{ padding: '6px 12px', fontSize: '12px', height: 'auto', display: 'inline-flex', alignItems: 'center', gap: '5px', borderColor: '#059669', color: '#047857', background: '#ECFDF5', cursor: 'pointer' }}
                                                                onClick={() => setViewingFinalCourseInvoice({ course: c, student: selectedStudent })}
                                                                title={`View & Download Final ${L.course} Invoice (All Installments Included)`}
                                                            >
                                                                <FileText size={13} /> Final {L.course} Invoice
                                                            </button>
                                                        )}
                                                        {c.enrollmentId && (c.installments || []).length > 0 && (
                                                            <button type="button" className="btn-secondary" style={{ padding: '6px 12px', fontSize: '12px', height: 'auto' }} onClick={() => setScheduleFor(c.enrollmentId)}>
                                                                Schedule & history
                                                            </button>
                                                        )}
                                                        {canEdit && c.enrollmentId && !c.feePlanPending && (c.installments || []).length === 0 && c.enrollmentStatus !== 'transferred' && c.totalFee > 0 && (
                                                            <button type="button" className="btn-primary" style={{ padding: '6px 12px', fontSize: '12px', height: 'auto' }} onClick={() => setPlanFor(c.enrollmentId)}>
                                                                Create fee plan
                                                            </button>
                                                        )}
                                                        {hasBalance && canEdit && c.enrollmentId && (
                                                            <button
                                                                type="button"
                                                                className="btn-primary"
                                                                style={{ padding: '6px 12px', fontSize: '12px', height: 'auto' }}
                                                                onClick={() => {
                                                                    setRecordingModal({
                                                                        type: 'course',
                                                                        idempotencyKey: crypto.randomUUID(),
                                                                        enrollmentId: c.enrollmentId,
                                                                        courseTitle: c.courseTitle,
                                                                        balanceAmount: c.balanceAmount
                                                                    });
                                                                    setOfflineAmount(String(c.balanceAmount));
                                                                    setOfflineMethod('Cash');
                                                                    setCheckoutOpen(false);
                                                                    setOfflineReference(''); setPayTried(false);
                                                                    setRecordError(null);
                                                                }}
                                                            >
                                                                Clear Full Course Balance
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>

                                                <div style={{ padding: '16px 20px', overflowX: 'auto' }}>
                                                    {c.reviewOutstanding > 0 && (
                                                        <div style={{ fontSize: '12.5px', color: '#92400E', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '8px', padding: '8px 12px', marginBottom: '10px' }}>
                                                            <b>Finance review:</b> {formatMoney(c.reviewOutstanding, currency)} is outstanding and no future installments remain.
                                                        </div>
                                                    )}
                                                    {c.feePlanPending && (
                                                        <div style={{ fontSize: '12.5px', color: '#92400E', marginBottom: '10px' }}>
                                                            This {L.courseLower} was transferred in. Create its fee plan under <button type="button" className="btn-ghost" style={{ padding: 0, color: 'var(--cs-primary)', fontSize: '12.5px' }} onClick={() => setActiveTab('transfers')}>{L.course} Changes</button>.
                                                        </div>
                                                    )}
                                                    <table className="cs-table" style={{ width: '100%', fontSize: '12.5px' }}>
                                                        <thead>
                                                            <tr>
                                                                <th style={{ width: '40px' }}>#</th>
                                                                <th>Installment / Invoice</th>
                                                                <th>Due Date</th>
                                                                <th>Original</th>
                                                                <th>Updated</th>
                                                                <th>Paid</th>
                                                                <th>Balance</th>
                                                                <th>Status</th>
                                                                <th style={{ textAlign: 'right' }}>Action</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {(c.installments || []).map((inst: any, idx: number) => {
                                                                const instBal = Number(inst.balanceAmount) || 0;
                                                                // A carried balance can still be paid on its own installment
                                                                const payable = instBal > 0 ? instBal : Number(inst.carriedOutstanding) || 0;
                                                                const isSettled = payable <= 0;
                                                                return (
                                                                    <tr key={inst.invoiceId || idx}>
                                                                        <td style={{ fontFamily: 'monospace', color: '#64748B' }}>{inst.installmentNumber || idx + 1}</td>
                                                                        <td>
                                                                            <div style={{ fontWeight: 600, color: '#0F172A' }}>{formatFeeDesignation(inst.designation, category, L.tuitionFee)}</div>
                                                                            <div style={{ fontSize: '11px', color: '#64748B', fontFamily: 'monospace' }}>{inst.invoiceNumber}</div>
                                                                            {!c.enrollmentId && canEdit && (studentBreakdown.courses || []).some((x: any) => x.enrollmentId) && (
                                                                                <select className="cs-input" aria-label={`Link ${inst.invoiceNumber} to a ${L.courseLower}`} style={{ height: '28px', padding: '0 8px', fontSize: '11.5px', marginTop: '4px', width: 'auto' }} value="" onChange={e => handleLinkInvoice(inst.invoiceId, e.target.value)}>
                                                                                    <option value="">Link to {L.courseLower}…</option>
                                                                                    {studentBreakdown.courses.filter((x: any) => x.enrollmentId).map((x: any) => <option key={x.enrollmentId} value={x.enrollmentId}>{x.courseTitle} ({x.batchName})</option>)}
                                                                                </select>
                                                                            )}
                                                                        </td>
                                                                        <td style={{ whiteSpace: 'nowrap', color: '#475569' }}>
                                                                            {formatDate(inst.dueDate)}
                                                                            {inst.scheduledDueDate && inst.scheduledDueDate !== inst.dueDate && <div style={{ fontSize: '11px', color: '#B45309' }}>was {formatDate(inst.scheduledDueDate)}</div>}
                                                                        </td>
                                                                        <td style={{ color: '#64748B' }}>{inst.scheduledAmount > 0 ? formatMoney(inst.scheduledAmount, currency) : 'Added'}</td>
                                                                        <td style={{ fontWeight: 600 }}>
                                                                            {formatMoney(inst.amount, currency)}
                                                                            {inst.creditApplied > 0 && <div style={{ fontSize: '11px', color: '#1D4ED8', fontWeight: 500 }}>{formatMoney(inst.originalAmount, currency)} − {formatMoney(inst.creditApplied, currency)} credit</div>}
                                                                            {inst.carriedForward !== 0 && <div style={{ fontSize: '11px', color: '#B45309', fontWeight: 500 }}>{inst.carriedForward > 0 ? `Includes ${formatMoney(inst.carriedForward, currency)} carried forward` : `${formatMoney(-inst.carriedForward, currency)} moved to later installments`}</div>}
                                                                        </td>
                                                                        <td style={{ color: '#047857', fontWeight: 600 }}>{formatMoney(inst.paidAmount, currency)}</td>
                                                                        <td style={{ fontWeight: 700, color: instBal > 0 ? '#DC2626' : '#94A3B8' }}>{formatMoney(instBal, currency)}</td>
                                                                        <td>
                                                                            <span className={`badge ${({ paid: 'badge-success', overdue: 'badge-danger', failed: 'badge-danger', partially_paid: 'badge-primary' } as Record<string, string>)[inst.status] || 'badge-warning'}`}>
                                                                                {inst.status === 'paid' && inst.paidAmount === 0 ? (inst.creditApplied > 0 ? 'Covered by Credit' : 'Settled')
                                                                                    : ({ paid: 'Paid', partially_paid: 'Partially Paid', overdue: 'Overdue', verification_pending: 'Verification Pending', failed: 'Failed', pending: 'Pending' } as Record<string, string>)[inst.status]}
                                                                            </span>
                                                                            {inst.failedAttempt && <div style={{ fontSize: '11px', color: '#B91C1C' }}>{inst.failedAttempt.reason || 'Last attempt failed'}</div>}
                                                                        </td>
                                                                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                                                                <button
                                                                                    type="button"
                                                                                    className="btn-ghost"
                                                                                    style={{ padding: '4px 8px', fontSize: '11px', color: '#1E40AF', display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}
                                                                                    onClick={() => setViewingInstallmentInvoice({ inst, course: c, student: selectedStudent })}
                                                                                    title="View & Print Installment Invoice"
                                                                                >
                                                                                    <FileText size={11} /> Invoice
                                                                                </button>
                                                                                {!isSettled && canEdit ? (
                                                                                    <button
                                                                                        type="button"
                                                                                        className="btn-secondary"
                                                                                        style={{ padding: '4px 10px', fontSize: '11.5px', height: 'auto', fontWeight: 600 }}
                                                                                        onClick={() => {
                                                                                            setRecordingModal({
                                                                                                type: 'installment',
                                                                                                idempotencyKey: crypto.randomUUID(),
                                                                                                enrollmentId: c.enrollmentId,
                                                                                                courseTitle: c.courseTitle,
                                                                                                invoiceId: inst.invoiceId,
                                                                                                installmentDesignation: inst.designation,
                                                                                                balanceAmount: payable,
                                                                                                hasLaterInstallments: c.installments.some((x: any) => x.installmentNumber > inst.installmentNumber && Number(x.balanceAmount) > 0)
                                                                                            });
                                                                                            setOfflineAmount(String(payable));
                                                                                            setOfflineMethod('Cash');
                                                                                            setCheckoutOpen(false);
                                                                                            setOfflineReference(''); setPayTried(false);
                                                                                            setRecordError(null);
                                                                                        }}
                                                                                    >
                                                                                        Record Payment
                                                                                    </button>
                                                                                ) : (
                                                                                    inst.receiptNumber && (
                                                                                        <button
                                                                                            type="button"
                                                                                            className="btn-ghost"
                                                                                            style={{ padding: '4px 8px', fontSize: '11px', color: '#047857', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                                                                            onClick={() => printReceiptByNumber(inst.receiptNumber)}
                                                                                        >
                                                                                            <Download size={11} /> Receipt
                                                                                        </button>
                                                                                    )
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
                                        );
                                    })}
                                </div>

                                <StudentCreditPanel studentId={selectedStudent.studentId} courses={studentBreakdown.courses || []} canEdit={canEdit} currency={currency} version={creditVersion}
                                    onChanged={async message => { await loadBreakdownForStudent(selectedStudent.studentId); setCollectionNotice(message); }} />

                                {scheduleFor && (
                                    <ScheduleDialog enrollmentId={scheduleFor} canEdit={canEdit} currency={currency} onClose={() => setScheduleFor(null)}
                                        onChanged={async message => { await loadBreakdownForStudent(selectedStudent.studentId); setCollectionNotice(message); reloadOverdue(); }} />
                                )}
                                {planFor && (
                                    <CreatePlanDialog enrollmentId={planFor} creditBalance={studentBreakdown.creditBalance || 0} currency={currency} onClose={() => setPlanFor(null)}
                                        onCreated={async message => { setPlanFor(null); await loadBreakdownForStudent(selectedStudent.studentId); setCollectionNotice(message); }} />
                                )}

                                {/* Student Payment Receipts History & Verification */}
                                <div className="cs-card" style={{ padding: '20px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                                        <div>
                                            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--cs-text)' }}>Payment Receipts & Verification History</div>
                                            <div style={{ fontSize: '12px', color: 'var(--cs-text-secondary)' }}>All recorded payments for this {L.studentLower} with verification status</div>
                                        </div>
                                    </div>

                                    <table className="cs-table" style={{ width: '100%', fontSize: '12.5px' }}>
                                        <thead>
                                            <tr>
                                                <th>Date</th>
                                                <th>Receipt #</th>
                                                <th>Course / Installment</th>
                                                <th>Method</th>
                                                <th>Amount Paid</th>
                                                <th>Status</th>
                                                <th style={{ textAlign: 'right' }}>Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(!studentBreakdown.courses || studentBreakdown.courses.flatMap((c: any) => c.payments || []).length === 0) ? (
                                                <tr>
                                                    <td colSpan={7} style={{ textAlign: 'center', padding: '24px', color: 'var(--cs-text-secondary)', fontSize: '12.5px' }}>
                                                        No payment records found for this {L.studentLower}.
                                                    </td>
                                                </tr>
                                            ) : (
                                                studentBreakdown.courses.flatMap((c: any) => (c.payments || []).map((p: any) => ({ ...p, courseTitle: c.courseTitle }))).map((p: any) => (
                                                    <tr key={p.paymentId}>
                                                        <td style={{ whiteSpace: 'nowrap', color: '#475569' }}>{formatDate(p.paidAt)}</td>
                                                        <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{p.receiptNumber}</td>
                                                        <td>
                                                            <div style={{ fontWeight: 600, color: '#0F172A' }}>{formatFeeDesignation(p.designation, category)}</div>
                                                            <div style={{ fontSize: '11px', color: '#64748B' }}>{p.courseTitle} {p.invoiceNumber ? `• ${p.invoiceNumber}` : ''}</div>
                                                        </td>
                                                        <td><span className="badge badge-secondary">{p.paymentMethod || 'Cash'}</span></td>
                                                        <td style={{ fontWeight: 700, color: '#047857' }}>{formatMoney(p.amount, currency)}</td>
                                                        <td>
                                                            <span className={`badge ${['verified', 'reconciled'].includes(p.status) ? 'badge-success' : p.status === 'verification_pending' ? 'badge-warning' : ['rejected', 'refunded'].includes(p.status) ? 'badge-danger' : 'badge-primary'}`}>
                                                                {({ verified: 'Verified', reconciled: 'Verified', verification_pending: 'Awaiting Verification', rejected: 'Rejected', refunded: 'Refunded' } as Record<string, string>)[p.status] || 'Posted'}
                                                            </span>
                                                        </td>
                                                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                            <div style={{ display: 'inline-flex', gap: '6px' }}>
                                                                {['posted', 'verification_pending'].includes(p.status) && canEdit && (
                                                                    <button
                                                                        type="button"
                                                                        className="btn-secondary"
                                                                        style={{ padding: '3px 8px', fontSize: '11px', height: 'auto', color: '#047857' }}
                                                                        onClick={() => handleVerifyPayment(p.paymentId)}
                                                                    >
                                                                        Verify
                                                                    </button>
                                                                )}
                                                                {p.status === 'verification_pending' && canEdit && (
                                                                    <button
                                                                        type="button"
                                                                        className="btn-secondary"
                                                                        style={{ padding: '3px 8px', fontSize: '11px', height: 'auto', color: '#B91C1C' }}
                                                                        onClick={() => handleVerifyPayment(p.paymentId, 'reject')}
                                                                    >
                                                                        Reject
                                                                    </button>
                                                                )}
                                                                {!['verification_pending', 'rejected'].includes(p.status) && <button
                                                                    type="button"
                                                                    className="btn-ghost"
                                                                    style={{ padding: '3px 8px', fontSize: '11px', height: 'auto', color: '#1E40AF', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                                                                    onClick={() => printReceiptByNumber(p.receiptNumber)}
                                                                >
                                                                    <Printer size={12} /> Receipt
                                                                </button>}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </>
                        )}
                    </div>
                )}

                {(activeTab === 'transfers' || activeTab === 'overdue') ? null : !data ? <PageState error={error} /> : (
                    <>
                        {activeTab === 'plans' && (
                            <>
                                {/* 1. Fee Heads Section */}
                                <div className="cs-card" style={{ marginBottom: '24px' }}>
                                    <div style={{
                                        padding: '16px 20px',
                                        borderBottom: '1px solid var(--cs-border)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        flexWrap: 'wrap',
                                        gap: '12px'
                                    }}>
                                        <div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                <div className="section-title" style={{ fontSize: '15px', margin: 0 }}>Fee Heads</div>
                                                <span className="badge badge-primary" style={{ fontSize: '11px' }}>
                                                    {data.feeHeads.length} categories
                                                </span>
                                            </div>
                                            <div className="section-subtitle" style={{ marginTop: '2px' }}>
                                                Charge categories like tuition, admission, equipment, and costumes
                                            </div>
                                        </div>
                                        {canEdit && (
                                            <button
                                                type="button"
                                                className="btn-primary"
                                                onClick={openAddHead}
                                                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', padding: '6px 14px' }}
                                            >
                                                <Plus size={14} /> Add Fee Head
                                            </button>
                                        )}
                                    </div>

                                    <div style={{ overflowX: 'auto' }}>
                                        <table className="cs-table">
                                            <thead>
                                                <tr style={{ background: 'var(--cs-surface-2)' }}>
                                                    <th style={{ padding: '12px 18px' }}>Fee Head</th>
                                                    <th style={{ padding: '12px 18px' }}>Code</th>
                                                    <th style={{ padding: '12px 18px' }}>Type</th>
                                                    <th style={{ padding: '12px 18px' }}>Frequency</th>
                                                    <th style={{ padding: '12px 18px' }}>Status</th>
                                                    {canEdit && <th style={{ padding: '12px 18px', textAlign: 'right' }}>Action</th>}
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {data.feeHeads.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={canEdit ? 6 : 5} style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--cs-text-muted)' }}>
                                                            <Tag size={28} style={{ opacity: 0.5, marginBottom: '6px' }} />
                                                            <p style={{ margin: 0, fontSize: '13px' }}>No fee heads configured yet.</p>
                                                            {canEdit && (
                                                                <button type="button" className="btn-secondary" onClick={openAddHead} style={{ marginTop: '10px', fontSize: '12px' }}>
                                                                    <Plus size={13} /> Add First Fee Head
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    data.feeHeads.map(fh => {
                                                        const typeLabel = fh.feeType === 'one-time' ? 'One-Time' : fh.feeType === 'recurring' ? 'Recurring' : fh.frequency !== 'one-time' && fh.frequency !== 'once' ? 'Recurring' : 'Fixed';
                                                        return (
                                                            <tr key={fh.feeHeadId}>
                                                                <td style={{ padding: '12px 18px' }}>
                                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                                        <div style={{
                                                                            width: '28px', height: '28px', borderRadius: '6px',
                                                                            background: 'rgba(108,99,255,0.12)', color: 'var(--cs-primary)',
                                                                            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                                                                        }}>
                                                                            <Tag size={13} />
                                                                        </div>
                                                                        <div>
                                                                            <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--cs-text-primary)' }}>{fh.name}</div>
                                                                            {fh.description && <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}>{fh.description}</div>}
                                                                        </div>
                                                                    </div>
                                                                </td>
                                                                <td style={{ padding: '12px 18px' }}>
                                                                    <code style={{ fontSize: '12px', background: 'var(--cs-surface-2)', padding: '2px 8px', borderRadius: '6px', color: 'var(--cs-text-muted)' }}>
                                                                        {fh.code}
                                                                    </code>
                                                                </td>
                                                                <td style={{ padding: '12px 18px' }}>
                                                                    <span className={`badge ${typeLabel === 'Recurring' ? 'badge-primary' : 'badge-info'}`}>
                                                                        {typeLabel}
                                                                    </span>
                                                                </td>
                                                                <td style={{ padding: '12px 18px', color: 'var(--cs-text-secondary)', fontSize: '13px', textTransform: 'capitalize' }}>
                                                                    {fh.frequency}
                                                                </td>
                                                                <td style={{ padding: '12px 18px' }}>
                                                                    <span className={`badge ${fh.isActive ? 'badge-success' : 'badge-secondary'}`}>
                                                                        {fh.isActive ? 'Active' : 'Inactive'}
                                                                    </span>
                                                                </td>
                                                                {canEdit && (
                                                                    <td style={{ padding: '12px 18px', textAlign: 'right' }}>
                                                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                                                            <button
                                                                                type="button"
                                                                                className="btn-ghost"
                                                                                onClick={() => openEditHead(fh)}
                                                                                title="Edit Fee Head"
                                                                                style={{ padding: '4px 8px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--cs-primary)', background: 'rgba(108,99,255,0.08)', borderRadius: '5px' }}
                                                                            >
                                                                                <Pencil size={11} /> Edit
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                className="btn-ghost"
                                                                                onClick={() => toggleFeeHeadActive(fh)}
                                                                                title={fh.isActive ? 'Deactivate Fee Head' : 'Activate Fee Head'}
                                                                                style={{ padding: '4px 8px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px', color: fh.isActive ? '#D97706' : '#059669', background: fh.isActive ? 'rgba(245,158,11,0.1)' : 'rgba(16,185,129,0.1)', borderRadius: '5px' }}
                                                                            >
                                                                                <Power size={11} /> {fh.isActive ? 'Deactivate' : 'Activate'}
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                className="btn-ghost"
                                                                                disabled={Boolean(fh.inUse)}
                                                                                onClick={() => deleteFeeHead(fh)}
                                                                                title={fh.inUse ? 'Used in fee plans or invoices — deactivate instead' : 'Delete Fee Head'}
                                                                                style={{ padding: '4px 8px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px', color: fh.inUse ? 'var(--cs-text-muted)' : '#DC2626', background: fh.inUse ? 'var(--cs-surface-2)' : 'rgba(239,68,68,0.08)', borderRadius: '5px', opacity: fh.inUse ? 0.5 : 1, cursor: fh.inUse ? 'not-allowed' : 'pointer' }}
                                                                            >
                                                                                <Trash2 size={11} />
                                                                            </button>
                                                                        </div>
                                                                    </td>
                                                                )}
                                                            </tr>
                                                        );
                                                    })
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                {/* 2. Fee Plans Section */}
                                <div className="cs-card">
                                    <div style={{
                                        padding: '16px 20px',
                                        borderBottom: '1px solid var(--cs-border)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        flexWrap: 'wrap',
                                        gap: '12px'
                                    }}>
                                        <div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                <div className="section-title" style={{ fontSize: '15px', margin: 0 }}>Fee Plans</div>
                                                <span className="badge badge-primary" style={{ fontSize: '11px' }}>{data.feePlans.length} plans</span>
                                            </div>
                                            <div className="section-subtitle" style={{ marginTop: '2px' }}>
                                                Fee structures assigned to batches, courses, or individual students
                                            </div>
                                        </div>

                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                            {/* Navigation Arrow Buttons */}
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <button
                                                    type="button"
                                                    className="btn-ghost"
                                                    onClick={scrollPrev}
                                                    title="Previous card"
                                                    aria-label="Previous fee plan card"
                                                    style={{
                                                        width: '32px',
                                                        height: '32px',
                                                        padding: 0,
                                                        borderRadius: '6px',
                                                        border: '1px solid var(--cs-border)',
                                                        background: 'var(--cs-surface-2)',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        cursor: 'pointer',
                                                        color: '#6C63FF',
                                                        transition: 'all 0.15s ease'
                                                    }}
                                                    onMouseEnter={e => (e.currentTarget.style.background = 'rgba(108, 99, 255, 0.12)')}
                                                    onMouseLeave={e => (e.currentTarget.style.background = 'var(--cs-surface-2)')}
                                                >
                                                    <ChevronLeft size={16} />
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn-ghost"
                                                    onClick={scrollNext}
                                                    title="Next card"
                                                    aria-label="Next fee plan card"
                                                    style={{
                                                        width: '32px',
                                                        height: '32px',
                                                        padding: 0,
                                                        borderRadius: '6px',
                                                        border: '1px solid var(--cs-border)',
                                                        background: 'var(--cs-surface-2)',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        cursor: 'pointer',
                                                        color: '#6C63FF',
                                                        transition: 'all 0.15s ease'
                                                    }}
                                                    onMouseEnter={e => (e.currentTarget.style.background = 'rgba(108, 99, 255, 0.12)')}
                                                    onMouseLeave={e => (e.currentTarget.style.background = 'var(--cs-surface-2)')}
                                                >
                                                    <ChevronRight size={16} />
                                                </button>
                                            </div>

                                            {canEdit && (
                                                <button
                                                    type="button"
                                                    className="btn-primary"
                                                    onClick={openAddPlan}
                                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', padding: '6px 14px' }}
                                                >
                                                    <Plus size={14} /> Create Fee Plan
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Plan Cards Carousel Slider */}
                                    <div style={{ position: 'relative', padding: '16px 12px' }}>
                                        {data.feePlans.length === 0 ? (
                                            <div style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--cs-text-muted)' }}>
                                                <Layers size={32} style={{ opacity: 0.5, marginBottom: '8px' }} />
                                                <p style={{ margin: '0 0 12px 0', fontSize: '13px' }}>No fee plans configured yet.</p>
                                                {canEdit && (
                                                    <button type="button" className="btn-primary" onClick={openAddPlan} style={{ fontSize: '13px', padding: '6px 14px' }}>
                                                        <Plus size={14} /> Create First Fee Plan
                                                    </button>
                                                )}
                                            </div>
                                        ) : (
                                            <>
                                                {/* Floating Left Arrow */}
                                                <button
                                                    type="button"
                                                    onClick={scrollPrev}
                                                    title="Previous card"
                                                    aria-label="Previous fee plan card"
                                                    style={{
                                                        position: 'absolute',
                                                        left: '4px',
                                                        top: '50%',
                                                        transform: 'translateY(-50%)',
                                                        zIndex: 10,
                                                        width: '34px',
                                                        height: '34px',
                                                        borderRadius: '50%',
                                                        background: 'var(--cs-surface, #ffffff)',
                                                        border: '1px solid var(--cs-border)',
                                                        boxShadow: '0 3px 10px rgba(0, 0, 0, 0.12)',
                                                        color: '#6C63FF',
                                                        cursor: 'pointer',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        transition: 'all 0.2s ease'
                                                    }}
                                                    onMouseEnter={e => {
                                                        e.currentTarget.style.transform = 'translateY(-50%) scale(1.08)';
                                                        e.currentTarget.style.background = 'rgba(108, 99, 255, 0.08)';
                                                    }}
                                                    onMouseLeave={e => {
                                                        e.currentTarget.style.transform = 'translateY(-50%) scale(1)';
                                                        e.currentTarget.style.background = 'var(--cs-surface, #ffffff)';
                                                    }}
                                                >
                                                    <ChevronLeft size={18} />
                                                </button>

                                                {/* Slider Track */}
                                                <div
                                                    ref={sliderRef}
                                                    style={{
                                                        display: 'flex',
                                                        gap: '16px',
                                                        overflowX: 'auto',
                                                        scrollBehavior: 'smooth',
                                                        scrollbarWidth: 'none',
                                                        msOverflowStyle: 'none',
                                                        padding: '4px 28px',
                                                        scrollSnapType: 'x mandatory'
                                                    }}
                                                >
                                                    {data.feePlans.map(fp => {
                                                        const subtotal = fp.items.reduce((sum, it) => sum + Number(it.amount || 0), 0);
                                                        const isFlatDisc = fp.discountType === 'flat' && Number(fp.discountAmount || 0) > 0;
                                                        const hasDisc = isFlatDisc || fp.discountPercent > 0;
                                                        const finalTotal = isFlatDisc
                                                            ? Math.max(0, subtotal - Number(fp.discountAmount || 0))
                                                            : (fp.discountPercent > 0 ? Math.round(subtotal * (1 - fp.discountPercent / 100)) : subtotal);

                                                        return (
                                                            <div
                                                                key={fp.planId}
                                                                style={{
                                                                    flex: '0 0 calc(33.333% - 12px)',
                                                                    minWidth: '280px',
                                                                    maxWidth: '380px',
                                                                    scrollSnapAlign: 'start',
                                                                    background: 'var(--cs-surface)',
                                                                    border: '1px solid var(--cs-border)',
                                                                    borderRadius: '12px',
                                                                    padding: '16px 18px',
                                                                    display: 'flex',
                                                                    flexDirection: 'column',
                                                                    justifyContent: 'space-between',
                                                                    boxShadow: '0 1px 4px rgba(0,0,0,0.03)',
                                                                    position: 'relative'
                                                                }}
                                                            >
                                                                {/* Card Header */}
                                                                <div>
                                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                                                                        <div style={{ flex: 1, minWidth: 0 }}>
                                                                            <div style={{
                                                                                fontWeight: 700,
                                                                                fontSize: '14px',
                                                                                color: 'var(--cs-text-primary)',
                                                                                fontFamily: "'Plus Jakarta Sans', sans-serif",
                                                                                lineHeight: 1.3
                                                                            }}>
                                                                                {fp.name}
                                                                            </div>
                                                                            <div style={{
                                                                                fontSize: '11px',
                                                                                color: 'var(--cs-text-muted)',
                                                                                marginTop: '3px',
                                                                                display: 'flex',
                                                                                alignItems: 'center',
                                                                                gap: '4px'
                                                                            }}>
                                                                                <Users size={11} color="var(--cs-text-muted)" />
                                                                                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                                    {fp.appliedTo}
                                                                                </span>
                                                                            </div>
                                                                        </div>

                                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                                                                            {isFlatDisc ? (
                                                                                <span className="badge badge-warning" style={{ fontSize: '10px', fontWeight: 700, padding: '2px 6px' }}>
                                                                                    {formatMoney(Number(fp.discountAmount || 0), currency)} off
                                                                                </span>
                                                                            ) : fp.discountPercent > 0 && (
                                                                                <span className="badge badge-warning" style={{ fontSize: '10px', fontWeight: 700, padding: '2px 6px' }}>
                                                                                    <Percent size={9} /> {fp.discountPercent}%
                                                                                </span>
                                                                            )}
                                                                            <span className={`badge ${fp.isActive ? 'badge-success' : 'badge-secondary'}`} style={{ fontSize: '10px', padding: '2px 6px' }}>
                                                                                {fp.isActive ? 'Active' : 'Inactive'}
                                                                            </span>
                                                                            {canEdit && (
                                                                                <>
                                                                                    <button
                                                                                        type="button"
                                                                                        className="btn-ghost"
                                                                                        onClick={(e) => { e.stopPropagation(); toggleFeePlanActive(fp); }}
                                                                                        title={fp.isActive ? `Deactivate ${fp.name}` : `Activate ${fp.name}`}
                                                                                        style={{
                                                                                            width: '26px', height: '26px', padding: 0, borderRadius: '6px', cursor: 'pointer',
                                                                                            color: fp.isActive ? '#D97706' : '#059669',
                                                                                            background: fp.isActive ? 'rgba(245, 158, 11, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                                                                                            border: fp.isActive ? '1px solid rgba(245, 158, 11, 0.25)' : '1px solid rgba(16, 185, 129, 0.25)',
                                                                                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center'
                                                                                        }}
                                                                                    >
                                                                                        <Power size={11} />
                                                                                    </button>
                                                                                    <button
                                                                                        type="button"
                                                                                        className="btn-ghost"
                                                                                        onClick={(e) => { e.stopPropagation(); startEditPlan(fp); }}
                                                                                        title={`Edit ${fp.name}`}
                                                                                        style={{
                                                                                            width: '26px',
                                                                                            height: '26px',
                                                                                            padding: 0,
                                                                                            borderRadius: '6px',
                                                                                            cursor: 'pointer',
                                                                                            color: '#6C63FF',
                                                                                            background: 'rgba(108, 99, 255, 0.08)',
                                                                                            border: '1px solid rgba(108, 99, 255, 0.25)',
                                                                                            display: 'inline-flex',
                                                                                            alignItems: 'center',
                                                                                            justifyContent: 'center'
                                                                                        }}
                                                                                        aria-label={`Edit ${fp.name}`}
                                                                                    >
                                                                                        <Pencil size={11} />
                                                                                    </button>
                                                                                </>
                                                                            )}
                                                                        </div>
                                                                    </div>

                                                                    {/* Fee Heads Breakdown */}
                                                                    <div style={{
                                                                        background: 'var(--cs-surface-2)',
                                                                        border: '1px solid var(--cs-border)',
                                                                        borderRadius: '8px',
                                                                        padding: '10px 12px',
                                                                        marginTop: '12px',
                                                                        marginBottom: '12px',
                                                                        display: 'flex',
                                                                        flexDirection: 'column',
                                                                        gap: '6px'
                                                                    }}>
                                                                        {fp.items.length === 0 ? (
                                                                            <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', textAlign: 'center', padding: '2px 0' }}>
                                                                                No fee heads configured
                                                                            </div>
                                                                        ) : (
                                                                            fp.items.map(item => (
                                                                                <div key={item.feeHeadId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
                                                                                    <span style={{ color: 'var(--cs-text-secondary)', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                                                                                        <Tag size={11} color="var(--cs-primary)" />
                                                                                        {item.name}
                                                                                    </span>
                                                                                    <span style={{ fontWeight: 600, color: 'var(--cs-text-primary)', fontSize: '12px' }}>
                                                                                        {formatMoney(item.amount, currency)}
                                                                                    </span>
                                                                                </div>
                                                                            ))
                                                                        )}
                                                                    </div>
                                                                </div>

                                                                {/* Card Footer: Total Cost */}
                                                                <div>
                                                                    <div style={{
                                                                        borderTop: '1px solid var(--cs-border)',
                                                                        paddingTop: '10px',
                                                                        display: 'flex',
                                                                        justifyContent: 'space-between',
                                                                        alignItems: 'baseline'
                                                                    }}>
                                                                        <div>
                                                                            <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600, color: 'var(--cs-text-muted)' }}>
                                                                                {hasDisc ? 'Total (Discounted)' : 'Total Fee'}
                                                                            </div>
                                                                            {hasDisc && (
                                                                                <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', textDecoration: 'line-through' }}>
                                                                                    {formatMoney(subtotal, currency)}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                        <div style={{
                                                                            fontSize: '16px',
                                                                            fontWeight: 800,
                                                                            color: '#6C63FF',
                                                                            fontFamily: "'Plus Jakarta Sans', sans-serif"
                                                                        }}>
                                                                            {formatMoney(finalTotal, currency)}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>

                                                {/* Floating Right Arrow */}
                                                <button
                                                    type="button"
                                                    onClick={scrollNext}
                                                    title="Next card"
                                                    aria-label="Next fee plan card"
                                                    style={{
                                                        position: 'absolute',
                                                        right: '4px',
                                                        top: '50%',
                                                        transform: 'translateY(-50%)',
                                                        zIndex: 10,
                                                        width: '34px',
                                                        height: '34px',
                                                        borderRadius: '50%',
                                                        background: 'var(--cs-surface, #ffffff)',
                                                        border: '1px solid var(--cs-border)',
                                                        boxShadow: '0 3px 10px rgba(0, 0, 0, 0.12)',
                                                        color: '#6C63FF',
                                                        cursor: 'pointer',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        transition: 'all 0.2s ease'
                                                    }}
                                                    onMouseEnter={e => {
                                                        e.currentTarget.style.transform = 'translateY(-50%) scale(1.08)';
                                                        e.currentTarget.style.background = 'rgba(108, 99, 255, 0.08)';
                                                    }}
                                                    onMouseLeave={e => {
                                                        e.currentTarget.style.transform = 'translateY(-50%) scale(1)';
                                                        e.currentTarget.style.background = 'var(--cs-surface, #ffffff)';
                                                    }}
                                                >
                                                    <ChevronRight size={18} />
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </>
                        )}
                    </>
                )}

                {activeTab === 'overdue' && (
                    !overdueData ? <PageState error={overdueError} /> : (
                        <div>
                            {/* Overdue KPI Cards */}
                            {(() => {
                                const normalizeOverdueItem = (raw: OverdueItem | Record<string, unknown>): OverdueItem => {
                                    const r = raw as Record<string, unknown>;
                                    return {
                                        invoice_id: String(r.invoice_id ?? r.invoiceId ?? ''),
                                        invoice_number: String(r.invoice_number ?? r.invoiceNumber ?? ''),
                                        student_id: String(r.student_id ?? r.studentId ?? ''),
                                        student_name: String(r.student_name ?? r.studentName ?? ''),
                                        student_email: (r.student_email ?? r.studentEmail) as string | undefined,
                                        student_phone: (r.student_phone ?? r.studentPhone) as string | undefined,
                                        branch_id: (r.branch_id ?? r.branchId) as string | undefined,
                                        branch_name: (r.branch_name ?? r.branchName) as string | undefined,
                                        course_id: (r.course_id ?? r.courseId) as string | undefined,
                                        course_name: (r.course_name ?? r.courseName) as string | undefined,
                                        batch_id: (r.batch_id ?? r.batchId) as string | undefined,
                                        batch_name: (r.batch_name ?? r.batchName) as string | undefined,
                                        billing_period: String(r.billing_period ?? r.billingPeriod ?? ''),
                                        designation: String(r.designation ?? ''),
                                        original_amount: Number(r.original_amount ?? r.originalAmount ?? 0),
                                        late_fee_amount: Number(r.late_fee_amount ?? r.lateFeeAmount ?? 0),
                                        paid_amount: Number(r.paid_amount ?? r.paidAmount ?? 0),
                                        balance_amount: Number(r.balance_amount ?? r.balanceAmount ?? 0),
                                        due_date: String(r.due_date ?? r.dueDate ?? ''),
                                        days_overdue: Math.max(Number(r.days_overdue ?? r.daysOverdue ?? 0), daysSince(String(r.due_date ?? r.dueDate ?? ''))),
                                        overdue_status: (r.overdue_status ?? r.overdueStatus ?? 'overdue') as OverdueItem['overdue_status'],
                                        status: String(r.status ?? ''),
                                        waived_reason: (r.waived_reason ?? r.waivedReason) as string | null | undefined,
                                        waived_at: (r.waived_at ?? r.waivedAt) as string | null | undefined,
                                    };
                                };
                                const overdueList = (overdueData?.items || []).map(normalizeOverdueItem).filter(item => {
                                    if (selectedBranch && item.branch_id !== selectedBranch) return false;
                                    if (selectedCourse && item.course_id !== selectedCourse) return false;
                                    if (selectedBatch && item.batch_id !== selectedBatch) return false;
                                    if (minDaysFilter && item.days_overdue < Number(minDaysFilter)) return false;
                                    if (overdueSearch.trim()) {
                                        const q = overdueSearch.toLowerCase();
                                        return (item.student_name || '').toLowerCase().includes(q) ||
                                            (item.invoice_number || '').toLowerCase().includes(q) ||
                                            Boolean(item.student_phone && item.student_phone.includes(q));
                                    }
                                    return true;
                                });

                                const totalOverdue = overdueList.reduce((acc, i) => acc + (Number(i.balance_amount) || 0), 0);
                                const totalLateFees = overdueList.reduce((acc, i) => acc + (Number(i.late_fee_amount) || 0), 0);
                                const inGraceCount = overdueList.filter(i => i.overdue_status === 'in_grace').length;
                                const waivedCount = overdueList.filter(i => i.overdue_status === 'waived').length;
                                const overdueTotalPages = Math.max(1, Math.ceil(overdueList.length / OVERDUE_PAGE_SIZE));
                                const safeOverduePage = Math.min(overduePage, overdueTotalPages);
                                const pagedOverdueList = overdueList.slice((safeOverduePage - 1) * OVERDUE_PAGE_SIZE, safeOverduePage * OVERDUE_PAGE_SIZE);

                                return (
                                    <>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '20px' }}>
                                            <div className="cs-card" style={{ padding: '20px' }}>
                                                <div style={{ fontSize: '24px', fontWeight: 800, color: '#EF4444', fontFamily: "'Plus Jakarta Sans', sans-serif", marginBottom: '4px' }}>
                                                    {formatMoney(totalOverdue, currency)}
                                                </div>
                                                <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)', fontWeight: 600 }}>Total overdue</div>
                                                <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', marginTop: '4px' }}>Across {overdueList.length} unpaid installment{overdueList.length === 1 ? '' : 's'}</div>
                                            </div>

                                            <div className="cs-card" style={{ padding: '20px' }}>
                                                <div style={{ fontSize: '24px', fontWeight: 800, color: '#6C63FF', fontFamily: "'Plus Jakarta Sans', sans-serif", marginBottom: '4px' }}>
                                                    {overdueList.length}
                                                </div>
                                                <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)', fontWeight: 600 }}>Installments to follow up</div>
                                                <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', marginTop: '4px' }}>Past their due date and not fully paid</div>
                                            </div>

                                            <div className="cs-card" style={{ padding: '20px' }}>
                                                <div style={{ fontSize: '24px', fontWeight: 800, color: '#F59E0B', fontFamily: "'Plus Jakarta Sans', sans-serif", marginBottom: '4px' }}>
                                                    {formatMoney(totalLateFees, currency)}
                                                </div>
                                                <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)', fontWeight: 600 }}>Late fees added</div>
                                                <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', marginTop: '4px' }}>Added after the grace days</div>
                                            </div>

                                            <div className="cs-card" style={{ padding: '20px' }}>
                                                <div style={{ fontSize: '24px', fontWeight: 800, color: '#10B981', fontFamily: "'Plus Jakarta Sans', sans-serif", marginBottom: '4px' }}>
                                                    {inGraceCount}
                                                </div>
                                                <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)', fontWeight: 600 }}>In grace period</div>
                                                <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', marginTop: '4px' }}>No late fee yet · {waivedCount} waived</div>
                                            </div>
                                        </div>

                                        {/* Filter Bar & Action Card */}
                                        <div className="cs-card" style={{ marginBottom: '20px' }}>
                                            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--cs-border)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', borderRadius: '10px', padding: '0 12px', height: '38px', flex: '1 1 260px', minWidth: '220px' }}>
                                                        <Search size={14} color="var(--cs-text-muted)" style={{ flexShrink: 0 }} />
                                                        <input
                                                            placeholder={`Search ${L.studentLower}, invoice, phone...`}
                                                            style={{ background: 'none', border: 'none', outline: 'none', padding: 0, height: '100%', width: '100%', fontSize: '13px', color: 'var(--cs-text-primary)' }}
                                                            value={overdueSearch}
                                                            onChange={e => setOverdueSearch(e.target.value)}
                                                        />
                                                    </div>

                                                    {canEdit && (
                                                        <button
                                                            type="button"
                                                            className="btn-secondary"
                                                            onClick={handleRecalculate}
                                                            title="Recounts days overdue and adds late fees where the grace days have passed"
                                                            disabled={recalculating}
                                                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', height: '38px', padding: '0 14px', whiteSpace: 'nowrap', flexShrink: 0 }}
                                                        >
                                                            <RefreshCw size={13} className={recalculating ? 'spin' : ''} />
                                                            {recalculating ? 'Updating…' : 'Update late fees'}
                                                        </button>
                                                    )}
                                                </div>

                                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' }}>
                                                    {!branchScoped && branches && branches.length > 1 && (
                                                        <select
                                                            className="cs-input"
                                                            style={{ width: '100%', padding: '0 12px', fontSize: '12.5px', height: '38px', borderRadius: '10px' }}
                                                            value={selectedBranch}
                                                            onChange={e => setSelectedBranch(e.target.value)}
                                                        >
                                                            <option value="">All Branches</option>
                                                            {branches.map(b => (
                                                                <option key={b.branchId} value={b.branchId}>{b.name}</option>
                                                            ))}
                                                        </select>
                                                    )}

                                                    {courses && courses.length > 0 && (
                                                        <select
                                                            className="cs-input"
                                                            style={{ width: '100%', padding: '0 12px', fontSize: '12.5px', height: '38px', borderRadius: '10px' }}
                                                            value={selectedCourse}
                                                            onChange={e => setSelectedCourse(e.target.value)}
                                                        >
                                                            <option value="">All {L.courses}</option>
                                                            {courses.map(c => (
                                                                <option key={c.courseId} value={c.courseId}>{c.title}</option>
                                                            ))}
                                                        </select>
                                                    )}

                                                    {batches && batches.length > 0 && (
                                                        <select
                                                            className="cs-input"
                                                            style={{ width: '100%', padding: '0 12px', fontSize: '12.5px', height: '38px', borderRadius: '10px' }}
                                                            value={selectedBatch}
                                                            onChange={e => setSelectedBatch(e.target.value)}
                                                        >
                                                            <option value="">All {L.batches}</option>
                                                            {batches
                                                                .filter(b => !selectedCourse || b.courseId === selectedCourse)
                                                                .map(b => (
                                                                    <option key={b.batchId} value={b.batchId}>{b.name}</option>
                                                                ))}
                                                        </select>
                                                    )}

                                                    <select
                                                        className="cs-input"
                                                        style={{ width: '100%', padding: '0 12px', fontSize: '12.5px', height: '38px', borderRadius: '10px' }}
                                                        value={minDaysFilter}
                                                        onChange={e => setMinDaysFilter(e.target.value)}
                                                    >
                                                        <option value="">Any Overdue Days</option>
                                                        <option value="1">1+ days</option>
                                                        <option value="7">7+ days</option>
                                                        <option value="15">15+ days</option>
                                                        <option value="30">30+ days</option>
                                                        <option value="60">60+ days</option>
                                                    </select>
                                                </div>
                                            </div>

                                            {/* Overdue Invoices Table */}
                                            <div style={{ width: '100%' }}>
                                                <table className="cs-table" style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse' }}>
                                                    <thead>
                                                        <tr style={{ background: 'var(--cs-surface-2)' }}>
                                                            <th style={{ width: '122px', padding: '12px 8px 12px 14px', textAlign: 'left', whiteSpace: 'normal', lineHeight: 1.25 }}>Invoice #</th>
                                                            <th style={{ width: '17%', padding: '12px 8px', textAlign: 'left', whiteSpace: 'normal', lineHeight: 1.25 }}>{L.student}</th>
                                                            <th style={{ padding: '12px 8px', textAlign: 'left', whiteSpace: 'normal', lineHeight: 1.25 }}>Branch / {L.batch}</th>
                                                            <th style={{ width: '92px', padding: '12px 8px', textAlign: 'left', whiteSpace: 'normal', lineHeight: 1.25 }}>Due Date</th>
                                                            <th style={{ width: '74px', padding: '12px 8px', textAlign: 'center', whiteSpace: 'normal', lineHeight: 1.25 }}>Days Overdue</th>
                                                            <th style={{ width: '84px', padding: '12px 8px', textAlign: 'right', whiteSpace: 'normal', lineHeight: 1.25 }}>{L.tuitionFee}</th>
                                                            <th style={{ width: '72px', padding: '12px 8px', textAlign: 'right', whiteSpace: 'normal', lineHeight: 1.25 }}>Late Fee</th>
                                                            <th style={{ width: '88px', padding: '12px 8px', textAlign: 'right', whiteSpace: 'normal', lineHeight: 1.25 }}>Balance Due</th>
                                                            <th style={{ width: '86px', padding: '12px 8px', textAlign: 'center', whiteSpace: 'normal', lineHeight: 1.25 }}>Status</th>
                                                            {canEdit && <th style={{ width: '86px', padding: '12px 14px 12px 8px', textAlign: 'right', whiteSpace: 'normal', lineHeight: 1.25 }}>Actions</th>}
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {overdueList.length === 0 ? (
                                                            <tr>
                                                                <td colSpan={canEdit ? 10 : 9} style={{ textAlign: 'center', padding: '40px 16px', color: 'var(--cs-text-muted)' }}>
                                                                    <AlertCircle size={32} style={{ opacity: 0.4, marginBottom: '8px', color: '#10B981' }} />
                                                                    <p style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: 'var(--cs-text-primary)' }}>No overdue fee invoices</p>
                                                                    <p style={{ margin: '4px 0 0', fontSize: '12px' }}>All active {L.studentLower} {L.tuitionFee.toLowerCase()} invoices are settled or within their payment grace periods.</p>
                                                                </td>
                                                            </tr>
                                                        ) : (
                                                            pagedOverdueList.map(inv => {
                                                                const hasLateFee = Number(inv.late_fee_amount || 0) > 0;
                                                                const cleanDesignation = inv.designation ? formatFeeDesignation(inv.designation.replace(/\s*\(undefined\)/gi, ''), category) : '';
                                                                return (
                                                                    <tr key={inv.invoice_id}>
                                                                        <td style={{ padding: '10px 8px 10px 14px', verticalAlign: 'middle', textAlign: 'left' }}>
                                                                            <code style={{ fontSize: '10.5px', background: 'var(--cs-surface-2)', padding: '2px 5px', borderRadius: '4px', color: '#8B85FF', display: 'inline-block', maxWidth: '100%', overflowWrap: 'anywhere', whiteSpace: 'normal' }}>
                                                                                {inv.invoice_number}
                                                                            </code>
                                                                        </td>
                                                                        <td style={{ padding: '10px 8px', verticalAlign: 'middle', textAlign: 'left' }}>
                                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                                                                <div className="avatar-placeholder" style={{ width: 28, height: 28, fontSize: '11px', flexShrink: 0 }}>
                                                                                    {initials(inv.student_name)}
                                                                                </div>
                                                                                <div style={{ minWidth: 0, flex: 1 }}>
                                                                                    <div style={{ fontWeight: 600, fontSize: '12.5px', color: 'var(--cs-text-primary)', overflowWrap: 'anywhere', lineHeight: 1.25 }}>{inv.student_name || '—'}</div>
                                                                                    {inv.student_phone && (
                                                                                        <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', overflowWrap: 'anywhere' }}>{inv.student_phone}</div>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                        </td>
                                                                        <td style={{ padding: '10px 8px', verticalAlign: 'middle', textAlign: 'left' }}>
                                                                            <div style={{ fontSize: '12px', fontWeight: 500, overflowWrap: 'anywhere' }}>{inv.branch_name || '—'}</div>
                                                                            <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', overflowWrap: 'anywhere', lineHeight: 1.3 }}>
                                                                                {inv.course_name ? `${inv.course_name}${inv.batch_name ? ` • ${inv.batch_name}` : ''}` : cleanDesignation}
                                                                            </div>
                                                                        </td>
                                                                        <td style={{ padding: '10px 8px', verticalAlign: 'middle', textAlign: 'left', fontSize: '12px', whiteSpace: 'normal', lineHeight: 1.25 }}>
                                                                            {formatDate(inv.due_date)}
                                                                        </td>
                                                                        <td style={{ padding: '10px 8px', verticalAlign: 'middle', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                                            {inv.days_overdue > 0 ? (
                                                                                <span style={{ fontWeight: 700, color: '#EF4444', fontSize: '12px' }}>
                                                                                    {inv.days_overdue} day{inv.days_overdue === 1 ? '' : 's'}
                                                                                </span>
                                                                            ) : (
                                                                                <span style={{ color: 'var(--cs-text-muted)', fontSize: '12px' }}>Due today</span>
                                                                            )}
                                                                        </td>
                                                                        <td style={{ padding: '10px 8px', verticalAlign: 'middle', textAlign: 'right', fontSize: '12.5px', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                                                            {formatMoney(inv.original_amount, currency)}
                                                                        </td>
                                                                        <td style={{ padding: '10px 8px', verticalAlign: 'middle', textAlign: 'right', fontSize: '12.5px', whiteSpace: 'nowrap' }}>
                                                                            {hasLateFee ? (
                                                                                <span style={{ color: '#EF4444', fontWeight: 700 }}>
                                                                                    +{formatMoney(inv.late_fee_amount, currency)}
                                                                                </span>
                                                                            ) : (
                                                                                <span style={{ color: 'var(--cs-text-muted)' }}>₹0</span>
                                                                            )}
                                                                        </td>
                                                                        <td style={{ padding: '10px 8px', verticalAlign: 'middle', textAlign: 'right', fontSize: '12.5px', fontWeight: 800, color: '#EF4444', whiteSpace: 'nowrap' }}>
                                                                            {formatMoney(inv.balance_amount, currency)}
                                                                        </td>
                                                                        <td style={{ padding: '10px 8px', textAlign: 'center', verticalAlign: 'middle' }}>
                                                                            {inv.overdue_status === 'waived' ? (
                                                                                <span className="badge badge-secondary" title={inv.waived_reason ? `Reason: ${inv.waived_reason}` : 'Waived'}>
                                                                                    Waived
                                                                                </span>
                                                                            ) : inv.overdue_status === 'in_grace' ? (
                                                                                <span className="badge badge-warning">
                                                                                    In Grace
                                                                                </span>
                                                                            ) : (
                                                                                <span className="badge badge-danger">
                                                                                    Overdue
                                                                                </span>
                                                                            )}
                                                                        </td>
                                                                        {canEdit && (
                                                                            <td style={{ padding: '10px 14px 10px 8px', textAlign: 'right', verticalAlign: 'middle' }}>
                                                                                <button
                                                                                    type="button"
                                                                                    className="btn-primary"
                                                                                    onClick={() => { setActiveTab('collection'); loadBreakdownForStudent(inv.student_id); }}
                                                                                    title={`Open ${inv.student_name}'s fees to record a payment`}
                                                                                    style={{ fontSize: '11.5px', padding: '5px 12px', marginBottom: hasLateFee ? '6px' : 0 }}
                                                                                >
                                                                                    Collect
                                                                                </button>
                                                                                {hasLateFee && (
                                                                                    <button
                                                                                        type="button"
                                                                                        className="btn-secondary"
                                                                                        onClick={() => {
                                                                                            setWaivingInvoice(inv);
                                                                                            setWaiveReason('');
                                                                                            setWaiveError(null);
                                                                                        }}
                                                                                        style={{ fontSize: '11px', padding: '4px 8px', color: '#EF4444', borderColor: 'rgba(239, 68, 68, 0.3)', whiteSpace: 'normal', lineHeight: 1.2 }}
                                                                                    >
                                                                                        Waive Late Fee
                                                                                    </button>
                                                                                )}
                                                                            </td>
                                                                        )}
                                                                    </tr>
                                                                );
                                                            })
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>
                                            <Pagination
                                                currentPage={safeOverduePage}
                                                totalItems={overdueList.length}
                                                pageSize={OVERDUE_PAGE_SIZE}
                                                onPageChange={setOverduePage}
                                                recordLabel="overdue invoices"
                                            />
                                        </div>
                                    </>
                                );
                            })()}
                        </div>
                    )
                )}
            </div>

            {/* --- Modals --- */}

            {/* 1. Add / Edit Fee Head Modal */}
            {headModalMode && (
                <Modal
                    title={headModalMode === 'create' ? 'Add New Fee Head' : `Edit Fee Head: ${headForm.name}`}
                    onClose={() => setHeadModalMode(null)}
                >
                    <form onSubmit={submitHeadForm} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        <div>
                            <label className="cs-label">Fee Head Name *</label>
                            <input
                                className="cs-input"
                                required
                                placeholder="e.g. Monthly Tuition, Costume & Stage, Exam Fee"
                                maxLength={150}
                                value={headForm.name}
                                onChange={e => setHeadForm({ ...headForm, name: e.target.value })}
                                aria-invalid={Boolean(headErrors.name)}
                            />
                            <FieldError message={headErrors.name} />
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                            <div>
                                <label className="cs-label">Code *</label>
                                <input
                                    className="cs-input"
                                    required
                                    placeholder="e.g. FH-TUI, FH-ADM"
                                    maxLength={headOriginalCode && headOriginalCode.length > 20 ? headOriginalCode.length : 20}
                                    value={headForm.code}
                                    onChange={e => setHeadForm({ ...headForm, code: e.target.value.toUpperCase() })}
                                    aria-invalid={Boolean(headErrors.code)}
                                />
                                <FieldError message={headErrors.code} />
                            </div>
                            <div>
                                <label className="cs-label">Fee Type *</label>
                                <select
                                    className="cs-input"
                                    value={headForm.feeType}
                                    onChange={e => setHeadForm({ ...headForm, feeType: e.target.value })}
                                >
                                    <option value="fixed">Fixed</option>
                                    <option value="one-time">One-Time</option>
                                    <option value="recurring">Recurring</option>
                                </select>
                            </div>
                            <div>
                                <label className="cs-label">Frequency *</label>
                                <select
                                    className="cs-input"
                                    value={headForm.frequency}
                                    onChange={e => setHeadForm({ ...headForm, frequency: e.target.value })}
                                >
                                    <option value="one-time">One-Time</option>
                                    <option value="once">Once</option>
                                    <option value="monthly">Monthly</option>
                                    <option value="quarterly">Quarterly</option>
                                    <option value="half-yearly">Half-Yearly</option>
                                    <option value="yearly">Yearly</option>
                                    <option value="per-exam">Per Exam</option>
                                    <option value="term">Term / Semester</option>
                                    <option value="annual">Annual</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="cs-label">Description</label>
                            <input
                                className="cs-input"
                                placeholder="Optional notes about when this fee applies"
                                maxLength={500}
                                value={headForm.description}
                                onChange={e => setHeadForm({ ...headForm, description: e.target.value })}
                                aria-invalid={Boolean(headErrors.description)}
                            />
                            <FieldError message={headErrors.description} />
                        </div>

                        {branches && branches.length > 0 && (
                            <div>
                                <label className="cs-label">Applicable Branches (leave unchecked for all branches)</label>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
                                    {branches.map(b => {
                                        const checked = headForm.branchIds.includes(b.branchId);
                                        return (
                                            <label key={b.branchId} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--cs-border)', background: checked ? 'rgba(108,99,255,0.08)' : 'var(--cs-surface-2)', cursor: 'pointer' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={e => {
                                                        const next = e.target.checked
                                                            ? [...headForm.branchIds, b.branchId]
                                                            : headForm.branchIds.filter(id => id !== b.branchId);
                                                        setHeadForm({ ...headForm, branchIds: next });
                                                    }}
                                                />
                                                <span>{b.name}</span>
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <div>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600, color: 'var(--cs-text-primary)' }}>
                                <input
                                    type="checkbox"
                                    checked={headForm.isActive}
                                    onChange={e => setHeadForm({ ...headForm, isActive: e.target.checked })}
                                />
                                <span>Active (Available to include in Fee Plans)</span>
                            </label>
                        </div>

                        {modalError && (
                            <div style={{ color: 'var(--cs-danger)', fontSize: '13px' }}>
                                {modalError}
                            </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setHeadModalMode(null)}
                                disabled={saving}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="btn-primary"
                                disabled={saving}
                                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                            >
                                <Check size={14} />
                                {saving ? 'Saving…' : headModalMode === 'create' ? 'Create Fee Head' : 'Save Changes'}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* 2. Create Fee Plan Modal */}
            {showAddPlan && (
                <Modal title="Create New Fee Plan" onClose={() => setShowAddPlan(false)} maxWidth="920px">
                    <form onSubmit={submitAddPlan} className="space-y-4">
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                            {/* Left Column: Plan Details & Schedule */}
                            <div className="lg:col-span-7 flex flex-col gap-3.5">
                                <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-3">
                                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                        Plan &amp; Eligibility
                                    </div>
                                    <div>
                                        <label className="cs-label">Plan Name *</label>
                                        <input
                                            className="cs-input"
                                            style={{ background: '#fff' }}
                                            required
                                            placeholder={category === 'sports' ? 'e.g. Football Pro Monthly, Cricket Annual Plan' : 'e.g. Kathak Comprehensive Track, Regular Weekly Plan'}
                                            maxLength={150}
                                            value={addPlanForm.name}
                                            onChange={e => setAddPlanForm({ ...addPlanForm, name: e.target.value })}
                                            aria-invalid={Boolean(addPlanErrors.name)}
                                        />
                                        <FieldError message={addPlanErrors.name} />
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <label className="cs-label">Branch</label>
                                            <select
                                                className="cs-input"
                                                style={{ background: '#fff' }}
                                                value={addPlanForm.branchId}
                                                onChange={e => setAddPlanForm({ ...addPlanForm, branchId: e.target.value, batchId: '' })}
                                            >
                                                <option value="">All Branches</option>
                                                {branches?.map(b => (
                                                    <option key={b.branchId} value={b.branchId}>{b.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="cs-label">Applicable {L.course}</label>
                                            <select
                                                className="cs-input"
                                                style={{ background: '#fff' }}
                                                value={addPlanForm.courseId}
                                                onChange={e => setAddPlanForm({ ...addPlanForm, courseId: e.target.value, batchId: '' })}
                                            >
                                                <option value="">General (Selected {L.students} / All)</option>
                                                {courses?.map(c => (
                                                    <option key={c.courseId} value={c.courseId}>
                                                        {c.title} ({c.code})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="cs-label">Applicable {L.batch} (optional)</label>
                                            <select
                                                className="cs-input"
                                                style={{ background: '#fff' }}
                                                value={addPlanForm.batchId}
                                                onChange={e => setAddPlanForm({ ...addPlanForm, batchId: e.target.value })}
                                            >
                                                <option value="">All {L.batches}</option>
                                                {batches?.filter(b => (!addPlanForm.courseId || b.courseId === addPlanForm.courseId) && (!addPlanForm.branchId || b.branchId === addPlanForm.branchId)).map(b => (
                                                    <option key={b.batchId} value={b.batchId}>{b.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="cs-label">{L.subject} Applicability</label>
                                            <select
                                                className="cs-input"
                                                style={{ background: '#fff' }}
                                                value={addPlanForm.subjectApplicability}
                                                onChange={e => setAddPlanForm({ ...addPlanForm, subjectApplicability: e.target.value })}
                                            >
                                                <option value="selected_subjects">Selected {L.subjects} (Recommended)</option>
                                                <option value="all_subjects">All {L.course} {L.subjects}</option>
                                                <option value="not_applicable">Not {L.subject}-Based</option>
                                            </select>
                                        </div>
                                    </div>
                                </div>

                                <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                            Payment &amp; Validity
                                        </span>
                                        <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                                            <input
                                                type="checkbox"
                                                checked={addPlanForm.isActive}
                                                onChange={e => setAddPlanForm({ ...addPlanForm, isActive: e.target.checked })}
                                            />
                                            <span>Active Plan</span>
                                        </label>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <label className="cs-label">Payment Mode</label>
                                            <select
                                                className="cs-input"
                                                style={{ background: '#fff' }}
                                                value={addPlanForm.paymentMode}
                                                onChange={e => setAddPlanForm({ ...addPlanForm, paymentMode: e.target.value as 'one_time' | 'installment' })}
                                            >
                                                <option value="one_time">One-Time Payment</option>
                                                <option value="installment">Installment Payment</option>
                                            </select>
                                        </div>
                                        <div>
                                            <div className="flex items-center justify-between mb-1">
                                                <label className="cs-label" style={{ marginBottom: 0 }}>
                                                    {addPlanForm.discountType === 'flat' ? 'Discount (₹)' : 'Discount (%)'}
                                                </label>
                                                <div style={{ display: 'inline-flex', borderRadius: '6px', border: '1px solid var(--cs-border)', overflow: 'hidden', background: '#fff' }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => setAddPlanForm({ ...addPlanForm, discountType: 'percent' })}
                                                        style={{
                                                            padding: '2px 8px', fontSize: '11px', fontWeight: 700, border: 'none', cursor: 'pointer',
                                                            background: addPlanForm.discountType === 'percent' ? '#6C63FF' : 'transparent',
                                                            color: addPlanForm.discountType === 'percent' ? '#FFFFFF' : 'var(--cs-text-secondary)',
                                                        }}
                                                    >%</button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setAddPlanForm({ ...addPlanForm, discountType: 'flat' })}
                                                        style={{
                                                            padding: '2px 8px', fontSize: '11px', fontWeight: 700, border: 'none', cursor: 'pointer',
                                                            background: addPlanForm.discountType === 'flat' ? '#6C63FF' : 'transparent',
                                                            color: addPlanForm.discountType === 'flat' ? '#FFFFFF' : 'var(--cs-text-secondary)',
                                                        }}
                                                    >₹</button>
                                                </div>
                                            </div>
                                            {addPlanForm.discountType === 'flat' ? (
                                                <input
                                                    className="cs-input"
                                                    style={{ background: '#fff' }}
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    placeholder="e.g. 500"
                                                    value={addPlanForm.discountAmount}
                                                    onChange={e => setAddPlanForm({ ...addPlanForm, discountAmount: e.target.value })}
                                                    aria-invalid={Boolean(addPlanErrors.discount)}
                                                />
                                            ) : (
                                                <input
                                                    className="cs-input"
                                                    style={{ background: '#fff' }}
                                                    type="number"
                                                    min="0"
                                                    max="100"
                                                    step="0.01"
                                                    value={addPlanForm.discountPercent}
                                                    onChange={e => setAddPlanForm({ ...addPlanForm, discountPercent: e.target.value })}
                                                    aria-invalid={Boolean(addPlanErrors.discount)}
                                                />
                                            )}
                                            <FieldError message={addPlanErrors.discount} />
                                        </div>
                                        {addPlanForm.paymentMode === 'installment' && (
                                            <>
                                                <div>
                                                    <label className="cs-label">Installment Frequency</label>
                                                    <select
                                                        className="cs-input"
                                                        style={{ background: '#fff' }}
                                                        value={addPlanForm.installmentFrequency}
                                                        onChange={e => setAddPlanForm({ ...addPlanForm, installmentFrequency: e.target.value })}
                                                    >
                                                        <option value="monthly">Monthly</option>
                                                        <option value="every_2_months">Every 2 Months</option>
                                                        <option value="quarterly">Quarterly</option>
                                                        <option value="half-yearly">Half-Yearly</option>
                                                        <option value="yearly">Yearly</option>
                                                        <option value="custom">Custom</option>
                                                    </select>
                                                </div>
                                                <div>
                                                    <label className="cs-label">Installment Count</label>
                                                    <input
                                                        className="cs-input"
                                                        style={{ background: '#fff' }}
                                                        type="number"
                                                        min="2"
                                                        max="36"
                                                        step="1"
                                                        required
                                                        value={addPlanForm.installmentCount}
                                                        onChange={e => setAddPlanForm({ ...addPlanForm, installmentCount: e.target.value })}
                                                        aria-invalid={Boolean(addPlanErrors.installmentCount)}
                                                    />
                                                    <FieldError message={addPlanErrors.installmentCount} />
                                                </div>
                                            </>
                                        )}
                                        <div>
                                            <label className="cs-label">Effective Start Date</label>
                                            <input
                                                className="cs-input"
                                                style={{ background: '#fff' }}
                                                type="date"
                                                value={addPlanForm.effectiveStartDate}
                                                onChange={e => setAddPlanForm({ ...addPlanForm, effectiveStartDate: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <label className="cs-label">Effective End Date (optional)</label>
                                            <input
                                                className="cs-input"
                                                style={{ background: '#fff' }}
                                                type="date"
                                                min={addPlanForm.effectiveStartDate || undefined}
                                                value={addPlanForm.effectiveEndDate}
                                                onChange={e => setAddPlanForm({ ...addPlanForm, effectiveEndDate: e.target.value })}
                                                aria-invalid={Boolean(addPlanErrors.effectiveEndDate)}
                                            />
                                            <FieldError message={addPlanErrors.effectiveEndDate} />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Right Column: Fee Heads & Live Summary */}
                            <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-4 gap-3">
                                <div className="space-y-2.5 flex-1 flex flex-col min-h-0">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                            Fee Heads ({currency})
                                        </span>
                                        <span className="text-[11px] font-semibold text-indigo-600">
                                            {Object.keys(addPlanForm.items).length} selected
                                        </span>
                                    </div>
                                    <div
                                        style={{
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '8px',
                                            maxHeight: '300px',
                                            overflowY: 'auto',
                                            paddingRight: '2px',
                                        }}
                                    >
                                        {data?.feeHeads.map(fh => {
                                            const isIncluded = fh.feeHeadId in addPlanForm.items;
                                            const currentAmount = addPlanForm.items[fh.feeHeadId] ?? '';

                                            return (
                                                <div
                                                    key={fh.feeHeadId}
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                        gap: '10px',
                                                        padding: '8px 10px',
                                                        borderRadius: '10px',
                                                        background: isIncluded ? 'rgba(108, 99, 255, 0.06)' : '#f8fafc',
                                                        border: isIncluded ? '1px solid rgba(108, 99, 255, 0.3)' : '1px solid #e2e8f0',
                                                    }}
                                                >
                                                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', flex: 1, minWidth: 0 }}>
                                                        <input
                                                            type="checkbox"
                                                            checked={isIncluded}
                                                            onChange={e => {
                                                                const next = { ...addPlanForm.items };
                                                                if (e.target.checked) {
                                                                    next[fh.feeHeadId] = '1000';
                                                                } else {
                                                                    delete next[fh.feeHeadId];
                                                                }
                                                                setAddPlanForm({ ...addPlanForm, items: next });
                                                            }}
                                                        />
                                                        <div style={{ minWidth: 0 }}>
                                                            <div className="text-xs font-semibold text-slate-800 truncate">
                                                                {fh.name}
                                                            </div>
                                                            <div className="text-[11px] text-slate-500">
                                                                {fh.frequency} • {fh.code} {!fh.isActive && '(Inactive)'}
                                                            </div>
                                                        </div>
                                                    </label>

                                                    {isIncluded && (
                                                        <div className="flex items-center gap-1 shrink-0">
                                                            <span className="text-xs text-slate-400">₹</span>
                                                            <input
                                                                className="cs-input"
                                                                type="number"
                                                                min="0.01"
                                                                max={MAX_MONEY}
                                                                step="0.01"
                                                                required
                                                                style={{ width: '88px', padding: '4px 8px', height: '32px', textAlign: 'right', fontWeight: 700, background: '#fff' }}
                                                                value={currentAmount}
                                                                aria-invalid={Boolean(addPlanErrors[`item:${fh.feeHeadId}`])}
                                                                title={addPlanErrors[`item:${fh.feeHeadId}`]}
                                                                onChange={e => {
                                                                    setAddPlanForm({
                                                                        ...addPlanForm,
                                                                        items: { ...addPlanForm.items, [fh.feeHeadId]: e.target.value }
                                                                    });
                                                                }}
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                    <FieldError message={addPlanErrors.items ?? Object.entries(addPlanErrors).find(([k]) => k.startsWith('item:'))?.[1]} />
                                </div>

                                {/* Calculation Summary */}
                                <div style={{
                                    padding: '12px 14px',
                                    background: 'linear-gradient(135deg, rgba(108, 99, 255, 0.08), rgba(79, 70, 229, 0.04))',
                                    border: '1px solid rgba(108, 99, 255, 0.22)',
                                    borderRadius: '10px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                }}>
                                    <div>
                                        <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--cs-text-secondary)' }}>
                                            Calculated Total Fee
                                        </div>
                                        {addPlanHasDiscount && (
                                            <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', textDecoration: 'line-through' }}>
                                                {formatMoney(addPlanSubtotal, currency)}
                                            </div>
                                        )}
                                    </div>
                                    <span style={{ fontSize: '20px', fontWeight: 800, color: '#4F46E5', fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                                        {formatMoney(addPlanTotal, currency)}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {modalError && (
                            <div style={{ color: 'var(--cs-danger)', fontSize: '13px' }}>
                                {modalError}
                            </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '8px', borderTop: '1px solid var(--cs-border)' }}>
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setShowAddPlan(false)}
                                disabled={saving}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="btn-primary"
                                disabled={saving || Object.keys(addPlanForm.items).length === 0}
                                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                            >
                                <Check size={14} />
                                {saving ? 'Creating Plan…' : 'Create Fee Plan'}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* 3. Edit Fee Plan Modal */}
            {editingPlan && (
                <Modal title={`Edit Fee Plan: ${editingPlan.name}`} onClose={() => setEditingPlan(null)}>
                    <form onSubmit={submitEditPlan} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        <div>
                            <label className="cs-label">Plan Name *</label>
                            <input
                                className="cs-input"
                                required
                                maxLength={150}
                                value={editPlanForm.name}
                                onChange={e => setEditPlanForm({ ...editPlanForm, name: e.target.value })}
                                aria-invalid={Boolean(editPlanErrors.name)}
                            />
                            <FieldError message={editPlanErrors.name} />
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                            <div>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                    <label className="cs-label" style={{ marginBottom: 0 }}>
                                        {editPlanForm.discountType === 'flat' ? 'Discount Amount (₹)' : 'Discount Percentage (%)'}
                                    </label>
                                    <div style={{ display: 'inline-flex', borderRadius: '6px', border: '1px solid var(--cs-border)', overflow: 'hidden', background: 'var(--cs-surface-2)' }}>
                                        <button
                                            type="button"
                                            onClick={() => setEditPlanForm({ ...editPlanForm, discountType: 'percent' })}
                                            style={{
                                                padding: '2px 8px', fontSize: '11px', fontWeight: 700, border: 'none', cursor: 'pointer',
                                                background: editPlanForm.discountType === 'percent' ? '#6C63FF' : 'transparent',
                                                color: editPlanForm.discountType === 'percent' ? '#FFFFFF' : 'var(--cs-text-secondary)',
                                            }}
                                        >%</button>
                                        <button
                                            type="button"
                                            onClick={() => setEditPlanForm({ ...editPlanForm, discountType: 'flat' })}
                                            style={{
                                                padding: '2px 8px', fontSize: '11px', fontWeight: 700, border: 'none', cursor: 'pointer',
                                                background: editPlanForm.discountType === 'flat' ? '#6C63FF' : 'transparent',
                                                color: editPlanForm.discountType === 'flat' ? '#FFFFFF' : 'var(--cs-text-secondary)',
                                            }}
                                        >₹</button>
                                    </div>
                                </div>
                                {editPlanForm.discountType === 'flat' ? (
                                    <input
                                        className="cs-input"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        placeholder="e.g. 500"
                                        value={editPlanForm.discountAmount}
                                        onChange={e => setEditPlanForm({ ...editPlanForm, discountAmount: e.target.value })}
                                        aria-invalid={Boolean(editPlanErrors.discount)}
                                    />
                                ) : (
                                    <input
                                        className="cs-input"
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="0.01"
                                        value={editPlanForm.discountPercent}
                                        onChange={e => setEditPlanForm({ ...editPlanForm, discountPercent: e.target.value })}
                                        aria-invalid={Boolean(editPlanErrors.discount)}
                                    />
                                )}
                                <FieldError message={editPlanErrors.discount} />
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', paddingTop: '16px' }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600, color: 'var(--cs-text-primary)' }}>
                                    <input
                                        type="checkbox"
                                        checked={editPlanForm.isActive}
                                        onChange={e => setEditPlanForm({ ...editPlanForm, isActive: e.target.checked })}
                                    />
                                    <span>Active Plan</span>
                                </label>
                            </div>
                        </div>

                        {/* Fee Heads Breakdown Editor */}
                        <div>
                            <label className="cs-label" style={{ marginBottom: '8px', fontWeight: 700 }}>
                                Fee Heads & Amounts ({currency})
                            </label>
                            <div style={{
                                background: 'var(--cs-surface-2)',
                                border: '1px solid var(--cs-border)',
                                borderRadius: '8px',
                                padding: '12px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '10px',
                                maxHeight: '220px',
                                overflowY: 'auto'
                            }}>
                                {data?.feeHeads.map(fh => {
                                    const isIncluded = fh.feeHeadId in editPlanForm.items;
                                    const currentAmount = editPlanForm.items[fh.feeHeadId] ?? '';

                                    return (
                                        <div
                                            key={fh.feeHeadId}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: '12px',
                                                padding: '6px 8px',
                                                borderRadius: '6px',
                                                background: isIncluded ? 'rgba(108, 99, 255, 0.05)' : 'transparent',
                                                border: isIncluded ? '1px solid rgba(108, 99, 255, 0.2)' : '1px solid transparent'
                                            }}
                                        >
                                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', flex: 1, minWidth: 0 }}>
                                                <input
                                                    type="checkbox"
                                                    checked={isIncluded}
                                                    onChange={e => {
                                                        const next = { ...editPlanForm.items };
                                                        if (e.target.checked) {
                                                            next[fh.feeHeadId] = '100';
                                                        } else {
                                                            delete next[fh.feeHeadId];
                                                        }
                                                        setEditPlanForm({ ...editPlanForm, items: next });
                                                    }}
                                                />
                                                <div style={{ minWidth: 0 }}>
                                                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--cs-text-primary)' }}>
                                                        {fh.name}
                                                    </div>
                                                    <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}>
                                                        {fh.frequency} • {fh.code}
                                                    </div>
                                                </div>
                                            </label>

                                            {isIncluded && (
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                    <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>Amount:</span>
                                                    <input
                                                        className="cs-input"
                                                        type="number"
                                                        min="0.01"
                                                        max={MAX_MONEY}
                                                        step="0.01"
                                                        required
                                                        style={{ width: '90px', padding: '4px 8px', height: '32px', textAlign: 'right', fontWeight: 600 }}
                                                        value={currentAmount}
                                                        aria-invalid={Boolean(editPlanErrors[`item:${fh.feeHeadId}`])}
                                                        title={editPlanErrors[`item:${fh.feeHeadId}`]}
                                                        onChange={e => {
                                                            setEditPlanForm({
                                                                ...editPlanForm,
                                                                items: { ...editPlanForm.items, [fh.feeHeadId]: e.target.value }
                                                            });
                                                        }}
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                            <FieldError message={editPlanErrors.items ?? Object.entries(editPlanErrors).find(([k]) => k.startsWith('item:'))?.[1]} />
                        </div>

                        {/* Real-time Calculation Summary */}
                        <div style={{
                            padding: '12px 16px',
                            background: 'rgba(108, 99, 255, 0.08)',
                            border: '1px solid rgba(108, 99, 255, 0.25)',
                            borderRadius: '8px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between'
                        }}>
                            <div>
                                <span style={{ fontSize: '12px', color: 'var(--cs-text-secondary)' }}>Calculated Total:</span>
                                {editPlanHasDiscount && (
                                    <span style={{ fontSize: '11px', color: 'var(--cs-text-muted)', textDecoration: 'line-through', marginLeft: '6px' }}>
                                        {formatMoney(editPlanSubtotal, currency)}
                                    </span>
                                )}
                            </div>
                            <span style={{ fontSize: '17px', fontWeight: 800, color: '#6C63FF', fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                                {formatMoney(editPlanTotal, currency)}
                            </span>
                        </div>

                        {modalError && (
                            <div style={{ color: 'var(--cs-danger)', fontSize: '13px' }}>
                                {modalError}
                            </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setEditingPlan(null)}
                                disabled={saving}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="btn-primary"
                                disabled={saving || Object.keys(editPlanForm.items).length === 0}
                                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                            >
                                <Check size={14} />
                                {saving ? 'Saving Changes…' : 'Save Changes'}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* 3. Waive Late Fee Modal Dialog */}
            {waivingInvoice && (
                <Modal title={`Waive Late Fee — ${waivingInvoice.invoice_number}`} onClose={() => setWaivingInvoice(null)}>
                    <form onSubmit={handleWaiveSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        <div style={{ background: 'var(--cs-surface-2)', padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--cs-border)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                                <span style={{ fontSize: '13px', color: 'var(--cs-text-muted)' }}>Student:</span>
                                <span style={{ fontSize: '13px', fontWeight: 600 }}>{waivingInvoice.student_name}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                                <span style={{ fontSize: '13px', color: 'var(--cs-text-muted)' }}>Late Fee Amount:</span>
                                <span style={{ fontSize: '13px', fontWeight: 700, color: '#EF4444' }}>{formatMoney(waivingInvoice.late_fee_amount, currency)}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ fontSize: '13px', color: 'var(--cs-text-muted)' }}>Total Balance Due:</span>
                                <span style={{ fontSize: '13px', fontWeight: 600 }}>{formatMoney(waivingInvoice.balance_amount, currency)}</span>
                            </div>
                        </div>

                        <div>
                            <label className="cs-label" style={{ display: 'block', marginBottom: '6px' }}>
                                Reason for Waiving <span style={{ color: '#EF4444' }}>*</span>
                            </label>
                            <textarea
                                className="cs-input"
                                rows={3}
                                placeholder="State the mandatory reason for waiving this fee (e.g. sickness with medical note, bank clearing delay)..."
                                value={waiveReason}
                                onChange={e => setWaiveReason(e.target.value)}
                                required
                                style={{ width: '100%', resize: 'vertical' }}
                            />
                        </div>

                        {waiveError && (
                            <div className="alert alert-danger" style={{ fontSize: '12px', padding: '8px 12px' }}>
                                {waiveError}
                            </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setWaivingInvoice(null)}
                                disabled={waiving}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="btn-primary"
                                disabled={waiving || !waiveReason.trim()}
                                style={{ background: '#EF4444', borderColor: '#EF4444' }}
                            >
                                {waiving ? 'Waiving...' : 'Confirm Waive'}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Record Offline Payment Modal (Finance Fee Collection) */}
            {recordingModal && selectedStudent && (
                <Modal
                    title={recordingModal.type === 'course' ? `Record Course Payment: ${recordingModal.courseTitle}` : `Record Installment Payment: ${recordingModal.courseTitle}`}
                    onClose={() => { setRecordingModal(null); setRecordError(null); }}
                    maxWidth="520px"
                >
                    <form onSubmit={handleRecordPaymentSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                        <div style={{ background: '#F8FAFC', padding: '12px 14px', borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#64748B' }}>{L.student}:</span>
                                <span style={{ fontWeight: 600, color: '#0F172A' }}>{selectedStudent.fullName} ({selectedStudent.enrollmentNumber})</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#64748B' }}>{L.course}:</span>
                                <span style={{ fontWeight: 600, color: '#0F172A' }}>{recordingModal.courseTitle}</span>
                            </div>
                            {recordingModal.installmentDesignation && (
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span style={{ color: '#64748B' }}>Installment:</span>
                                    <span style={{ color: '#334155' }}>{docDesignation(recordingModal.installmentDesignation, L)}</span>
                                </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #E2E8F0', paddingTop: '6px', marginTop: '2px', fontWeight: 700 }}>
                                <span style={{ color: '#475569' }}>Outstanding Due:</span>
                                <span style={{ color: '#DC2626' }}>{formatMoney(recordingModal.balanceAmount, currency)}</span>
                            </div>
                        </div>

                        <div>
                            <label className="cs-label" style={{ display: 'block', marginBottom: '4px' }}>
                                Amount Received ({currency}) <span style={{ color: '#EF4444' }}>*</span>
                            </label>
                            <input
                                type="number"
                                min="1"
                                max={MAX_MONEY}
                                step="0.01"
                                className="cs-input"
                                style={{ width: '100%', fontSize: '14px', fontWeight: 600 }}
                                value={offlineAmount}
                                onChange={(e) => setOfflineAmount(e.target.value)}
                                aria-invalid={Boolean(shownPayErrors.amount)}
                                required
                            />
                            <FieldError message={shownPayErrors.amount} />
                            {/* Dynamic Excess Rollover Explanation */}
                            {Number(offlineAmount) > recordingModal.balanceAmount && (
                                <div style={{ marginTop: '6px', padding: '8px 10px', background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: '6px', fontSize: '11.5px', color: '#065F46', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <CheckCircle size={14} color="#059669" />
                                    <span>
                                        <b>Advance Credit Rollover:</b> Excess of <b>{formatMoney(Number(offlineAmount) - recordingModal.balanceAmount, currency)}</b> will automatically credit to the next unpaid installment of this course.
                                    </span>
                                </div>
                            )}
                            {Number(offlineAmount) < recordingModal.balanceAmount && Number(offlineAmount) > 0 && (
                                <div style={{ marginTop: '6px', fontSize: '11.5px', color: '#2563EB' }}>
                                    <b>Partial Payment:</b> The remaining <b>{formatMoney(recordingModal.balanceAmount - Number(offlineAmount), currency)}</b> {recordingModal.hasLaterInstallments ? 'will be added equally to the remaining installments of this course.' : 'will stay outstanding.'}
                                </div>
                            )}
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                            <div>
                                <label className="cs-label" style={{ display: 'block', marginBottom: '4px' }}>
                                    Payment Method <span style={{ color: '#EF4444' }}>*</span>
                                </label>
                                <select
                                    className="cs-input"
                                    style={{ width: '100%' }}
                                    value={offlineMethod}
                                    onChange={(e) => setOfflineMethod(e.target.value)}
                                >
                                    <option value="Cash">Cash</option>
                                    <option value="UPI">UPI / QR</option>
                                    <option value="Bank Transfer">Bank Transfer / NEFT</option>
                                    <option value="Cheque">Cheque / Demand Draft</option>
                                    {RAZORPAY_TEST_ENABLED && (
                                        <optgroup label="Online: Razorpay (test mode)">
                                            <option value="Razorpay">Razorpay (UPI / Card / Netbanking)</option>
                                            <option value="Razorpay AutoPay">Razorpay AutoPay (e-mandate)</option>
                                        </optgroup>
                                    )}
                                </select>
                            </div>
                            <div>
                                <label className="cs-label" style={{ display: 'block', marginBottom: '4px' }}>
                                    Payment Date <span style={{ color: '#EF4444' }}>*</span>
                                </label>
                                <input
                                    type="date"
                                    className="cs-input"
                                    style={{ width: '100%' }}
                                    value={ONLINE_METHODS.includes(offlineMethod) ? localToday() : offlineDate}
                                    min={dateInDays(-365)}
                                    max={localToday()}
                                    onChange={(e) => setOfflineDate(e.target.value)}
                                    disabled={ONLINE_METHODS.includes(offlineMethod)}
                                    title={ONLINE_METHODS.includes(offlineMethod) ? 'Online payments are dated when they are paid' : undefined}
                                    aria-invalid={Boolean(shownPayErrors.date)}
                                    required
                                />
                                <FieldError message={shownPayErrors.date} />
                            </div>
                        </div>

                        {ONLINE_METHODS.includes(offlineMethod) ? (
                            <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: '8px', padding: '10px 12px', fontSize: '12.5px', color: '#1E3A8A', lineHeight: 1.5 }}>
                                <div style={{ fontWeight: 700, marginBottom: '2px' }}>
                                    {offlineMethod === 'Razorpay AutoPay' ? 'AutoPay: approve a mandate, then pay' : 'Pay online with Razorpay'}
                                    <span style={{ marginLeft: '8px', background: '#F59E0B', color: '#1F2937', fontSize: '10px', fontWeight: 800, padding: '1px 6px', borderRadius: '999px' }}>TEST MODE</span>
                                </div>
                                {offlineMethod === 'Razorpay AutoPay'
                                    ? 'The checkout asks the payer to approve an AutoPay mandate for this fee, then takes this payment. The mandate and payment ids are saved with the receipt. In test mode later installments are not charged automatically.'
                                    : 'The checkout opens for UPI, card or netbanking. When it succeeds, the payment is recorded and the receipt is issued. No real money is charged in test mode.'}
                            </div>
                        ) : (
                            <div>
                                <label className="cs-label" style={{ display: 'block', marginBottom: '4px' }}>
                                    Transaction Reference / Cheque No / UPI Ref (optional)
                                </label>
                                <input
                                    type="text"
                                    className="cs-input"
                                    style={{ width: '100%' }}
                                    placeholder="e.g. UTR-98234123, Cheque #004128"
                                    maxLength={100}
                                    value={offlineReference}
                                    onChange={(e) => setOfflineReference(e.target.value)}
                                    aria-invalid={Boolean(shownPayErrors.reference)}
                                />
                                <FieldError message={shownPayErrors.reference} />
                            </div>
                        )}

                        <div style={{ fontSize: '12px', color: '#64748B', background: '#F1F5F9', padding: '8px 12px', borderRadius: '6px' }}>
                            Received by: <b>{session?.user?.fullName || session?.user?.email || 'Authorized Finance Staff'}</b>
                        </div>

                        {recordError && (
                            <div className="alert alert-danger" style={{ fontSize: '12px', padding: '8px 12px' }}>
                                {recordError}
                            </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => { setRecordingModal(null); setRecordError(null); }}
                                disabled={recordingBusy}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="btn-primary"
                                disabled={recordingBusy || Number(offlineAmount) <= 0}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                            >
                                {recordingBusy && <Loader2 size={13} className="animate-spin" />}
                                {offlineMethod === 'Razorpay AutoPay' ? 'Set up AutoPay & Pay' : offlineMethod === 'Razorpay' ? 'Pay with Razorpay' : 'Record Payment & Issue Receipt'}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {checkoutOpen && recordingModal && selectedStudent && (
                <RazorpayTestCheckout
                    amount={Number(offlineAmount)}
                    currency={currency}
                    academyName={session?.session?.tenantName ?? 'Academy'}
                    payerName={selectedStudent.fullName}
                    description={`${recordingModal.courseTitle}${recordingModal.installmentDesignation ? ` · ${docDesignation(recordingModal.installmentDesignation, L)}` : ''}`}
                    autopay={offlineMethod === 'Razorpay AutoPay'}
                    onSuccess={gw => void recordPayment(gw)}
                    onClose={() => setCheckoutOpen(false)}
                />
            )}

            {/* Official Generated Receipt Modal */}
            {viewReceipt && (
                <Modal
                    title="Payment Recorded & Official Receipt Generated"
                    onClose={() => setViewReceipt(null)}
                    maxWidth="520px"
                >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        <div style={{ textAlign: 'center', padding: '16px 0 8px 0' }}>
                            <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: '#ECFDF5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px auto' }}>
                                <CheckCircle size={28} />
                            </div>
                            <div style={{ fontSize: '16px', fontWeight: 800, color: '#0F172A' }}>
                                Payment Recorded Successfully
                            </div>
                            <div style={{ fontSize: '13px', color: '#64748B', marginTop: '2px', fontFamily: 'monospace', fontWeight: 700 }}>
                                {viewReceipt.receiptNumbers.length > 1 ? 'Receipts' : 'Receipt No'}: {viewReceipt.receiptNumbers.join(', ')}
                            </div>
                        </div>

                        <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '8px', padding: '14px', fontSize: '12.5px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#64748B' }}>{L.student}:</span>
                                <span style={{ fontWeight: 600 }}>{viewReceipt.studentName} ({viewReceipt.enrollmentNumber})</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#64748B' }}>Course / Dues:</span>
                                <span style={{ fontWeight: 600 }}>{viewReceipt.courseTitle}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#64748B' }}>Installment:</span>
                                <span style={{ textAlign: 'right' }}>{viewReceipt.installments.join('; ')}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#64748B' }}>Method:</span>
                                <span className="badge badge-secondary">{viewReceipt.paymentMethod}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #E2E8F0', paddingTop: '8px', marginTop: '4px', fontSize: '15px', fontWeight: 800 }}>
                                <span style={{ color: '#0F172A' }}>Amount Paid:</span>
                                <span style={{ color: '#047857' }}>{formatMoney(viewReceipt.amount, currency)}</span>
                            </div>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setViewReceipt(null)}
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                className="btn-primary"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                onClick={() => viewReceipt.receiptNumbers.forEach((n: string) => printReceiptByNumber(n))}
                            >
                                <Printer size={14} /> Print Official Receipt
                            </button>
                        </div>
                    </div>
                </Modal>
            )}

            {/* Final Course Invoice Modal (Finance View) */}
            {viewingFinalCourseInvoice && (
                <Modal
                    title={`${L.course} Fee Invoice`}
                    onClose={() => setViewingFinalCourseInvoice(null)}
                    maxWidth="720px"
                >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', fontSize: '13px' }}>
                        <CourseInvoicePreview course={viewingFinalCourseInvoice.course} ctx={documentContext()} />

                        {/* Modal Footer Buttons */}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #E2E8F0', paddingTop: '12px' }}>
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setViewingFinalCourseInvoice(null)}
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                className="btn-primary"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                onClick={() => printHtml(courseInvoiceHtml(viewingFinalCourseInvoice.course, documentContext(), L))}
                            >
                                <Printer size={14} /> Print / Save as PDF
                            </button>
                        </div>
                    </div>
                </Modal>
            )}

            {/* Installment Tax Invoice Preview Modal (Finance View) */}
            {viewingInstallmentInvoice && (
                <Modal
                    title="Installment Invoice"
                    onClose={() => setViewingInstallmentInvoice(null)}
                    maxWidth="620px"
                >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '13px' }}>
                        <InstallmentInvoicePreview inst={viewingInstallmentInvoice.inst} course={viewingInstallmentInvoice.course} ctx={documentContext()} />

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #E2E8F0', paddingTop: '12px' }}>
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setViewingInstallmentInvoice(null)}
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                className="btn-primary"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                onClick={() => printHtml(installmentInvoiceHtml(viewingInstallmentInvoice.inst, viewingInstallmentInvoice.course, documentContext(), L))}
                            >
                                <Printer size={14} /> Print / Save as PDF
                            </button>
                        </div>
                    </div>
                </Modal>
            )}
        </>
    );
}
