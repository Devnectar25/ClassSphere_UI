'use client';

import Link from 'next/link';
import Topbar from '@/components/Topbar';
import { Construction, ArrowUpRight, ShieldOff } from 'lucide-react';
import { useAcademyCategory } from '../CategoryContext';
import { useWorkspace } from '@/lib/workspace';
import { useSession } from '@/lib/session';
import Memberships from '../modules/Memberships';
import TournamentsHub from '../modules/tournaments/TournamentsHub';
import TeamsMatches from '../modules/TeamsMatches';
import Facilities from '../modules/Facilities';
import Events, { type EventKind } from '../modules/Events';
import Assessments, { type AssessmentKind } from '../modules/Assessments';
import Inventory, { type InventoryKind } from '../modules/Inventory';

/**
 * Pages that exist only for non-academic academy types (Memberships, Belt Ranks, Tournaments, …).
 * Core pages (students, attendance, fees, …) use the shared real-data pages instead.
 * Everything shown here comes from the API (see ../modules); sections without a module show an empty state.
 */

const BELT_COLORS: Record<string, string> = {
    'White Belt': '#F8FAFC',
    'Yellow Belt': '#FACC15',
    'Orange Belt': '#FB923C',
    'Green Belt': '#22C55E',
    'Blue Belt': '#3B82F6',
    'Purple Belt': '#A855F7',
    'Brown Belt': '#92400E',
    'Black Belt': '#0F172A',
};

function BeltRanksSection() {
    return (
        <div className="cs-card p-5 space-y-3">
            <div className="section-title">Belt Ladder (White → Black)</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {Object.entries(BELT_COLORS).map(([belt, color], idx) => (
                    <div key={belt} className="rounded-xl border border-slate-200 p-3 flex items-center gap-3">
                        <span className="h-6 w-6 rounded-full border border-slate-300 shrink-0" style={{ backgroundColor: color }} />
                        <div>
                            <div className="text-xs font-bold text-slate-900">{belt}</div>
                            <div className="text-[10px] text-slate-500">Rank {idx + 1}</div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function NotConnectedSection({ label }: { label: string }) {
    const { config, t } = useAcademyCategory();
    return (
        <div className="cs-card p-10 flex flex-col items-center text-center gap-3">
            <div className="h-12 w-12 rounded-2xl flex items-center justify-center" style={{ backgroundColor: config.accentSoft, color: config.accentColor }}>
                <Construction size={22} />
            </div>
            <div className="text-base font-extrabold text-slate-900">{label} is coming soon</div>
            <p className="text-sm text-slate-500 max-w-md">
                Nothing has been recorded here yet. Meanwhile you can manage your {t('studentPlural').toLowerCase()},{' '}
                {t('batchPlural').toLowerCase()}, attendance and fees from the sidebar.
            </p>
            <Link href="/dashboard/students" className="text-xs font-bold inline-flex items-center gap-1" style={{ color: config.accentColor }}>
                Go to {t('studentPlural')} <ArrowUpRight size={13} />
            </Link>
        </div>
    );
}

/** Shown when a module of another academy type is opened by URL (e.g. Belt Grading in a Sports academy). */
function NotInCategorySection({ label }: { label: string }) {
    const { config } = useAcademyCategory();
    return (
        <div className="cs-card p-10 flex flex-col items-center text-center gap-3">
            <div className="h-12 w-12 rounded-2xl flex items-center justify-center" style={{ backgroundColor: config.accentSoft, color: config.accentColor }}>
                <ShieldOff size={22} />
            </div>
            <div className="text-base font-extrabold text-slate-900">This module isn&apos;t part of your academy type</div>
            <p className="text-sm text-slate-500 max-w-md">
                {label} is not available for a {config.subtitle}. Use the sidebar to open the modules that are set up for your academy.
            </p>
            <Link href="/dashboard" className="text-xs font-bold inline-flex items-center gap-1" style={{ color: config.accentColor }}>
                Back to Dashboard <ArrowUpRight size={13} />
            </Link>
        </div>
    );
}

/** Sidebar sections served by the shared category modules, by the kind of record they hold. */
const EVENT_SECTIONS: Record<string, EventKind> = {
    tournaments: 'tournament', performances: 'performance', recitals: 'recital', exhibitions: 'exhibition',
};
const ASSESSMENT_SECTIONS: Record<string, AssessmentKind> = {
    'skill-assessments': 'skill', 'belt-grading': 'belt-grading', 'grade-exams': 'grade-exam',
    'practice-log': 'practice', 'video-assignments': 'video', portfolio: 'portfolio',
};
const INVENTORY_SECTIONS: Record<string, InventoryKind> = {
    equipment: 'equipment', uniforms: 'uniform', costumes: 'costume', 'instrument-rental': 'instrument', 'material-kits': 'kit',
};

function SectionBody({ section, label }: { section: string; label: string }) {
    // Tournament Management: list → details page with matches, entries, teams, schedule, results, expenses and reports
    if (section === 'tournaments') return <TournamentsHub />;
    if (section === 'memberships') return <Memberships />;
    if (section === 'teams-matches') return <TeamsMatches />;
    if (section === 'facility-booking') return <Facilities />;
    if (section === 'belt-ranks') return <BeltRanksSection />;
    if (EVENT_SECTIONS[section]) return <Events key={section} kind={EVENT_SECTIONS[section]} />;
    if (ASSESSMENT_SECTIONS[section]) return <Assessments key={section} kind={ASSESSMENT_SECTIONS[section]} />;
    if (INVENTORY_SECTIONS[section]) return <Inventory key={section} kind={INVENTORY_SECTIONS[section]} />;
    return <NotConnectedSection label={label} />;
}

export default function CategorySectionPage({ section }: { section: string }) {
    const { config } = useAcademyCategory();
    const { workspace } = useWorkspace();
    const session = useSession();
    const route = `/dashboard/${section}`;
    const navItems = config.sidebar.flatMap(g => g.items);
    const navItem = navItems.find(i => i.route === route) ?? navItems.find(i => i.section === section);
    // Only the modules in this academy type's sidebar may open; others (reached by URL) get a notice.
    const allowed = navItems.some(i => i.route === route);
    // Until the academy type is known the category falls back to tuition, so wait rather than flash the notice.
    const typeKnown = Boolean(workspace?.organization?.academyType
        ?? session?.memberships.find(m => m.tenantId === session.session.tenantId)?.academyType);
    const pageTitle = navItem?.label || section.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    const academyName = workspace?.organization?.name || config.subtitle;

    return (
        <>
            <Topbar title={pageTitle} subtitle={`${config.subtitle} — ${academyName}`} />
            <div className="page-body space-y-5">
                {allowed
                    ? <SectionBody section={section} label={pageTitle} />
                    : typeKnown
                        ? <NotInCategorySection label={pageTitle} />
                        : <div className="cs-card p-10 text-center text-sm text-slate-500">Loading…</div>}
            </div>
        </>
    );
}
