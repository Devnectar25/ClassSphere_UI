'use client';
import { useState, useMemo, Fragment } from 'react';
import Topbar from '@/components/Topbar';
import PageState from '@/components/PageState';
import BadgeList from '@/components/BadgeList';
import Modal from '@/components/Modal';
import CountryPhoneInput, { COUNTRIES, type CountryOption, validatePhoneNumber } from '@/components/CountryPhoneInput';
import FieldError from '@/components/FieldError';
import { rules, useFormValidation, invalidStyle, type Validator } from '@/lib/validation';
import {
    Mail, Phone, Shield, Users, ShieldCheck, CheckCircle2, Eye, Lock,
    MapPin, Plus, Trash2, RotateCcw, Search, Sliders, X, ChevronLeft, ChevronRight,
    UserCheck, UserX, Loader2, RefreshCw, Copy, Check, KeyRound, Send, Pencil, EyeOff, Circle
} from 'lucide-react';
import { api, useApi, formatDate, initials } from '@/lib/api';
import { can, ROLE_LABELS, useSession } from '@/lib/session';
import { useWorkspace } from '@/lib/workspace';
import { NO_ASSIGNMENTS, StaffAccessDialog, StaffAccessFields, type StaffAssignments } from '@/components/StaffAccess';
import AssignBatchesModal from '@/components/AssignBatchesModal';
import PhotoUploadField from '@/components/PhotoUploadField';
import SalaryAllocationFields, { emptySalary, salaryError, salaryPayload, type SalaryDraft } from '@/components/SalaryAllocationFields';
import { useLabels } from '@/academy-categories/labels';
import { useAutoClose } from '@/lib/use-auto-close';

interface StaffMember {
    /** A photo (image data URL), when one was uploaded */
    photo?: string | null;
    membershipId: string;
    userId: string;
    fullName: string;
    email: string;
    phone: string | null;
    role: string;
    title: string | null;
    branchId?: string | null;
    branchName: string | null;
    batches: string | null;
    assignments?: StaffAssignments;
    assignedTo?: string[];
    isActive: boolean;
    lastLoginAt: string | null;
}

const roleColors: Record<string, string> = {
    TenantAdmin: 'badge-danger',
    BranchManager: 'badge-success',
    Finance: 'badge-warning',
    Instructor: 'badge-primary',
    Staff: 'badge-info',
};

const ROLE_HELP: Record<string, string> = {
    TenantAdmin: 'Full access to every branch, users, settings and finance',
    BranchManager: 'Runs one branch: students, attendance, billing and notices of that branch',
    Finance: 'Fees, invoices, payments and financial reports',
    Instructor: 'Batches, attendance and notices for their classes',
    Staff: 'Front office: students, guardians, attendance and notices',
};

const ROLE_METADATA: Record<string, {
    label: string;
    badge: string;
    scope: string;
    description: string;
    color: string;
    canDo: string[];
}> = {
    TenantAdmin: {
        label: 'Academy Admin',
        badge: 'badge-danger',
        scope: 'All Branches (Consolidated)',
        description: 'Highest administrative authority. Has unrestricted read and write permissions across every branch, course, user, finance, and system settings.',
        color: '#EF4444',
        canDo: [
            'Create & manage all branch campuses',
            'Add staff and assign roles & passwords',
            'Full financial management & billing cycles',
            'Manage curricula, courses & subjects',
            'Custom branding, logo and notifications',
        ],
    },
    BranchManager: {
        label: 'Branch Manager',
        badge: 'badge-success',
        scope: 'Assigned Branch Only',
        description: 'Runs daily branch operations. Manages students, batches, attendance, billing, and announcements strictly within their home branch.',
        color: '#10B981',
        canDo: [
            'Enroll students into their branch',
            'Conduct roll calls and manage batch schedules',
            'Collect branch payments and manage dues',
            'Publish notices to branch students & parents',
            'Schedule tests and submit grading',
        ],
    },
    Finance: {
        label: 'Finance (Bursar)',
        badge: 'badge-warning',
        scope: 'All Branches (Financial View)',
        description: 'Specialized accounting access. Focuses on fee structures, invoice generation, payment receipts, fee aging, and collection reports.',
        color: '#F59E0B',
        canDo: [
            'Generate bulk monthly/term invoice cycles',
            'Record incoming payments and print receipts',
            'View collection reports and overdue fee aging',
            'Read-only access to students & courses',
            'No access to tests, attendance or settings',
        ],
    },
    Instructor: {
        label: 'Instructor',
        badge: 'badge-primary',
        scope: 'Assigned Batches',
        description: 'Academic instructor role. Access is focused on teaching: batches, taking daily roll calls, scheduling exams, and entering student marks.',
        color: '#6C63FF',
        canDo: [
            'View assigned batch rosters & student details',
            'Take and submit session attendance roll call',
            'Schedule tests and enter subject marks',
            'Publish class announcements & notices',
            'No access to billing, invoices, staff or settings',
        ],
    },
    Staff: {
        label: 'Staff',
        badge: 'badge-info',
        scope: 'All Branches',
        description: 'Front-desk administrative staff. Handles admissions, student inquiries, attendance recording, and circulars; billing is read-only.',
        color: '#06B6D4',
        canDo: [
            'Enroll new students and link guardians',
            'Mark attendance registers for batches',
            'Create and broadcast notices',
            'Read-only access to invoices and fee structures',
            'No access to financial ledger or settings',
        ],
    },
};

interface PageAccessItem {
    page: string;
    path: string;
    description: string;
    permissions: Record<string, 'full' | 'read' | 'none'>;
    branchScopedFor?: string[];
}

interface PageSection {
    section: string;
    items: PageAccessItem[];
}

const PAGE_ACCESS_SECTIONS: PageSection[] = [
    {
        section: 'Core Management',
        items: [
            {
                page: 'Dashboard Overview',
                path: '/dashboard',
                description: 'Key metrics, charts, upcoming events and revenue run-rate',
                permissions: {
                    TenantAdmin: 'full',
                    BranchManager: 'full',
                    Finance: 'full',
                    Instructor: 'none',
                    Staff: 'none',
                },
                branchScopedFor: ['BranchManager'],
            },
            {
                page: 'Students Directory',
                path: '/dashboard/students',
                description: 'Rosters, student profiles, admissions and enrollments',
                permissions: {
                    TenantAdmin: 'full',
                    BranchManager: 'full',
                    Finance: 'read',
                    Instructor: 'read',
                    Staff: 'full',
                },
                branchScopedFor: ['BranchManager', 'Instructor'],
            },
            {
                page: 'Guardians & Parents',
                path: '/dashboard/guardians',
                description: 'Parent profiles, student links, and portal login management',
                permissions: {
                    TenantAdmin: 'full',
                    BranchManager: 'full',
                    Finance: 'read',
                    Instructor: 'none',
                    Staff: 'read',
                },
                branchScopedFor: ['BranchManager'],
            },
        ],
    },
    {
        section: 'Academic Operations',
        items: [
            {
                page: 'Courses & Subjects',
                path: '/dashboard/courses',
                description: 'Course catalog, curriculum subjects, fees and durations',
                permissions: {
                    TenantAdmin: 'full',
                    BranchManager: 'read',
                    Finance: 'read',
                    Instructor: 'read',
                    Staff: 'read',
                },
            },
            {
                page: 'Batches & Schedule',
                path: '/dashboard/batches',
                description: 'Batch rosters, room allocations, instructor assignments and weekly timetable',
                permissions: {
                    TenantAdmin: 'full',
                    BranchManager: 'full',
                    Finance: 'read',
                    Instructor: 'read',
                    Staff: 'read',
                },
                branchScopedFor: ['BranchManager', 'Instructor'],
            },
            {
                page: 'Attendance Register',
                path: '/dashboard/attendance',
                description: 'Session roll call, attendance records, present/absent logs and excuse notes',
                permissions: {
                    TenantAdmin: 'full',
                    BranchManager: 'full',
                    Finance: 'none',
                    Instructor: 'full',
                    Staff: 'full',
                },
                branchScopedFor: ['BranchManager', 'Instructor'],
            },
            {
                page: 'Tests & Results',
                path: '/dashboard/tests',
                description: 'Test schedules, mark sheets, grade calculations and report cards',
                permissions: {
                    TenantAdmin: 'full',
                    BranchManager: 'full',
                    Finance: 'none',
                    Instructor: 'full',
                    Staff: 'none',
                },
                branchScopedFor: ['BranchManager', 'Instructor'],
            },
        ],
    },
    {
        section: 'Finance & Billing',
        items: [
            {
                page: 'Dues',
                path: '/dashboard/fees',
                description: 'Tuition heads, recurring plans, discounts and fee structures',
                permissions: {
                    TenantAdmin: 'full',
                    BranchManager: 'read',
                    Finance: 'read',
                    Instructor: 'none',
                    Staff: 'read',
                },
            },
            {
                page: 'Invoice',
                path: '/dashboard/invoices',
                description: 'Invoice ledger, automated billing cycles, dues and fee aging',
                permissions: {
                    TenantAdmin: 'full',
                    BranchManager: 'full',
                    Finance: 'full',
                    Instructor: 'none',
                    Staff: 'read',
                },
                branchScopedFor: ['BranchManager'],
            },
            {
                page: 'Payments & Receipts',
                path: '/dashboard/payments',
                description: 'Payment settlements, cash/UPI reconciliation and official receipts',
                permissions: {
                    TenantAdmin: 'full',
                    BranchManager: 'full',
                    Finance: 'full',
                    Instructor: 'none',
                    Staff: 'read',
                },
                branchScopedFor: ['BranchManager'],
            },
        ],
    },
    {
        section: 'Communication',
        items: [
            {
                page: 'Notices & Events',
                path: '/dashboard/notices',
                description: 'Broadcast circulars, batch announcements, urgent alerts and recital events',
                permissions: {
                    TenantAdmin: 'full',
                    BranchManager: 'full',
                    Finance: 'none',
                    Instructor: 'full',
                    Staff: 'full',
                },
                branchScopedFor: ['BranchManager', 'Instructor'],
            },
            {
                page: 'Achievements',
                path: '/dashboard/achievements',
                description: 'Student distinctions, merit awards, honors and competition achievements',
                permissions: {
                    TenantAdmin: 'full',
                    BranchManager: 'full',
                    Finance: 'read',
                    Instructor: 'read',
                    Staff: 'full',
                },
                branchScopedFor: ['BranchManager'],
            },
        ],
    },
    {
        section: 'Administration',
        items: [
            {
                page: 'Campus Branches',
                path: '/dashboard/branches',
                description: 'Branch locations, contact information and capacity quotas',
                permissions: {
                    TenantAdmin: 'full',
                    BranchManager: 'read',
                    Finance: 'none',
                    Instructor: 'none',
                    Staff: 'read',
                },
            },
            {
                page: 'Users & Staff Roles',
                path: '/dashboard/staff',
                description: 'Staff accounts, role assignments, passwords and access activation',
                permissions: {
                    TenantAdmin: 'full',
                    BranchManager: 'read',
                    Finance: 'none',
                    Instructor: 'none',
                    Staff: 'read',
                },
                branchScopedFor: ['BranchManager'],
            },
            {
                page: 'Financial & Audit Reports',
                path: '/dashboard/reports',
                description: 'Revenue collections, fee aging analysis, audit logs and metrics',
                permissions: {
                    TenantAdmin: 'full',
                    BranchManager: 'full',
                    Finance: 'full',
                    Instructor: 'none',
                    Staff: 'none',
                },
                branchScopedFor: ['BranchManager'],
            },
            {
                page: 'Academy Settings',
                path: '/dashboard/settings',
                description: 'Academy branding, custom logo, session terms and notification triggers',
                permissions: {
                    TenantAdmin: 'full',
                    BranchManager: 'none',
                    Finance: 'none',
                    Instructor: 'none',
                    Staff: 'none',
                },
            },
        ],
    },
];

