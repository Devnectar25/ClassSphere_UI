export type PortalStatus = 'active' | 'invited' | 'none' | 'disabled';

export type PayerFilter = 'all' | 'paid' | 'overdue' | 'pending';
export type LoginFilter = 'all' | 'active' | 'invited' | 'none' | 'disabled';

export interface LinkedStudent {
    studentId: string;
    name: string;
    batchName?: string;
}

export interface RawGuardian {
    guardianId: string;
    firstName: string;
    lastName: string;
    relationship: string;
    phone: string;
    email: string;
    isPrimary: boolean;
    hasPortalAccess: boolean;
    portalEmail: string | null;
    portalLastLogin: string | null;
    payerStatus: string;
    dueAmount?: number;
    overdueDays?: number;
    students: LinkedStudent[];
    /** Image data URL (after migration 042), or null */
    photo?: string | null;
}

/**
 * Normalized UI Guardian record
 */
export interface UIGuardian extends RawGuardian {
    fullName: string;
    portalStatus: PortalStatus;
    dueAmount: number;
    overdueDays: number;
    formattedPhone: string;
    batchIds: string[];
}

export interface GuardianCredentials {
    name: string;
    email: string;
    /** null when the parent keeps the password of an existing ClassSphere sign-in */
    password: string | null;
    /** The sign-in is also used elsewhere, so this academy cannot reset its password */
    existingAccount?: boolean;
    /** Shown after "Reset password" rather than after an invite */
    reset?: boolean;
}

export interface StatFilterConfig {
    id: 'all' | 'overdue' | 'invited' | 'multi_child';
    label: string;
    count: number;
    color: string;
    icon: string;
}

