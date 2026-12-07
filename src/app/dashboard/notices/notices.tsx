'use client';
import Topbar from '@/components/Topbar';
import PageState from '@/components/PageState';
import Modal from '@/components/Modal';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, Send, Calendar, Users, Globe, AlertTriangle, Info, Megaphone, Clock, CheckCircle2, FileText, Video, MapPin, Link2, X, UserCheck, Search, Check, ChevronLeft, ChevronRight, Pencil, Trash2, Sparkles } from 'lucide-react';
import { api, useApi, formatDate, initials } from '@/lib/api';
import { can, useSession } from '@/lib/session';

interface Notice {
    noticeId: string;
    title: string;
    content: string;
    noticeType: string;
    status: string;
    priority: string;
    targetAudience: string;
    channels: string[];
    branchName: string;
    authorName: string | null;
    publishedAt: string;
    expiresAt: string | null;
    eventStartAt: string | null;
    eventEndAt: string | null;
    venue: string | null;
    meetingLink: string | null;
    targetStudents: Array<{ studentId: string; name: string; enrollmentNumber: string | null }> | null;
    targetBatchName: string | null;
}

const typeConfig: Record<string, { icon: React.ElementType; color: string; label: string; hint: string }> = {
    announcement: { icon: Megaphone, color: '#6C63FF', label: 'Announcement', hint: 'General news for everyone, such as new batches or results.' },
    notice: { icon: Info, color: '#06B6D4', label: 'Notice', hint: 'Official information or instructions, such as holidays or timetable changes.' },
    alert: { icon: AlertTriangle, color: '#EF4444', label: 'Alert', hint: 'Something that needs attention right away, such as a class cancellation.' },
    event: { icon: Calendar, color: '#10B981', label: 'Event', hint: 'Something happening at a place and time. Add the start, end and venue.' },
    meeting: { icon: Video, color: '#8B5CF6', label: 'Meeting', hint: 'An online meeting. Add the time and the link people should join with.' },
};

const fmtDateTime = (v: string) => new Date(v).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const toIso = (v: string) => (v ? new Date(v).toISOString() : null);

const statusConfig: Record<string, { label: string; cls: string }> = {
    published: { label: 'Published', cls: 'badge-success' },
    scheduled: { label: 'Scheduled', cls: 'badge-warning' },
    draft: { label: 'Draft', cls: 'badge-secondary' },
};

const priorityConfig: Record<string, { label: string; color: string }> = {
    urgent: { label: '🔴 Urgent', color: '#EF4444' },
    high: { label: '🟠 High', color: '#F59E0B' },
    normal: { label: '⚪ Normal', color: 'var(--cs-text-muted)' },
    low: { label: '⚪ Low', color: 'var(--cs-text-muted)' },
};

const audienceLabel: Record<string, string> = { all: 'All Users', guardians: 'Guardians', students: 'Students', staff: 'Staff', batch: 'Batch', individual: 'Particular Student(s)' };

type PickedStudent = { studentId: string; name: string; enrollmentNumber: string | null };

