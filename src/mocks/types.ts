import type { CategoryKey } from '@/academy-categories/config';

export type NonTuitionCategory = Exclude<CategoryKey, 'tuition'>;

export interface MockSummaryCard {
    label: string;
    value: string;
    delta?: string;
    tone?: 'indigo' | 'emerald' | 'amber' | 'rose' | 'cyan';
}

export interface MockSectionRow {
    id: string;
    [key: string]: string | number | boolean | string[] | undefined;
}

export interface MockDashboardData {
    heroTitle: string;
    heroSubtitle: string;
    heroCtaLabel: string;
    heroCtaRoute: string;
    cards: MockSummaryCard[];
    feeTrend: Array<{ month: string; collected: number; pending: number }>;
    breakdownTitle: string;
    breakdown: Array<{ name: string; count: number }>;
    todaySessionsTitle: string;
    todaySessions: Array<{ id: string; title: string; time: string; instructor: string; room: string; count: string }>;
    upcomingTitle: string;
    upcomingItems: Array<{ id: string; title: string; date: string; meta: string; status: string }>;
}

export interface MockCategoryDataset {
    category: NonTuitionCategory;
    dashboard: MockDashboardData;
    sections: Record<string, MockSectionRow[]>;
}
