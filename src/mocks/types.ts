import type { CategoryKey } from '@/academy-categories/config';

export type DemoCategoryKey = Exclude<CategoryKey, 'academic'>;

export interface MockBranch {
    id: string;
    name: string;
    city: string;
    address: string;
    studentsCount: number;
    instructorsCount: number;
}

export interface MockProgram {
    id: string;
    title: string;
    price: number;
    pricingLabel: string;
    duration: string;
    capacity: number;
    enrolled: number;
    instructor: string;
    status: 'Active' | 'Draft';
    attributes: Record<string, string | number | boolean>;
}

export interface MockSession {
    id: string;
    title: string;
    programTitle: string;
    branch: string;
    instructor: string;
    dayTime: string;
    facility: string;
    capacity: number;
    booked: number;
    status: 'Open' | 'Full' | 'Booked';
}

export interface MockStudent {
    id: string;
    code: string;
    name: string;
    age: number;
    phone: string;
    guardianName: string;
    guardianPhone: string;
    branch: string;
    program: string;
    batch: string;
    attendancePct: number;
    feeStatus: 'Paid' | 'Due' | 'Overdue';
    // Category-specific
    sport?: string;
    team?: string;
    membershipStatus?: 'Active' | 'Expiring' | 'Expired' | 'Paused';
    expiryDate?: string;
    belt?: string;
    timeAtBelt?: string;
    style?: string;
    level?: string;
    grade?: string;
    instrument?: string;
    packBalance?: number;
    packTotal?: number;
    medium?: string;
    portfolioCount?: number;
    history: Array<{ date: string; title: string; note: string }>;
}

export interface MockInstructor {
    id: string;
    name: string;
    specialty: string;
    experience: string;
    certifications: string;
    assignedBatches: string[];
    availability: string;
}

export interface MockFeePlan {
    id: string;
    name: string;
    model: string;
    amount: number;
    cycle: string;
    description: string;
}

export interface MockInvoice {
    id: string;
    invoiceNo: string;
    studentName: string;
    description: string;
    amount: number;
    dueDate: string;
    status: 'Paid' | 'Due' | 'Overdue';
    method?: string;
}

export interface MockEvent {
    id: string;
    title: string;
    kind: string;
    date: string;
    venue: string;
    participants: number;
    capacity: number;
    status: string;
    notes: string;
}

export interface MockInventoryItem {
    id: string;
    name: string;
    category: string;
    quantity: number;
    sizeOrSpec: string;
    assignedTo: string;
    dueDate?: string;
    status: 'Available' | 'Issued' | 'Low Stock' | 'Ready';
}

export interface MockProgressRecord {
    id: string;
    studentId: string;
    studentName: string;
    program: string;
    current: string;
    target: string;
    metric: string;
    status: 'Eligible' | 'Pass' | 'Fail' | 'Promoted' | 'Pending' | 'Reviewed';
    remarks: string;
    rating?: number;
}

export interface MockCertificate {
    id: string;
    studentName: string;
    title: string;
    issuedDate: string;
    code: string;
}

export interface CategoryDataset {
    category: DemoCategoryKey;
    profile: {
        name: string;
        city: string;
        phone: string;
        email: string;
        tagline: string;
    };
    kpis: [
        { label: string; value: string; note: string },
        { label: string; value: string; note: string },
        { label: string; value: string; note: string },
        { label: string; value: string; note: string },
    ];
    feeTrend: Array<{ month: string; collected: number; due: number }>;
    distribution: Array<{ name: string; value: number }>;
    branches: MockBranch[];
    programs: MockProgram[];
    sessions: MockSession[];
    students: MockStudent[];
    instructors: MockInstructor[];
    feePlans: MockFeePlan[];
    invoices: MockInvoice[];
    events: MockEvent[];
    inventory: MockInventoryItem[];
    progress: MockProgressRecord[];
    certificates: MockCertificate[];
    settings: Record<string, string>;
}
