'use client';

import { useAcademyCategory } from '../../CategoryContext';

/** The bar above a tab's list: filters on the left, the main action on the right, styled like the tab bar. */
export function Toolbar({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
            <div className="min-w-0">{children}</div>
            {action}
        </div>
    );
}

export interface FilterOption<T extends string> { id: T; label: string; count: number; highlight?: boolean }

/** One joined set of filter buttons, each with its count; the chosen one is raised. */
export function SegmentedFilter<T extends string>({ options, value, onChange, label }: { options: FilterOption<T>[]; value: T; onChange: (v: T) => void; label: string }) {
    const { config } = useAcademyCategory();
    return (
        <div role="tablist" aria-label={label} className="inline-flex flex-wrap gap-0.5 rounded-lg bg-slate-100 p-1">
            {options.map(o => {
                const on = o.id === value;
                return (
                    <button key={o.id} type="button" role="tab" aria-selected={on} onClick={() => onChange(o.id)}
                        className={`inline-flex h-8 items-center gap-2 rounded-md px-3 text-[13px] font-semibold transition ${on ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>
                        {o.label}
                        <span className="min-w-[20px] rounded-full px-1.5 text-center text-[11px] font-bold leading-5"
                            style={on ? { background: config.accentSoft, color: config.accentColor } : o.highlight && o.count ? { background: '#FEF3C7', color: '#B45309' } : { background: '#E2E8F0', color: '#475569' }}>
                            {o.count}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}

/** The toolbar's main action, the same height as the filters. */
export function ToolbarButton({ icon, children, onClick, disabled, title }: { icon?: React.ReactNode; children: React.ReactNode; onClick: () => void; disabled?: boolean; title?: string }) {
    const { config } = useAcademyCategory();
    return (
        <button type="button" onClick={onClick} disabled={disabled} title={title}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-[13px] font-semibold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            style={{ background: config.accentColor }}>
            {icon}{children}
        </button>
    );
}
