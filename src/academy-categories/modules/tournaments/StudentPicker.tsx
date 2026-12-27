'use client';

import { useState } from 'react';
import { Search } from 'lucide-react';
import { Pill, useOpenBatches } from '../shared';
import type { Candidate } from './types';

/** Checklist of students: search, eligible only; `taken` are students already chosen elsewhere in the wizard (name of where). */
export default function StudentPicker({ candidates, picked, onToggle, taken, branchId, showCount = true }: { candidates: Candidate[] | null | undefined; picked: Set<string>; onToggle: (c: Candidate) => void; taken?: Map<string, string>; branchId: string | null; showCount?: boolean }) {
    const [search, setSearch] = useState('');
    const [eligibleOnly, setEligibleOnly] = useState(true);
    const [courseId, setCourseId] = useState('');
    const [batchId, setBatchId] = useState('');
    // Programs and batches of the tournament's branch (all branches for an academy-wide tournament)
    const batches = useOpenBatches(branchId) as Array<{ batchId: string; name: string; courseId?: string; courseTitle?: string }> | null;
    const programs = [...new Map((batches ?? []).filter(b => b.courseId).map(b => [b.courseId!, b.courseTitle ?? 'Program'])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
    const batchOptions = (batches ?? []).filter(b => !courseId || b.courseId === courseId);
    const q = search.trim().toLowerCase();
    const inScope = (candidates ?? [])
        .filter(c => !courseId || (c.courseIds ?? []).includes(courseId))
        .filter(c => !batchId || (c.batchIds ?? []).includes(batchId))
        .filter(c => !q || `${c.name} ${c.enrollmentNumber}`.toLowerCase().includes(q));
    const list = inScope.filter(c => !eligibleOnly || c.eligible);
    const hidden = inScope.length - list.length;
    return (
        <div className="space-y-2">
            <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input className="cs-input pl-8 text-sm" placeholder="Search name or student ID…" value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} aria-label="Search students" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
                <select className="cs-input text-sm w-full truncate" value={courseId} title={programs.find(([id]) => id === courseId)?.[1] ?? 'All programs'} onChange={e => { setCourseId(e.target.value); setBatchId(''); }} aria-label="Program">
                    <option value="">All programs</option>
                    {programs.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
                </select>
                <select className="cs-input text-sm w-full truncate" value={batchId} title={batchOptions.find(b => b.batchId === batchId)?.name ?? 'All batches'} onChange={e => setBatchId(e.target.value)} aria-label="Batch">
                    <option value="">All batches</option>
                    {batchOptions.map(b => <option key={b.batchId} value={b.batchId}>{b.name}</option>)}
                </select>
                <label className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"><input type="checkbox" checked={eligibleOnly} onChange={e => setEligibleOnly(e.target.checked)} /> Eligible only</label>
            </div>
            <div className="max-h-[220px] overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                {!candidates ? <div className="p-3 text-sm text-slate-500">Loading students…</div> : list.length === 0 ? (
                    <div className="p-3 text-sm text-slate-500">
                        {hidden > 0 ? <>No eligible students here. {hidden} student{hidden === 1 ? ' is' : 's are'} hidden; <button type="button" className="font-semibold text-indigo-700 underline" onClick={() => setEligibleOnly(false)}>show them</button> to see why (for example, not enrolled in this sport, or over the age group).</> : 'No students match.'}
                    </div>
                ) : list.map(c => {
                    const elsewhere = taken?.get(c.studentId);
                    const disabled = !c.eligible || Boolean(elsewhere);
                    return (
                        <label key={c.studentId} className={`flex items-center gap-3 px-3 py-2 ${disabled ? 'opacity-60' : 'cursor-pointer'}`}>
                            <input type="checkbox" disabled={disabled} checked={picked.has(c.studentId)} onChange={() => onToggle(c)} aria-label={`Select ${c.name}`} />
                            <div className="flex-1 min-w-0">
                                <div className="text-sm font-semibold truncate">{c.name} <span className="font-mono text-[11px] text-slate-500">{c.enrollmentNumber}</span></div>
                                <div className="text-[11px] text-slate-500 truncate">{[c.branchName, c.batches, c.ageAtStart !== null ? `age ${c.ageAtStart}` : null].filter(Boolean).join(' · ') || '—'}</div>
                            </div>
                            {elsewhere ? <Pill tone="slate">In {elsewhere}</Pill> : !c.eligible && <Pill tone="red">{c.reason}</Pill>}
                        </label>
                    );
                })}
            </div>
            {showCount && <div className="text-xs font-semibold text-indigo-700">{picked.size} selected</div>}
        </div>
    );
}
