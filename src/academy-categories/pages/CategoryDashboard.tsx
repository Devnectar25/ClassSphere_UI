'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Topbar from '@/components/Topbar';
import {
    AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
    ResponsiveContainer, BarChart, Bar,
} from 'recharts';
import { ArrowUpRight, Calendar, Sparkles } from 'lucide-react';
import { useAcademyCategory } from '../CategoryContext';
import { CATEGORY_ICONS } from '../icons';
import { mockAcademyService } from '@/mocks/mockAcademyService';
import type { MockDashboardData, NonTuitionCategory } from '@/mocks/types';

export default function CategoryDashboard() {
    const { category, config } = useAcademyCategory();
    const [data, setData] = useState<MockDashboardData | null>(null);
    const [loading, setLoading] = useState(true);

    const Icon = CATEGORY_ICONS[config.icon];

    useEffect(() => {
        if (category === 'tuition') return;
        let active = true;
        setLoading(true);
        mockAcademyService.getDashboard(category as NonTuitionCategory).then(res => {
            if (!active) return;
            setData(res);
            setLoading(false);
        });
        return () => {
            active = false;
        };
    }, [category]);

    return (
        <div>
            <Topbar
                title="Dashboard"
                subtitle={config.subtitle}
                actions={
                    <Link
                        href={data?.heroCtaRoute ?? '/dashboard/programs'}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 transition"
                    >
                        {Icon && <Icon size={14} />}
                        {data?.heroCtaLabel ?? 'Explore'}
                    </Link>
                }
            />

            <div className="p-5 sm:p-7 space-y-5 max-w-[1400px] mx-auto">
                {/* Hero Alert Banner */}
                <div className="rounded-2xl bg-gradient-to-r from-indigo-600 to-cyan-500 p-5 text-white shadow-sm flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">
                            <Sparkles size={12} />
                            {config.label}
                        </div>
                        <h2 className="text-lg font-extrabold tracking-tight">
                            {loading ? 'Loading highlights...' : data?.heroTitle}
                        </h2>
                        <p className="text-xs text-white/90 max-w-2xl">
                            {loading ? 'Preparing your academy overview...' : data?.heroSubtitle}
                        </p>
                    </div>
                    {data && (
                        <Link
                            href={data.heroCtaRoute}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-indigo-700 shadow-sm hover:bg-indigo-50 transition shrink-0"
                        >
                            {data.heroCtaLabel}
                            <ArrowUpRight size={14} />
                        </Link>
                    )}
                </div>

                {/* 4 Summary Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {(loading ? [1, 2, 3, 4] : data?.cards ?? []).map((item, idx) =>
                        loading || typeof item === 'number' ? (
                            <div key={idx} className="cs-card p-4 h-24 animate-pulse bg-slate-100/70" />
                        ) : (
                            <div key={item.label} className="cs-card p-4">
                                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                    {item.label}
                                </div>
                                <div className="text-2xl font-extrabold text-slate-900 mt-1">{item.value}</div>
                                {item.delta && (
                                    <div className="text-[11px] font-semibold text-indigo-600 mt-1">{item.delta}</div>
                                )}
                            </div>
                        )
                    )}
                </div>

                {/* Charts Row */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="cs-card p-5">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h3 className="text-sm font-bold text-slate-900">Fee Collection Trend (6 Months)</h3>
                                <p className="text-[11px] text-slate-500">Collected vs pending dues (₹)</p>
                            </div>
                        </div>
                        <div className="h-56">
                            {loading || !data ? (
                                <div className="h-full rounded-xl bg-slate-100 animate-pulse" />
                            ) : (
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={data.feeTrend}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                                        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                                        <Tooltip />
                                        <Area type="monotone" dataKey="collected" stroke="#4F46E5" fill="#4F46E5" fillOpacity={0.16} name="Collected (₹)" />
                                        <Area type="monotone" dataKey="pending" stroke="#06B6D4" fill="#06B6D4" fillOpacity={0.14} name="Pending (₹)" />
                                    </AreaChart>
                                </ResponsiveContainer>
                            )}
                        </div>
                    </div>

                    <div className="cs-card p-5">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h3 className="text-sm font-bold text-slate-900">{data?.breakdownTitle ?? 'Enrollment Breakdown'}</h3>
                                <p className="text-[11px] text-slate-500">Active distribution across specialties</p>
                            </div>
                        </div>
                        <div className="h-56">
                            {loading || !data ? (
                                <div className="h-full rounded-xl bg-slate-100 animate-pulse" />
                            ) : (
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={data.breakdown}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                                        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                                        <Tooltip />
                                        <Bar dataKey="count" fill="#4F46E5" radius={[6, 6, 0, 0]} name="Count" />
                                    </BarChart>
                                </ResponsiveContainer>
                            )}
                        </div>
                    </div>
                </div>

                {/* Bottom Lists Row */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="cs-card p-5 space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-slate-900">{data?.todaySessionsTitle ?? "Today's Schedule"}</h3>
                            <Link href="/dashboard/batches" className="text-xs font-semibold text-indigo-600 hover:underline inline-flex items-center gap-1">
                                View all <ArrowUpRight size={12} />
                            </Link>
                        </div>
                        <div className="space-y-2.5">
                            {(data?.todaySessions ?? []).map(s => (
                                <div key={s.id} className="rounded-xl border border-slate-200/80 p-3 flex items-center justify-between gap-3">
                                    <div>
                                        <div className="text-xs font-bold text-slate-900">{s.title}</div>
                                        <div className="text-[11px] text-slate-500 mt-0.5">{s.time} • {s.instructor} • {s.room}</div>
                                    </div>
                                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 shrink-0">
                                        {s.count}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="cs-card p-5 space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-slate-900">{data?.upcomingTitle ?? 'Upcoming Events'}</h3>
                            <Calendar size={15} className="text-slate-400" />
                        </div>
                        <div className="space-y-2.5">
                            {(data?.upcomingItems ?? []).map(u => (
                                <div key={u.id} className="rounded-xl border border-slate-200/80 p-3 flex items-center justify-between gap-3">
                                    <div>
                                        <div className="text-xs font-bold text-slate-900">{u.title}</div>
                                        <div className="text-[11px] text-slate-500 mt-0.5">{u.date} • {u.meta}</div>
                                    </div>
                                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 shrink-0">
                                        {u.status}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
