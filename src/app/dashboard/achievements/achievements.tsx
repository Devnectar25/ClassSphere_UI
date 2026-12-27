'use client';
import Topbar from '@/components/Topbar';
import PageState from '@/components/PageState';
import Modal from '@/components/Modal';
import { Trophy, Star, Award, Medal, Camera, Eye, Lock, Globe, Users, Plus, ImagePlus, Pencil, Trash2 } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { localToday } from '@/lib/installments';
import { api, useApi, formatDate, initials } from '@/lib/api';
import { confirmDialog, errorDialog } from '@/lib/dialogs';
import { can, useSession } from '@/lib/session';
import { useLabels } from '@/academy-categories/labels';
import { useAcademyCategory } from '@/academy-categories/CategoryContext';
import FieldError from '@/components/FieldError';

interface Achievement {
    achievementId: string;
    studentId: string;
    studentName: string;
    title: string;
    category: string;
    level: string;
    visibility: string;
    awardDate: string;
    issuer: string;
    grade: string | null;
    remarks: string | null;
    hasPhoto: boolean;
    photoUrl?: string | null;
    bannerUrl?: string | null;
}

interface BranchOption {
    branchId: string;
    name: string;
}

interface CourseOption {
    courseId: string;
    title: string;
    branchId?: string | null;
}

interface BatchOption {
    batchId: string;
    name: string;
    courseId?: string;
    branchId?: string | null;
}

interface StudentSearch {
    total: number;
    students: Array<{
        studentId: string;
        firstName: string;
        lastName: string;
        enrollmentNumber: string;
    }>;
}

const visibilityConfig: Record<string, { label: string; icon: React.ElementType; cls: string }> = {
    public: { label: 'Public', icon: Globe, cls: 'badge-success' },
    batch: { label: 'Batch', icon: Users, cls: 'badge-info' },
    guardian: { label: 'Guardian', icon: Eye, cls: 'badge-warning' },
    private: { label: 'Private', icon: Lock, cls: 'badge-secondary' },
};

const levelConfig: Record<string, string> = {
    National: '#EF4444',
    State: '#F59E0B',
    District: '#6C63FF',
    City: '#06B6D4',
    Institute: '#10B981',
};

const categoryColor: Record<string, string> = {
    Distinction: '#F59E0B',
    Honors: '#06B6D4',
    Competition: '#6C63FF',
    Certification: '#10B981',
};

const emptyForm = {
    studentId: '',
    title: '',
    category: 'Competition',
    level: 'National',
    visibility: 'public',
    awardDate: localToday(),
    issuer: '',
    grade: '',
    remarks: '',
    photoUrl: '',
    bannerUrl: '',
};

/** Same limits as POST/PUT /achievements; the server checks them again. */
function achievementErrors(f: typeof emptyForm) {
    const e: Partial<Record<'title' | 'awardDate' | 'issuer' | 'grade' | 'remarks', string>> = {};
    const title = f.title.trim();
    if (!title) e.title = 'Achievement title is required.';
    else if (title.length < 2 || title.length > 200) e.title = 'Title must be 2 to 200 characters.';
    if (!f.awardDate) e.awardDate = 'Award date is required.';
    else if (f.awardDate > localToday()) e.awardDate = "Award date can't be in the future.";
    const issuer = f.issuer.trim();
    if (!issuer) e.issuer = 'Awarding body is required.';
    else if (issuer.length > 150) e.issuer = 'Awarding body must be 150 characters or fewer.';
    if (f.grade.trim().length > 50) e.grade = 'Grade must be 50 characters or fewer.';
    if (f.remarks.trim().length > 2000) e.remarks = 'Remarks must be 2000 characters or fewer.';
    return e;
}

