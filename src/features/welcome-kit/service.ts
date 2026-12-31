import type { CategoryKey } from '@/academy-categories/config';
import { getSession } from '@/lib/session';
import {
    DEFAULT_BRANCH_1,
    DEFAULT_BRANCH_2,
} from './seeds';
import type {
    DistributionItemStatus,
    DistributionStatus,
    KitDistribution,
    KitDistributionItem,
    KitItem,
    KitTemplate,
    PendingRequirementRow,
    StockTransaction,
} from './types';

const STORE_KEY = 'classsphere_welcome_kit_store_v1';
const LAST_SIZE_KEY = 'classsphere_welcome_kit_last_size';

interface WelcomeKitStore {
    items: KitItem[];
    templates: KitTemplate[];
    distributions: KitDistribution[];
    transactions: StockTransaction[];
    /** Maps real academy branchIds to seeded slot keys ('branch-1' | 'branch-2') on first encounter */
    branchAliases: Record<string, string>;
}

function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * One store per academy in this browser (it used to be one for every academy opened here, so a second academy saw the
 * first one's kits). A store kept under the old shared key moves, once, to the first academy that opens Welcome Kits.
 */
function storeKey() {
    const tenantId = typeof window === 'undefined' ? null : getSession()?.session?.tenantId;
    return tenantId ? `${STORE_KEY}:${tenantId}` : STORE_KEY;
}

function loadStore(): WelcomeKitStore {
    // A new academy starts empty: no sample items, templates or "System Seed" history (QA O-5)
    const fallback: WelcomeKitStore = { items: [], templates: [], distributions: [], transactions: [], branchAliases: {} };
    if (typeof window === 'undefined') return fallback;
    try {
        const key = storeKey();
        let raw = window.localStorage.getItem(key);
        if (!raw && key !== STORE_KEY) {
            raw = window.localStorage.getItem(STORE_KEY);
            if (raw) { window.localStorage.setItem(key, raw); window.localStorage.removeItem(STORE_KEY); }
        }
        if (!raw) {
            window.localStorage.setItem(key, JSON.stringify(fallback));
            return fallback;
        }
        const parsed = JSON.parse(raw) as Partial<WelcomeKitStore>;
        return {
            items: Array.isArray(parsed.items) ? parsed.items : fallback.items,
            templates: Array.isArray(parsed.templates) ? parsed.templates : fallback.templates,
            distributions: Array.isArray(parsed.distributions) ? parsed.distributions : [],
            transactions: Array.isArray(parsed.transactions) ? parsed.transactions : fallback.transactions,
            branchAliases: parsed.branchAliases && typeof parsed.branchAliases === 'object' ? parsed.branchAliases : {},
        };
    } catch {
        return fallback;
    }
}

function saveStore(store: WelcomeKitStore) {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(storeKey(), JSON.stringify(store));
    } catch {
        // ignore storage quota errors
    }
}

function resolveBranchStockBucket(store: WelcomeKitStore, item: KitItem, branchId: string): Record<string, number> {
    if (!branchId) branchId = DEFAULT_BRANCH_1;
    if (item.branchStock[branchId]) return item.branchStock[branchId];

    // Map real workspace branch IDs deterministically to branch-1 / branch-2 seed stock
    let alias = store.branchAliases[branchId];
    if (!alias) {
        const existingCount = Object.keys(store.branchAliases).length;
        alias = existingCount % 2 === 0 ? DEFAULT_BRANCH_1 : DEFAULT_BRANCH_2;
        store.branchAliases[branchId] = alias;
    }
    const seedBucket = item.branchStock[alias] ?? item.branchStock[DEFAULT_BRANCH_1] ?? { default: 10 };
    item.branchStock[branchId] = { ...seedBucket };
    return item.branchStock[branchId];
}

