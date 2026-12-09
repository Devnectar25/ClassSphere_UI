import type { MockCategoryDataset, MockSectionRow, NonTuitionCategory } from './types';
import { SPORTS_MOCK } from './sports';
import { KARATE_MOCK } from './karate';
import { DANCE_MOCK } from './dance';
import { MUSIC_MOCK } from './music';
import { CREATIVE_MOCK } from './creative';

const DATASETS: Record<NonTuitionCategory, MockCategoryDataset> = {
    sports: SPORTS_MOCK,
    karate: KARATE_MOCK,
    dance: DANCE_MOCK,
    music: MUSIC_MOCK,
    creative: CREATIVE_MOCK,
};

function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}

// In-memory store per category so mutations (create/promote/renew/book/mark) persist during the session
const memoryStore: Partial<Record<NonTuitionCategory, MockCategoryDataset>> = {};

function ensureDataset(category: NonTuitionCategory): MockCategoryDataset {
    if (!memoryStore[category]) {
        memoryStore[category] = clone(DATASETS[category]);
    }
    return memoryStore[category]!;
}

const delay = (ms = 320) => new Promise<void>(resolve => setTimeout(resolve, ms));

export const mockAcademyService = {
    async getDashboard(category: NonTuitionCategory) {
        await delay(320);
        return clone(ensureDataset(category).dashboard);
    },

    async get(category: NonTuitionCategory, section: string): Promise<MockSectionRow[]> {
        await delay(340);
        const dataset = ensureDataset(category);
        return clone(dataset.sections[section] ?? []);
    },

    async createRow(category: NonTuitionCategory, section: string, row: Omit<MockSectionRow, 'id'>): Promise<MockSectionRow> {
        await delay(240);
        const dataset = ensureDataset(category);
        const created: MockSectionRow = { id: `${section}-${Date.now()}`, ...row };
        dataset.sections[section] = [created, ...(dataset.sections[section] ?? [])];
        return clone(created);
    },

    async updateRow(
        category: NonTuitionCategory,
        section: string,
        id: string,
        patch: Partial<MockSectionRow>
    ): Promise<MockSectionRow | null> {
        await delay(200);
        const dataset = ensureDataset(category);
        const list = dataset.sections[section] ?? [];
        const idx = list.findIndex(r => r.id === id);
        if (idx === -1) return null;
        list[idx] = { ...list[idx], ...patch };
        return clone(list[idx]);
    },
};