export default function AchievementsPage() {
    const L = useLabels();
    const { category } = useAcademyCategory();
    const session = useSession();
    const { data: achievements, error, reload } = useApi<Achievement[]>('/achievements');
    const { data: branches } = useApi<BranchOption[]>('/branches');
    const { data: courses } = useApi<CourseOption[]>('/courses?branchId=all');
    const { data: batches } = useApi<BatchOption[]>('/batches?branchId=all');
    const [modalBranchId, setModalBranchId] = useState<string>('all');
    const [modalCourseId, setModalCourseId] = useState<string>('all');
    const [modalBatchId, setModalBatchId] = useState<string>('all');

    const studentPath = useMemo(() => {
        const qs = new URLSearchParams({ limit: '200' });
        if (modalBranchId !== 'all') qs.set('branchId', modalBranchId);
        if (modalCourseId !== 'all') qs.set('courseId', modalCourseId);
        if (modalBatchId !== 'all') qs.set('batchId', modalBatchId);
        return `/students?${qs.toString()}`;
    }, [modalBranchId, modalCourseId, modalBatchId]);
    const { data: studentData } = useApi<StudentSearch>(studentPath);

    const modalCourseOptions = useMemo(
        () => (courses ?? []).filter(c => modalBranchId === 'all' || !c.branchId || c.branchId === modalBranchId),
        [courses, modalBranchId]
    );
    const modalBatchOptions = useMemo(
        () => (batches ?? []).filter(b => {
            if (modalBranchId !== 'all' && b.branchId && b.branchId !== modalBranchId) return false;
            if (modalCourseId !== 'all' && b.courseId !== modalCourseId) return false;
            return true;
        }),
        [batches, modalBranchId, modalCourseId]
    );
    const [filter, setFilter] = useState('All');
    const [photoView, setPhotoView] = useState<{ src: string; title: string } | null>(null);
    /** The achievement being edited (null while adding a new one). */
    const [editing, setEditing] = useState<Achievement | null>(null);
    const canEditAchievements = can(session, 'students.write');
    const openEdit = (ach: Achievement) => {
        setForm({
            ...emptyForm, studentId: ach.studentId, title: ach.title, category: ach.category, level: ach.level, visibility: ach.visibility,
            awardDate: String(ach.awardDate).slice(0, 10), issuer: ach.issuer ?? '', grade: ach.grade ?? '', remarks: ach.remarks ?? '',
            photoUrl: ach.photoUrl ?? '', bannerUrl: ach.bannerUrl ?? '',
        });
        setEditing(ach);
        setFormError(null);
        setTried(false);
        setShowModal(true);
    };
    const closeModal = () => { setShowModal(false); setEditing(null); };
    const [deleting, setDeleting] = useState<string | null>(null);
    const deleteAchievement = async (ach: Achievement) => {
        const ok = await confirmDialog('Delete this achievement?',
            `"${ach.title}" for ${ach.studentName} will be removed from the academy and the parent portal, with its photo and banner. This can't be undone.`,
            'Delete', { icon: 'warning', cancelText: 'Keep it' });
        if (!ok) return;
        setDeleting(ach.achievementId);
        try {
            await api(`/achievements?achievementId=${encodeURIComponent(ach.achievementId)}`, { method: 'DELETE' });
            reload();
        } catch (err) {
            void errorDialog((err as Error).message, 'Could not delete');
        } finally {
            setDeleting(null);
        }
    };
    const [showModal, setShowModal] = useState(false);
    const [form, setForm] = useState(emptyForm);
    const [formError, setFormError] = useState<string | null>(null);
    // Inline field errors show once Save is pressed
    const [tried, setTried] = useState(false);
    const fieldErrors = tried ? achievementErrors(form) : {};
    const [saving, setSaving] = useState(false);

    const students = studentData?.students ?? [];
    const count = (levels: string[]) => achievements?.filter(a => levels.includes(a.level)).length ?? 0;
    const stats = [
        { label: 'Total Achievements', value: achievements?.length ?? 0, icon: Trophy, color: '#F59E0B' },
        { label: 'National / State', value: count(['National', 'State']), icon: Medal, color: '#EF4444' },
        { label: 'District / City', value: count(['District', 'City']), icon: Award, color: '#6C63FF' },
        { label: 'Institute Level', value: count(['Institute']), icon: Star, color: '#10B981' },
    ];
    const categories = ['All', ...new Set(achievements?.map(a => a.category))];
    const visible = achievements?.filter(a => filter === 'All' || a.category === filter) ?? [];

    /** Reads the chosen photo or banner (PNG, JPG, WebP or GIF, under 2 MB) into the form. */
    const handleImageChange = (field: 'photoUrl' | 'bannerUrl') => (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = ''; // the same file can be chosen again after Remove
        if (!file) return;
        const what = field === 'photoUrl' ? 'Photo' : 'Banner';
        if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
            setFormError(`${what}: choose a PNG, JPG, WebP or GIF image.`);
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            setFormError(`${what} must be under 2 MB.`);
            return;
        }
        setFormError(null);
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                const value = reader.result;
                setForm(f => ({ ...f, [field]: value }));
            }
        };
        reader.readAsDataURL(file);
    };

    const handleCreateAchievement = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.studentId) {
            setFormError(`Please select a ${L.studentLower}.`);
            return;
        }
        setTried(true);
        if (Object.keys(achievementErrors(form)).length > 0) return;
        setSaving(true);
        setFormError(null);
        const payload = { ...form, title: form.title.trim(), issuer: form.issuer.trim(), grade: form.grade.trim(), remarks: form.remarks.trim() };
        try {
            await api('/achievements', editing
                ? { method: 'PUT', body: JSON.stringify({ ...payload, achievementId: editing.achievementId }) }
                : { method: 'POST', body: JSON.stringify(payload) });
            setShowModal(false);
            setEditing(null);
            setForm(emptyForm);
            setModalBranchId('all');
            setModalCourseId('all');
            setModalBatchId('all');
            reload();
        } catch (err) {
            setFormError((err as Error).message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <Topbar title={L.achievementsPageTitle} subtitle={L.achievementsPageSubtitle} />
            <div className="page-body">

                {/* Header stats */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
                    {stats.map(s => (
                        <div key={s.label} className="cs-card" style={{ padding: '20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
                            <div style={{ width: 44, height: 44, borderRadius: '12px', background: `${s.color}20`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <s.icon size={20} color={s.color} />
                            </div>
                            <div>
                                <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--cs-text-primary)', fontFamily: "'Plus Jakarta Sans', sans-serif" }}>{s.value}</div>
                                <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)' }}>{s.label}</div>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Filter & Action bar */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                        <span style={{ fontSize: '13px', color: 'var(--cs-text-muted)' }}>Filter:</span>
                        {categories.map(f => (
                            <button
                                key={f}
                                onClick={() => setFilter(f)}
                                style={{
                                    padding: '6px 14px', borderRadius: '20px', fontSize: '12px', fontWeight: 600,
                                    cursor: 'pointer', border: '1px solid var(--cs-border)',
                                    background: f === filter ? 'rgba(108,99,255,0.15)' : 'transparent',
                                    color: f === filter ? '#8B85FF' : 'var(--cs-text-muted)',
                                    transition: 'all 0.2s'
                                }}
                            >{f}</button>
                        ))}
                    </div>

                    {can(session, 'students.write') && (
                        <button
                            className="btn-primary"
                            onClick={() => { setForm(emptyForm); setEditing(null); setFormError(null); setTried(false); setShowModal(true); }}
                            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', padding: '8px 16px', borderRadius: '10px' }}
                        >
                            <Plus size={16} /> New Achievement
                        </button>
                    )}
                </div>

                {/* Achievement cards */}
                {!achievements ? <PageState error={error} /> : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(265px, 1fr))', gap: '16px', alignItems: 'stretch' }}>
                        {visible.map(ach => {
                            const vc = visibilityConfig[ach.visibility] ?? visibilityConfig.private;
                            const color = categoryColor[ach.category] ?? '#6C63FF';
                            const levelColor = levelConfig[ach.level] ?? '#64748B';
                            const pill: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 9px', borderRadius: '999px', fontSize: '10.5px', fontWeight: 700, background: 'rgba(255,255,255,0.94)', boxShadow: '0 1px 4px rgba(15,23,42,0.18)' };
                            return (
                                <div key={ach.achievementId} data-focus-id={ach.achievementId} className="cs-card ach-card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', height: '100%', borderRadius: '14px', boxShadow: '0 1px 3px rgba(15,23,42,0.06), 0 8px 24px -16px rgba(15,23,42,0.25)' }}>
                                    {/* Banner shown whole (3:1 frame; other shapes sit on a blurred copy), or a pattern in the category colour */}
                                    <div style={{ position: 'relative', height: '82px', flexShrink: 0, overflow: 'hidden',
                                        background: ach.bannerUrl ? '#0F172A' : `repeating-linear-gradient(135deg, ${color}10 0 12px, transparent 12px 24px), linear-gradient(135deg, ${color}, ${color}AA)` }}>
                                        {ach.bannerUrl ? (
                                            <div style={{ position: 'absolute', inset: 0 }}>
                                                {/* The banner fills the whole frame (cropped at the edges when its shape differs) */}
                                                {/* eslint-disable-next-line @next/next/no-img-element -- uploaded banner is a data URL */}
                                                <img src={ach.bannerUrl} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center', display: 'block' }} />
                                            </div>
                                        ) : (
                                            <Trophy size={60} color="rgba(255,255,255,0.16)" style={{ position: 'absolute', right: -6, bottom: -10, transform: 'rotate(-12deg)' }} />
                                        )}
                                        {canEditAchievements && (
                                            <div style={{ position: 'absolute', top: 8, left: 8, display: 'flex', gap: '6px' }}>
                                                <button type="button" onClick={() => openEdit(ach)} title="Edit achievement" aria-label={`Edit ${ach.title}`}
                                                    style={{ ...pill, color: '#334155', border: 'none', cursor: 'pointer' }}>
                                                    <Pencil size={11} /> Edit
                                                </button>
                                                <button type="button" onClick={() => void deleteAchievement(ach)} disabled={deleting === ach.achievementId} title="Delete achievement" aria-label={`Delete ${ach.title}`}
                                                    style={{ ...pill, color: '#B91C1C', border: 'none', cursor: 'pointer', opacity: deleting === ach.achievementId ? 0.6 : 1 }}>
                                                    <Trash2 size={11} />
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {/* Photo, name and title in one row; level on the right */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 14px 4px' }}>
                                        {ach.photoUrl ? (
                                            <button type="button" onClick={() => setPhotoView({ src: ach.photoUrl!, title: `${ach.title} · ${ach.studentName}` })} aria-label={`View photo of ${ach.studentName}`}
                                                style={{ width: 42, height: 42, borderRadius: '50%', padding: 0, border: '2px solid #fff', boxShadow: '0 0 0 1px var(--cs-border), 0 2px 6px rgba(15,23,42,0.15)', overflow: 'hidden', cursor: 'zoom-in', background: '#E2E8F0', flexShrink: 0 }}>
                                                {/* eslint-disable-next-line @next/next/no-img-element -- uploaded photo is a data URL */}
                                                <img src={ach.photoUrl} alt={ach.studentName} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 20%', display: 'block' }} />
                                            </button>
                                        ) : (
                                            <div style={{ width: 42, height: 42, borderRadius: '50%', background: `linear-gradient(135deg, ${color}, ${color}CC)`, color: '#fff', fontSize: '14px', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 2px 6px rgba(15,23,42,0.15)' }}>
                                                {initials(ach.studentName)}
                                            </div>
                                        )}
                                        <div style={{ minWidth: 0, flex: 1 }}>
                                            <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--cs-text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ach.studentName}</div>
                                            <div title={ach.title} style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--cs-text-primary)', lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                                                {ach.title}
                                            </div>
                                        </div>
                                        <span style={{ alignSelf: 'flex-start', flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '2px 8px', borderRadius: '999px', fontSize: '10px', fontWeight: 700, background: `${levelColor}14`, color: levelColor }}>
                                            <Medal size={10} /> {ach.level}
                                        </span>
                                    </div>
                                    <div style={{ padding: '6px 14px 10px', flex: 1, display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                        <div>
                                            <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '10px', fontWeight: 700, background: `${color}14`, color }}>{ach.category}{ach.grade ? ` · ${ach.grade}` : ''}</span>
                                        </div>
                                        {ach.remarks && (
                                            <p title={ach.remarks} style={{ margin: 0, fontSize: '12px', color: 'var(--cs-text-secondary)', lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                                                {ach.remarks}
                                            </p>
                                        )}
                                    </div>

                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '8px 14px', borderTop: '1px solid var(--cs-border)', fontSize: '10.5px', color: 'var(--cs-text-muted)' }}>
                                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '5px' }} title={`Awarded by ${ach.issuer}`}>
                                            <Award size={12} /> {ach.issuer}
                                        </span>
                                        <span style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '5px' }}><vc.icon size={11} /> {vc.label} · {formatDate(ach.awardDate)}</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Full-size photo */}
            {photoView && (
                <div role="dialog" aria-modal="true" aria-label={photoView.title} onClick={() => setPhotoView(null)}
                    style={{ position: 'fixed', inset: 0, zIndex: 10050, background: 'rgba(15,23,42,0.8)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px', cursor: 'zoom-out' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- uploaded photo is a data URL */}
                    <img src={photoView.src} alt={photoView.title} style={{ maxWidth: 'min(960px, 100%)', maxHeight: 'calc(100vh - 110px)', objectFit: 'contain', borderRadius: '12px', boxShadow: '0 30px 60px rgba(0,0,0,0.4)' }} />
                    <div style={{ color: '#fff', fontSize: '14px', fontWeight: 600, marginTop: '14px', textAlign: 'center' }}>{photoView.title}</div>
                    <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: '12px', marginTop: '4px' }}>Click anywhere to close</div>
                </div>
            )}

            {/* Modal: New Achievement */}
            {showModal && (
                <Modal title={editing ? 'Edit Achievement' : `New ${L.student} Achievement`} onClose={closeModal} maxWidth="660px">
                    <form onSubmit={handleCreateAchievement} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                        {editing ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', borderRadius: '10px', background: 'var(--cs-surface-2)', border: '1px solid var(--cs-border)' }}>
                                <div className="avatar-placeholder" style={{ width: 32, height: 32, fontSize: '11px' }}>{initials(editing.studentName)}</div>
                                <div>
                                    <div style={{ fontSize: '13px', fontWeight: 700 }}>{editing.studentName}</div>
                                    <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>The {L.studentLower} can&apos;t be changed. To give this award to someone else, create a new achievement.</div>
                                </div>
                            </div>
                        ) : (<>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                            <div>
                                <label className="cs-label">Branch</label>
                                <select
                                    className="cs-input"
                                    value={modalBranchId}
                                    onChange={e => {
                                        setModalBranchId(e.target.value);
                                        setModalCourseId('all');
                                        setModalBatchId('all');
                                        setForm(f => ({ ...f, studentId: '' }));
                                    }}
                                >
                                    <option value="all">All Branches</option>
                                    {(branches ?? []).map(b => (
                                        <option key={b.branchId} value={b.branchId}>{b.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="cs-label">{L.course}</label>
                                <select
                                    className="cs-input"
                                    value={modalCourseId}
                                    onChange={e => {
                                        setModalCourseId(e.target.value);
                                        setModalBatchId('all');
                                        setForm(f => ({ ...f, studentId: '' }));
                                    }}
                                >
                                    <option value="all">All {L.courses}</option>
                                    {modalCourseOptions.map(c => (
                                        <option key={c.courseId} value={c.courseId}>{c.title}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="cs-label">{L.batch}</label>
                                <select
                                    className="cs-input"
                                    value={modalBatchId}
                                    onChange={e => {
                                        setModalBatchId(e.target.value);
                                        setForm(f => ({ ...f, studentId: '' }));
                                    }}
                                >
                                    <option value="all">All {L.batches}</option>
                                    {modalBatchOptions.map(b => (
                                        <option key={b.batchId} value={b.batchId}>{b.name}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="cs-label">{L.student} <span style={{ color: '#EF4444' }}>*</span></label>
                            <select
                                className="cs-input"
                                required
                                value={form.studentId}
                                onChange={e => setForm({ ...form, studentId: e.target.value })}
                            >
                                <option value="">— Select {L.student} —</option>
                                {students.map(s => (
                                    <option key={s.studentId} value={s.studentId}>
                                        {s.firstName} {s.lastName} ({s.enrollmentNumber})
                                    </option>
                                ))}
                            </select>
                        </div>
                        </>)}

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr', gap: '14px' }}>
                            <div>
                                <label className="cs-label">{L.student} photo (optional)</label>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                    {form.photoUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element -- preview of the chosen file
                                        <img src={form.photoUrl} alt="Photo preview" style={{ width: 56, height: 56, borderRadius: '50%', objectFit: 'cover', objectPosition: 'center 20%', border: '2px solid var(--cs-border)' }} />
                                    ) : (
                                        <div style={{ width: 56, height: 56, borderRadius: '50%', border: '1px dashed var(--cs-border)', background: 'var(--cs-surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cs-text-muted)' }}><Camera size={18} /></div>
                                    )}
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                        <label className="btn-secondary" style={{ fontSize: '12px', padding: '5px 10px', cursor: 'pointer' }}>
                                            {form.photoUrl ? 'Change' : 'Upload photo'}
                                            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleImageChange('photoUrl')} style={{ display: 'none' }} />
                                        </label>
                                        {form.photoUrl && <button type="button" className="btn-ghost" onClick={() => setForm(f => ({ ...f, photoUrl: '' }))} style={{ fontSize: '11.5px', color: 'var(--cs-danger)', padding: '2px 6px' }}>Remove</button>}
                                    </div>
                                </div>
                            </div>
                            <div>
                                <label className="cs-label">Banner (optional)</label>
                                <label style={{ display: 'block', position: 'relative', height: 72, borderRadius: '10px', overflow: 'hidden', cursor: 'pointer',
                                    border: form.bannerUrl ? '1px solid var(--cs-border)' : '1px dashed var(--cs-border)', background: 'var(--cs-surface-2)' }}>
                                    {form.bannerUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element -- preview of the chosen file
                                        <img src={form.bannerUrl} alt="Banner preview" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                                    ) : (
                                        <span style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px', color: 'var(--cs-text-muted)', fontSize: '12px', fontWeight: 600 }}>
                                            <ImagePlus size={18} /> Upload banner
                                            <span style={{ fontSize: '10.5px', fontWeight: 500 }}>Wide image, e.g. 1200 × 400 · max 2 MB</span>
                                        </span>
                                    )}
                                    <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleImageChange('bannerUrl')} style={{ display: 'none' }} />
                                </label>
                                {form.bannerUrl && <button type="button" className="btn-ghost" onClick={() => setForm(f => ({ ...f, bannerUrl: '' }))} style={{ fontSize: '11.5px', color: 'var(--cs-danger)', padding: '2px 6px', marginTop: '4px' }}>Remove banner</button>}
                            </div>
                        </div>

                        <div>
                            <label className="cs-label">Achievement Title <span style={{ color: '#EF4444' }}>*</span></label>
                            <input
                                className="cs-input"
                                required
                                placeholder={category === 'sports' ? 'e.g. State U-16 Football Championship — Gold' : 'e.g. Regional Theory Olympiad — Finalist'}
                                maxLength={200}
                                value={form.title}
                                onChange={e => setForm({ ...form, title: e.target.value })}
                                aria-invalid={Boolean(fieldErrors.title)}
                            />
                            <FieldError message={fieldErrors.title} />
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                            <div>
                                <label className="cs-label">Category <span style={{ color: '#EF4444' }}>*</span></label>
                                <select
                                    className="cs-input"
                                    value={form.category}
                                    onChange={e => setForm({ ...form, category: e.target.value })}
                                >
                                    <option value="Competition">Competition</option>
                                    <option value="Distinction">Distinction</option>
                                    <option value="Certification">Certification</option>
                                    <option value="Honors">Honors</option>
                                    {!['Competition', 'Distinction', 'Certification', 'Honors'].includes(form.category) && <option value={form.category}>{form.category}</option>}
                                </select>
                            </div>
                            <div>
                                <label className="cs-label">Level <span style={{ color: '#EF4444' }}>*</span></label>
                                <select
                                    className="cs-input"
                                    value={form.level}
                                    onChange={e => setForm({ ...form, level: e.target.value })}
                                >
                                    <option value="Institute">Institute</option>
                                    <option value="City">City</option>
                                    <option value="District">District</option>
                                    <option value="State">State</option>
                                    <option value="National">National</option>
                                    <option value="International">International</option>
                                </select>
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                            <div>
                                <label className="cs-label">Award Date <span style={{ color: '#EF4444' }}>*</span></label>
                                <input
                                    className="cs-input"
                                    type="date"
                                    required
                                    max={localToday()}
                                    value={form.awardDate}
                                    onChange={e => setForm({ ...form, awardDate: e.target.value })}
                                    aria-invalid={Boolean(fieldErrors.awardDate)}
                                />
                                <FieldError message={fieldErrors.awardDate} />
                            </div>
                            <div>
                                <label className="cs-label">Visibility <span style={{ color: '#EF4444' }}>*</span></label>
                                <select
                                    className="cs-input"
                                    value={form.visibility}
                                    onChange={e => setForm({ ...form, visibility: e.target.value })}
                                >
                                    <option value="public">Public (Showcase)</option>
                                    <option value="batch">{L.batch} Only</option>
                                    <option value="guardian">Guardian & {L.student}</option>
                                    <option value="private">Private</option>
                                </select>
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                            <div>
                                <label className="cs-label">Awarding Body / Issuer <span style={{ color: '#EF4444' }}>*</span></label>
                                <input
                                    className="cs-input"
                                    required
                                    placeholder={category === 'sports' ? 'e.g. District Sports Association' : 'e.g. Apex Conservatory Faculty'}
                                    maxLength={150}
                                    value={form.issuer}
                                    onChange={e => setForm({ ...form, issuer: e.target.value })}
                                    aria-invalid={Boolean(fieldErrors.issuer)}
                                />
                                <FieldError message={fieldErrors.issuer} />
                            </div>
                            <div>
                                <label className="cs-label">Grade / Distinction (optional)</label>
                                <input
                                    className="cs-input"
                                    placeholder={category === 'sports' ? 'e.g. Gold Medal, 1st Place' : 'e.g. Grade VII, 1st Place'}
                                    maxLength={50}
                                    value={form.grade}
                                    onChange={e => setForm({ ...form, grade: e.target.value })}
                                    aria-invalid={Boolean(fieldErrors.grade)}
                                />
                                <FieldError message={fieldErrors.grade} />
                            </div>
                        </div>

                        <div>
                            <label className="cs-label">Remarks / Description (optional)</label>
                            <textarea
                                className="cs-input"
                                rows={3}
                                placeholder="Add notes, citations or achievement details..."
                                maxLength={2000}
                                value={form.remarks}
                                onChange={e => setForm({ ...form, remarks: e.target.value })}
                                aria-invalid={Boolean(fieldErrors.remarks)}
                            />
                            <FieldError message={fieldErrors.remarks} />
                        </div>

                        {formError && <div style={{ color: 'var(--cs-danger)', fontSize: '13px' }}>{formError}</div>}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
                            <button type="button" className="btn-secondary" onClick={closeModal}>
                                Cancel
                            </button>
                            <button className="btn-primary" type="submit" disabled={saving}>
                                {saving ? 'Saving…' : editing ? 'Save changes' : 'Save Achievement'}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}
        </>
    );
}
