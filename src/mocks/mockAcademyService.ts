import { sportsMock } from './sports.mock';
import { karateMock } from './karate.mock';
import { danceMock } from './dance.mock';
import { musicMock } from './music.mock';
import { creativeMock } from './creative.mock';
import type { CategoryDataset, DemoCategoryKey, MockProgram } from './types';

function clone<T>(v: T): T {
    return JSON.parse(JSON.stringify(v)) as T;
}

const store: Record<DemoCategoryKey, CategoryDataset> = {
    sports: clone(sportsMock),
    karate: clone(karateMock),
    dance: clone(danceMock),
    music: clone(musicMock),
    creative: clone(creativeMock),
};

const delay = (ms = 320) => new Promise(resolve => setTimeout(resolve, ms));
const BELT_LADDER = ['White Belt', 'Yellow Belt', 'Orange Belt', 'Green Belt', 'Blue Belt', 'Purple Belt', 'Brown Belt', 'Black Belt'];

export const mockAcademyService = {
    async get(_section: string, category: DemoCategoryKey): Promise<CategoryDataset> {
        await delay(320);
        return clone(store[category]);
    },

    async addBranch(category: DemoCategoryKey, name: string, city: string, address: string) {
        await delay(300);
        store[category].branches.push({
            id: `br-${Date.now()}`,
            name,
            city,
            address,
            studentsCount: 0,
            instructorsCount: 1,
        });
    },

    async addProgram(category: DemoCategoryKey, prog: Omit<MockProgram, 'id' | 'enrolled' | 'status'>) {
        await delay(320);
        store[category].programs.unshift({
            ...prog,
            id: `prog-${Date.now()}`,
            enrolled: 0,
            status: 'Active',
        });
    },

    async bookSessionOrFacility(category: DemoCategoryKey, sessionId: string) {
        await delay(300);
        const s = store[category].sessions.find(x => x.id === sessionId);
        if (s && s.booked < s.capacity) {
            s.booked += 1;
            if (s.booked >= s.capacity) s.status = 'Booked';
        }
    },

    async renewMembership(category: DemoCategoryKey, studentId: string) {
        await delay(300);
        const st = store[category].students.find(x => x.id === studentId);
        if (st) {
            st.membershipStatus = 'Active';
            const d = new Date();
            d.setMonth(d.getMonth() + 3);
            st.expiryDate = d.toISOString().slice(0, 10);
            st.feeStatus = 'Paid';
        }
    },

    async pauseMembership(category: DemoCategoryKey, studentId: string) {
        await delay(300);
        const st = store[category].students.find(x => x.id === studentId);
        if (st) st.membershipStatus = st.membershipStatus === 'Paused' ? 'Active' : 'Paused';
    },

    async promoteBelt(category: DemoCategoryKey, progressId: string) {
        await delay(320);
        const item = store[category].progress.find(p => p.id === progressId);
        if (item) {
            item.status = 'Promoted';
            const st = store[category].students.find(s => s.id === item.studentId);
            if (st) {
                const idx = BELT_LADDER.indexOf(st.belt || '');
                const next = idx >= 0 && idx < BELT_LADDER.length - 1 ? BELT_LADDER[idx + 1] : item.target;
                st.belt = next;
                st.timeAtBelt = 'Just promoted';
                item.current = next;
                store[category].certificates.unshift({
                    id: `cert-${Date.now()}`,
                    studentName: st.name,
                    title: `${next} Promotion Certificate`,
                    issuedDate: new Date().toISOString().slice(0, 10),
                    code: `BSD-${Math.floor(1000 + Math.random() * 9000)}`,
                });
            }
        }
    },

    async deductLessonPack(category: DemoCategoryKey, studentId: string) {
        await delay(280);
        const st = store[category].students.find(s => s.id === studentId);
        if (st && typeof st.packBalance === 'number' && st.packBalance > 0) {
            st.packBalance -= 1;
        }
    },

    async recordInvoicePayment(category: DemoCategoryKey, invoiceId: string) {
        await delay(300);
        const inv = store[category].invoices.find(i => i.id === invoiceId);
        if (inv) {
            inv.status = 'Paid';
            inv.method = 'UPI';
        }
    },

    async reviewProgress(category: DemoCategoryKey, progressId: string, remarks?: string) {
        await delay(300);
        const p = store[category].progress.find(x => x.id === progressId);
        if (p) {
            p.status = 'Reviewed';
            if (remarks) p.remarks = remarks;
        }
    },

    async addArtwork(category: DemoCategoryKey, studentId: string, title: string, remarks: string) {
        await delay(300);
        const st = store[category].students.find(s => s.id === studentId);
        if (st) {
            st.portfolioCount = (st.portfolioCount ?? 0) + 1;
            store[category].progress.unshift({
                id: `art-${Date.now()}`,
                studentId: st.id,
                studentName: st.name,
                program: st.program,
                current: `${st.portfolioCount} Artworks`,
                target: 'Exhibition Showcase',
                metric: title,
                status: 'Pending',
                remarks: remarks || 'Uploaded to studio gallery',
            });
        }
    },

    async markInventoryReady(category: DemoCategoryKey, itemId: string) {
        await delay(280);
        const item = store[category].inventory.find(i => i.id === itemId);
        if (item) {
            item.status = item.status === 'Issued' ? 'Available' : 'Ready';
        }
    },

    async updateMatchResult(category: DemoCategoryKey, eventId: string, score: string) {
        await delay(280);
        const ev = store[category].events.find(e => e.id === eventId);
        if (ev) {
            ev.status = 'Completed';
            ev.notes = `Final Score: ${score}`;
        }
    },

    async issueCertificate(category: DemoCategoryKey, studentName: string, title: string) {
        await delay(300);
        store[category].certificates.unshift({
            id: `cert-${Date.now()}`,
            studentName,
            title,
            issuedDate: new Date().toISOString().slice(0, 10),
            code: `${category.slice(0, 3).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
        });
    },
};
