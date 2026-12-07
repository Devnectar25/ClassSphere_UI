'use client';

import { useCallback, useEffect, useState } from 'react';
import Topbar from '@/components/Topbar';
import Modal from '@/components/Modal';
import {
    ResponsiveContainer, AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
    XAxis, YAxis, CartesianGrid, Tooltip,
} from 'recharts';
import {
    Plus, Search, ArrowLeft, QrCode, Star, Award, RefreshCw,
    CreditCard, Send, CheckCircle2, FileText, MapPin, Shield,
} from 'lucide-react';
import { useAcademyCategory } from '../CategoryContext';
import { mockAcademyService } from '@/mocks/mockAcademyService';
import type { CategoryDataset, DemoCategoryKey, MockStudent } from '@/mocks/types';

const CHART_COLORS = ['#4F46E5', '#06B6D4', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6'];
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

export default function CategorySectionPage({ section }: { section: string }) {
    const { category, config, t, showToast } = useAcademyCategory();
    const demoCat = (category === 'academic' ? 'sports' : category) as DemoCategoryKey;

    const [data, setData] = useState<CategoryDataset | null>(null);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [selectedStudent, setSelectedStudent] = useState<MockStudent | null>(null);
    const [profileTab, setProfileTab] = useState<'overview' | 'attendance' | 'fees' | 'progress' | 'documents'>('overview');
    const [invoiceTab, setInvoiceTab] = useState<'All' | 'Paid' | 'Due' | 'Overdue'>('All');
    const [membershipTab, setMembershipTab] = useState<'All' | 'Active' | 'Expiring' | 'Expired' | 'Paused'>('All');
    const [attMarks, setAttMarks] = useState<Record<string, 'Present' | 'Absent'>>({});

    // Modals
    const [showAddModal, setShowAddModal] = useState(false);
    const [titleInput, setTitleInput] = useState('');
    const [extraInput, setExtraInput] = useState('');
    const [priceInput, setPriceInput] = useState('2500');

    const load = useCallback(async () => {
        setLoading(true);
        const res = await mockAcademyService.get(section, demoCat);
        setData(res);
        setLoading(false);
    }, [section, demoCat]);

    useEffect(() => {
        setSelectedStudent(null);
        void load();
    }, [load]);

    const navItem = config.sidebar.flatMap(g => g.items).find(i => i.section === section);
    const pageTitle = navItem?.label || section.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

    if (loading || !data) {
        return (
            <>
                <Topbar title={pageTitle} subtitle={`${config.subtitle} — Loading…`} />
                <div className="page-body space-y-4 animate-pulse">
                    <div className="h-20 rounded-2xl bg-slate-200/70" />
                    <div className="h-64 rounded-2xl bg-slate-200/70" />
                </div>
            </>
        );
    }

    // Student Profile View (5 tabs: Overview, Attendance, Fees, Progress, Documents)
    if (section === 'students' && selectedStudent) {
        const liveStudent = data.students.find(s => s.id === selectedStudent.id) ?? selectedStudent;
        return (
            <>
                <Topbar title={liveStudent.name} subtitle={`${t('student')} Profile · ${liveStudent.code}`} />
                <div className="page-body space-y-5">
                    <button type="button" onClick={() => setSelectedStudent(null)} className="btn-secondary text-xs">
                        <ArrowLeft size={14} /> Back to {t('studentPlural')}
                    </button>

                    <div className="cs-card p-5 flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <div className="text-lg font-extrabold text-slate-900">{liveStudent.name}</div>
                            <div className="text-xs text-slate-500">
                                {liveStudent.code} · {liveStudent.branch} · {liveStudent.program} ({liveStudent.batch})
                            </div>
                        </div>
                        <div className="flex gap-2">
                            {(['overview', 'attendance', 'fees', 'progress', 'documents'] as const).map(tab => (
                                <button
                                    key={tab}
                                    type="button"
                                    onClick={() => setProfileTab(tab)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize ${
                                        profileTab === tab ? 'text-white' : 'bg-slate-100 text-slate-600'
                                    }`}
                                    style={profileTab === tab ? { backgroundColor: config.accentColor } : undefined}
                                >
                                    {tab}
                                </button>
                            ))}
                        </div>
                    </div>

                    {profileTab === 'overview' && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="cs-card p-4">
                                <div className="text-xs font-bold uppercase text-slate-400">Guardian</div>
                                <div className="mt-1 font-bold text-slate-900">{liveStudent.guardianName}</div>
                                <div className="text-xs text-slate-500">{liveStudent.guardianPhone}</div>
                            </div>
                            <div className="cs-card p-4">
                                <div className="text-xs font-bold uppercase text-slate-400">{t('level')} / Status</div>
                                <div className="mt-1 font-bold" style={{ color: config.accentColor }}>
                                    {liveStudent.belt || liveStudent.grade || liveStudent.membershipStatus || liveStudent.level || 'Active'}
                                </div>
                            </div>
                            <div className="cs-card p-4">
                                <div className="text-xs font-bold uppercase text-slate-400">Attendance</div>
                                <div className="mt-1 font-bold text-slate-900">{liveStudent.attendancePct}%</div>
                            </div>
                        </div>
                    )}

                    {profileTab === 'attendance' && (
                        <div className="cs-card p-5 space-y-2">
                            <div className="section-title">Attendance Summary ({liveStudent.attendancePct}%)</div>
                            <p className="text-xs text-slate-500">Recent {t('batch').toLowerCase()} check-ins recorded cleanly.</p>
                        </div>
                    )}

                    {profileTab === 'fees' && (
                        <div className="cs-card p-5 space-y-2">
                            <div className="section-title">Fee Status: {liveStudent.feeStatus}</div>
                            {demoCat === 'sports' && (
                                <button
                                    type="button"
                                    onClick={async () => {
                                        await mockAcademyService.renewMembership(demoCat, liveStudent.id);
                                        await load();
                                        showToast(`Renewed membership for ${liveStudent.name}`);
                                    }}
                                    className="btn-primary text-xs"
                                    style={{ backgroundColor: config.accentColor, borderColor: config.accentColor }}
                                >
                                    <RefreshCw size={13} /> Renew Membership
                                </button>
                            )}
                        </div>
                    )}

                    {profileTab === 'progress' && (
                        <div className="cs-card p-5 space-y-3">
                            <div className="section-title">{t('progress')} Timeline</div>
                            {liveStudent.history.map((h, i) => (
                                <div key={i} className="rounded-xl bg-slate-50 border border-slate-100 p-3 flex justify-between text-xs">
                                    <div>
                                        <div className="font-bold text-slate-900">{h.title}</div>
                                        <div className="text-slate-600">{h.note}</div>
                                    </div>
                                    <span className="text-slate-400">{h.date}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    {profileTab === 'documents' && (
                        <div className="cs-card p-5 text-xs text-slate-600 space-y-2">
                            <div className="section-title">Documents &amp; Waivers</div>
                            <div>• Signed Registration &amp; Guardian Consent Form (Verified)</div>
                            {demoCat === 'karate' && <div>• Liability Waiver &amp; Medical Declaration (Private)</div>}
                        </div>
                    )}
                </div>
            </>
        );
    }

    return (
        <>
            <Topbar
                title={pageTitle}
                subtitle={`${config.subtitle} — ${data.profile.name}`}
                action={
                    ['branches', 'programs', 'portfolio'].includes(section)
                        ? {
                            label: section === 'branches' ? 'Add Branch' : section === 'programs' ? `Add ${t('program')}` : 'Add Artwork',
                            onClick: () => setShowAddModal(true),
                        }
                        : undefined
                }
            />

            <div className="page-body space-y-5">
                {/* BRANCHES */}
                {section === 'branches' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {data.branches.map(b => (
                            <div key={b.id} className="cs-card p-5 space-y-2">
                                <div className="flex items-center justify-between">
                                    <div className="text-base font-extrabold text-slate-900">{b.name}</div>
                                    <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ backgroundColor: config.accentSoft, color: config.accentColor }}>
                                        {b.city}
                                    </span>
                                </div>
                                <div className="text-xs text-slate-500 flex items-center gap-1"><MapPin size={13} /> {b.address}</div>
                                <div className="pt-2 border-t border-slate-100 flex justify-between text-xs font-bold text-slate-700">
                                    <span>{b.studentsCount} {t('studentPlural')}</span>
                                    <span>{b.instructorsCount} {t('instructorPlural')}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* PROGRAMS */}
                {section === 'programs' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {data.programs.map(p => (
                            <div key={p.id} className="cs-card p-5 space-y-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <div className="text-base font-extrabold text-slate-900">{p.title}</div>
                                        <div className="text-xs text-slate-500">{p.instructor} · {p.duration}</div>
                                    </div>
                                    <span className="rounded-full px-2.5 py-0.5 text-xs font-bold shrink-0" style={{ backgroundColor: config.accentSoft, color: config.accentColor }}>
                                        {p.pricingLabel}
                                    </span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {Object.entries(p.attributes).map(([k, v]) => (
                                        <span key={k} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                                            {k}: {typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v)}
                                        </span>
                                    ))}
                                </div>
                                <div className="pt-2 border-t border-slate-100 flex justify-between text-xs text-slate-600">
                                    <span>Status: <strong>{p.status}</strong></span>
                                    <span className="font-bold text-slate-900">{p.enrolled}/{p.capacity} seats</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* SESSIONS / SLOTS / FACILITY BOOKING */}
                {(section === 'sessions' || section === 'facility-booking') && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {data.sessions.map(s => (
                            <div key={s.id} className="cs-card p-5 flex flex-col justify-between gap-3">
                                <div className="flex items-start justify-between">
                                    <div>
                                        <div className="text-base font-extrabold text-slate-900">{s.title}</div>
                                        <div className="text-xs text-slate-500">{s.programTitle} · {s.branch}</div>
                                    </div>
                                    <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ backgroundColor: config.accentSoft, color: config.accentColor }}>
                                        {s.status}
                                    </span>
                                </div>
                                <div className="text-xs text-slate-600">
                                    {s.dayTime} · {s.facility} · {s.instructor}
                                </div>
                                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                                    <span className="text-xs font-bold text-slate-700">{s.booked}/{s.capacity} booked</span>
                                    <button
                                        type="button"
                                        disabled={s.booked >= s.capacity}
                                        onClick={async () => {
                                            await mockAcademyService.bookSessionOrFacility(demoCat, s.id);
                                            await load();
                                            showToast(`Booked ${s.title}`);
                                        }}
                                        className="btn-primary text-xs"
                                        style={{ backgroundColor: config.accentColor, borderColor: config.accentColor }}
                                    >
                                        {s.booked >= s.capacity ? 'Booked' : 'Book Slot'}
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* STUDENTS */}
                {section === 'students' && (
                    <>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="relative w-72">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    className="cs-input pl-8 text-xs"
                                    placeholder={`Search ${t('studentPlural').toLowerCase()}…`}
                                    value={search}
                                    onChange={e => setSearch(e.target.value)}
                                />
                            </div>
                            <span className="text-xs font-semibold text-slate-500">Click any row for full profile</span>
                        </div>
                        <div className="cs-card overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                                        <tr>
                                            {config.studentColumns.map(c => <th key={c.key} className="px-4 py-3">{c.label}</th>)}
                                            <th className="px-4 py-3 text-right">Profile</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {data.students
                                            .filter(s => !search.trim() || s.name.toLowerCase().includes(search.toLowerCase()))
                                            .map(st => (
                                                <tr key={st.id} onClick={() => setSelectedStudent(st)} className="hover:bg-slate-50 cursor-pointer">
                                                    {config.studentColumns.map(col => {
                                                        const val = (st as unknown as Record<string, unknown>)[col.key];
                                                        if (col.type === 'badge') {
                                                            const beltBg = col.key === 'belt' ? BELT_COLORS[String(val)] : undefined;
                                                            const isLightBelt = String(val) === 'White Belt' || String(val) === 'Yellow Belt';
                                                            return (
                                                                <td key={col.key} className="px-4 py-3">
                                                                    <span
                                                                        className="inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold border border-slate-200"
                                                                        style={beltBg
                                                                            ? { backgroundColor: beltBg, color: isLightBelt ? '#0F172A' : '#FFFFFF' }
                                                                            : { backgroundColor: config.accentSoft, color: config.accentColor }}
                                                                    >
                                                                        {String(val ?? '—')}
                                                                    </span>
                                                                </td>
                                                            );
                                                        }
                                                        if (col.type === 'progress') {
                                                            return <td key={col.key} className="px-4 py-3 font-bold text-slate-800">{String(val)}%</td>;
                                                        }
                                                        return <td key={col.key} className="px-4 py-3 font-medium text-slate-800">{String(val ?? '—')}</td>;
                                                    })}
                                                    <td className="px-4 py-3 text-right">
                                                        <span className="text-xs font-bold" style={{ color: config.accentColor }}>Open →</span>
                                                    </td>
                                                </tr>
                                            ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </>
                )}

                {/* GUARDIANS */}
                {section === 'guardians' && (
                    <div className="cs-card overflow-hidden">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                                <tr>
                                    <th className="px-4 py-3">Guardian Name</th>
                                    <th className="px-4 py-3">Phone</th>
                                    <th className="px-4 py-3">Linked {t('student')}</th>
                                    <th className="px-4 py-3">Branch</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {data.students.map(s => (
                                    <tr key={s.id} className="hover:bg-slate-50">
                                        <td className="px-4 py-3 font-bold text-slate-900">{s.guardianName}</td>
                                        <td className="px-4 py-3 text-slate-600">{s.guardianPhone}</td>
                                        <td className="px-4 py-3 font-medium text-slate-800">{s.name} ({s.code})</td>
                                        <td className="px-4 py-3 text-slate-500">{s.branch}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* INSTRUCTORS */}
                {section === 'instructors' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {data.instructors.map(inst => (
                            <div key={inst.id} className="cs-card p-5 space-y-2">
                                <div className="text-base font-extrabold text-slate-900">{inst.name}</div>
                                <div className="text-xs font-bold" style={{ color: config.accentColor }}>{inst.specialty}</div>
                                <div className="text-xs text-slate-600">{inst.certifications} · {inst.experience}</div>
                                <div className="pt-2 border-t border-slate-100 flex justify-between text-xs text-slate-500">
                                    <span>{inst.assignedBatches.join(', ')}</span>
                                    <span>{inst.availability}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* MEMBERSHIPS (Sports) */}
                {section === 'memberships' && (
                    <>
                        <div className="flex flex-wrap gap-2">
                            {(['All', 'Active', 'Expiring', 'Expired', 'Paused'] as const).map(tab => (
                                <button
                                    key={tab}
                                    type="button"
                                    onClick={() => setMembershipTab(tab)}
                                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold ${membershipTab === tab ? 'text-white' : 'bg-white border border-slate-200 text-slate-600'}`}
                                    style={membershipTab === tab ? { backgroundColor: config.accentColor } : undefined}
                                >
                                    {tab}
                                </button>
                            ))}
                        </div>
                        <div className="cs-card divide-y divide-slate-100">
                            {data.students
                                .filter(s => membershipTab === 'All' || s.membershipStatus === membershipTab)
                                .map(s => (
                                    <div key={s.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                                        <div>
                                            <div className="font-bold text-slate-900 text-sm">{s.name}</div>
                                            <div className="text-xs text-slate-500">{s.sport} · Expires {s.expiryDate} · <strong>{s.membershipStatus}</strong></div>
                                        </div>
                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={async () => {
                                                    await mockAcademyService.renewMembership(demoCat, s.id);
                                                    await load();
                                                    showToast(`Renewed membership for ${s.name}`);
                                                }}
                                                className="btn-primary text-xs"
                                                style={{ backgroundColor: config.accentColor, borderColor: config.accentColor }}
                                            >
                                                Renew
                                            </button>
                                            <button
                                                type="button"
                                                onClick={async () => {
                                                    await mockAcademyService.pauseMembership(demoCat, s.id);
                                                    await load();
                                                    showToast(`Updated pause status for ${s.name}`);
                                                }}
                                                className="btn-secondary text-xs"
                                            >
                                                {s.membershipStatus === 'Paused' ? 'Resume' : 'Pause'}
                                            </button>
                                        </div>
                                    </div>
                                ))}
                        </div>
                    </>
                )}

                {/* BELT RANKS (Karate) */}
                {section === 'belt-ranks' && (
                    <div className="cs-card p-5 space-y-3">
                        <div className="section-title">Configurable Belt Ladder (White → Black Dan)</div>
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
                )}

                {/* ATTENDANCE (incl. QR for Sports, Pack Deduction for Music) */}
                {section === 'attendance' && (
                    <>
                        {demoCat === 'sports' && (
                            <div className="cs-card p-4 flex items-center justify-between gap-4">
                                <div className="flex items-center gap-3">
                                    <div className="h-12 w-12 rounded-xl flex items-center justify-center" style={{ backgroundColor: config.accentSoft, color: config.accentColor }}>
                                        <QrCode size={24} />
                                    </div>
                                    <div>
                                        <div className="text-sm font-bold text-slate-900">QR Check-in Terminal Active</div>
                                        <div className="text-xs text-slate-500">Athletes scan member pass at turnstile or coach marks below</div>
                                    </div>
                                </div>
                            </div>
                        )}
                        <div className="cs-card divide-y divide-slate-100">
                            {data.students.slice(0, 10).map(s => (
                                <div key={s.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <div className="font-bold text-sm text-slate-900">{s.name}</div>
                                        <div className="text-xs text-slate-500">
                                            {s.batch}
                                            {demoCat === 'music' && ` · Pack Balance: ${s.packBalance}/${s.packTotal} left`}
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        {demoCat === 'music' && (
                                            <button
                                                type="button"
                                                onClick={async () => {
                                                    await mockAcademyService.deductLessonPack(demoCat, s.id);
                                                    await load();
                                                    setAttMarks(m => ({ ...m, [s.id]: 'Present' }));
                                                    showToast(`Marked present & deducted 1 lesson for ${s.name}`);
                                                }}
                                                className="btn-secondary text-xs"
                                            >
                                                Mark &amp; Deduct 1
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => { setAttMarks(m => ({ ...m, [s.id]: 'Present' })); showToast(`${s.name} marked Present`); }}
                                            className={`px-3 py-1 rounded-lg text-xs font-bold border ${attMarks[s.id] === 'Present' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-700 border-slate-200'}`}
                                        >
                                            Present
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => { setAttMarks(m => ({ ...m, [s.id]: 'Absent' })); showToast(`${s.name} marked Absent`); }}
                                            className={`px-3 py-1 rounded-lg text-xs font-bold border ${attMarks[s.id] === 'Absent' ? 'bg-red-600 text-white border-red-600' : 'bg-white text-slate-700 border-slate-200'}`}
                                        >
                                            Absent
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}

                {/* PROGRESS / GRADING / ASSESSMENTS / VIDEO / PRACTICE / PORTFOLIO */}
                {['belt-grading', 'skill-assessments', 'video-assignments', 'grade-exams', 'practice-log', 'portfolio'].includes(section) && (
                    <div className="space-y-3">
                        {data.progress.map(p => (
                            <div key={p.id} className="cs-card p-4 flex flex-wrap items-center justify-between gap-4">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-slate-900">{p.studentName}</span>
                                        <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ backgroundColor: config.accentSoft, color: config.accentColor }}>
                                            {p.current} → {p.target}
                                        </span>
                                    </div>
                                    <div className="text-xs text-slate-500 mt-0.5">{p.metric} · {p.remarks}</div>
                                    {p.rating && (
                                        <div className="flex items-center gap-0.5 mt-1 text-amber-500">
                                            {Array.from({ length: p.rating }).map((_, i) => <Star key={i} size={12} fill="currentColor" />)}
                                        </div>
                                    )}
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-slate-600">{p.status}</span>
                                    {demoCat === 'karate' && section === 'belt-grading' && p.status !== 'Promoted' ? (
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                await mockAcademyService.promoteBelt(demoCat, p.id);
                                                await load();
                                                showToast(`Promoted ${p.studentName} & issued Belt Certificate!`);
                                            }}
                                            className="btn-primary text-xs"
                                            style={{ backgroundColor: config.accentColor, borderColor: config.accentColor }}
                                        >
                                            <Award size={14} /> Promote Belt
                                        </button>
                                    ) : p.status !== 'Reviewed' && p.status !== 'Promoted' ? (
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                await mockAcademyService.reviewProgress(demoCat, p.id, 'Approved & feedback recorded.');
                                                await load();
                                                showToast(`Updated review for ${p.studentName}`);
                                            }}
                                            className="btn-primary text-xs"
                                            style={{ backgroundColor: config.accentColor, borderColor: config.accentColor }}
                                        >
                                            <CheckCircle2 size={14} /> Save Review
                                        </button>
                                    ) : null}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* EVENTS: TEAMS & MATCHES / TOURNAMENTS / PERFORMANCES / RECITALS / EXHIBITIONS */}
                {['teams-matches', 'tournaments', 'performances', 'recitals', 'exhibitions'].includes(section) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {data.events.map(ev => (
                            <div key={ev.id} className="cs-card p-5 space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ backgroundColor: config.accentSoft, color: config.accentColor }}>
                                        {ev.kind}
                                    </span>
                                    <span className="text-xs text-slate-500">{ev.date}</span>
                                </div>
                                <div className="text-base font-extrabold text-slate-900">{ev.title}</div>
                                <div className="text-xs text-slate-600">{ev.venue} · {ev.notes}</div>
                                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                                    <span className="text-xs font-bold text-slate-700">{ev.status} ({ev.participants}/{ev.capacity})</span>
                                    {section === 'teams-matches' && ev.status !== 'Completed' && (
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                await mockAcademyService.updateMatchResult(demoCat, ev.id, 'Apex XI won by 6 wickets');
                                                await load();
                                                showToast(`Saved match result for ${ev.title}`);
                                            }}
                                            className="btn-secondary text-xs"
                                        >
                                            Enter Score
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* INVENTORY: EQUIPMENT / UNIFORMS / COSTUMES / INSTRUMENT RENTAL / MATERIAL KITS */}
                {['equipment', 'uniforms', 'costumes', 'instrument-rental', 'material-kits'].includes(section) && (
                    <div className="cs-card divide-y divide-slate-100">
                        {data.inventory.map(item => (
                            <div key={item.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <div className="font-bold text-slate-900 text-sm">{item.name}</div>
                                    <div className="text-xs text-slate-500">
                                        {item.category} · {item.sizeOrSpec} · Qty: {item.quantity} · Assigned: {item.assignedTo}
                                        {item.dueDate && ` · Due ${item.dueDate}`}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ backgroundColor: config.accentSoft, color: config.accentColor }}>
                                        {item.status}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={async () => {
                                            await mockAcademyService.markInventoryReady(demoCat, item.id);
                                            await load();
                                            showToast(`Updated ${item.name}`);
                                        }}
                                        className="btn-secondary text-xs"
                                    >
                                        {item.status === 'Issued' ? 'Return' : 'Mark Ready'}
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* FEES & PLANS */}
                {section === 'fees' && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {data.feePlans.map(fp => (
                            <div key={fp.id} className="cs-card p-5 space-y-2">
                                <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ backgroundColor: config.accentSoft, color: config.accentColor }}>
                                    {fp.model}
                                </span>
                                <div className="text-base font-extrabold text-slate-900">{fp.name}</div>
                                <div className="text-2xl font-extrabold" style={{ color: config.accentColor }}>
                                    ₹{fp.amount.toLocaleString('en-IN')}
                                </div>
                                <div className="text-xs text-slate-500">{fp.cycle} · {fp.description}</div>
                            </div>
                        ))}
                    </div>
                )}

                {/* INVOICES & DUES */}
                {section === 'invoices' && (
                    <>
                        <div className="flex gap-2">
                            {(['All', 'Paid', 'Due', 'Overdue'] as const).map(tab => (
                                <button
                                    key={tab}
                                    type="button"
                                    onClick={() => setInvoiceTab(tab)}
                                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold ${invoiceTab === tab ? 'text-white' : 'bg-white border border-slate-200 text-slate-600'}`}
                                    style={invoiceTab === tab ? { backgroundColor: config.accentColor } : undefined}
                                >
                                    {tab}
                                </button>
                            ))}
                        </div>
                        <div className="cs-card divide-y divide-slate-100">
                            {data.invoices
                                .filter(inv => invoiceTab === 'All' || inv.status === invoiceTab)
                                .map(inv => (
                                    <div key={inv.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                                        <div>
                                            <div className="font-bold text-sm text-slate-900">{inv.studentName} · {inv.invoiceNo}</div>
                                            <div className="text-xs text-slate-500">{inv.description} · Due {inv.dueDate}</div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="font-extrabold text-slate-900 text-sm">₹{inv.amount.toLocaleString('en-IN')}</span>
                                            {inv.status !== 'Paid' ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={async () => {
                                                            await mockAcademyService.recordInvoicePayment(demoCat, inv.id);
                                                            await load();
                                                            showToast(`Recorded ₹${inv.amount} payment for ${inv.studentName}`);
                                                        }}
                                                        className="btn-primary text-xs"
                                                        style={{ backgroundColor: config.accentColor, borderColor: config.accentColor }}
                                                    >
                                                        <CreditCard size={13} /> Record Payment
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => showToast(`Sent payment reminder to ${inv.studentName}`)}
                                                        className="btn-secondary text-xs"
                                                    >
                                                        <Send size={13} /> Remind
                                                    </button>
                                                </>
                                            ) : (
                                                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">Paid</span>
                                            )}
                                        </div>
                                    </div>
                                ))}
                        </div>
                    </>
                )}

                {/* CERTIFICATES */}
                {section === 'certificates' && (
                    <div className="space-y-4">
                        <div className="flex justify-end">
                            <button
                                type="button"
                                onClick={async () => {
                                    const st = data.students[0];
                                    if (!st) return;
                                    await mockAcademyService.issueCertificate(demoCat, st.name, `${config.label} Merit Certificate`);
                                    await load();
                                    showToast(`Issued certificate to ${st.name}`);
                                }}
                                className="btn-primary text-xs"
                                style={{ backgroundColor: config.accentColor, borderColor: config.accentColor }}
                            >
                                <Plus size={14} /> Issue Certificate
                            </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {data.certificates.map(c => (
                                <div key={c.id} className="cs-card p-5 flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-3">
                                        <div className="h-10 w-10 rounded-xl flex items-center justify-center text-white" style={{ backgroundColor: config.accentColor }}>
                                            <FileText size={18} />
                                        </div>
                                        <div>
                                            <div className="font-bold text-slate-900">{c.title}</div>
                                            <div className="text-xs text-slate-500">{c.studentName} · {c.issuedDate} · {c.code}</div>
                                        </div>
                                    </div>
                                    <button type="button" onClick={() => showToast(`Previewed ${c.code}`)} className="btn-secondary text-xs">Preview</button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* REPORTS */}
                {section === 'reports' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        <div className="cs-card p-5">
                            <div className="section-title mb-3">6-Month Fee Collection</div>
                            <div className="h-64">
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={data.feeTrend}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                                        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                                        <YAxis tick={{ fontSize: 11 }} />
                                        <Tooltip />
                                        <Area type="monotone" dataKey="collected" stroke={config.accentColor} fill={`${config.accentColor}25`} />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                        <div className="cs-card p-5">
                            <div className="section-title mb-3">{config.dashboard.chart2Title}</div>
                            <div className="h-64">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie data={data.distribution} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85} label>
                                            {data.distribution.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                                        </Pie>
                                        <Tooltip />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </div>
                )}

                {/* SETTINGS */}
                {section === 'settings' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="cs-card p-5 space-y-3">
                            <div className="section-title">Academy Profile</div>
                            <div className="text-xs text-slate-600 space-y-1">
                                <div><strong>Name:</strong> {data.profile.name}</div>
                                <div><strong>City:</strong> {data.profile.city}</div>
                                <div><strong>Contact:</strong> {data.profile.phone} · {data.profile.email}</div>
                            </div>
                        </div>
                        <div className="cs-card p-5 space-y-2.5">
                            <div className="section-title flex items-center gap-2"><Shield size={15} /> {config.label} Configuration</div>
                            {Object.entries(data.settings).map(([k, v]) => (
                                <div key={k} className="rounded-lg bg-slate-50 px-3 py-2 text-xs">
                                    <div className="font-bold text-slate-400 uppercase text-[10px]">{k}</div>
                                    <div className="font-semibold text-slate-900">{v}</div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* ADD MODAL FOR BRANCH / PROGRAM / ARTWORK */}
            {showAddModal && (
                <Modal
                    title={section === 'branches' ? 'Add Branch' : section === 'programs' ? `Add ${t('program')}` : 'Add Portfolio Artwork'}
                    onClose={() => setShowAddModal(false)}
                    maxWidth="480px"
                >
                    <form
                        className="space-y-3"
                        onSubmit={async e => {
                            e.preventDefault();
                            if (!titleInput.trim()) return;
                            if (section === 'branches') {
                                await mockAcademyService.addBranch(demoCat, titleInput.trim(), extraInput.trim() || 'India', 'New Campus');
                                showToast(`Added branch ${titleInput.trim()}`);
                            } else if (section === 'programs') {
                                await mockAcademyService.addProgram(demoCat, {
                                    title: titleInput.trim(),
                                    price: Number(priceInput) || 2500,
                                    pricingLabel: `₹${Number(priceInput || 2500).toLocaleString('en-IN')} / mo`,
                                    duration: 'Monthly',
                                    capacity: 20,
                                    instructor: data.instructors[0]?.name || 'Lead Instructor',
                                    attributes: { category: config.label },
                                });
                                showToast(`Added ${t('program')}: ${titleInput.trim()}`);
                            } else {
                                await mockAcademyService.addArtwork(demoCat, data.students[0]?.id || '', titleInput.trim(), extraInput.trim());
                                showToast(`Added artwork "${titleInput.trim()}"`);
                            }
                            setShowAddModal(false);
                            setTitleInput('');
                            setExtraInput('');
                            await load();
                        }}
                    >
                        <div>
                            <label className="cs-label">Title / Name *</label>
                            <input className="cs-input" required value={titleInput} onChange={e => setTitleInput(e.target.value)} />
                        </div>
                        {section === 'programs' ? (
                            <div>
                                <label className="cs-label">Fee (₹)</label>
                                <input type="number" className="cs-input" value={priceInput} onChange={e => setPriceInput(e.target.value)} />
                            </div>
                        ) : (
                            <div>
                                <label className="cs-label">{section === 'branches' ? 'City' : 'Mentor Notes'}</label>
                                <input className="cs-input" value={extraInput} onChange={e => setExtraInput(e.target.value)} />
                            </div>
                        )}
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" className="btn-secondary text-xs" onClick={() => setShowAddModal(false)}>Cancel</button>
                            <button type="submit" className="btn-primary text-xs" style={{ backgroundColor: config.accentColor, borderColor: config.accentColor }}>
                                Save
                            </button>
                        </div>
                    </form>
                </Modal>
            )}
        </>
    );
}
