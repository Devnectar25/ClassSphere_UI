'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Topbar from '@/components/Topbar';
import {
    AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
    ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell,
} from 'recharts';
import { ArrowUpRight, Calendar, Sparkles } from 'lucide-react';
import { useAcademyCategory } from '../CategoryContext';
import { CATEGORY_ICONS } from '../icons';
import { mockAcademyService } from '@/mocks/mockAcademyService';
import type { CategoryDataset, DemoCategoryKey } from '@/mocks/types';

const PIE_COLORS = ['#4F46E5', '#06B6D4', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6'];

export default function CategoryDashboard() {
    const { category, config } = useAcademyCategory();
    const [data, setData] = useState<CategoryDataset | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (category === 'academic') return;
        let active = true;
        setLoading(true);
        mockAcademyService.get('dashboard', category as DemoCategoryKey).then(res => {
            if (active) {
                setData(res);
                setLoading(false);
            }
        });
        return () => { active = false; };
    }, [category]);

    const AccentIcon = CATEGORY_ICONS[config.icon] ?? Sparkles;

    return (
        <>
            <Topbar
                title="Dashboard"
                subtitle={`${config.subtitle} — ${config.tagline}`}
            />

            <div className="page-body space-y-6">
                {loading || !data ? (
                    <div className="space-y-5 animate-pulse">
                        <div className="h-32 rounded-2xl bg-slate-200/70" />
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            {[1, 2, 3, 4].map(i => <div key={i} className="h-24 rounded-2xl bg-slate-200/70" />)}
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                            <div className="h-72 rounded-2xl bg-slate-200/70" />
                            <div className="h-72 rounded-2xl bg-slate-200/70" />
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Gradient Hero Banner */}
                        <div
                            className="rounded-2xl p-6 text-white shadow-md flex flex-wrap items-center justify-between gap-5"
                            style={{
                                background: 'linear-gradient(135deg, #4F46E5, #06B6D4)',
                            }}
                        >
                            <div className="flex items-start gap-4 max-w-xl">
                                <div className="h-12 w-12 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center shrink-0">
                                    <AccentIcon size={24} color="#FFFFFF" />
                                </div>
                                <div>
                                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-white/80">
                                        {data.profile.name} · {data.profile.city}
                                    </div>
                                    <h2 className="text-xl font-extrabold mt-0.5 leading-snug">
                                        {config.dashboard.heroText}
                                    </h2>
                                    <p className="text-xs text-white/80 mt-1">{config.dashboard.heroSub}</p>
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-3">
                                {config.dashboard.heroStats.map((stat, idx) => (
                                    <div
                                        key={idx}
                                        className="rounded-xl bg-white/15 backdrop-blur px-4 py-2.5 border border-white/15"
                                    >
                                        <div className="text-sm font-extrabold">{stat}</div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* 4 Stat Cards */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            {data.kpis.map((kpi, idx) => (
                                <div key={idx} className="cs-card p-5">
                                    <div className="text-xs font-bold uppercase text-slate-400">{kpi.label}</div>
                                    <div className="mt-1.5 text-2xl font-extrabold text-slate-900">{kpi.value}</div>
                                    <div className="mt-1 text-xs font-semibold" style={{ color: config.accentColor }}>
                                        {kpi.note}
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* 2 Recharts Charts */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                            <div className="cs-card p-5">
                                <div className="section-title mb-3">{config.dashboard.chart1Title}</div>
                                <div className="h-64">
                                    <ResponsiveContainer width="100%" height="100%">
                                        {category === 'karate' ? (
                                            <BarChart data={data.distribution}>
                                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                                                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                                                <YAxis tick={{ fontSize: 11 }} />
                                                <Tooltip />
                                                <Bar dataKey="value" fill={config.accentColor} radius={[6, 6, 0, 0]} />
                                            </BarChart>
                                        ) : (
                                            <AreaChart data={data.feeTrend}>
                                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                                                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                                                <YAxis tick={{ fontSize: 11 }} />
                                                <Tooltip formatter={(val: unknown) => `₹${Number(val).toLocaleString('en-IN')}`} />
                                                <Area
                                                    type="monotone"
                                                    dataKey="collected"
                                                    stroke={config.accentColor}
                                                    fill={`${config.accentColor}25`}
                                                    strokeWidth={2.5}
                                                />
                                            </AreaChart>
                                        )}
                                    </ResponsiveContainer>
                                </div>
                            </div>

                            <div className="cs-card p-5">
                                <div className="section-title mb-3">{config.dashboard.chart2Title}</div>
                                <div className="h-64">
                                    <ResponsiveContainer width="100%" height="100%">
                                        {config.dashboard.chart2Type === 'bar' ? (
                                            <AreaChart data={data.feeTrend}>
                                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                                                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                                                <YAxis tick={{ fontSize: 11 }} />
                                                <Tooltip formatter={(val: unknown) => `₹${Number(val).toLocaleString('en-IN')}`} />
                                                <Area
                                                    type="monotone"
                                                    dataKey="collected"
                                                    stroke={config.accentColor}
                                                    fill={`${config.accentColor}25`}
                                                    strokeWidth={2.5}
                                                />
                                            </AreaChart>
                                        ) : (
                                            <PieChart>
                                                <Pie
                                                    data={data.distribution}
                                                    dataKey="value"
                                                    nameKey="name"
                                                    cx="50%"
                                                    cy="50%"
                                                    innerRadius={52}
                                                    outerRadius={86}
                                                    paddingAngle={3}
                                                    label={({ name, value }) => `${name} (${value})`}
                                                >
                                                    {data.distribution.map((_, i) => (
                                                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                                                    ))}
                                                </Pie>
                                                <Tooltip />
                                            </PieChart>
                                        )}
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        </div>

                        {/* 2 Lists Below */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                            <div className="cs-card p-5 space-y-3">
                                <div className="flex items-center justify-between">
                                    <h3 className="section-title">{config.dashboard.list1Title}</h3>
                                    <Link href="/dashboard/batches" className="text-xs font-bold inline-flex items-center gap-1" style={{ color: config.accentColor }}>
                                        View all <ArrowUpRight size={13} />
                                    </Link>
                                </div>
                                <div className="space-y-2">
                                    {(category === 'karate' ? data.progress : data.sessions).slice(0, 4).map(item => (
                                        <div key={item.id} className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 flex items-center justify-between gap-3">
                                            <div>
                                                <div className="text-xs font-bold text-slate-900">
                                                    {'studentName' in item ? item.studentName : item.title}
                                                </div>
                                                <div className="text-[11px] text-slate-500">
                                                    {'metric' in item ? `${item.current} → ${item.target} · ${item.metric}` : `${item.dayTime} · ${item.instructor}`}
                                                </div>
                                            </div>
                                            <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ backgroundColor: config.accentSoft, color: config.accentColor }}>
                                                {'status' in item ? item.status : 'Open'}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="cs-card p-5 space-y-3">
                                <div className="flex items-center justify-between">
                                    <h3 className="section-title">{config.dashboard.list2Title}</h3>
                                    <Link href="/dashboard/invoices" className="text-xs font-bold inline-flex items-center gap-1" style={{ color: config.accentColor }}>
                                        Manage <ArrowUpRight size={13} />
                                    </Link>
                                </div>
                                <div className="space-y-2">
                                    {data.events.map(ev => (
                                        <div key={ev.id} className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <Calendar size={15} style={{ color: config.accentColor }} className="shrink-0" />
                                                <div className="min-w-0">
                                                    <div className="text-xs font-bold text-slate-900 truncate">{ev.title}</div>
                                                    <div className="text-[11px] text-slate-500 truncate">{ev.date} · {ev.venue}</div>
                                                </div>
                                            </div>
                                            <span className="text-xs font-bold text-slate-700 shrink-0">{ev.participants}/{ev.capacity}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </>
    );
}