/** Search-and-pick for sending a notice to particular students. */
function StudentPicker({ value, onChange }: { value: PickedStudent[]; onChange: (next: PickedStudent[]) => void }) {
    const [search, setSearch] = useState('');
    const [results, setResults] = useState<PickedStudent[]>([]);
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);
    const [menuPos, setMenuPos] = useState<{ left: number; width: number; top?: number; bottom?: number }>({ left: 0, width: 320 });
    const wrapRef = useRef<HTMLDivElement>(null);

    const updatePosition = () => {
        if (!wrapRef.current) return;
        const rect = wrapRef.current.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        const spaceAbove = rect.top;
        const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
        setMenuPos({
            left: rect.left,
            width: rect.width,
            ...(openUp
                ? { bottom: window.innerHeight - rect.top + 6 }
                : { top: rect.bottom + 6 }),
        });
    };

    useEffect(() => {
        if (!open && !search.trim()) return;
        const q = search.trim();
        let active = true;
        setLoading(true);
        const timer = setTimeout(async () => {
            try {
                const base = q ? `/students?q=${encodeURIComponent(q)}&limit=200` : '/students?limit=200';
                const first = await api<{ students: Array<{ studentId: string; firstName: string; lastName: string; enrollmentNumber?: string | null }>; total?: number }>(base);
                let all = [...first.students];
                const total = first.total ?? all.length;
                while (all.length < total && all.length < 1000) {
                    const next = await api<{ students: Array<{ studentId: string; firstName: string; lastName: string; enrollmentNumber?: string | null }> }>(`${base}&offset=${all.length}`);
                    if (!next.students?.length) break;
                    all = [...all, ...next.students];
                }
                if (active) setResults(all.map(s => ({ studentId: s.studentId, name: `${s.firstName} ${s.lastName}`.trim(), enrollmentNumber: s.enrollmentNumber ?? null })));
            } catch {
                if (active) setResults([]);
            } finally {
                if (active) setLoading(false);
            }
        }, q ? 200 : 0);
        return () => { active = false; clearTimeout(timer); };
    }, [search, open]);

    const add = (s: PickedStudent) => {
        if (!value.some(v => v.studentId === s.studentId)) onChange([...value, s]);
        setSearch('');
        setResults([]);
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div ref={wrapRef} style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#64748B', pointerEvents: 'none' }} />
                <input
                    className="cs-input"
                    placeholder="Click to browse or type student name / ID…"
                    value={search}
                    onChange={e => {
                        setSearch(e.target.value);
                        updatePosition();
                        setOpen(true);
                    }}
                    onFocus={() => {
                        updatePosition();
                        setOpen(true);
                    }}
                    onBlur={() => setTimeout(() => setOpen(false), 160)}
                    style={{ background: '#FFFFFF', paddingLeft: '34px' }}
                />
                {open && typeof document !== 'undefined' && createPortal(
                    <div
                        onMouseDown={e => e.preventDefault()}
                        style={{
                            position: 'fixed',
                            left: menuPos.left,
                            width: menuPos.width,
                            ...(menuPos.top !== undefined ? { top: menuPos.top } : { bottom: menuPos.bottom }),
                            zIndex: 10050,
                            maxHeight: '216px',
                            overflowY: 'auto',
                            padding: '6px',
                            background: '#FFFFFF',
                            border: '1px solid #E2E8F0',
                            borderRadius: '12px',
                            boxShadow: '0 16px 36px -6px rgba(15, 23, 42, 0.16), 0 6px 14px -4px rgba(15, 23, 42, 0.08)',
                        }}
                    >
                        {loading && <div style={{ padding: '12px', fontSize: '12px', color: '#64748B', textAlign: 'center' }}>Loading students…</div>}
                        {!loading && results.length === 0 && <div style={{ padding: '12px', fontSize: '12px', color: '#64748B', textAlign: 'center' }}>No students found.</div>}
                        {!loading && results.map(s => {
                            const picked = value.some(v => v.studentId === s.studentId);
                            return (
                                <button
                                    key={s.studentId}
                                    type="button"
                                    disabled={picked}
                                    onClick={() => add(s)}
                                    style={{
                                        display: 'flex',
                                        width: '100%',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '10px',
                                        padding: '7px 10px',
                                        border: 'none',
                                        borderRadius: '8px',
                                        background: picked ? '#EEF2FF' : 'transparent',
                                        textAlign: 'left',
                                        cursor: picked ? 'default' : 'pointer',
                                        opacity: picked ? 0.75 : 1,
                                        color: '#0F172A',
                                        transition: 'background 0.12s ease',
                                    }}
                                    onMouseEnter={e => { if (!picked) e.currentTarget.style.background = '#F8FAFC'; }}
                                    onMouseLeave={e => { if (!picked) e.currentTarget.style.background = 'transparent'; }}
                                >
                                    <span style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
                                        <span style={{
                                            width: 26,
                                            height: 26,
                                            borderRadius: '7px',
                                            background: picked ? '#4F46E5' : '#EEF2FF',
                                            color: picked ? '#FFFFFF' : '#4F46E5',
                                            fontSize: '10.5px',
                                            fontWeight: 700,
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0,
                                        }}>
                                            {initials(s.name)}
                                        </span>
                                        <span style={{ fontSize: '12.5px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                            {s.name}
                                        </span>
                                    </span>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                        {s.enrollmentNumber && (
                                            <span style={{
                                                fontSize: '10.5px',
                                                fontWeight: 600,
                                                fontFamily: 'monospace',
                                                padding: '2px 6px',
                                                borderRadius: '5px',
                                                background: '#F1F5F9',
                                                color: '#475569',
                                            }}>
                                                {s.enrollmentNumber}
                                            </span>
                                        )}
                                        {picked && <Check size={14} style={{ color: '#4F46E5' }} />}
                                    </span>
                                </button>
                            );
                        })}
                    </div>,
                    document.body
                )}
            </div>
            {value.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {value.map(s => (
                        <span key={s.studentId} style={{
                            display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 6px 4px 10px', borderRadius: '999px',
                            background: 'rgba(108,99,255,0.1)', border: '1px solid rgba(108,99,255,0.3)', fontSize: '12px', color: 'var(--cs-text-primary)', fontWeight: 600,
                        }}>
                            {s.name}{s.enrollmentNumber && <span style={{ fontWeight: 400, color: 'var(--cs-text-muted)' }}>{s.enrollmentNumber}</span>}
                            <button type="button" aria-label={`Remove ${s.name}`} onClick={() => onChange(value.filter(v => v.studentId !== s.studentId))}
                                style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--cs-text-muted)', display: 'flex', padding: 0 }}>
                                <X size={13} />
                            </button>
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}
const CHANNELS = ['in-app', 'email', 'sms', 'whatsapp'];
const channelIcons: Record<string, string> = { 'in-app': '📱', email: '✉️', sms: '💬', whatsapp: '💚' };

const emptyForm = { title: '', content: '', noticeType: 'notice', priority: 'normal', targetAudience: 'all', targetBatchId: '', channels: ['in-app'], status: 'published', scheduledAt: '', expiresAt: '', eventStartAt: '', eventEndAt: '', venue: '', meetingLink: '', targetStudents: [] as PickedStudent[] };

export default function NoticesPage() {
    const session = useSession();
    const canPublish = can(session, 'notices.write');
    const { data: notices, error, reload } = useApi<Notice[]>('/notices');
    const { data: batches } = useApi<Array<{ batchId: string; name: string; courseTitle?: string; enrolledCount?: number }>>('/batches');
    const [activeTab, setActiveTab] = useState('all');
    const [page, setPage] = useState(1);
    const PAGE_SIZE = 7;
    const [composing, setComposing] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState(emptyForm);
    const [formError, setFormError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [generatingMeet, setGeneratingMeet] = useState(false);
    const { data: googleMeetStatus, reload: reloadGoogleMeet } = useApi<{ configured: boolean; connected: boolean; authUrl: string | null }>('/notices/google-meet');

    const filtered = notices?.filter(n => activeTab === 'all' || n.status === activeTab) ?? [];
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);
    const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const stats = [
        { label: 'Published this month', value: notices?.filter(n => n.status === 'published' && new Date(n.publishedAt) >= monthStart).length ?? 0, icon: CheckCircle2, color: '#10B981' },
        { label: 'Scheduled', value: notices?.filter(n => n.status === 'scheduled').length ?? 0, icon: Clock, color: '#F59E0B' },
        { label: 'Drafts', value: notices?.filter(n => n.status === 'draft').length ?? 0, icon: FileText, color: '#6C63FF' },
        { label: 'Channels in use', value: new Set(notices?.flatMap(n => n.channels)).size, icon: Bell, color: '#06B6D4' },
    ];

    const toggleChannel = (c: string) =>
        setForm(f => ({ ...f, channels: f.channels.includes(c) ? f.channels.filter(x => x !== c) : [...f.channels, c] }));

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setFormError(null);
        if (!form.title.trim() || !form.content.trim()) {
            setFormError('Title and message are required.');
            setSaving(false);
            return;
        }
        if (form.targetAudience === 'students' && !form.targetBatchId) {
            setFormError('Please select which batch students you want to send this notice to.');
            setSaving(false);
            return;
        }
        if (form.targetAudience === 'individual' && form.targetStudents.length === 0) {
            setFormError('Please choose at least one student to send this notice to.');
            setSaving(false);
            return;
        }
        if (form.status === 'scheduled' && !form.scheduledAt) {
            setFormError('Please select a scheduled date and time for when to send this notice.');
            setSaving(false);
            return;
        }
        const isEvent = form.noticeType === 'event';
        const isMeeting = form.noticeType === 'meeting';
        const detailError =
            isEvent && (!form.eventStartAt || !form.eventEndAt || !form.venue.trim()) ? 'Please add the start time, end time and venue for this event.'
            : isMeeting && (!form.eventStartAt || !form.meetingLink.trim()) ? 'Please add the start time and meeting link for this meeting.'
            : (isEvent || isMeeting) && form.eventEndAt && form.eventEndAt <= form.eventStartAt ? 'End time must be after the start time.'
            : isMeeting && !/^https?:\/\/\S+$/i.test(form.meetingLink.trim()) ? 'Meeting link must start with http:// or https://'
            : null;
        if (detailError) {
            setFormError(detailError);
            setSaving(false);
            return;
        }
        try {
            const { targetStudents, ...rest } = form;
            const payload = {
                ...rest,
                targetStudentIds: form.targetAudience === 'individual' ? targetStudents.map(s => s.studentId) : null,
                eventStartAt: isEvent || isMeeting ? toIso(form.eventStartAt) : null,
                eventEndAt: isEvent || isMeeting ? toIso(form.eventEndAt) : null,
                venue: isEvent ? form.venue.trim() : null,
                meetingLink: isMeeting ? form.meetingLink.trim() : null,
                targetBatchId: form.targetAudience === 'students' && form.targetBatchId !== 'all-batches' ? form.targetBatchId : null,
                scheduledAt: form.status === 'scheduled' ? form.scheduledAt : null,
                expiresAt: form.expiresAt || null,
            };
            if (editingId) {
                await api('/notices', { method: 'PUT', body: JSON.stringify({ ...payload, noticeId: editingId }) });
            } else {
                await api('/notices', { method: 'POST', body: JSON.stringify(payload) });
            }
            setComposing(false);
            setEditingId(null);
            setForm(emptyForm);
            reload();
        } catch (err) {
            setFormError((err as Error).message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <Topbar title="Notices & Announcements" subtitle="Communicate with batches, branches, and individuals" />
            <div className="page-body">

                {/* Stats */}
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

                {/* Compose CTA */}
                {canPublish && <div style={{
                    background: 'linear-gradient(135deg, rgba(108,99,255,0.12) 0%, rgba(6,182,212,0.08) 100%)',
                    border: '1px solid rgba(108,99,255,0.25)',
                    borderRadius: '16px', padding: '20px 24px',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                }}>
                    <div>
                        <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--cs-text-primary)', marginBottom: '4px' }}>
                            📣 Compose a New Notice
                        </div>
                        <div style={{ fontSize: '13px', color: 'var(--cs-text-secondary)' }}>
                            Reach targeted audiences via in-app, email, SMS, or WhatsApp
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: '10px' }}>
                        <button className="btn-secondary" style={{ fontSize: '13px' }} onClick={() => { setEditingId(null); setForm({ ...emptyForm, status: 'scheduled' }); setComposing(true); }}><Calendar size={14} /> Schedule</button>
                        <button className="btn-primary" onClick={() => { setEditingId(null); setForm(emptyForm); setComposing(true); }}><Send size={14} /> Compose & Send</button>
                    </div>
                </div>}

                {/* Notice list */}
                <div className="cs-card">
                    <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--cs-border)', display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div className="tab-list">
                            {['all', 'published', 'scheduled', 'draft'].map(t => (
                                <button key={t} className={`tab-trigger${activeTab === t ? ' active' : ''}`} onClick={() => { setActiveTab(t); setPage(1); }}>
                                    {t.charAt(0).toUpperCase() + t.slice(1)}
                                </button>
                            ))}
                        </div>
                    </div>

                    {!notices ? <PageState error={error} /> : (
                        <>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
                            {filtered.length === 0 && <div style={{ padding: '24px', fontSize: '13px', color: 'var(--cs-text-muted)' }}>No notices.</div>}
                            {paginated.map((n, i) => {
                                const tc = typeConfig[n.noticeType] ?? typeConfig.notice;
                                const sc = statusConfig[n.status];
                                const pc = priorityConfig[n.priority] ?? priorityConfig.normal;
                                return (
                                    <div key={n.noticeId} style={{
                                        padding: '20px 24px',
                                        borderBottom: i < paginated.length - 1 ? '1px solid var(--cs-border)' : 'none',
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px' }}>
                                            <div style={{
                                                width: 42, height: 42, borderRadius: '12px',
                                                background: `${tc.color}18`, border: `1px solid ${tc.color}30`,
                                                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                                            }}>
                                                <tc.icon size={20} color={tc.color} />
                                            </div>
                                            <div style={{ flex: 1 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                        <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--cs-text-primary)' }}>{n.title}</span>
                                                        <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: `${tc.color}18`, color: tc.color, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{tc.label}</span>
                                                        <span className={`badge ${sc.cls}`} style={{ fontSize: '10px' }}>{sc.label}</span>
                                                        <span style={{ fontSize: '11px', color: pc.color, fontWeight: 600 }}>{pc.label}</span>
                                                    </div>
                                                    {canPublish && (
                                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                                            {(n.status === 'draft' || n.status === 'scheduled') && (
                                                                <button
                                                                    type="button"
                                                                    className="btn-secondary"
                                                                    style={{ padding: '4px 10px', fontSize: '11px', height: 'auto' }}
                                                                    onClick={async () => {
                                                                        await api('/notices', { method: 'PUT', body: JSON.stringify({ noticeId: n.noticeId, action: 'publish' }) });
                                                                        reload();
                                                                    }}
                                                                >
                                                                    <Send size={11} /> Publish Now
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                className="btn-ghost"
                                                                title="Edit Notice"
                                                                style={{ padding: '4px 8px', fontSize: '11px', color: 'var(--cs-primary)', background: 'rgba(108,99,255,0.08)', borderRadius: '6px' }}
                                                                onClick={() => {
                                                                    const toLocal = (iso: string | null) => {
                                                                        if (!iso) return '';
                                                                        const d = new Date(iso);
                                                                        return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
                                                                    };
                                                                    setEditingId(n.noticeId);
                                                                    setForm({
                                                                        title: n.title,
                                                                        content: n.content,
                                                                        noticeType: n.noticeType,
                                                                        priority: n.priority,
                                                                        targetAudience: n.targetAudience,
                                                                        targetBatchId: '',
                                                                        channels: n.channels?.length ? n.channels : ['in-app'],
                                                                        status: n.status,
                                                                        scheduledAt: n.status === 'scheduled' ? toLocal(n.publishedAt) : '',
                                                                        expiresAt: n.expiresAt ? n.expiresAt.slice(0, 10) : '',
                                                                        eventStartAt: toLocal(n.eventStartAt),
                                                                        eventEndAt: toLocal(n.eventEndAt),
                                                                        venue: n.venue || '',
                                                                        meetingLink: n.meetingLink || '',
                                                                        targetStudents: (n.targetStudents ?? []).map(s => ({ studentId: s.studentId, name: s.name, enrollmentNumber: s.enrollmentNumber })),
                                                                    });
                                                                    setFormError(null);
                                                                    setComposing(true);
                                                                }}
                                                            >
                                                                <Pencil size={11} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="btn-ghost"
                                                                title="Delete Notice"
                                                                style={{ padding: '4px 8px', fontSize: '11px', color: '#DC2626', background: 'rgba(239,68,68,0.08)', borderRadius: '6px' }}
                                                                onClick={async () => {
                                                                    if (!confirm(`Delete "${n.title}"?`)) return;
                                                                    await api(`/notices?noticeId=${encodeURIComponent(n.noticeId)}`, { method: 'DELETE' });
                                                                    reload();
                                                                }}
                                                            >
                                                                <Trash2 size={11} />
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                                <p style={{ fontSize: '13px', color: 'var(--cs-text-secondary)', lineHeight: 1.5, marginBottom: '10px' }}>{n.content}</p>
                                                {(n.noticeType === 'event' || n.noticeType === 'meeting') && n.eventStartAt && (
                                                    <div style={{
                                                        display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap',
                                                        padding: '10px 12px', marginBottom: '10px', borderRadius: '10px',
                                                        background: `${tc.color}0F`, border: `1px solid ${tc.color}30`, fontSize: '12.5px', color: 'var(--cs-text-primary)',
                                                    }}>
                                                        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                            <Clock size={13} color={tc.color} /> {fmtDateTime(n.eventStartAt)}{n.eventEndAt && ` – ${fmtDateTime(n.eventEndAt)}`}
                                                        </span>
                                                        {n.venue && (
                                                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                                <MapPin size={13} color={tc.color} /> {n.venue}
                                                            </span>
                                                        )}
                                                        {n.meetingLink && (
                                                            <a href={n.meetingLink} target="_blank" rel="noopener noreferrer"
                                                                style={{ display: 'flex', alignItems: 'center', gap: '6px', color: tc.color, fontWeight: 600, textDecoration: 'none' }}>
                                                                <Link2 size={13} /> Join meeting
                                                            </a>
                                                        )}
                                                    </div>
                                                )}
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                                                        {n.targetAudience === 'individual' && n.targetStudents?.length ? (
                                                            <span title={n.targetStudents.map(s => s.name).join(', ')} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                <UserCheck size={12} /> To: {n.targetStudents.slice(0, 2).map(s => s.name).join(', ')}
                                                                {n.targetStudents.length > 2 && ` +${n.targetStudents.length - 2} more`}
                                                            </span>
                                                        ) : (
                                                            <><Users size={12} /> {audienceLabel[n.targetAudience] ?? n.targetAudience}{n.targetBatchName ? ` (${n.targetBatchName})` : ''} • {n.branchName}</>
                                                        )}
                                                    </div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                                                        <Globe size={12} /> {n.channels.map(c => channelIcons[c]).join(' ')} {n.channels.join(', ')}
                                                    </div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                                                        <Calendar size={12} /> {n.status === 'scheduled' ? 'Scheduled' : 'Published'}: {formatDate(n.publishedAt)}
                                                        {n.expiresAt && ` • Expires: ${formatDate(n.expiresAt)}`}
                                                        {n.authorName && ` • by ${n.authorName}`}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        {filtered.length > 0 && (
                            <div style={{
                                padding: '14px 24px',
                                borderTop: '1px solid var(--cs-border)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                flexWrap: 'wrap',
                                gap: '12px',
                                fontSize: '12.5px',
                                color: 'var(--cs-text-secondary)',
                            }}>
                                <div>
                                    Showing <strong style={{ color: 'var(--cs-text-primary)' }}>{(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)}</strong> of <strong style={{ color: 'var(--cs-text-primary)' }}>{filtered.length}</strong>
                                </div>
                                {totalPages > 1 && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <button
                                            type="button"
                                            className="btn-secondary"
                                            disabled={currentPage <= 1}
                                            onClick={() => setPage(p => Math.max(1, p - 1))}
                                            style={{ padding: '5px 10px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                        >
                                            <ChevronLeft size={14} /> Prev
                                        </button>
                                        {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(pNum => (
                                            <button
                                                key={pNum}
                                                type="button"
                                                onClick={() => setPage(pNum)}
                                                className={pNum === currentPage ? 'btn-primary' : 'btn-secondary'}
                                                style={{ padding: '5px 10px', minWidth: '32px', fontSize: '12px' }}
                                            >
                                                {pNum}
                                            </button>
                                        ))}
                                        <button
                                            type="button"
                                            className="btn-secondary"
                                            disabled={currentPage >= totalPages}
                                            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                            style={{ padding: '5px 10px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                        >
                                            Next <ChevronRight size={14} />
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                        </>
                    )}
                </div>
            </div>

            {composing && (
                <Modal
                    title={form.status === 'scheduled' ? 'Schedule Notice' : 'Compose Notice'}
                    onClose={() => setComposing(false)}
                    maxWidth="700px"
                    className="no-scrollbar"
                    style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                >
                    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                        <div>
                            <label className="cs-label">Title <span style={{ color: '#EF4444' }}>*</span></label>
                            <input className="cs-input" required maxLength={255} placeholder="e.g. Holiday on Monday" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
                        </div>
                        <div>
                            <label className="cs-label">Message <span style={{ color: '#EF4444' }}>*</span></label>
                            <textarea className="cs-input" required rows={3} value={form.content} onChange={e => setForm({ ...form, content: e.target.value })} style={{ resize: 'vertical' }} />
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                            <div>
                                <label className="cs-label">Type</label>
                                <select className="cs-input" value={form.noticeType} onChange={e => setForm({ ...form, noticeType: e.target.value })}>
                                    {Object.entries(typeConfig).map(([t, c]) => <option key={t} value={t}>{c.label}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="cs-label">Priority</label>
                                <select className="cs-input" value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}>
                                    {['low', 'normal', 'high', 'urgent'].map(p => <option key={p} value={p}>{p}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="cs-label">Audience</label>
                                <select
                                    className="cs-input"
                                    value={form.targetAudience}
                                    onChange={e => {
                                        const nextAudience = e.target.value;
                                        setForm(f => ({
                                            ...f,
                                            targetAudience: nextAudience,
                                            targetBatchId: nextAudience === 'students' ? (f.targetBatchId || '') : '',
                                        }));
                                    }}
                                >
                                    {['all', 'guardians', 'students', 'individual', 'staff'].map(a => <option key={a} value={a}>{audienceLabel[a]}</option>)}
                                </select>
                            </div>
                        </div>

                        {/* Particular students */}
                        {form.targetAudience === 'individual' && (
                            <div style={{
                                background: 'rgba(108, 99, 255, 0.06)', border: '1px solid rgba(108, 99, 255, 0.25)', borderRadius: '10px',
                                padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '8px',
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px' }}>
                                    <label className="cs-label" style={{ marginBottom: 0, fontWeight: 700, color: 'var(--cs-text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <UserCheck size={14} color="#6C63FF" /> Which students should receive this? <span style={{ color: '#EF4444' }}>*</span>
                                    </label>
                                    {form.targetStudents.length > 0 && (
                                        <span style={{ fontSize: '11px', color: '#6C63FF', fontWeight: 600 }}>{form.targetStudents.length} selected</span>
                                    )}
                                </div>
                                <StudentPicker value={form.targetStudents} onChange={next => setForm(f => ({ ...f, targetStudents: next }))} />
                                <div style={{ fontSize: '12px', color: 'var(--cs-text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <Info size={13} color="var(--cs-text-muted)" />
                                    {form.targetStudents.length === 0
                                        ? 'Search and add one or more students.'
                                        : 'Only the selected students and their parents will see this notice.'}
                                </div>
                            </div>
                        )}

                        {/* What the selected type means */}
                        {(() => {
                            const tc = typeConfig[form.noticeType] ?? typeConfig.notice;
                            return (
                                <div style={{
                                    display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 14px', borderRadius: '10px',
                                    background: `${tc.color}10`, border: `1px solid ${tc.color}35`, fontSize: '12.5px', color: 'var(--cs-text-secondary)',
                                }}>
                                    <tc.icon size={16} color={tc.color} style={{ flexShrink: 0 }} />
                                    <span><strong style={{ color: tc.color }}>{tc.label}:</strong> {tc.hint}</span>
                                </div>
                            );
                        })()}

                        {/* Event / meeting details */}
                        {(form.noticeType === 'event' || form.noticeType === 'meeting') && (() => {
                            const tc = typeConfig[form.noticeType];
                            const isEvent = form.noticeType === 'event';
                            return (
                                <div style={{
                                    background: `${tc.color}0D`, border: `1px solid ${tc.color}40`, borderRadius: '10px',
                                    padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '12px',
                                }}>
                                    <div style={{ fontWeight: 700, fontSize: '13px', color: 'var(--cs-text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <tc.icon size={14} color={tc.color} /> {isEvent ? 'Event details' : 'Meeting details'}
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                        <div>
                                            <label className="cs-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <Clock size={13} /> Starts at <span style={{ color: '#EF4444' }}>*</span>
                                            </label>
                                            <input type="datetime-local" className="cs-input" required value={form.eventStartAt}
                                                onChange={e => setForm({ ...form, eventStartAt: e.target.value })} style={{ background: 'var(--cs-surface)' }} />
                                        </div>
                                        <div>
                                            <label className="cs-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <Clock size={13} /> Ends at {isEvent ? <span style={{ color: '#EF4444' }}>*</span> : <span style={{ color: 'var(--cs-text-muted)', fontWeight: 400 }}>(optional)</span>}
                                            </label>
                                            <input type="datetime-local" className="cs-input" required={isEvent} value={form.eventEndAt}
                                                min={form.eventStartAt || undefined}
                                                onChange={e => setForm({ ...form, eventEndAt: e.target.value })} style={{ background: 'var(--cs-surface)' }} />
                                        </div>
                                    </div>
                                    {isEvent ? (
                                        <div>
                                            <label className="cs-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <MapPin size={13} /> Venue <span style={{ color: '#EF4444' }}>*</span>
                                            </label>
                                            <input className="cs-input" required maxLength={255} placeholder="e.g. Main hall, 2nd floor" value={form.venue}
                                                onChange={e => setForm({ ...form, venue: e.target.value })} style={{ background: 'var(--cs-surface)' }} />
                                        </div>
                                    ) : (
                                        <div>
                                            <label className="cs-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <Link2 size={13} /> Meeting link <span style={{ color: '#EF4444' }}>*</span>
                                            </label>
                                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                                                <input type="url" className="cs-input" required maxLength={500} placeholder="https://meet.google.com/… or https://meet.jit.si/..." value={form.meetingLink}
                                                    onChange={e => setForm({ ...form, meetingLink: e.target.value })} style={{ background: 'var(--cs-surface)', flex: '1 1 220px' }} />
                                                <button
                                                    type="button"
                                                    className="btn-secondary"
                                                    disabled={generatingMeet}
                                                    onClick={async () => {
                                                        setFormError(null);
                                                        if (!googleMeetStatus?.configured) {
                                                            setFormError('Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to ClassSphere_api/.env to use Google Meet, or use Free Jitsi Link.');
                                                            return;
                                                        }
                                                        if (!googleMeetStatus.connected) {
                                                            if (googleMeetStatus.authUrl) {
                                                                window.location.href = googleMeetStatus.authUrl;
                                                            }
                                                            return;
                                                        }
                                                        setGeneratingMeet(true);
                                                        try {
                                                            const res = await api<{ meetingLink: string }>('/notices/google-meet', {
                                                                method: 'POST',
                                                                body: JSON.stringify({
                                                                    action: 'create_meeting',
                                                                    title: form.title || 'ClassSphere Meeting',
                                                                    startAt: toIso(form.eventStartAt),
                                                                    endAt: toIso(form.eventEndAt),
                                                                }),
                                                            });
                                                            setForm(f => ({ ...f, meetingLink: res.meetingLink }));
                                                            reloadGoogleMeet();
                                                        } catch (err) {
                                                            setFormError((err as Error).message);
                                                        } finally {
                                                            setGeneratingMeet(false);
                                                        }
                                                    }}
                                                    style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', padding: '0 12px', height: '40px' }}
                                                >
                                                    <Video size={13} />
                                                    {generatingMeet ? 'Creating…' : googleMeetStatus?.connected ? 'Google Meet' : 'Connect Google Meet'}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn-secondary"
                                                    onClick={() => {
                                                        const slug = (form.title || 'meeting').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'meeting';
                                                        const code = Math.random().toString(36).slice(2, 8);
                                                        setForm({ ...form, meetingLink: `https://meet.jit.si/ClassSphere-${slug}-${code}` });
                                                    }}
                                                    style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', padding: '0 12px', height: '40px' }}
                                                >
                                                    <Sparkles size={13} /> Free Jitsi Link
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })()}

                        {/* Batch selection when audience is students */}
                        {form.targetAudience === 'students' && (
                            <div style={{
                                background: 'rgba(108, 99, 255, 0.06)',
                                border: '1px solid rgba(108, 99, 255, 0.25)',
                                borderRadius: '10px',
                                padding: '14px 16px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '8px',
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px' }}>
                                    <label className="cs-label" style={{ marginBottom: 0, fontWeight: 700, color: 'var(--cs-text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <Users size={14} color="#6C63FF" /> Which batch students do you want to send to?
                                    </label>
                                    <span style={{ fontSize: '11px', color: '#6C63FF', fontWeight: 600 }}>Batch Target</span>
                                </div>
                                <select
                                    className="cs-input"
                                    required
                                    value={form.targetBatchId}
                                    onChange={e => setForm({ ...form, targetBatchId: e.target.value })}
                                    style={{ background: 'var(--cs-surface)' }}
                                >
                                    <option value="">Choose a batch…</option>
                                    <option value="all-batches">All Batches (Every enrolled student)</option>
                                    {batches?.map(b => (
                                        <option key={b.batchId} value={b.batchId}>
                                            {b.name} {b.courseTitle ? `— ${b.courseTitle}` : ''} {b.enrolledCount !== undefined ? `(${b.enrolledCount} students)` : ''}
                                        </option>
                                    ))}
                                </select>
                                <div style={{ fontSize: '12px', color: 'var(--cs-text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <Info size={13} color="var(--cs-text-muted)" />
                                    {form.targetBatchId === 'all-batches'
                                        ? 'Notice will be broadcast to all students across every batch.'
                                        : form.targetBatchId
                                        ? `Notice will be delivered to students enrolled in "${batches?.find(b => b.batchId === form.targetBatchId)?.name ?? 'the selected batch'}".`
                                        : 'Please select which batch students you want to send to.'}
                                </div>
                            </div>
                        )}
                        <div>
                            <label className="cs-label">Channels</label>
                            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                                {CHANNELS.map(c => (
                                    <label key={c} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                                        <input type="checkbox" checked={form.channels.includes(c)} onChange={() => toggleChannel(c)} /> {c}
                                    </label>
                                ))}
                            </div>
                        </div>
                        {/* Delivery Schedule / When to send */}
                        <div>
                            <label className="cs-label" style={{ fontWeight: 700, color: 'var(--cs-text-primary)', marginBottom: '8px' }}>
                                When do you want to send this notice?
                            </label>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                                <button
                                    type="button"
                                    onClick={() => setForm(f => ({ ...f, status: 'published' }))}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '10px',
                                        padding: '12px 14px',
                                        borderRadius: '8px',
                                        border: form.status === 'published' ? '2px solid #6C63FF' : '1px solid var(--cs-border)',
                                        background: form.status === 'published' ? 'rgba(108, 99, 255, 0.08)' : 'var(--cs-surface)',
                                        color: form.status === 'published' ? '#6C63FF' : 'var(--cs-text-secondary)',
                                        fontWeight: form.status === 'published' ? 700 : 500,
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        transition: 'all 0.15s ease',
                                    }}
                                >
                                    <Send size={18} color={form.status === 'published' ? '#6C63FF' : 'var(--cs-text-muted)'} />
                                    <div>
                                        <div style={{ fontSize: '13px' }}>Send Now</div>
                                        <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', fontWeight: 400 }}>Publish immediately</div>
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setForm(f => ({ ...f, status: 'scheduled' }))}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '10px',
                                        padding: '12px 14px',
                                        borderRadius: '8px',
                                        border: form.status === 'scheduled' ? '2px solid #F59E0B' : '1px solid var(--cs-border)',
                                        background: form.status === 'scheduled' ? 'rgba(245, 158, 11, 0.08)' : 'var(--cs-surface)',
                                        color: form.status === 'scheduled' ? '#D97706' : 'var(--cs-text-secondary)',
                                        fontWeight: form.status === 'scheduled' ? 700 : 500,
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        transition: 'all 0.15s ease',
                                    }}
                                >
                                    <Calendar size={18} color={form.status === 'scheduled' ? '#D97706' : 'var(--cs-text-muted)'} />
                                    <div>
                                        <div style={{ fontSize: '13px' }}>Schedule Later</div>
                                        <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', fontWeight: 400 }}>Pick date & time</div>
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setForm(f => ({ ...f, status: 'draft' }))}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '10px',
                                        padding: '12px 14px',
                                        borderRadius: '8px',
                                        border: form.status === 'draft' ? '2px solid #64748B' : '1px solid var(--cs-border)',
                                        background: form.status === 'draft' ? 'rgba(100, 116, 139, 0.08)' : 'var(--cs-surface)',
                                        color: form.status === 'draft' ? 'var(--cs-text-primary)' : 'var(--cs-text-secondary)',
                                        fontWeight: form.status === 'draft' ? 700 : 500,
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        transition: 'all 0.15s ease',
                                    }}
                                >
                                    <FileText size={18} color={form.status === 'draft' ? 'var(--cs-text-primary)' : 'var(--cs-text-muted)'} />
                                    <div>
                                        <div style={{ fontSize: '13px' }}>Save as Draft</div>
                                        <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', fontWeight: 400 }}>Review later</div>
                                    </div>
                                </button>
                            </div>
                        </div>

                        {/* Scheduled date and time picker when status is scheduled */}
                        {form.status === 'scheduled' && (
                            <div style={{
                                background: 'rgba(245, 158, 11, 0.06)',
                                border: '1px solid rgba(245, 158, 11, 0.25)',
                                borderRadius: '10px',
                                padding: '14px 16px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '10px',
                            }}>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                    <div>
                                        <label className="cs-label" style={{ fontWeight: 700, color: 'var(--cs-text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <Clock size={14} color="#F59E0B" /> Scheduled Send Date & Time <span style={{ color: '#EF4444' }}>*</span>
                                        </label>
                                        <input
                                            type="datetime-local"
                                            className="cs-input"
                                            required={form.status === 'scheduled'}
                                            value={form.scheduledAt}
                                            min={new Date().toISOString().slice(0, 16)}
                                            onChange={e => setForm({ ...form, scheduledAt: e.target.value })}
                                            style={{ background: 'var(--cs-surface)' }}
                                        />
                                    </div>
                                    <div>
                                        <label className="cs-label" style={{ fontWeight: 500, color: 'var(--cs-text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <Calendar size={14} /> Expiration Date (Optional)
                                        </label>
                                        <input
                                            type="datetime-local"
                                            className="cs-input"
                                            value={form.expiresAt}
                                            min={form.scheduledAt || new Date().toISOString().slice(0, 16)}
                                            onChange={e => setForm({ ...form, expiresAt: e.target.value })}
                                            style={{ background: 'var(--cs-surface)' }}
                                        />
                                    </div>
                                </div>
                                <div style={{ fontSize: '12px', color: 'var(--cs-text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <Info size={13} color="#F59E0B" />
                                    {form.scheduledAt
                                        ? `Notice will be dispatched automatically on ${new Date(form.scheduledAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}.`
                                        : 'Please specify the exact date and time when this notice should be published and sent.'}
                                </div>
                            </div>
                        )}

                        {/* Optional expiration when sending now */}
                        {form.status === 'published' && (
                            <div>
                                <label className="cs-label" style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                                    Notice Expiration Date (Optional)
                                </label>
                                <input
                                    type="datetime-local"
                                    className="cs-input"
                                    value={form.expiresAt}
                                    min={new Date().toISOString().slice(0, 16)}
                                    onChange={e => setForm({ ...form, expiresAt: e.target.value })}
                                    style={{ maxWidth: '300px' }}
                                />
                            </div>
                        )}

                        {formError && <div style={{ color: 'var(--cs-danger)', fontSize: '13px' }}>{formError}</div>}
                        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '4px' }}>
                            <button type="button" className="btn-secondary" onClick={() => setComposing(false)}>
                                Cancel
                            </button>
                            <button
                                className="btn-primary"
                                type="submit"
                                disabled={saving || form.channels.length === 0}
                                style={form.status === 'scheduled' ? { background: '#F59E0B', borderColor: '#D97706', color: '#FFFFFF' } : form.status === 'draft' ? { background: '#64748B', borderColor: '#475569', color: '#FFFFFF' } : undefined}
                            >
                                {form.status === 'scheduled' ? (
                                    <>
                                        <Calendar size={14} /> {saving ? 'Scheduling…' : 'Schedule Notice'}
                                    </>
                                ) : form.status === 'draft' ? (
                                    <>
                                        <FileText size={14} /> {saving ? 'Saving…' : 'Save as Draft'}
                                    </>
                                ) : (
                                    <>
                                        <Send size={14} /> {saving ? 'Sending…' : 'Publish & Send Now'}
                                    </>
                                )}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}
        </>
    );
}