type AccessType = 'full' | 'read' | 'none';

interface PageAccessConfig {
    access: AccessType;
    branchScoped: boolean;
}

type RolePageAccessMap = Record<string, Record<string, PageAccessConfig>>;

interface FlattenedPageItem {
    page: string;
    path: string;
    description: string;
    section: string;
    permissions: Partial<Record<string, AccessType>>;
    branchScopedFor?: string[];
}

const ALL_PAGE_ITEMS: FlattenedPageItem[] = PAGE_ACCESS_SECTIONS.flatMap(sec =>
    sec.items.map(item => ({
        page: item.page,
        path: item.path,
        description: item.description,
        section: sec.section,
        permissions: item.permissions,
        branchScopedFor: item.branchScopedFor,
    }))
);

/** Order of access levels: a role's access can be lowered, never raised above its normal level */
const ACCESS_RANK: Record<AccessType, number> = { none: 0, read: 1, full: 2 };

const buildDefaultAccessMap = (): RolePageAccessMap => {
    const map: RolePageAccessMap = {};
    const roles = Object.keys(ROLE_METADATA);
    roles.forEach(r => { map[r] = {}; });

    PAGE_ACCESS_SECTIONS.forEach(sec => {
        sec.items.forEach(item => {
            roles.forEach(r => {
                map[r][item.path] = {
                    access: item.permissions[r] ?? 'none',
                    branchScoped: item.branchScopedFor?.includes(r) ?? false,
                };
            });
        });
    });

    return map;
};

const ROLE_PASSWORD_PREFIX: Record<string, string> = {
    TenantAdmin: 'Admin',
    BranchManager: 'Manager',
    Finance: 'Finance',
    Instructor: 'Instructor',
    Staff: 'Staff',
};

/** Same format as the server's generator: `<Role>@<4 digits><4 letters>`, e.g. `Instructor@4829kqtm` (QA BUG-041). */
function generateRolePassword(role: string): string {
    const prefix = ROLE_PASSWORD_PREFIX[role] ?? 'User';
    const arr = new Uint32Array(5);
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
        window.crypto.getRandomValues(arr);
    } else {
        for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 1_000_000);
    }
    const letters = 'abcdefghjkmnpqrstuvwxyz';
    const digits = 1000 + (arr[0] % 9000);
    const suffix = Array.from(arr.slice(1), n => letters[n % letters.length]).join('');
    return `${prefix}@${digits}${suffix}`;
}

const emptyUser = { fullName: '', email: '', phone: '', title: '', role: 'Instructor', branchId: '', password: '', assignments: NO_ASSIGNMENTS, photo: null as string | null };

/** Same policy as passwordProblem() in the API (staff and sign-up passwords). */
const passwordRule: Validator = value => {
    const password = String(value ?? '');
    if (!password) return 'Password is required.';
    if (password !== password.trim()) return 'The password cannot start or end with a space.';
    if (password.length < 8 || password.length > 64) return 'Password must be 8 to 64 characters.';
    if (/\s/.test(password)) return 'Password cannot contain spaces.';
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^a-zA-Z0-9\s]/.test(password)) {
        return 'Password must include an uppercase letter, a lowercase letter, a number and a special character.';
    }
    return undefined;
};

/** Mirrors isValidMobile() behind the API's v.phone, which also refuses e.g. 9999999999 (CountryPhoneInput checks only length and the 6–9 start). */
function isValidMobile(phone: string) {
    if (!/^\+?[\d\s\-()]+$/.test(phone)) return false;
    const digits = phone.replace(/\D/g, '');
    const international = phone.startsWith('+');
    if (!international || digits.startsWith('91')) {
        let national = digits;
        if (international || (digits.length === 12 && digits.startsWith('91'))) national = digits.slice(2);
        else if (digits.length === 11 && digits.startsWith('0')) national = digits.slice(1);
        return /^[6-9]\d{9}$/.test(national) && !/^(\d)\1{9}$/.test(national);
    }
    return digits.length >= 7 && digits.length <= 15;
}

/** Phone is optional, as in the API (users created through the API or older flows may have none). */
function staffPhoneError(phone: string, country: CountryOption): string {
    const digits = phone.replace(/\D/g, '');
    const basic = validatePhoneNumber(digits, country, false);
    if (basic || !digits) return basic;
    return isValidMobile(`${country.dialCode} ${digits}`) ? '' : 'Enter a valid phone number (not a repeated or dummy number).';
}

interface PaginationControlsProps {
    currentPage: number;
    totalItems: number;
    pageSize: number;
    onPageChange: (page: number) => void;
    onPageSizeChange?: (pageSize: number) => void;
    pageSizeOptions?: number[];
    itemLabel?: string;
}

function PaginationControls({
    currentPage,
    totalItems,
    pageSize,
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = [5, 10, 20],
    itemLabel = 'items',
}: PaginationControlsProps) {
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(Math.max(1, currentPage), totalPages);
    const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
    const endIdx = Math.min(safePage * pageSize, totalItems);

    const getPageNumbers = () => {
        const pages: (number | string)[] = [];
        if (totalPages <= 7) {
            for (let i = 1; i <= totalPages; i++) pages.push(i);
        } else {
            pages.push(1);
            if (safePage > 3) pages.push('...');
            const start = Math.max(2, safePage - 1);
            const end = Math.min(totalPages - 1, safePage + 1);
            for (let i = start; i <= end; i++) pages.push(i);
            if (safePage < totalPages - 2) pages.push('...');
            pages.push(totalPages);
        }
        return pages;
    };

    return (
        <div style={{
            padding: '14px 24px',
            borderTop: '1px solid var(--cs-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            background: 'var(--cs-surface)',
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '13px', color: 'var(--cs-text-secondary)' }}>
                    Showing <strong style={{ color: 'var(--cs-text-primary)' }}>{startIdx}–{endIdx}</strong> of{' '}
                    <strong style={{ color: 'var(--cs-text-primary)' }}>{totalItems}</strong> {itemLabel}
                </span>

                {onPageSizeChange && pageSizeOptions && pageSizeOptions.length > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                        <span>Rows per page:</span>
                        <select
                            className="cs-input"
                            style={{ padding: '3px 8px', fontSize: '12px', width: 'auto', height: '30px' }}
                            value={pageSize}
                            onChange={(e) => onPageSizeChange(Number(e.target.value))}
                        >
                            {pageSizeOptions.map(opt => (
                                <option key={opt} value={opt}>{opt}</option>
                            ))}
                        </select>
                    </div>
                )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                    className="btn-ghost"
                    style={{
                        padding: '6px 12px',
                        fontSize: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        opacity: safePage <= 1 ? 0.4 : 1,
                        cursor: safePage <= 1 ? 'not-allowed' : 'pointer'
                    }}
                    disabled={safePage <= 1}
                    onClick={() => onPageChange(safePage - 1)}
                >
                    <ChevronLeft size={14} /> Prev
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    {getPageNumbers().map((p, idx) => {
                        if (typeof p === 'string') {
                            return (
                                <span key={`ellipsis-${idx}`} style={{ padding: '0 4px', color: 'var(--cs-text-muted)', fontSize: '12px' }}>
                                    …
                                </span>
                            );
                        }
                        const isActive = p === safePage;
                        return (
                            <button
                                key={p}
                                onClick={() => onPageChange(p)}
                                style={{
                                    minWidth: '32px',
                                    height: '32px',
                                    padding: '0 8px',
                                    borderRadius: '6px',
                                    fontSize: '12px',
                                    fontWeight: isActive ? 700 : 500,
                                    border: isActive ? '1px solid var(--cs-primary)' : '1px solid var(--cs-border)',
                                    background: isActive ? 'var(--cs-primary)' : 'transparent',
                                    color: isActive ? '#FFFFFF' : 'var(--cs-text-primary)',
                                    cursor: 'pointer',
                                    transition: 'all 0.15s ease',
                                }}
                            >
                                {p}
                            </button>
                        );
                    })}
                </div>

                <button
                    className="btn-ghost"
                    style={{
                        padding: '6px 12px',
                        fontSize: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        opacity: safePage >= totalPages ? 0.4 : 1,
                        cursor: safePage >= totalPages ? 'not-allowed' : 'pointer'
                    }}
                    disabled={safePage >= totalPages}
                    onClick={() => onPageChange(safePage + 1)}
                >
                    Next <ChevronRight size={14} />
                </button>
            </div>
        </div>
    );
}