export function computeDistributionStatus(items: KitDistributionItem[]): DistributionStatus {
    if (items.length === 0) return 'Not Assigned';
    const allIssued = items.every(i => i.qtyIssued >= i.qtyRequired || i.status === 'Issued' || i.status === 'Returned' || i.status === 'Exchanged');
    if (allIssued) return 'Fully Issued';
    const anyIssued = items.some(i => i.qtyIssued > 0 || i.status === 'Issued');
    return anyIssued ? 'Partially Issued' : 'Pending';
}

export function getLastUsedSize(): string {
    if (typeof window === 'undefined') return 'M';
    try {
        return window.localStorage.getItem(LAST_SIZE_KEY) || 'M';
    } catch {
        return 'M';
    }
}

export function setLastUsedSize(size: string) {
    if (typeof window === 'undefined' || !size || size === 'default') return;
    try {
        window.localStorage.setItem(LAST_SIZE_KEY, size);
    } catch {
        // ignore
    }
}

export const welcomeKitService = {
    async getKitItems(branchIds?: string[]): Promise<KitItem[]> {
        const store = loadStore();
        let mutated = false;
        if (branchIds && branchIds.length > 0) {
            for (const item of store.items) {
                for (const bid of branchIds) {
                    if (!item.branchStock[bid]) {
                        resolveBranchStockBucket(store, item, bid);
                        mutated = true;
                    }
                }
            }
            if (mutated) saveStore(store);
        }
        return clone(store.items);
    },

    getStockSync(item: KitItem, branchId: string, size = 'default'): number {
        const store = loadStore();
        const bucket = item.branchStock[branchId] ?? resolveBranchStockBucket(store, item, branchId);
        const key = item.hasSizes ? (size || item.sizes[0] || 'M') : 'default';
        return Math.max(0, Number(bucket[key] ?? 0));
    },

    async addKitItem(input: Omit<KitItem, 'id'>): Promise<KitItem> {
        const store = loadStore();
        const created: KitItem = { ...input, id: `item-${Date.now()}` };
        store.items.unshift(created);
        for (const [bid, sizes] of Object.entries(created.branchStock)) {
            for (const [sz, qty] of Object.entries(sizes)) {
                if (qty > 0) {
                    store.transactions.unshift({
                        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        itemId: created.id,
                        itemName: created.name,
                        branchId: bid,
                        size: sz,
                        type: 'Stock In',
                        qty,
                        balanceAfter: qty,
                        reference: 'OPENING-STOCK',
                        by: 'Academy Admin',
                        date: new Date().toISOString(),
                        note: 'Initial item creation',
                    });
                }
            }
        }
        saveStore(store);
        return clone(created);
    },

    async deleteKitItem(itemId: string): Promise<boolean> {
        const store = loadStore();
        const before = store.items.length;
        store.items = store.items.filter(i => i.id !== itemId);
        if (store.items.length === before) return false;
        store.templates = store.templates.map(t => ({
            ...t,
            items: t.items.filter(ti => ti.itemId !== itemId),
        }));
        saveStore(store);
        return true;
    },

    async getKitTemplates(category?: CategoryKey): Promise<KitTemplate[]> {
        const store = loadStore();
        const list = category
            ? store.templates.filter(t => t.category === category)
            : store.templates;
        return clone(list);
    },

    async createKitTemplate(input: Omit<KitTemplate, 'id'>): Promise<KitTemplate> {
        const store = loadStore();
        if (input.isDefault) {
            store.templates = store.templates.map(t =>
                t.category === input.category ? { ...t, isDefault: false } : t
            );
        }
        const created: KitTemplate = { ...input, id: `tpl-${Date.now()}` };
        store.templates.unshift(created);
        saveStore(store);
        return clone(created);
    },

    async updateKitTemplate(id: string, patch: Partial<KitTemplate>): Promise<KitTemplate | null> {
        const store = loadStore();
        const idx = store.templates.findIndex(t => t.id === id);
        if (idx === -1) return null;
        if (patch.isDefault) {
            const cat = store.templates[idx].category;
            store.templates = store.templates.map(t =>
                t.category === cat ? { ...t, isDefault: false } : t
            );
        }
        store.templates[idx] = { ...store.templates[idx], ...patch };
        saveStore(store);
        return clone(store.templates[idx]);
    },

    async getDistributions(filters?: { studentId?: string; category?: CategoryKey }): Promise<KitDistribution[]> {
        const store = loadStore();
        let list = store.distributions;
        if (filters?.studentId) list = list.filter(d => d.studentId === filters.studentId);
        if (filters?.category) list = list.filter(d => d.category === filters.category);
        return clone(list);
    },

    async getStudentDistribution(studentId: string): Promise<KitDistribution | null> {
        const store = loadStore();
        const found = store.distributions.find(d => d.studentId === studentId) ?? null;
        return clone(found);
    },

    async issueKit(params: {
        studentId: string;
        studentName: string;
        guardianPhone?: string;
        programId?: string;
        programName?: string;
        branchId: string;
        branchName?: string;
        templateId: string;
        category: CategoryKey;
        issuedBy: string;
        acknowledgedByGuardian: boolean;
        items: Array<{
            itemId: string;
            size: string;
            qtyRequired: number;
            issueNow: boolean;
            pendingReason?: DistributionItemStatus;
            note?: string;
        }>;
    }): Promise<KitDistribution> {
        const store = loadStore();
        const tpl = store.templates.find(t => t.id === params.templateId);
        const now = new Date().toISOString();
        const distId = `WK-${String(store.distributions.length + 1).padStart(3, '0')}-${Date.now().toString().slice(-4)}`;

        const resolvedItems: KitDistributionItem[] = params.items.map(entry => {
            const item = store.items.find(i => i.id === entry.itemId);
            if (!item) {
                return {
                    itemId: entry.itemId,
                    size: entry.size,
                    qtyRequired: entry.qtyRequired,
                    qtyIssued: 0,
                    status: entry.pendingReason ?? 'Pending – Other',
                    note: entry.note,
                };
            }
            const bucket = resolveBranchStockBucket(store, item, params.branchId);
            const sizeKey = item.hasSizes ? (entry.size || item.sizes[0] || 'M') : 'default';
            if (item.hasSizes) setLastUsedSize(sizeKey);

            const available = Math.max(0, Number(bucket[sizeKey] ?? 0));
            if (entry.issueNow) {
                if (available < entry.qtyRequired) {
                    throw new Error(`Only ${available} left for ${item.name}${item.hasSizes ? ` (${sizeKey})` : ''}.`);
                }
                bucket[sizeKey] = available - entry.qtyRequired;
                store.transactions.unshift({
                    id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    itemId: item.id,
                    itemName: item.name,
                    branchId: params.branchId,
                    branchName: params.branchName,
                    size: sizeKey,
                    type: 'Issued',
                    qty: -entry.qtyRequired,
                    balanceAfter: bucket[sizeKey],
                    reference: distId,
                    by: params.issuedBy,
                    date: now,
                    note: `Issued to ${params.studentName}`,
                });
                return {
                    itemId: entry.itemId,
                    size: sizeKey,
                    qtyRequired: entry.qtyRequired,
                    qtyIssued: entry.qtyRequired,
                    status: 'Issued',
                    issuedAt: now,
                    note: entry.note,
                };
            }

            return {
                itemId: entry.itemId,
                size: sizeKey,
                qtyRequired: entry.qtyRequired,
                qtyIssued: 0,
                status: entry.pendingReason ?? (available <= 0 ? 'Pending – Out of Stock' : 'Pending – Other'),
                note: entry.note,
            };
        });

        const dist: KitDistribution = {
            id: distId,
            studentId: params.studentId,
            studentName: params.studentName,
            guardianPhone: params.guardianPhone,
            programId: params.programId,
            programName: params.programName,
            branchId: params.branchId,
            branchName: params.branchName,
            templateId: params.templateId,
            templateName: tpl?.name ?? 'Custom Kit',
            category: params.category,
            issuedBy: params.issuedBy,
            createdAt: now,
            status: computeDistributionStatus(resolvedItems),
            items: resolvedItems,
            acknowledgedByGuardian: params.acknowledgedByGuardian,
            kitFeeMode: tpl?.kitFeeMode ?? 'Included in fee',
            kitFee: tpl?.kitFee ?? 0,
        };

        // Replace existing distribution for same student if re-issued, else prepend
        const existingIdx = store.distributions.findIndex(d => d.studentId === params.studentId);
        if (existingIdx !== -1) {
            store.distributions[existingIdx] = dist;
        } else {
            store.distributions.unshift(dist);
        }

        saveStore(store);
        return clone(dist);
    },

    async issuePendingItem(params: {
        distributionId: string;
        itemId: string;
        issuedBy: string;
    }): Promise<KitDistribution> {
        const store = loadStore();
        const dist = store.distributions.find(d => d.id === params.distributionId);
        if (!dist) throw new Error('Distribution record not found.');

        const line = dist.items.find(i => i.itemId === params.itemId);
        if (!line) throw new Error('Item not found in distribution.');
        const pendingQty = Math.max(0, line.qtyRequired - line.qtyIssued);
        if (pendingQty <= 0 || line.status === 'Issued') {
            throw new Error('Item has already been issued.');
        }

        const item = store.items.find(i => i.id === params.itemId);
        if (!item) throw new Error('Inventory item not found.');

        const bucket = resolveBranchStockBucket(store, item, dist.branchId);
        const sizeKey = item.hasSizes ? (line.size || item.sizes[0] || 'M') : 'default';
        const available = Math.max(0, Number(bucket[sizeKey] ?? 0));
        if (available < pendingQty) {
            throw new Error(`Only ${available} left for ${item.name}${item.hasSizes ? ` (${sizeKey})` : ''}.`);
        }

        const now = new Date().toISOString();
        bucket[sizeKey] = available - pendingQty;
        line.qtyIssued = line.qtyRequired;
        line.status = 'Issued';
        line.issuedAt = now;
        dist.status = computeDistributionStatus(dist.items);

        store.transactions.unshift({
            id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            itemId: item.id,
            itemName: item.name,
            branchId: dist.branchId,
            branchName: dist.branchName,
            size: sizeKey,
            type: 'Issued',
            qty: -pendingQty,
            balanceAfter: bucket[sizeKey],
            reference: dist.id,
            by: params.issuedBy,
            date: now,
            note: `Pending item issued to ${dist.studentName}`,
        });

        saveStore(store);
        return clone(dist);
    },

    async bulkIssuePendingItems(entries: Array<{ distributionId: string; itemId: string }>, issuedBy: string): Promise<number> {
        let count = 0;
        for (const entry of entries) {
            try {
                await this.issuePendingItem({ ...entry, issuedBy });
                count++;
            } catch {
                // skip items without enough stock
            }
        }
        return count;
    },

    async changePendingSize(distributionId: string, itemId: string, newSize: string): Promise<KitDistribution | null> {
        const store = loadStore();
        const dist = store.distributions.find(d => d.id === distributionId);
        if (!dist) return null;
        const line = dist.items.find(i => i.itemId === itemId);
        if (!line) return null;
        line.size = newSize;
        saveStore(store);
        return clone(dist);
    },

    async markPendingNotRequired(distributionId: string, itemId: string): Promise<KitDistribution | null> {
        const store = loadStore();
        const dist = store.distributions.find(d => d.id === distributionId);
        if (!dist) return null;
        dist.items = dist.items.filter(i => i.itemId !== itemId);
        dist.status = computeDistributionStatus(dist.items);
        saveStore(store);
        return clone(dist);
    },

    async addStock(params: {
        itemId: string;
        branchId: string;
        branchName?: string;
        sizeQuantities: Record<string, number>;
        supplier?: string;
        billNo?: string;
        date?: string;
        by: string;
    }): Promise<{ item: KitItem; waitingStudents: number }> {
        const store = loadStore();
        const item = store.items.find(i => i.id === params.itemId);
        if (!item) throw new Error('Item not found.');

        const bucket = resolveBranchStockBucket(store, item, params.branchId);
        const now = params.date ? new Date(params.date).toISOString() : new Date().toISOString();

        for (const [sizeKey, qty] of Object.entries(params.sizeQuantities)) {
            const addQty = Math.max(0, Math.trunc(Number(qty) || 0));
            if (addQty <= 0) continue;
            bucket[sizeKey] = (bucket[sizeKey] ?? 0) + addQty;
            store.transactions.unshift({
                id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                itemId: item.id,
                itemName: item.name,
                branchId: params.branchId,
                branchName: params.branchName,
                size: sizeKey,
                type: 'Stock In',
                qty: addQty,
                balanceAfter: bucket[sizeKey],
                reference: params.billNo || 'STOCK-IN',
                by: params.by,
                date: now,
                note: params.supplier ? `Supplier: ${params.supplier}` : 'Stock replenishment',
            });
        }

        // Count how many pending distributions for this item now have stock available
        let waitingStudents = 0;
        for (const dist of store.distributions) {
            const pendingLine = dist.items.find(
                i => i.itemId === item.id && i.qtyIssued < i.qtyRequired && i.status.startsWith('Pending')
            );
            if (pendingLine) {
                const sz = item.hasSizes ? pendingLine.size : 'default';
                const avail = Number(item.branchStock[dist.branchId]?.[sz] ?? 0);
                if (avail >= pendingLine.qtyRequired - pendingLine.qtyIssued) {
                    waitingStudents++;
                }
            }
        }

        saveStore(store);
        return { item: clone(item), waitingStudents };
    },

    async adjustStock(params: {
        itemId: string;
        branchId: string;
        branchName?: string;
        size: string;
        delta: number;
        type: 'Adjustment' | 'Damaged' | 'Returned';
        note?: string;
        by: string;
    }): Promise<KitItem> {
        const store = loadStore();
        const item = store.items.find(i => i.id === params.itemId);
        if (!item) throw new Error('Item not found.');

        const bucket = resolveBranchStockBucket(store, item, params.branchId);
        const key = item.hasSizes ? (params.size || item.sizes[0] || 'M') : 'default';
        const nextQty = Math.max(0, (bucket[key] ?? 0) + params.delta);
        bucket[key] = nextQty;

        store.transactions.unshift({
            id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            itemId: item.id,
            itemName: item.name,
            branchId: params.branchId,
            branchName: params.branchName,
            size: key,
            type: params.type,
            qty: params.delta,
            balanceAfter: nextQty,
            reference: 'MANUAL-ADJ',
            by: params.by,
            date: new Date().toISOString(),
            note: params.note,
        });

        saveStore(store);
        return clone(item);
    },

    async getStockTransactions(): Promise<StockTransaction[]> {
        const store = loadStore();
        return clone(store.transactions);
    },

    async getPendingRequirementSummary(): Promise<PendingRequirementRow[]> {
        const store = loadStore();
        const map = new Map<string, PendingRequirementRow>();

        for (const dist of store.distributions) {
            for (const line of dist.items) {
                const pendingQty = Math.max(0, line.qtyRequired - line.qtyIssued);
                if (pendingQty <= 0 || !line.status.startsWith('Pending')) continue;

                const item = store.items.find(i => i.id === line.itemId);
                if (!item) continue;
                const sz = item.hasSizes ? (line.size || 'M') : 'default';
                const key = `${item.id}::${sz}`;
                const totalInStock = Object.values(item.branchStock).reduce(
                    (sum, b) => sum + Number(b[sz] ?? 0),
                    0
                );

                const existing = map.get(key);
                if (existing) {
                    existing.needed += pendingQty;
                    existing.waitingStudents += 1;
                } else {
                    map.set(key, {
                        key,
                        itemId: item.id,
                        itemName: item.name,
                        size: sz,
                        needed: pendingQty,
                        inStock: totalInStock,
                        waitingStudents: 1,
                    });
                }
            }
        }

        return Array.from(map.values());
    },
};
