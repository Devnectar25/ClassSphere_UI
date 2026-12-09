import type { CategoryKey } from '@/academy-categories/config';

export type KitItemType = 'Uniform' | 'Equipment' | 'Stationery' | 'Merchandise' | 'ID & Docs';

export interface KitItem {
    id: string;
    name: string;
    sku: string;
    type: KitItemType;
    hasSizes: boolean;
    sizes: string[];
    unitCost: number;
    reorderLevel: number;
    /** Optional branch & course scope (undefined = applies to all) */
    branchId?: string;
    courseId?: string;
    courseName?: string;
    /** { [branchId]: { [sizeOrDefault]: qty } } */
    branchStock: Record<string, Record<string, number>>;
    active: boolean;
}

export type KitFeeMode = 'Included in fee' | 'Charged separately';

export interface KitTemplateItem {
    itemId: string;
    qty: number;
    required: boolean;
}

export interface KitTemplate {
    id: string;
    name: string;
    category: CategoryKey;
    branchId?: string;
    programIds: string[];
    items: KitTemplateItem[];
    kitFeeMode: KitFeeMode;
    kitFee: number;
    active: boolean;
    isDefault: boolean;
}

export type DistributionStatus = 'Not Assigned' | 'Pending' | 'Partially Issued' | 'Fully Issued';

export type DistributionItemStatus =
    | 'Issued'
    | 'Pending – Out of Stock'
    | 'Pending – Size Unavailable'
    | 'Pending – Other'
    | 'Returned'
    | 'Exchanged';

export interface KitDistributionItem {
    itemId: string;
    size: string; // 'default' when unsized
    qtyRequired: number;
    qtyIssued: number;
    status: DistributionItemStatus;
    issuedAt?: string;
    note?: string;
}

export interface KitDistribution {
    id: string;
    studentId: string;
    studentName: string;
    guardianPhone?: string;
    programId?: string;
    programName?: string;
    branchId: string;
    branchName?: string;
    templateId: string;
    templateName?: string;
    category: CategoryKey;
    issuedBy: string;
    createdAt: string;
    status: DistributionStatus;
    items: KitDistributionItem[];
    acknowledgedByGuardian: boolean;
    kitFeeMode: KitFeeMode;
    kitFee: number;
}

export type StockTransactionType = 'Stock In' | 'Issued' | 'Returned' | 'Adjustment' | 'Damaged';

export interface StockTransaction {
    id: string;
    itemId: string;
    itemName?: string;
    branchId: string;
    branchName?: string;
    size: string;
    type: StockTransactionType;
    qty: number; // positive for Stock In / Returned, negative for Issued / Damaged
    balanceAfter?: number;
    reference: string;
    by: string;
    date: string;
    note?: string;
}

export interface PendingRequirementRow {
    key: string;
    itemId: string;
    itemName: string;
    size: string;
    needed: number;
    inStock: number;
    waitingStudents: number;
}