export default function StaffPage() {
    const L = useLabels();
    const roleLabel = (r: string) => (r === 'Instructor' && L.teacher !== 'Teacher' ? L.teacher : (ROLE_LABELS[r] ?? r));
    const roleHelp: Record<string, string> = {
        ...ROLE_HELP,
        BranchManager: `Runs one branch: ${L.studentsLower}, attendance, billing and notices of that branch`,
        Instructor: `${L.batches}, attendance and notices for their ${L.sessionsLower}`,
        Staff: `Front office: ${L.studentsLower}, guardians, attendance and notices`,
    };
    const session = useSession();
    const { workspace } = useWorkspace();
    const { data: staff, error, reload } = useApi<StaffMember[]>('/staff?branchId=all');
    const { data: branchList, error: branchError, reload: reloadBranches } = useApi<Array<{ branchId: string; name: string }>>('/branches');
    const branches = branchList ?? workspace?.branches.filter(b => b.isActive) ?? null;
    const [userBranchFilter, setUserBranchFilter] = useState<string>('all');
    const [userSearch, setUserSearch] = useState<string>('');
    const [activeTab, setActiveTab] = useState<'users' | 'access'>('users');
    const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>('Instructor');
    const [pageFilter, setPageFilter] = useState<'accessible' | 'restricted' | 'all'>('accessible');
    const [searchQuery, setSearchQuery] = useState('');
    const [userPage, setUserPage] = useState(1);
    const [userPageSize, setUserPageSize] = useState(5);
    const [accessPage, setAccessPage] = useState(1);
    const [accessPageSize, setAccessPageSize] = useState(5);
    const [matrixPage, setMatrixPage] = useState(1);
    const [matrixPageSize, setMatrixPageSize] = useState(8);
    const [grantModalOpen, setGrantModalOpen] = useState(false);
    const [grantForm, setGrantForm] = useState<{ path: string; access: AccessType; branchScoped: boolean }>({
        path: '',
        access: 'full',
        branchScoped: false,
    });
    const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'danger' | 'info' } | null>(null);

    // Role & Page Access is saved on the academy (GET/PUT /page-access) and enforced by the API and the menu (QA O-1:
    // it used to live in this browser only). A role's access can be lowered from its normal level, never raised above it.
    const { data: savedAccess, reload: reloadAccess } = useApi<{ access: Record<string, Record<string, AccessType>> }>('/page-access');
    const roleAccessMap = useMemo<RolePageAccessMap>(() => {
        const map = buildDefaultAccessMap();
        for (const [role, pages] of Object.entries(savedAccess?.access ?? {})) {
            for (const [path, level] of Object.entries(pages ?? {})) {
                const cur = map[role]?.[path];
                if (cur && ACCESS_RANK[level] < ACCESS_RANK[cur.access]) map[role][path] = { ...cur, access: level };
            }
        }
        return map;
    }, [savedAccess]);

    const [adding, setAdding] = useState(false);
    const [form, setForm] = useState(emptyUser);
    // Same limits as POST /staff
    const userV = useFormValidation(form, {
        fullName: [rules.required('Full name'), rules.minLength('Full name', 2), rules.maxLength('Full name', 150)],
        title: [rules.maxLength('Job title', 100)],
        password: [passwordRule],
    });
    // Optional salary allocated with the new user (admins and Finance only; payroll.write)
    const [salary, setSalary] = useState<SalaryDraft>(emptySalary);
    const canAllocateSalary = can(session, 'payroll.write');
    const [phoneCountry, setPhoneCountry] = useState<CountryOption>(COUNTRIES[0]);
    const [phoneError, setPhoneError] = useState('');
    const [phoneTouched, setPhoneTouched] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [togglingId, setTogglingId] = useState<string | null>(null);
    const [accessOf, setAccessOf] = useState<StaffMember | null>(null);
    // "Assign Batches" for an instructor, separate from creating the instructor
    const [assignBatchesOf, setAssignBatchesOf] = useState<StaffMember | null>(null);
    const [emailOf, setEmailOf] = useState<StaffMember | null>(null);
    const [resetOf, setResetOf] = useState<StaffMember | null>(null);
    const resettingId = resetOf?.membershipId ?? null;
    const [staffCredentials, setStaffCredentials] = useState<{ membershipId?: string; fullName: string; email: string; role: string; password: string; reset?: boolean } | null>(null);
    // Emailing the sign-in details through the server's SMTP settings: idle, sending, sent, or the error to show
    const [credMail, setCredMail] = useState<{ state: 'idle' | 'sending' | 'sent' } | { state: 'error'; message: string }>({ state: 'idle' });
    // Once the email is sent the credentials pop-up closes itself after a few seconds
    useAutoClose(Boolean(staffCredentials) && credMail.state === 'sent', () => setStaffCredentials(null));
    const [copiedCreds, setCopiedCreds] = useState(false);
    const canManage = can(session, 'staff.write');

    const stats = [
        { label: 'Total Users', value: staff?.length ?? 0, color: '#6C63FF' },
        { label: L.teacher === 'Teacher' ? 'Instructors' : L.teachers, value: staff?.filter(s => s.role === 'Instructor').length ?? 0, color: '#10B981' },
        { label: 'Admin / Managers / Finance', value: staff?.filter(s => ['TenantAdmin', 'BranchManager', 'Finance', 'Staff'].includes(s.role)).length ?? 0, color: '#F59E0B' },
        { label: 'Inactive', value: staff?.filter(s => !s.isActive).length ?? 0, color: '#EF4444' },
    ];

    const showToast = (text: string, type: 'success' | 'danger' | 'info') => {
        setToastMessage({ text, type });
        setTimeout(() => setToastMessage(null), 4000);
    };
    /** The most a role may have on a page: its normal level (the API's role permissions decide it) */
    const defaultAccess = (role: string, path: string): AccessType => (ALL_PAGE_ITEMS.find(p => p.path === path)?.permissions[role] as AccessType | undefined) ?? 'none';

    const handleUpdateAccess = async (role: string, path: string, access: AccessType) => {
        const pageName = ALL_PAGE_ITEMS.find(p => p.path === path)?.page ?? path;
        const roleLabel = ROLE_METADATA[role]?.label ?? role;
        if (role === 'TenantAdmin') { showToast(`${roleLabel} always has full access.`, 'info'); return; }
        const max = defaultAccess(role, path);
        // A role cannot be given more than its normal access: say so instead of saving something else (owner QA O-25)
        if (max === 'none' && access !== 'none') { showToast(`${roleLabel} cannot use "${pageName}", so it cannot be granted.`, 'info'); return; }
        const level = ACCESS_RANK[access] > ACCESS_RANK[max] ? max : access;
        try {
            await api('/page-access', { method: 'PUT', body: JSON.stringify({ role, path, access: level }) });
            reloadAccess();
            const accessLabel = level === 'full' ? 'Full Access' : level === 'read' ? 'View Only' : 'No Access';
            const capped = level !== access ? ` (${accessLabel} is the most this role can have here)` : '';
            showToast(`Access updated: "${pageName}" is now ${accessLabel} for ${roleLabel}${capped}.`, level === 'none' ? 'danger' : 'success');
        } catch (err) {
            showToast((err as Error).message || 'Access could not be saved.', 'danger');
        }
    };

    const handleRemoveAccess = (role: string, path: string) => handleUpdateAccess(role, path, 'none');

    const handleResetRole = async (role: string) => {
        const roleLabel = ROLE_METADATA[role]?.label ?? role;
        if (role === 'TenantAdmin') { showToast(`${roleLabel} always has full access.`, 'info'); return; }
        try {
            await api('/page-access', { method: 'PUT', body: JSON.stringify({ role, reset: true }) });
            reloadAccess();
            showToast(`All page access for ${roleLabel} is back to the role's normal access.`, 'info');
        } catch (err) {
            showToast((err as Error).message || 'Access could not be reset.', 'danger');
        }
    };

    const currentRolePages = useMemo(() => {
        if (selectedRoleFilter === 'all') return [];
        return ALL_PAGE_ITEMS.map(item => {
            const cfg = roleAccessMap[selectedRoleFilter]?.[item.path] ?? { access: 'none', branchScoped: false };
            return {
                ...item,
                access: cfg.access,
                branchScoped: cfg.branchScoped,
            };
        });
    }, [roleAccessMap, selectedRoleFilter]);

    const accessiblePages = useMemo(() => currentRolePages.filter(p => p.access !== 'none'), [currentRolePages]);
    const restrictedPages = useMemo(() => currentRolePages.filter(p => p.access === 'none'), [currentRolePages]);
    // Only pages the role normally uses can be given back (owner QA O-25)
    const grantablePages = useMemo(
        () => restrictedPages.filter(p => (p.permissions[selectedRoleFilter] ?? 'none') !== 'none'),
        [restrictedPages, selectedRoleFilter]
    );

    const displayedPages = useMemo(() => {
        if (selectedRoleFilter === 'all') return [];
        return currentRolePages.filter(p => {
            if (pageFilter === 'accessible' && p.access === 'none') return false;
            if (pageFilter === 'restricted' && p.access !== 'none') return false;
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                return p.page.toLowerCase().includes(q) || p.path.toLowerCase().includes(q) || p.section.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
            }
            return true;
        });
    }, [currentRolePages, pageFilter, searchQuery, selectedRoleFilter]);

    const filteredStaffList = useMemo(() => {
        if (!staff) return [];
        const list = staff.filter(s => {
            if (userBranchFilter !== 'all') {
                if (s.branchId !== userBranchFilter && s.branchName !== userBranchFilter) return false;
            }
            if (userSearch.trim()) {
                const q = userSearch.toLowerCase().trim();
                const matchName = s.fullName.toLowerCase().includes(q);
                const matchEmail = s.email.toLowerCase().includes(q);
                const matchRole = s.role.toLowerCase().includes(q) || (ROLE_LABELS[s.role] && ROLE_LABELS[s.role].toLowerCase().includes(q));
                const matchBranch = s.branchName && s.branchName.toLowerCase().includes(q);
                if (!matchName && !matchEmail && !matchRole && !matchBranch) return false;
            }
            return true;
        });

        const roleRank: Record<string, number> = {
            TenantAdmin: 1,      // Academy Admin always displayed on the 1st number!
            BranchManager: 2,
            Finance: 3,
            Instructor: 4,
            Staff: 5,
        };

        return [...list].sort((a, b) => {
            const rankA = roleRank[a.role] ?? 99;
            const rankB = roleRank[b.role] ?? 99;
            if (rankA !== rankB) return rankA - rankB;

            // Prioritize logged-in user if multiple admins
            if (session?.user?.email) {
                if (a.email === session.user.email) return -1;
                if (b.email === session.user.email) return 1;
            }

            return a.fullName.localeCompare(b.fullName);
        });
    }, [staff, userBranchFilter, userSearch, session?.user?.email]);

    const totalUsers = filteredStaffList.length;
    const safeUserPage = Math.min(Math.max(1, userPage), Math.max(1, Math.ceil(totalUsers / userPageSize)));
    const paginatedStaff = useMemo(() => {
        const start = (safeUserPage - 1) * userPageSize;
        return filteredStaffList.slice(start, start + userPageSize);
    }, [filteredStaffList, safeUserPage, userPageSize]);

    const totalDisplayedPages = displayedPages.length;
    const safeAccessPage = Math.min(Math.max(1, accessPage), Math.max(1, Math.ceil(totalDisplayedPages / accessPageSize)));
    const paginatedDisplayedPages = useMemo(() => {
        const start = (safeAccessPage - 1) * accessPageSize;
        return displayedPages.slice(start, start + accessPageSize);
    }, [displayedPages, safeAccessPage, accessPageSize]);

    const totalMatrixPages = ALL_PAGE_ITEMS.length;
    const safeMatrixPage = Math.min(Math.max(1, matrixPage), Math.max(1, Math.ceil(totalMatrixPages / matrixPageSize)));
    const paginatedMatrixItems = useMemo(() => {
        const start = (safeMatrixPage - 1) * matrixPageSize;
        return ALL_PAGE_ITEMS.slice(start, start + matrixPageSize);
    }, [safeMatrixPage, matrixPageSize]);

    const openGrantModal = () => {
        setGrantForm({
            path: grantablePages[0]?.path ?? '',
            access: grantablePages[0] && grantablePages[0].permissions[selectedRoleFilter] === 'read' ? 'read' : 'full',
            branchScoped: false,
        });
        setGrantModalOpen(true);
    };

    const submitGrantAccess = (e: React.FormEvent) => {
        e.preventDefault();
        if (!grantForm.path) return;
        void handleUpdateAccess(selectedRoleFilter, grantForm.path, grantForm.access);
        setGrantModalOpen(false);
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setMessage(null);
        const salaryProblem = canAllocateSalary ? salaryError(salary) : null;
        if (salaryProblem) { setMessage(salaryProblem); return; }

        const fieldsOk = userV.validate();
        const phoneDigits = form.phone ? form.phone.replace(/\D/g, '') : '';
        const phoneErr = staffPhoneError(phoneDigits, phoneCountry);
        if (!fieldsOk) return;
        if (phoneErr) {
            setPhoneError(phoneErr);
            setPhoneTouched(true);
            return;
        }

        setBusy(true);
        try {
            const finalPhone = phoneDigits ? `${phoneCountry.dialCode} ${phoneDigits}`.trim() : null;
            const created = await api<{ membershipId: string; temporaryPassword?: string }>('/staff', {
                method: 'POST',
                body: JSON.stringify({
                    ...form,
                    fullName: form.fullName.trim(),
                    title: form.title.trim(),
                    phone: finalPhone,
                    branchId: form.branchId || null,
                    assignments: ['Instructor', 'Staff'].includes(form.role) ? form.assignments : undefined,
                    salary: canAllocateSalary && salary.enabled ? salaryPayload(salary) : undefined,
                    photo: form.photo || undefined,
                })
            });
            const assignedPassword = created?.temporaryPassword || form.password;
            setStaffCredentials({
                membershipId: created?.membershipId,
                fullName: form.fullName,
                email: form.email,
                role: form.role,
                password: assignedPassword,
            });
            setCopiedCreds(false);
            setCredMail({ state: 'idle' });
            setAdding(false);
            setForm(emptyUser);
            setSalary(emptySalary());
            setPhoneError('');
            setPhoneTouched(false);
            reload();
        } catch (err) {
            setMessage((err as Error).message);
        } finally {
            setBusy(false);
        }
    };

    // Opens the Reset password window (generate a password, or type one)
    const resetStaffPassword = (member: StaffMember) => setResetOf(member);

    const toggleActive = async (member: StaffMember) => {
        const nextState = !member.isActive;
        setTogglingId(member.membershipId);
        try {
            await api('/staff', {
                method: 'PUT',
                body: JSON.stringify({ membershipId: member.membershipId, isActive: nextState })
            });
            await reload();
            setToastMessage({
                text: `${member.fullName}'s account has been ${nextState ? 'activated' : 'deactivated'} successfully.`,
                type: nextState ? 'success' : 'info'
            });
            setTimeout(() => setToastMessage(null), 4000);
        } catch (err) {
            setMessage((err as Error).message);
        } finally {
            setTogglingId(null);
        }
    };

    const rolesToDisplay = selectedRoleFilter === 'all'
        ? Object.keys(ROLE_METADATA)
        : [selectedRoleFilter];

    return (
        <>
            <Topbar title={L.staffPageTitle} subtitle={L.staffPageSubtitle} />
            <div className="page-body">
                {message && !adding && (
                    <div className="cs-card" style={{ padding: '12px 16px', fontSize: '13px', display: 'flex', justifyContent: 'space-between', borderLeft: '4px solid var(--cs-danger)' }}>
                        <span>{message}</span>
                        <button className="btn-ghost" style={{ padding: '2px 8px', fontSize: '12px' }} onClick={() => setMessage(null)}>Dismiss</button>
                    </div>
                )}

                {toastMessage && (
                    <div style={{
                        padding: '12px 18px',
                        borderRadius: '10px',
                        background: toastMessage.type === 'danger' ? 'rgba(239, 68, 68, 0.12)' : toastMessage.type === 'info' ? 'rgba(79, 70, 229, 0.1)' : 'rgba(16, 185, 129, 0.12)',
                        border: `1px solid ${toastMessage.type === 'danger' ? '#EF4444' : toastMessage.type === 'info' ? '#6366F1' : '#10B981'}40`,
                        color: toastMessage.type === 'danger' ? '#EF4444' : toastMessage.type === 'info' ? '#4F46E5' : '#059669',
                        fontSize: '13px',
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <CheckCircle2 size={16} />
                            <span>{toastMessage.text}</span>
                        </div>
                        <button onClick={() => setToastMessage(null)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'inherit' }}>
                            <X size={14} />
                        </button>
                    </div>
                )}

                {/* Quick stats */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
                    {stats.map(s => (
                        <div key={s.label} className="cs-card" style={{ padding: '20px' }}>
                            <div style={{ fontSize: '28px', fontWeight: 800, color: s.color, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>{s.value}</div>
                            <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)', marginTop: '2px' }}>{s.label}</div>
                        </div>
                    ))}
                </div>

                {/* Switcher Tab: User vs Access */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                    <div className="tab-list">
                        <button
                            className={`tab-trigger${activeTab === 'users' ? ' active' : ''}`}
                            onClick={() => setActiveTab('users')}
                            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 22px', fontSize: '13px', fontWeight: 700 }}
                        >
                            <Users size={16} /> User Accounts ({staff?.length ?? 0})
                        </button>
                        <button
                            className={`tab-trigger${activeTab === 'access' ? ' active' : ''}`}
                            onClick={() => setActiveTab('access')}
                            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 22px', fontSize: '13px', fontWeight: 700 }}
                        >
                            <ShieldCheck size={16} /> Role & Page Access
                        </button>
                    </div>
                    {canManage && (
                        <button
                            className="btn-primary"
                            onClick={() => {
                                setForm({ ...emptyUser, password: generateRolePassword(emptyUser.role) });
                                setSalary(emptySalary());
                                setPhoneError('');
                                setPhoneTouched(false);
                                setMessage(null);
                                userV.reset();
                                setAdding(true);
                            }}
                            style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '9px 18px', fontSize: '13px', fontWeight: 700 }}
                        >
                            <Plus size={15} /> Add User
                        </button>
                    )}
                </div>

                {/* TAB 1: USERS */}
                {activeTab === 'users' && (
                    !staff ? <PageState error={error} /> : (
                        <div className="cs-card">
                            <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--cs-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                                <div>
                                    <div className="section-title">Academy Users</div>
                                    <div className="section-subtitle">Active staff accounts and assigned roles per campus branch</div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap', flex: '1 1 520px' }}>
                                    {branches && branches.length > 0 && (
                                        <select
                                            className="cs-input"
                                            value={userBranchFilter}
                                            onChange={e => { setUserBranchFilter(e.target.value); setUserPage(1); }}
                                            style={{ width: 'auto', minWidth: '150px', height: '36px', fontSize: '12.5px', padding: '0 10px' }}
                                        >
                                            <option value="all">All Branches ({staff.length})</option>
                                            {branches.map(b => (
                                                <option key={b.branchId} value={b.branchId}>
                                                    {b.name} ({staff.filter(s => s.branchId === b.branchId).length})
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                    {/* Wider search (it was a fixed 200px); shrinks on small screens */}
                                    <div style={{ position: 'relative', flex: '0 1 380px', minWidth: '220px' }}>
                                        <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--cs-text-muted)' }} />
                                        <input
                                            type="text"
                                            className="cs-input"
                                            placeholder="Search users..."
                                            value={userSearch}
                                            onChange={e => { setUserSearch(e.target.value); setUserPage(1); }}
                                            style={{ height: '36px', paddingLeft: '32px', fontSize: '12.5px', width: '100%' }}
                                        />
                                    </div>
                                    <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)', whiteSpace: 'nowrap' }}>
                                        {filteredStaffList.length} {filteredStaffList.length === 1 ? 'user' : 'users'}
                                    </span>
                                </div>
                            </div>
                            <div style={{ overflowX: 'auto' }}>
                                <table className="cs-table">
                                    <thead>
                                        <tr>
                                            <th>User</th>
                                            <th>Role &amp; branch</th>
                                            <th>{L.batches}</th>
                                            <th>Status</th>
                                            {canManage && <th>Access</th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {paginatedStaff.length === 0 ? (
                                            <tr>
                                                <td colSpan={canManage ? 5 : 4} style={{ textAlign: 'center', padding: '40px', color: 'var(--cs-text-muted)' }}>
                                                    No user accounts found. Click &quot;+ Add User&quot; above to create one.
                                                </td>
                                            </tr>
                                        ) : (
                                            paginatedStaff.map(s => (
                                                <tr key={s.membershipId} data-focus-id={s.membershipId}>
                                                    <td>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                            <div className="avatar-placeholder" style={{ width: 40, height: 40, fontSize: '13px', overflow: 'hidden', flexShrink: 0, boxShadow: '0 0 0 2px #fff, 0 0 0 3px #E2E8F0', background: s.photo ? '#F1F5F9' : undefined }}>
                                                                {s.photo
                                                                    // eslint-disable-next-line @next/next/no-img-element -- the photo is a data URL
                                                                    ? <img src={s.photo} alt={`Photo of ${s.fullName}`} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top', display: 'block' }} />
                                                                    : initials(s.fullName)}
                                                            </div>
                                                            <div>
                                                                <div className="cell-nowrap" style={{ fontWeight: 600, fontSize: '13px' }}>{s.fullName}</div>
                                                                {s.title && <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}>{s.title}</div>}
                                                                <div className="cell-nowrap" style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '2px', display: 'flex', alignItems: 'center' }}>
                                                                    <Mail size={10} style={{ marginRight: 4 }} />{s.email}
                                                                    {canManage && s.email !== session?.user.email && (
                                                                        <button type="button" onClick={() => setEmailOf(s)} title="Change sign-in email" aria-label={`Change sign-in email of ${s.fullName}`}
                                                                            style={{ marginLeft: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 20, height: 20, borderRadius: 6, border: '1px solid var(--cs-border)', background: '#fff', color: 'var(--cs-primary)', cursor: 'pointer' }}>
                                                                            <Pencil size={10} />
                                                                        </button>
                                                                    )}
                                                                </div>
                                                                {s.phone && <div className="cell-nowrap" style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}><Phone size={10} style={{ marginRight: 4 }} />{s.phone}</div>}
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <span className={`badge ${roleColors[s.role] ?? 'badge-secondary'}`}><Shield size={10} /> {roleLabel(s.role)}</span>
                                                        <div className="cell-nowrap" style={{ fontSize: '12px', color: 'var(--cs-text-secondary)', marginTop: '5px', display: 'flex', alignItems: 'center', gap: '4px' }}><MapPin size={11} />{s.branchName ?? 'All Branches'}</div>
                                                    </td>
                                                    <td>
                                                        {s.role !== 'Staff' && s.role !== 'Instructor' ? <BadgeList value={s.batches} className="badge-secondary" /> : (() => {
                                                            const batchItems = s.batches ? s.batches.split(', ').map(b => b.trim()).filter(Boolean) : [];
                                                            const assignedItems = s.assignedTo ?? [];
                                                            // An instructor's column shows the batches they actually teach; eligible courses are listed apart
                                                            const items = s.role === 'Instructor' ? batchItems : (batchItems.length > 0 ? batchItems : assignedItems);
                                                            const eligibleCourses = s.role === 'Instructor' ? (s.assignments?.courseIds?.length ?? 0) : 0;
                                                            return (
                                                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '5px' }}>
                                                                    {items.length === 0
                                                                        ? (s.role === 'Instructor'
                                                                            ? <span className="badge badge-warning" title={`No ${L.batchesLower} assigned yet`}>No {L.batchesLower} yet</span>
                                                                            : <span className={`badge ${s.branchName ? 'badge-warning' : 'badge-secondary'}`}>{s.branchName ? 'None assigned' : `All ${L.coursesLower}`}</span>)
                                                                        : items.slice(0, 4).map(item => <span key={item} className="badge badge-secondary" title={item} style={{ whiteSpace: 'normal', maxWidth: '230px', textAlign: 'left', lineHeight: 1.35, borderRadius: '8px', padding: '4px 10px' }}>{item}</span>)}
                                                                    {items.length > 4 && <span style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }} title={items.slice(4).join(', ')}>+ {items.length - 4} more</span>}
                                                                    {s.role === 'Instructor' && (
                                                                        <span style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}>
                                                                            Eligible: {eligibleCourses === 0 ? `all ${L.coursesLower}` : `${eligibleCourses} ${eligibleCourses === 1 ? L.courseLower : L.coursesLower}`}
                                                                        </span>
                                                                    )}
                                                                    {canManage && s.role === 'Instructor' ? (
                                                                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                                                            <button type="button" className="btn-primary" style={{ padding: '3px 10px', fontSize: '11.5px', height: 'auto' }} onClick={() => setAssignBatchesOf(s)}>Assign {L.batchesLower}</button>
                                                                            <button type="button" className="btn-secondary" style={{ padding: '3px 10px', fontSize: '11.5px', height: 'auto' }} onClick={() => setAccessOf(s)}>Eligible {L.coursesLower}</button>
                                                                        </div>
                                                                    ) : canManage && <button type="button" className="btn-secondary" style={{ padding: '3px 10px', fontSize: '11.5px', height: 'auto' }} onClick={() => setAccessOf(s)}>Assign {L.coursesLower} &amp; {L.batchesLower}</button>}
                                                                </div>
                                                            );
                                                        })()}
                                                    </td>
                                                    <td>
                                                        <span className={`badge ${s.isActive ? 'badge-success' : 'badge-secondary'}`}>{s.isActive ? 'active' : 'inactive'}</span>
                                                        <div className="cell-nowrap" style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '4px' }}>Last login {formatDate(s.lastLoginAt)}</div>
                                                    </td>
                                                    {canManage && (
                                                        <td style={{ verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                                                            {s.email === session?.user.email ? (
                                                                <span style={{
                                                                    fontSize: '11px',
                                                                    fontWeight: 600,
                                                                    color: 'var(--cs-text-muted)',
                                                                    background: 'var(--cs-surface-2)',
                                                                    padding: '4px 10px',
                                                                    borderRadius: '6px',
                                                                    border: '1px solid var(--cs-border)',
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: '4px',
                                                                }}>
                                                                    <Shield size={11} /> You
                                                                </span>
                                                            ) : (
                                                                <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'stretch', gap: '6px', minWidth: '138px' }}>
                                                                    <button
                                                                        type="button"
                                                                        className="btn-secondary"
                                                                        onClick={() => resetStaffPassword(s)}
                                                                        disabled={resettingId === s.membershipId}
                                                                        title={`Create a new sign-in password for ${s.fullName}`}
                                                                        style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px', fontSize: '12px', fontWeight: 600, padding: '6px 10px', borderRadius: '8px', height: 'auto' }}
                                                                    >
                                                                        {resettingId === s.membershipId ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <KeyRound size={13} />}
                                                                        <span>Reset password</span>
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => toggleActive(s)}
                                                                        disabled={togglingId === s.membershipId}
                                                                        style={{
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        justifyContent: 'center',
                                                                        gap: '6px',
                                                                        fontSize: '12px',
                                                                        fontWeight: 600,
                                                                        padding: '6px 14px',
                                                                        borderRadius: '8px',
                                                                        cursor: togglingId === s.membershipId ? 'not-allowed' : 'pointer',
                                                                        transition: 'all 0.15s ease',
                                                                        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
                                                                        ...(s.isActive ? {
                                                                            background: '#FEF2F2',
                                                                            border: '1px solid #FECACA',
                                                                            color: '#DC2626',
                                                                        } : {
                                                                            background: '#ECFDF5',
                                                                            border: '1px solid #A7F3D0',
                                                                            color: '#059669',
                                                                        }),
                                                                    }}
                                                                    onMouseEnter={e => {
                                                                        if (togglingId === s.membershipId) return;
                                                                        if (s.isActive) {
                                                                            e.currentTarget.style.background = '#FEE2E2';
                                                                            e.currentTarget.style.borderColor = '#FCA5A5';
                                                                            e.currentTarget.style.color = '#B91C1C';
                                                                            e.currentTarget.style.transform = 'translateY(-1px)';
                                                                        } else {
                                                                            e.currentTarget.style.background = '#D1FAE5';
                                                                            e.currentTarget.style.borderColor = '#6EE7B7';
                                                                            e.currentTarget.style.color = '#047857';
                                                                            e.currentTarget.style.transform = 'translateY(-1px)';
                                                                        }
                                                                    }}
                                                                    onMouseLeave={e => {
                                                                        e.currentTarget.style.transform = 'translateY(0)';
                                                                        if (s.isActive) {
                                                                            e.currentTarget.style.background = '#FEF2F2';
                                                                            e.currentTarget.style.borderColor = '#FECACA';
                                                                            e.currentTarget.style.color = '#DC2626';
                                                                        } else {
                                                                            e.currentTarget.style.background = '#ECFDF5';
                                                                            e.currentTarget.style.borderColor = '#A7F3D0';
                                                                            e.currentTarget.style.color = '#059669';
                                                                        }
                                                                    }}
                                                                    title={s.isActive ? `Click to deactivate ${s.fullName}` : `Click to activate ${s.fullName}`}
                                                                >
                                                                    {togglingId === s.membershipId ? (
                                                                        <>
                                                                            <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
                                                                            <span>{s.isActive ? 'Deactivating…' : 'Activating…'}</span>
                                                                        </>
                                                                    ) : s.isActive ? (
                                                                        <>
                                                                            <UserX size={13} />
                                                                            <span>Deactivate</span>
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <UserCheck size={13} />
                                                                            <span>Activate</span>
                                                                        </>
                                                                    )}
                                                                </button>
                                                                </div>
                                                            )}
                                                        </td>
                                                    )}
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                            <PaginationControls
                                currentPage={safeUserPage}
                                totalItems={totalUsers}
                                pageSize={userPageSize}
                                onPageChange={setUserPage}
                                onPageSizeChange={(newSize) => { setUserPageSize(newSize); setUserPage(1); }}
                                pageSizeOptions={[5, 10, 20]}
                                itemLabel="users"
                            />
                        </div>
                    )
                )}

                {/* TAB 2: ACCESS & PERMISSIONS */}
                {activeTab === 'access' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                        {/* Toast Feedback */}
                        {toastMessage && (
                            <div style={{
                                padding: '12px 18px',
                                borderRadius: '10px',
                                background: toastMessage.type === 'danger' ? 'rgba(239, 68, 68, 0.12)' : toastMessage.type === 'info' ? 'rgba(6, 182, 212, 0.12)' : 'rgba(16, 185, 129, 0.12)',
                                border: `1px solid ${toastMessage.type === 'danger' ? '#EF4444' : toastMessage.type === 'info' ? '#06B6D4' : '#10B981'}40`,
                                color: toastMessage.type === 'danger' ? '#EF4444' : toastMessage.type === 'info' ? '#06B6D4' : '#10B981',
                                fontSize: '13px',
                                fontWeight: 600,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                animation: 'fadeIn 0.2s ease',
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <CheckCircle2 size={16} />
                                    <span>{toastMessage.text}</span>
                                </div>
                                <button onClick={() => setToastMessage(null)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'inherit' }}>
                                    <X size={14} />
                                </button>
                            </div>
                        )}

                        {/* Role selection bar */}
                        <div className="cs-card" style={{ padding: '18px 24px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px', marginBottom: '14px' }}>
                                <div>
                                    <div className="section-title">Select Role to Manage Page Access</div>
                                    <div className="section-subtitle">Click a role to view all accessible pages, grant new page access, remove access, or change access types</div>
                                </div>
                                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                    {Object.entries(ROLE_METADATA).map(([key, meta]) => {
                                        const accCount = ALL_PAGE_ITEMS.filter(p => (roleAccessMap[key]?.[p.path]?.access ?? 'none') !== 'none').length;
                                        const isSelected = selectedRoleFilter === key;
                                        return (
                                            <button
                                                key={key}
                                                onClick={() => { setSelectedRoleFilter(key); setPageFilter('accessible'); setSearchQuery(''); setAccessPage(1); }}
                                                style={{
                                                    padding: '7px 14px', borderRadius: '20px', fontSize: '12px', fontWeight: 700,
                                                    cursor: 'pointer', border: '1px solid',
                                                    background: isSelected ? `${meta.color}20` : 'transparent',
                                                    borderColor: isSelected ? meta.color : 'var(--cs-border)',
                                                    color: isSelected ? meta.color : 'var(--cs-text-muted)',
                                                    transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: '8px'
                                                }}
                                            >
                                                <Shield size={13} /> {meta.label}
                                                <span style={{
                                                    fontSize: '10px',
                                                    padding: '2px 7px',
                                                    borderRadius: '10px',
                                                    background: isSelected ? meta.color : 'var(--cs-surface-2)',
                                                    color: isSelected ? '#FFFFFF' : 'var(--cs-text-secondary)',
                                                    fontWeight: 700
                                                }}>
                                                    {accCount}
                                                </span>
                                            </button>
                                        );
                                    })}
                                    <button
                                        onClick={() => { setSelectedRoleFilter('all'); setMatrixPage(1); }}
                                        style={{
                                            padding: '7px 14px', borderRadius: '20px', fontSize: '12px', fontWeight: 600,
                                            cursor: 'pointer', border: '1px solid var(--cs-border)',
                                            background: selectedRoleFilter === 'all' ? 'rgba(108,99,255,0.15)' : 'transparent',
                                            borderColor: selectedRoleFilter === 'all' ? '#6C63FF' : 'var(--cs-border)',
                                            color: selectedRoleFilter === 'all' ? '#8B85FF' : 'var(--cs-text-muted)',
                                            transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: '6px'
                                        }}
                                    >
                                        <Sliders size={13} /> All Roles Matrix
                                    </button>
                                </div>
                            </div>

                            {/* Role spotlight card (when a specific role is selected) */}
                            {selectedRoleFilter !== 'all' && (() => {
                                const meta = ROLE_METADATA[selectedRoleFilter];
                                return (
                                    <div style={{
                                        background: 'var(--cs-surface-2)',
                                        borderRadius: '12px',
                                        padding: '18px 22px',
                                        border: `1px solid ${meta.color}35`,
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '12px'
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                                <div style={{
                                                    width: 40, height: 40, borderRadius: '10px',
                                                    background: `${meta.color}20`,
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    color: meta.color, flexShrink: 0
                                                }}>
                                                    <Shield size={20} />
                                                </div>
                                                <div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        <span style={{ fontSize: '16px', fontWeight: 800, color: 'var(--cs-text-primary)' }}>
                                                            {meta.label}
                                                        </span>
                                                        <span className={`badge ${meta.badge}`} style={{ fontSize: '11px', padding: '3px 8px' }}>
                                                            <MapPin size={11} style={{ marginRight: 3 }} /> {meta.scope}
                                                        </span>
                                                    </div>
                                                    <div style={{ fontSize: '12px', color: 'var(--cs-text-secondary)', marginTop: '2px', lineHeight: 1.4 }}>
                                                        {meta.description}
                                                    </div>
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                <button
                                                    className="btn-primary"
                                                    style={{ padding: '7px 15px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                                    onClick={openGrantModal}
                                                    disabled={grantablePages.length === 0}
                                                    title={grantablePages.length === 0 ? 'Every page this role can use is already open to it' : undefined}
                                                >
                                                    <Plus size={13} /> Grant Page Access
                                                </button>
                                                <button
                                                    className="btn-ghost"
                                                    style={{ padding: '7px 12px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '5px' }}
                                                    onClick={() => handleResetRole(selectedRoleFilter)}
                                                    title="Reset role to default permissions"
                                                >
                                                    <RotateCcw size={12} /> Reset Defaults
                                                </button>
                                            </div>
                                        </div>

                                        {/* Status chips */}
                                        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', borderTop: '1px solid var(--cs-border)', paddingTop: '10px' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', background: 'var(--cs-surface)', padding: '5px 12px', borderRadius: '6px', border: '1px solid var(--cs-border)' }}>
                                                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10B981' }}></span>
                                                <span style={{ color: 'var(--cs-text-muted)' }}>Accessible Pages:</span>
                                                <strong style={{ color: '#10B981' }}>{accessiblePages.length}</strong>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', background: 'var(--cs-surface)', padding: '5px 12px', borderRadius: '6px', border: '1px solid var(--cs-border)' }}>
                                                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#94A3B8' }}></span>
                                                <span style={{ color: 'var(--cs-text-muted)' }}>Restricted Pages:</span>
                                                <strong style={{ color: 'var(--cs-text-muted)' }}>{restrictedPages.length}</strong>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', background: 'var(--cs-surface)', padding: '5px 12px', borderRadius: '6px', border: '1px solid var(--cs-border)' }}>
                                                <Users size={12} color="#6C63FF" />
                                                <span style={{ color: 'var(--cs-text-muted)' }}>Staff Assigned:</span>
                                                <strong style={{ color: '#6C63FF' }}>{staff?.filter(s => s.role === selectedRoleFilter).length ?? 0}</strong>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })()}
                        </div>

                        {/* SINGLE ROLE: PAGE ACCESS LIST & EDITOR */}
                        {selectedRoleFilter !== 'all' && (
                            <>
                                {/* Filter bar */}
                                <div className="cs-card" style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                        <button
                                            className={`tab-trigger${pageFilter === 'accessible' ? ' active' : ''}`}
                                            onClick={() => { setPageFilter('accessible'); setAccessPage(1); }}
                                            style={{ padding: '6px 14px', fontSize: '12px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}
                                        >
                                            <CheckCircle2 size={13} color={pageFilter === 'accessible' ? '#10B981' : undefined} />
                                            Accessible Pages ({accessiblePages.length})
                                        </button>
                                        <button
                                            className={`tab-trigger${pageFilter === 'restricted' ? ' active' : ''}`}
                                            onClick={() => { setPageFilter('restricted'); setAccessPage(1); }}
                                            style={{ padding: '6px 14px', fontSize: '12px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}
                                        >
                                            <Lock size={13} />
                                            Restricted Pages ({restrictedPages.length})
                                        </button>
                                        <button
                                            className={`tab-trigger${pageFilter === 'all' ? ' active' : ''}`}
                                            onClick={() => { setPageFilter('all'); setAccessPage(1); }}
                                            style={{ padding: '6px 14px', fontSize: '12px', fontWeight: 600 }}
                                        >
                                            All Pages ({ALL_PAGE_ITEMS.length})
                                        </button>
                                    </div>

                                    {/* Wider search (it was a fixed 280px); grows into the free space of the row, shrinks on small screens */}
                                    <div style={{ position: 'relative', flex: '1 1 360px', maxWidth: '520px', minWidth: '240px', marginLeft: 'auto' }}>
                                        <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--cs-text-muted)' }} />
                                        <input
                                            className="cs-input"
                                            style={{ paddingLeft: '32px', fontSize: '12px', width: '100%' }}
                                            placeholder="Search pages or path..."
                                            value={searchQuery}
                                            onChange={e => { setSearchQuery(e.target.value); setAccessPage(1); }}
                                        />
                                        {searchQuery && (
                                            <button onClick={() => { setSearchQuery(''); setAccessPage(1); }} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--cs-text-muted)' }}>
                                                <X size={12} />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Accessible Pages Table */}
                                <div className="cs-card">
                                    <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--cs-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                                        <div>
                                            <div className="section-title">
                                                {pageFilter === 'accessible' ? `Accessible Pages for ${ROLE_METADATA[selectedRoleFilter]?.label}` : pageFilter === 'restricted' ? `Restricted Pages for ${ROLE_METADATA[selectedRoleFilter]?.label}` : `All Pages for ${ROLE_METADATA[selectedRoleFilter]?.label}`}
                                            </div>
                                            <div className="section-subtitle">
                                                Edit access level, toggle branch scope, or remove access for each page
                                            </div>
                                        </div>
                                        <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                                            {displayedPages.length} {displayedPages.length === 1 ? 'page' : 'pages'} total
                                        </span>
                                    </div>

                                    <div style={{ overflowX: 'auto' }}>
                                        <table className="cs-table">
                                            <thead>
                                                <tr>
                                                    <th style={{ width: '320px' }}>Page & Section</th>
                                                    <th style={{ width: '130px' }}>Current Access</th>
                                                    <th style={{ width: '210px' }}>Edit Access Type</th>
                                                    <th style={{ width: '160px' }}>Branch Scope</th>
                                                    <th style={{ width: '130px', textAlign: 'right' }}>Action</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {displayedPages.length === 0 && (
                                                    <tr>
                                                        <td colSpan={5} style={{ textAlign: 'center', padding: '40px', color: 'var(--cs-text-muted)' }}>
                                                            {pageFilter === 'accessible'
                                                                ? `No accessible pages for this role. Click "+ Grant Page Access" above to give page access.`
                                                                : `No pages found matching the filter.`}
                                                        </td>
                                                    </tr>
                                                )}
                                                {paginatedDisplayedPages.map(p => (
                                                    <tr key={p.path}>
                                                        <td>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                <span style={{ fontWeight: 600, fontSize: '13px', color: 'var(--cs-text-primary)' }}>
                                                                    {p.page}
                                                                </span>
                                                                <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '4px', background: 'var(--cs-surface-2)', color: 'var(--cs-text-muted)', border: '1px solid var(--cs-border)' }}>
                                                                    {p.section}
                                                                </span>
                                                            </div>
                                                            <code style={{ fontSize: '11px', color: 'var(--cs-text-muted)', background: 'var(--cs-surface-2)', padding: '1px 6px', borderRadius: '4px', display: 'inline-block', marginTop: '3px' }}>
                                                                {p.path}
                                                            </code>
                                                            <div style={{ fontSize: '11px', color: 'var(--cs-text-secondary)', marginTop: '4px', lineHeight: 1.3 }}>
                                                                {p.description}
                                                            </div>
                                                        </td>
                                                        <td>
                                                            {p.access === 'full' && (
                                                                <span className="badge badge-success" style={{ fontSize: '11px', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                    <CheckCircle2 size={12} /> Full Access
                                                                </span>
                                                            )}
                                                            {p.access === 'read' && (
                                                                <span className="badge badge-info" style={{ fontSize: '11px', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                    <Eye size={12} /> View Only
                                                                </span>
                                                            )}
                                                            {p.access === 'none' && (
                                                                <span className="badge badge-secondary" style={{ fontSize: '11px', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '4px', opacity: 0.7 }}>
                                                                    <Lock size={11} /> No Access
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td>
                                                            <select
                                                                className="cs-input"
                                                                style={{ fontSize: '12px', padding: '6px 10px' }}
                                                                value={p.access}
                                                                disabled={selectedRoleFilter === 'TenantAdmin'}
                                                                onChange={e => handleUpdateAccess(selectedRoleFilter, p.path, e.target.value as AccessType)}
                                                            >
                                                                <option value="full" disabled={ACCESS_RANK[defaultAccess(selectedRoleFilter, p.path)] < 2}>Full Access (Read & Write)</option>
                                                                <option value="read" disabled={ACCESS_RANK[defaultAccess(selectedRoleFilter, p.path)] < 1}>View Only (Read-Only)</option>
                                                                <option value="none">No Access (Revoked)</option>
                                                            </select>
                                                        </td>
                                                        <td>
                                                            {p.access !== 'none' ? (
                                                                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px' }} title="Set by the role: branch users always work in their own branch">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={p.branchScoped}
                                                                        disabled
                                                                        readOnly
                                                                    />
                                                                    <span style={{ color: p.branchScoped ? '#10B981' : 'var(--cs-text-secondary)', fontWeight: p.branchScoped ? 600 : 400 }}>
                                                                        {p.branchScoped ? 'Branch Scoped' : 'All Branches'}
                                                                    </span>
                                                                </label>
                                                            ) : (
                                                                <span style={{ color: 'var(--cs-text-muted)', fontSize: '12px' }}>—</span>
                                                            )}
                                                        </td>
                                                        <td style={{ textAlign: 'right' }}>
                                                            {p.access !== 'none' ? (
                                                                <button
                                                                    className="btn-secondary"
                                                                    style={{ padding: '5px 12px', fontSize: '12px', color: '#EF4444', borderColor: '#EF444440' }}
                                                                    onClick={() => handleRemoveAccess(selectedRoleFilter, p.path)}
                                                                    title="Revoke access for this page"
                                                                >
                                                                    <Trash2 size={12} style={{ marginRight: 4 }} /> Remove
                                                                </button>
                                                            ) : (
                                                                <button
                                                                    className="btn-primary"
                                                                    style={{ padding: '5px 12px', fontSize: '12px' }}
                                                                    onClick={() => handleUpdateAccess(selectedRoleFilter, p.path, defaultAccess(selectedRoleFilter, p.path))}
                                                                    disabled={defaultAccess(selectedRoleFilter, p.path) === 'none'}
                                                                    title={defaultAccess(selectedRoleFilter, p.path) === 'none' ? 'This role cannot use this page' : 'Give back the role\'s normal access to this page'}
                                                                >
                                                                    <Plus size={12} style={{ marginRight: 4 }} /> Grant
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    <PaginationControls
                                        currentPage={safeAccessPage}
                                        totalItems={displayedPages.length}
                                        pageSize={accessPageSize}
                                        onPageChange={setAccessPage}
                                        onPageSizeChange={(newSize) => { setAccessPageSize(newSize); setAccessPage(1); }}
                                        pageSizeOptions={[5, 8, 16]}
                                        itemLabel="pages"
                                    />
                                </div>
                            </>
                        )}

                        {/* ALL ROLES MATRIX (WHEN 'ALL' IS SELECTED) */}
                        {selectedRoleFilter === 'all' && (
                            <div className="cs-card">
                                <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--cs-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                                    <div>
                                        <div className="section-title">All Roles & Page Access Matrix</div>
                                        <div className="section-subtitle">Click any role column or cell to inspect and customize its page permissions</div>
                                    </div>
                                    <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                                        {ALL_PAGE_ITEMS.length} pages total
                                    </span>
                                </div>
                                <div style={{ overflowX: 'auto' }}>
                                    <table className="cs-table">
                                        <thead>
                                            <tr>
                                                <th style={{ width: '280px' }}>Page / Dashboard Section</th>
                                                {rolesToDisplay.map(r => (
                                                    <th
                                                        key={r}
                                                        style={{ textAlign: 'center', minWidth: '150px', cursor: 'pointer' }}
                                                        onClick={() => { setSelectedRoleFilter(r); setPageFilter('accessible'); setAccessPage(1); }}
                                                        title={`Click to inspect & edit ${ROLE_METADATA[r]?.label}`}
                                                    >
                                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                                                            <span className={`badge ${roleColors[r] ?? 'badge-secondary'}`} style={{ fontSize: '11px' }}>
                                                                {ROLE_METADATA[r]?.label ?? r}
                                                            </span>
                                                            <span style={{ fontSize: '10px', color: '#6C63FF', fontWeight: 600 }}>
                                                                Click to Edit →
                                                            </span>
                                                        </div>
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {paginatedMatrixItems.map((item, idx) => {
                                                const prevItem = paginatedMatrixItems[idx - 1];
                                                const showSectionHeader = !prevItem || prevItem.section !== item.section;
                                                return (
                                                    <Fragment key={item.path}>
                                                        {showSectionHeader && (
                                                            <tr style={{ background: 'var(--cs-surface-2)' }}>
                                                                <td colSpan={rolesToDisplay.length + 1} style={{ padding: '10px 24px', fontWeight: 800, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--cs-text-muted)' }}>
                                                                    {item.section}
                                                                </td>
                                                            </tr>
                                                        )}
                                                        <tr>
                                                            <td>
                                                                <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--cs-text-primary)' }}>
                                                                    {item.page}
                                                                </div>
                                                                <code style={{ fontSize: '11px', color: 'var(--cs-text-muted)', background: 'var(--cs-surface-2)', padding: '1px 6px', borderRadius: '4px' }}>
                                                                    {item.path}
                                                                </code>
                                                                <div style={{ fontSize: '11px', color: 'var(--cs-text-secondary)', marginTop: '4px', lineHeight: 1.3 }}>
                                                                    {item.description}
                                                                </div>
                                                            </td>
                                                            {rolesToDisplay.map(r => {
                                                                const cfg = roleAccessMap[r]?.[item.path] ?? { access: item.permissions[r] ?? 'none', branchScoped: item.branchScopedFor?.includes(r) ?? false };
                                                                return (
                                                                    <td
                                                                        key={r}
                                                                        style={{ textAlign: 'center', verticalAlign: 'middle', cursor: 'pointer' }}
                                                                        onClick={() => { setSelectedRoleFilter(r); setPageFilter('accessible'); setAccessPage(1); }}
                                                                        title={`Click to edit access for ${ROLE_METADATA[r]?.label}`}
                                                                    >
                                                                        {cfg.access === 'full' && (
                                                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                                                                                <span className="badge badge-success" style={{ fontSize: '11px', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                                    <CheckCircle2 size={12} /> Full Access
                                                                                </span>
                                                                                {cfg.branchScoped && (
                                                                                    <span style={{ fontSize: '10px', color: '#10B981', fontWeight: 600 }}>
                                                                                        (Branch Only)
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                        )}
                                                                        {cfg.access === 'read' && (
                                                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                                                                                <span className="badge badge-info" style={{ fontSize: '11px', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                                    <Eye size={12} /> View Only
                                                                                </span>
                                                                                {cfg.branchScoped && (
                                                                                    <span style={{ fontSize: '10px', color: '#06B6D4', fontWeight: 600 }}>
                                                                                        (Branch Only)
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                        )}
                                                                        {cfg.access === 'none' && (
                                                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                                                                                <span className="badge badge-secondary" style={{ fontSize: '11px', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '4px', opacity: 0.7 }}>
                                                                                    <Lock size={11} /> No Access
                                                                                </span>
                                                                            </div>
                                                                        )}
                                                                    </td>
                                                                );
                                                            })}
                                                        </tr>
                                                    </Fragment>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                                <PaginationControls
                                    currentPage={safeMatrixPage}
                                    totalItems={ALL_PAGE_ITEMS.length}
                                    pageSize={matrixPageSize}
                                    onPageChange={setMatrixPage}
                                    onPageSizeChange={(newSize) => { setMatrixPageSize(newSize); setMatrixPage(1); }}
                                    pageSizeOptions={[5, 8, 16]}
                                    itemLabel="pages"
                                />
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Grant Page Access Modal */}
            {grantModalOpen && (
                <Modal title={`Grant Page Access — ${roleLabel(selectedRoleFilter)}`} onClose={() => setGrantModalOpen(false)}>
                    <form onSubmit={submitGrantAccess} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                        <div>
                            <label className="cs-label">Select Page</label>
                            <select
                                className="cs-input"
                                required
                                value={grantForm.path}
                                onChange={e => {
                                    const path = e.target.value;
                                    const max = defaultAccess(selectedRoleFilter, path);
                                    setGrantForm({ ...grantForm, path, access: max === 'read' ? 'read' : grantForm.access });
                                }}
                            >
                                <option value="">Choose a restricted page…</option>
                                {grantablePages.map(p => (
                                    <option key={p.path} value={p.path}>
                                        {p.page} ({p.section}) — {p.path}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="cs-label">Type of Access</label>
                            <select
                                className="cs-input"
                                value={grantForm.access}
                                onChange={e => setGrantForm({ ...grantForm, access: e.target.value as AccessType })}
                            >
                                <option value="full" disabled={!!grantForm.path && defaultAccess(selectedRoleFilter, grantForm.path) !== 'full'}>Full Access (Can view, create and modify records)</option>
                                <option value="read">View Only (Can read data without edit rights)</option>
                            </select>
                        </div>
                        <p style={{ margin: 0, fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                            A role can be given back up to its normal access, not more. Branch users always work in their own branch.
                        </p>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                            <button type="button" className="btn-secondary" onClick={() => setGrantModalOpen(false)}>
                                Cancel
                            </button>
                            <button type="submit" className="btn-primary" disabled={!grantForm.path}>
                                Grant Access
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {assignBatchesOf && (
                <AssignBatchesModal member={assignBatchesOf} onClose={() => setAssignBatchesOf(null)}
                    onSaved={summary => { setToastMessage({ text: summary, type: 'success' }); setTimeout(() => setToastMessage(null), 4000); reload(); }} />
            )}
            {accessOf && (
                <StaffAccessDialog member={accessOf} branches={branches ?? []} onClose={() => setAccessOf(null)}
                    onSaved={() => { setToastMessage({ text: `Access of ${accessOf.fullName} saved.`, type: 'success' }); setTimeout(() => setToastMessage(null), 4000); setAccessOf(null); reload(); }} />
            )}

            {adding && (
                <Modal
                    title="Add Academy User"
                    onClose={() => { setAdding(false); setSalary(emptySalary()); setPhoneError(''); setPhoneTouched(false); setMessage(null); }}
                    maxWidth="680px"
                >
                    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                        <PhotoUploadField value={form.photo} onChange={photo => setForm(f => ({ ...f, photo }))} name={form.fullName.trim()} disabled={busy} />
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                            <div>
                                <label className="cs-label">Full Name <span style={{ color: '#EF4444' }}>*</span></label>
                                <input className="cs-input" required minLength={2} maxLength={150} value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })}
                                    onBlur={userV.touch('fullName')} style={invalidStyle(userV.error('fullName'))} />
                                <FieldError message={userV.error('fullName')} />
                            </div>
                            <div>
                                <label className="cs-label">Job Title</label>
                                <input className="cs-input" maxLength={100} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })}
                                    onBlur={userV.touch('title')} style={invalidStyle(userV.error('title'))} />
                                <FieldError message={userV.error('title')} />
                            </div>
                            <div>
                                <label className="cs-label">Email (sign-in) <span style={{ color: '#EF4444' }}>*</span></label>
                                <input className="cs-input" type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
                            </div>
                            <div>
                                <label className="cs-label">Phone</label>
                                <CountryPhoneInput
                                    value={form.phone}
                                    selectedCountry={phoneCountry}
                                    onCountryChange={country => {
                                        setPhoneCountry(country);
                                        if (phoneTouched) {
                                            setPhoneError(staffPhoneError(form.phone, country));
                                        }
                                    }}
                                    onChange={(val: string, country: CountryOption) => {
                                        setForm(f => ({ ...f, phone: val }));
                                        setPhoneCountry(country);
                                        if (phoneTouched) {
                                            setPhoneError(staffPhoneError(val, country));
                                        }
                                    }}
                                    onBlur={() => {
                                        setPhoneTouched(true);
                                        setPhoneError(staffPhoneError(form.phone, phoneCountry));
                                    }}
                                    touched={phoneTouched}
                                    error={phoneError}
                                    placeholder="e.g. 9840012345"
                                />
                            </div>
                            <div>
                                <label className="cs-label">Role <span style={{ color: '#EF4444' }}>*</span></label>
                                <select
                                    className="cs-input"
                                    required
                                    value={form.role}
                                    onChange={e => {
                                        const nextRole = e.target.value;
                                        setForm(f => ({ ...f, role: nextRole, password: generateRolePassword(nextRole) }));
                                    }}
                                >
                                    {Object.keys(roleHelp).map(r => <option key={r} value={r}>{roleLabel(r)}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="cs-label">Branch {form.role === 'BranchManager' && <span style={{ color: '#EF4444' }}>*</span>}</label>
                                <select className="cs-input" value={form.branchId} required={form.role === 'BranchManager'}
                                    onChange={e => setForm({ ...form, branchId: e.target.value, assignments: NO_ASSIGNMENTS })}>
                                    <option value="">{!branches && !branchError ? 'Loading branches…' : form.role === 'BranchManager' ? 'Select a branch' : 'All branches'}</option>
                                    {branches?.map(b => <option key={b.branchId} value={b.branchId}>{b.name}</option>)}
                                </select>
                                {!branches && branchError && (
                                    <p role="alert" style={{ color: 'var(--cs-danger)', fontSize: '11px', marginTop: '3px' }}>
                                        Branches could not be loaded.{' '}
                                        <button type="button" className="btn-ghost" style={{ padding: 0, fontSize: '11px', color: 'var(--cs-primary)' }} onClick={reloadBranches}>Try again</button>
                                    </p>
                                )}
                            </div>
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>{roleHelp[form.role]}</div>
                        {form.role === 'Instructor' && (
                            <div style={{ fontSize: '12px', color: 'var(--cs-text-secondary)', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', borderRadius: '8px', padding: '8px 10px' }}>
                                {L.batches} are optional. Choose eligible {L.coursesLower} now if you like, and assign {L.batchesLower} any time later with <strong>Assign {L.batchesLower}</strong>, or from a {L.batchLower}&apos;s <strong>Assign</strong> action.
                            </div>
                        )}
                        {canAllocateSalary && (
                            <SalaryAllocationFields value={salary} onChange={setSalary} currency={workspace?.organization.currency || 'INR'} />
                        )}
                        {['Instructor', 'Staff'].includes(form.role) && (
                            <StaffAccessFields
                                branchId={form.branchId}
                                value={form.assignments}
                                onChange={assignments => setForm(f => ({ ...f, assignments }))}
                                role={form.role}
                                branchName={branches?.find(b => b.branchId === form.branchId)?.name}
                            />
                        )}
                        <div>
                            <label className="cs-label">Auto-Generated Role Password (min. 8 characters)</label>
                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                <input
                                    className="cs-input"
                                    required
                                    minLength={8}
                                    maxLength={64}
                                    value={form.password}
                                    onChange={e => setForm({ ...form, password: e.target.value })}
                                    onBlur={userV.touch('password')}
                                    style={{ fontFamily: 'monospace', fontWeight: 600, ...invalidStyle(userV.error('password')) }}
                                />
                                <button
                                    type="button"
                                    className="btn-secondary"
                                    onClick={() => setForm(f => ({ ...f, password: generateRolePassword(f.role) }))}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', height: '40px', padding: '0 14px', whiteSpace: 'nowrap', flexShrink: 0 }}
                                >
                                    <RefreshCw size={14} /> Regenerate
                                </button>
                            </div>
                            <FieldError message={userV.error('password')} />
                            <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)', marginTop: '4px' }}>
                                Automatically generated for <strong>{roleLabel(form.role)}</strong> to sign in at <code>/login</code>.
                            </div>
                        </div>
                        {/* The page banner sits behind this dialog: show why saving failed right here */}
                        {message && (
                            <div role="alert" style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', padding: '10px 12px', borderRadius: '8px', background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', fontSize: '13px' }}>
                                <span style={{ flex: 1 }}>{message}</span>
                                <button type="button" className="btn-ghost" style={{ padding: '0 6px', fontSize: '12px', color: '#991B1B' }} onClick={() => setMessage(null)} aria-label="Dismiss error">✕</button>
                            </div>
                        )}
                        <button className="btn-primary" type="submit" disabled={busy || !branches} style={{ alignSelf: 'flex-end' }}>
                            {busy ? 'Creating…' : 'Create User'}
                        </button>
                    </form>
                </Modal>
            )}

            {resetOf && (
                <ResetPasswordModal member={resetOf} onClose={() => setResetOf(null)}
                    onDone={res => {
                        setResetOf(null);
                        setStaffCredentials({ membershipId: resetOf.membershipId, fullName: res.fullName || resetOf.fullName, email: res.email || resetOf.email, role: res.role || resetOf.role, password: res.temporaryPassword, reset: true });
                        setCopiedCreds(false);
                        setCredMail({ state: 'idle' });
                    }} />
            )}
            {emailOf && (
                <ChangeEmailModal member={emailOf} onClose={() => setEmailOf(null)}
                    onSaved={email => {
                        setEmailOf(null);
                        void reload();
                        setToastMessage({ text: `Sign-in email changed to ${email}.`, type: 'success' });
                        setTimeout(() => setToastMessage(null), 4000);
                    }} />
            )}
            {staffCredentials && (() => {
                const loginUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : '/login';
                const roleName = ROLE_LABELS[staffCredentials.role] ?? staffCredentials.role;
                const emailCredentials = async () => {
                    if (!staffCredentials.membershipId) return;
                    setCredMail({ state: 'sending' });
                    try {
                        await api('/staff/send-credentials', {
                            method: 'POST',
                            body: JSON.stringify({ membershipId: staffCredentials.membershipId, password: staffCredentials.password, reset: Boolean(staffCredentials.reset), loginUrl, roleName }),
                        });
                        setCredMail({ state: 'sent' });
                    } catch (err) {
                        setCredMail({ state: 'error', message: (err as Error).message || 'The email could not be sent.' });
                    }
                };
                const copyText = `Hi ${staffCredentials.fullName},\n\n${staffCredentials.reset ? `Your ${roleName} password has been reset. Please sign in with this new password and change it.` : `Your ${roleName} account is ready.`}\n\nSign in page: ${loginUrl}\nEmail: ${staffCredentials.email}\nPassword: ${staffCredentials.password}`;
                return (
                    <Modal title={staffCredentials.reset ? 'Password reset' : 'Sign-In Credentials'} onClose={() => setStaffCredentials(null)} maxWidth="480px">
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)' }}>
                                {staffCredentials.reset ? <>The old password no longer works. Share this new password with <strong>{staffCredentials.fullName}</strong> ({roleName}).</> : <>Share these sign-in details with <strong>{staffCredentials.fullName}</strong> ({roleName}).</>}
                            </div>
                            <div style={{
                                background: 'var(--cs-surface-2)',
                                border: '1px solid var(--cs-border)',
                                borderRadius: '10px',
                                padding: '14px 16px',
                                display: 'grid',
                                gridTemplateColumns: '100px 1fr',
                                gap: '8px 12px',
                                fontSize: '13px',
                                alignItems: 'center',
                            }}>
                                <span style={{ color: 'var(--cs-text-muted)' }}>Sign-in page</span>
                                <span style={{ wordBreak: 'break-all' }}>{loginUrl}</span>
                                <span style={{ color: 'var(--cs-text-muted)' }}>Role</span>
                                <span style={{ fontWeight: 600 }}>{roleName}</span>
                                <span style={{ color: 'var(--cs-text-muted)' }}>Email</span>
                                <span style={{ fontWeight: 600 }}>{staffCredentials.email}</span>
                                <span style={{ color: 'var(--cs-text-muted)' }}>Password</span>
                                <code style={{ fontWeight: 700, fontSize: '14px', color: 'var(--cs-primary)' }}>{staffCredentials.password}</code>
                            </div>
                            {credMail.state === 'sent' && (
                                <div role="status" style={{ fontSize: '12px', color: '#047857', background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: '8px', padding: '8px 10px' }}>
                                    Email sent to {staffCredentials.email}. Closing…
                                </div>
                            )}
                            {credMail.state === 'error' && (
                                <div role="alert" style={{ fontSize: '12px', color: '#991B1B', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '8px', padding: '8px 10px' }}>
                                    {credMail.message}
                                </div>
                            )}
                            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '4px' }}>
                                <button
                                    type="button"
                                    className="btn-secondary"
                                    onClick={async () => {
                                        try {
                                            await navigator.clipboard.writeText(copyText);
                                            setCopiedCreds(true);
                                            setTimeout(() => setCopiedCreds(false), 2000);
                                        } catch {}
                                    }}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                >
                                    {copiedCreds ? <Check size={14} color="#10B981" /> : <Copy size={14} />}
                                    {copiedCreds ? 'Copied' : 'Copy credentials'}
                                </button>
                                <button
                                    type="button"
                                    className="btn-primary"
                                    onClick={emailCredentials}
                                    disabled={!staffCredentials.membershipId || credMail.state === 'sending' || credMail.state === 'sent'}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                >
                                    {credMail.state === 'sending' ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Send size={14} />}
                                    {credMail.state === 'sending' ? 'Sending…' : credMail.state === 'sent' ? 'Email sent' : 'Email to user'}
                                </button>
                            </div>
                        </div>
                    </Modal>
                );
            })()}
        </>
    );
}

/** Changes a staff member's sign-in email (their password stays the same; Forgot password codes then go to the new address). */
function ChangeEmailModal({ member, onClose, onSaved }: { member: StaffMember; onClose: () => void; onSaved: (email: string) => void }) {
    const [email, setEmail] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        const next = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(next)) { setError('Enter a valid email address.'); return; }
        if (next === member.email.toLowerCase()) { setError('This is already their sign-in email.'); return; }
        setBusy(true); setError(null);
        try {
            await api('/staff', { method: 'PUT', body: JSON.stringify({ action: 'update_email', membershipId: member.membershipId, email: next }) });
            onSaved(next);
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    };
    return (
        <Modal title="Change sign-in email" onClose={onClose} maxWidth="480px">
            <form onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)' }}>
                    <strong>{member.fullName}</strong> will sign in with the new email. Their password stays the same, and <em>Forgot password</em> codes go to the new address.
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: '6px 12px', fontSize: '13px', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)', borderRadius: '10px', padding: '12px 14px' }}>
                    <span style={{ color: 'var(--cs-text-muted)' }}>Current email</span><span style={{ fontWeight: 600, wordBreak: 'break-all' }}>{member.email}</span>
                </div>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px', fontWeight: 600 }}>
                    <span>New email <span style={{ color: '#DC2626' }}>*</span></span>
                    <input className="cs-input" type="email" autoFocus autoComplete="off" maxLength={254} value={email} placeholder="name@example.com"
                        onChange={e => { setEmail(e.target.value); setError(null); }} style={error ? { borderColor: '#FCA5A5' } : undefined} />
                    {error && <span style={{ fontSize: '12px', fontWeight: 600, color: '#DC2626' }}>{error}</span>}
                </label>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--cs-border)', paddingTop: '12px' }}>
                    <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
                    <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Change email'}</button>
                </div>
            </form>
        </Modal>
    );
}

const PASSWORD_RULES: Array<{ label: string; test: (p: string) => boolean }> = [
    { label: '8 to 64 characters', test: p => p.length >= 8 && p.length <= 64 },
    { label: 'An uppercase and a lowercase letter', test: p => /[A-Z]/.test(p) && /[a-z]/.test(p) },
    { label: 'A number', test: p => /[0-9]/.test(p) },
    { label: 'A special character (e.g. @ # !)', test: p => /[^a-zA-Z0-9\s]/.test(p) },
    { label: 'No spaces', test: p => p.length > 0 && !/\s/.test(p) },
];

/** Reset a staff member's password: generate a strong one, or type the new password. The old one stops working at once. */
function ResetPasswordModal({ member, onClose, onDone }: {
    member: StaffMember; onClose: () => void; onDone: (res: { temporaryPassword: string; email: string; role: string; fullName: string }) => void;
}) {
    const [mode, setMode] = useState<'generate' | 'set'>('generate');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [show, setShow] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const roleName = ROLE_LABELS[member.role] ?? member.role;
    const allOk = PASSWORD_RULES.every(r => r.test(password));
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (mode === 'set') {
            if (!allOk) { setError('The password does not meet all the rules below.'); return; }
            if (password !== confirm) { setError('The two passwords do not match.'); return; }
        }
        setBusy(true); setError(null);
        try {
            const res = await api<{ temporaryPassword: string; email: string; role: string; fullName: string }>('/staff', {
                method: 'PUT', body: JSON.stringify({ action: 'reset_password', membershipId: member.membershipId, ...(mode === 'set' ? { password } : {}) }),
            });
            onDone(res);
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    };
    const option = (id: 'generate' | 'set', title: string, text: string) => (
        <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
            border: `1px solid ${mode === id ? 'var(--cs-primary)' : 'var(--cs-border)'}`, background: mode === id ? 'var(--cs-primary-soft, #EEF2FF)' : '#fff' }}>
            <input type="radio" name="reset-mode" checked={mode === id} onChange={() => { setMode(id); setError(null); }} style={{ marginTop: 3 }} />
            <span><span style={{ display: 'block', fontSize: '13px', fontWeight: 700 }}>{title}</span><span style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>{text}</span></span>
        </label>
    );
    return (
        <Modal title="Reset password" onClose={onClose} maxWidth="500px">
            <form onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)' }}>
                    New sign-in password for <strong>{member.fullName}</strong> ({roleName}, {member.email}). The old password stops working straight away and they are signed out everywhere.
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {option('generate', 'Generate a strong password', 'A random password is created and shown to you to share.')}
                    {option('set', 'Set a password myself', 'Type the new password you want them to use.')}
                </div>
                {mode === 'set' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px', fontWeight: 600 }}>
                            <span>New password <span style={{ color: '#DC2626' }}>*</span></span>
                            <div style={{ position: 'relative' }}>
                                <input className="cs-input" type={show ? 'text' : 'password'} autoFocus autoComplete="new-password" maxLength={64} value={password}
                                    onChange={e => { setPassword(e.target.value); setError(null); }} style={{ paddingRight: '40px' }} aria-label="New password" />
                                <button type="button" onClick={() => setShow(v => !v)} aria-label={show ? 'Hide password' : 'Show password'} title={show ? 'Hide password' : 'Show password'}
                                    style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: 'var(--cs-text-muted)', cursor: 'pointer', display: 'flex' }}>
                                    {show ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            </div>
                        </label>
                        <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px', fontWeight: 600 }}>
                            <span>Confirm password <span style={{ color: '#DC2626' }}>*</span></span>
                            <input className="cs-input" type={show ? 'text' : 'password'} autoComplete="new-password" maxLength={64} value={confirm}
                                onChange={e => { setConfirm(e.target.value); setError(null); }} aria-label="Confirm password"
                                style={confirm && confirm !== password ? { borderColor: '#FCA5A5' } : undefined} />
                            {confirm && confirm !== password && <span style={{ fontSize: '12px', color: '#DC2626' }}>The passwords do not match.</span>}
                        </label>
                        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 12px' }}>
                            {PASSWORD_RULES.map(r => {
                                const met = r.test(password);
                                return (
                                    <li key={r.label} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: met ? '#059669' : 'var(--cs-text-muted)' }}>
                                        {met ? <CheckCircle2 size={13} /> : <Circle size={13} />}{r.label}
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                )}
                {error && <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#B91C1C', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '8px', padding: '8px 10px' }}>{error}</div>}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--cs-border)', paddingTop: '12px' }}>
                    <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Keep current password</button>
                    <button type="submit" className="btn-primary" disabled={busy || (mode === 'set' && (!allOk || password !== confirm))}>
                        {busy ? 'Resetting…' : mode === 'set' ? 'Set new password' : 'Generate & reset'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
