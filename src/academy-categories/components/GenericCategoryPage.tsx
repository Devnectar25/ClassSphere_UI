'use client';

import { useEffect, useMemo, useState } from 'react';
import Topbar from '@/components/Topbar';
import { Plus, Search, X, CheckCircle2, Sparkles } from 'lucide-react';
import type { MockSectionRow, NonTuitionCategory } from '@/mocks/types';
import { mockAcademyService } from '@/mocks/mockAcademyService';
import { useAcademyCategory } from '../CategoryContext';
import { getSectionConfig, type ColumnDef } from '../sectionConfigs';

const BELT_SWATCH: Record<string, string> = {
    'White Belt': '#F8FAFC',
    'Yellow Belt': '#FACC15',
    'Orange Belt': '#FB923C',
    'Green Belt': '#22C55E',
    'Blue Belt': '#3B82F6',
    'Purple Belt': '#A855F7',
    'Brown Belt': '#92400E',
    'Black Belt': '#0F172A',
};

function badgeStyle(value: string): string {
    const v = value.toLowerCase();
    if (v.includes('active') || v.includes('paid') || v.includes('present') || v.includes('ready') || v.includes('issued') || v.includes('promoted') || v.includes('confirmed') || v.includes('on track') || v.includes('in stock') || v.includes('reviewed') || v.includes('exhibition')) {
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (v.includes('expiring') || v.includes('due') || v.includes('pending') || v.includes('prep') || v.includes('low') || v.includes('rehearsal') || v.includes('eligible')) {
        return 'bg-amber-50 text-amber-700 border-amber-200';
    }
    if (v.includes('overdue') || v.includes('expired') || v.includes('absent')) {
        return 'bg-rose-50 text-rose-700 border-rose-200';
    }
    return 'bg-indigo-50 text-indigo-700 border-indigo-200';
}

function getRowDisplayName(row: MockSectionRow): string {
    return String(
        row.name ?? row.athlete ?? row.karateka ?? row.student ?? row.learner ?? row.title ?? row.event ?? row.team ?? row.kit ?? row.item ?? row.costume ?? row.instrument ?? row.id
    );
}

function renderCell(col: ColumnDef, row: MockSectionRow) {
    let raw = row[col.key];
    // Fallback for person-name column across category mocks (athlete/karateka/student/learner)
    if (raw === undefined && (col.key === 'athlete' || col.key === 'name')) {
        raw = row.athlete ?? row.karateka ?? row.student ?? row.learner ?? row.name ?? '—';
    }
    const text = raw === undefined || raw === '' ? '—' : String(raw);

    if (col.kind === 'belt') {
        const swatch = BELT_SWATCH[text] ?? '#CBD5E1';
        return (
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                <span className="h-2.5 w-2.5 rounded-full border border-slate-300 shrink-0" style={{ backgroundColor: swatch }} />
                {text}
            </span>
        );
    }

    if (col.kind === 'progress') {
        const enrolled = Number(row.enrolled ?? 0);
        const capacity = Math.max(1, Number(row.capacity ?? 20));
        const pct = Math.min(100, Math.round((enrolled / capacity) * 100));
        return (
            <div className="min-w-[100px]">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 mb-1">
                    <span>{enrolled}/{capacity}</span>
                    <span className="text-slate-400">{pct}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-indigo-600" style={{ width: `${pct}%` }} />
                </div>
            </div>
        );
    }

    if (col.kind === 'badge') {
        return (
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeStyle(text)}`}>
                {text}
            </span>
        );
    }

    return <span className="text-xs text-slate-700 font-medium">{text}</span>;
}

export default function GenericCategoryPage({
    category,
    section,
    initialDetailId,
}: {
    category: NonTuitionCategory;
    section: string;
    initialDetailId?: string;
}) {
    const { config: catConfig, showToast } = useAcademyCategory();
    const sectionConfig = useMemo(() => getSectionConfig(category, section), [category, section]);

    const [rows, setRows] = useState<MockSectionRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [activeTab, setActiveTab] = useState<string>('All');
    const [createOpen, setCreateOpen] = useState(false);
    const [formValues, setFormValues] = useState<Record<string, string>>({});
    const [selectedRow, setSelectedRow] = useState<MockSectionRow | null>(null);
    const [detailTab, setDetailTab] = useState<string>('Overview');

    useEffect(() => {
        let active = true;
        setLoading(true);
        setActiveTab('All');
        setSearch('');
        mockAcademyService.get(category, section).then(data => {
            if (!active) return;
            setRows(data);
            setLoading(false);
            if (initialDetailId) {
                const match = data.find(r => r.id === initialDetailId) ?? data[0] ?? null;
                setSelectedRow(match);
            }
        });
        return () => {
            active = false;
        };
    }, [category, section, initialDetailId]);

    const filteredRows = useMemo(() => {
        const q = search.trim().toLowerCase();
        return rows.filter(row => {
            if (activeTab !== 'All' && sectionConfig.tabField) {
                const val = String(row[sectionConfig.tabField] ?? '');
                if (val.toLowerCase() !== activeTab.toLowerCase()) return false;
            }
            if (!q) return true;
            return Object.values(row).some(v => String(v ?? '').toLowerCase().includes(q));
        });
    }, [rows, search, activeTab, sectionConfig.tabField]);

    const summaryCards = useMemo(() => {
        const total = rows.length;
        const activeCount = rows.filter(r => {
            const s = String(r.status ?? r.feeStatus ?? r.result ?? 'Active').toLowerCase();
            return s.includes('active') || s.includes('paid') || s.includes('ready') || s.includes('present') || s.includes('confirmed');
        }).length;
        const attentionCount = rows.filter(r => {
            const s = String(r.status ?? r.feeStatus ?? r.result ?? '').toLowerCase();
            return s.includes('due') || s.includes('expiring') || s.includes('overdue') || s.includes('pending') || s.includes('prep') || s.includes('low');
        }).length;
        return [
            { label: `Total ${sectionConfig.title}`, value: String(total), sub: catConfig.label },
            { label: 'Active / Healthy', value: String(activeCount), sub: 'Current records' },
            { label: 'Needs Attention', value: String(attentionCount), sub: 'Due / expiring / pending' },
            { label: 'Academy Category', value: catConfig.label, sub: 'Live workspace view' },
        ];
    }, [rows, sectionConfig.title, catConfig.label]);

    async function handleCreateSubmit(e: React.FormEvent) {
        e.preventDefault();
        const payload: Omit<MockSectionRow, 'id'> = {
            status: 'Active',
            enrolled: 1,
            capacity: Number(formValues.capacity ?? 20) || 20,
            ...formValues,
        };
        const created = await mockAcademyService.createRow(category, section, payload);
        setRows(prev => [created, ...prev]);
        setCreateOpen(false);
        setFormValues({});
        showToast(`${getRowDisplayName(created)} added to ${sectionConfig.title}`);
    }

    async function handleRowAction(row: MockSectionRow, e: React.MouseEvent) {
        e.stopPropagation();
        if (!sectionConfig.rowAction) return;
        const { statusField, nextStatus, toastMessage } = sectionConfig.rowAction;
        if (statusField && nextStatus) {
            const updated = await mockAcademyService.updateRow(category, section, row.id, {
                [statusField]: nextStatus,
            });
            if (updated) {
                setRows(prev => prev.map(r => (r.id === row.id ? updated : r)));
            }
        }
        showToast(toastMessage(getRowDisplayName(row)));
    }

    return (
        <div>
            <Topbar
                title={sectionConfig.title}
                subtitle={sectionConfig.subtitle}
                actions={
                    sectionConfig.createLabel ? (
                        <button
                            type="button"
                            onClick={() => setCreateOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 transition"
                        >
                            <Plus size={14} />
                            {sectionConfig.createLabel}
                        </button>
                    ) : undefined
                }
            />

            <div className="p-5 sm:p-7 space-y-5 max-w-[1400px] mx-auto">
                {/* 4 Summary Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {summaryCards.map(card => (
                        <div key={card.label} className="cs-card p-4">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{card.label}</div>
                            <div className="text-2xl font-extrabold text-slate-900 mt-1">{loading ? '—' : card.value}</div>
                            <div className="text-[11px] text-slate-500 mt-1">{card.sub}</div>
                        </div>
                    ))}
                </div>

                {/* Filter Tabs + Search Toolbar */}
                <div className="cs-card p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                        {(sectionConfig.tabs ?? ['All']).map(tab => (
                            <button
                                key={tab}
                                type="button"
                                onClick={() => setActiveTab(tab)}
                                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                                    activeTab === tab
                                        ? 'bg-indigo-600 text-white shadow-sm'
                                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                            >
                                {tab}
                            </button>
                        ))}
                    </div>
                    <div className="relative w-full sm:w-64">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder={`Search ${sectionConfig.title.toLowerCase()}...`}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-400 focus:bg-white"
                        />
                    </div>
                </div>

                {/* Table */}
                <div className="cs-card overflow-hidden">
                    {loading ? (
                        <div className="p-5 space-y-3">
                            {[1, 2, 3, 4].map(n => (
                                <div key={n} className="h-10 rounded-xl bg-slate-100 animate-pulse" />
                            ))}
                        </div>
                    ) : filteredRows.length === 0 ? (
                        <div className="p-10 text-center">
                            <Sparkles size={22} className="mx-auto text-indigo-400 mb-2" />
                            <div className="text-sm font-semibold text-slate-700">{sectionConfig.emptyText}</div>
                            <div className="text-xs text-slate-400 mt-1">Try adjusting your search or filter selection.</div>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-200 bg-slate-50/70">
                                        {sectionConfig.columns.map(col => (
                                            <th key={col.key} className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">
                                                {col.label}
                                            </th>
                                        ))}
                                        {sectionConfig.rowAction && (
                                            <th className="px-4 py-3 text-right text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">
                                                Action
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredRows.map(row => (
                                        <tr
                                            key={row.id}
                                            onClick={() => {
                                                setSelectedRow(row);
                                                setDetailTab(sectionConfig.detailTabs?.[0] ?? 'Overview');
                                            }}
                                            className="hover:bg-indigo-50/30 cursor-pointer transition-colors"
                                        >
                                            {sectionConfig.columns.map(col => (
                                                <td key={col.key} className="px-4 py-3 whitespace-nowrap">
                                                    {renderCell(col, row)}
                                                </td>
                                            ))}
                                            {sectionConfig.rowAction && (
                                                <td className="px-4 py-3 text-right whitespace-nowrap">
                                                    <button
                                                        type="button"
                                                        onClick={e => handleRowAction(row, e)}
                                                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 transition"
                                                    >
                                                        <CheckCircle2 size={12} />
                                                        {sectionConfig.rowAction.label}
                                                    </button>
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {/* Create Drawer */}
            {createOpen && (
                <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]">
                    <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
                        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                            <div>
                                <h2 className="text-sm font-bold text-slate-900">{sectionConfig.createLabel}</h2>
                                <p className="text-[11px] text-slate-500">{catConfig.label} • {sectionConfig.title}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setCreateOpen(false)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            >
                                <X size={16} />
                            </button>
                        </div>
                        <form onSubmit={handleCreateSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
                            {(sectionConfig.createFields ?? [
                                { key: 'name', label: 'Name', required: true, placeholder: 'Enter name' },
                                { key: 'notes', label: 'Details', placeholder: 'Optional description' },
                            ]).map(field => {
                                if (field.when && (formValues[field.when.field] ?? '') !== field.when.equals) {
                                    return null;
                                }
                                return (
                                    <div key={field.key}>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                                            {field.label} {field.required && <span className="text-rose-500">*</span>}
                                        </label>
                                        {field.type === 'select' ? (
                                            <select
                                                value={formValues[field.key] ?? ''}
                                                onChange={e => setFormValues(prev => ({ ...prev, [field.key]: e.target.value }))}
                                                required={field.required}
                                                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500"
                                            >
                                                <option value="">Select {field.label}</option>
                                                {(field.options ?? []).map(opt => (
                                                    <option key={opt} value={opt}>{opt}</option>
                                                ))}
                                            </select>
                                        ) : (
                                            <input
                                                type={field.type ?? 'text'}
                                                required={field.required}
                                                value={formValues[field.key] ?? ''}
                                                placeholder={field.placeholder}
                                                onChange={e => setFormValues(prev => ({ ...prev, [field.key]: e.target.value }))}
                                                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500"
                                            />
                                        )}
                                    </div>
                                );
                            })}
                            <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setCreateOpen(false)}
                                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                                >
                                    Save
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Detail Drawer */}
            {selectedRow && (
                <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]">
                    <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
                        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                            <div>
                                <h2 className="text-sm font-bold text-slate-900">{getRowDisplayName(selectedRow)}</h2>
                                <p className="text-[11px] text-slate-500">{sectionConfig.title} • Detail View</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedRow(null)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            >
                                <X size={16} />
                            </button>
                        </div>
                        {sectionConfig.detailTabs && (
                            <div className="px-5 pt-3 flex gap-2 border-b border-slate-100">
                                {sectionConfig.detailTabs.map(tab => (
                                    <button
                                        key={tab}
                                        type="button"
                                        onClick={() => setDetailTab(tab)}
                                        className={`pb-2 text-xs font-semibold border-b-2 transition ${
                                            detailTab === tab
                                                ? 'border-indigo-600 text-indigo-700'
                                                : 'border-transparent text-slate-500 hover:text-slate-800'
                                        }`}
                                    >
                                        {tab}
                                    </button>
                                ))}
                            </div>
                        )}
                        <div className="flex-1 overflow-y-auto p-5 space-y-3">
                            {Object.entries(selectedRow)
                                .filter(([k]) => k !== 'id')
                                .map(([key, val]) => (
                                    <div key={key} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5">
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{key}</span>
                                        <span className="text-xs font-semibold text-slate-800">{String(val ?? '—')}</span>
                                    </div>
                                ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
