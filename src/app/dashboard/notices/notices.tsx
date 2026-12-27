'use client';
import Topbar from '@/components/Topbar';
import PageState from '@/components/PageState';
import Modal from '@/components/Modal';
import FieldError from '@/components/FieldError';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, Send, Calendar, Users, Globe, AlertTriangle, Info, Megaphone, Clock, CheckCircle2, FileText, Video, MapPin, Link2, X, UserCheck, Search, Check, ChevronLeft, ChevronRight, ChevronDown, Pencil, Trash2 } from 'lucide-react';
import { confirmDialog, errorDialog } from '@/lib/dialogs';
import { api, useApi, formatDate, initials } from '@/lib/api';
import { can, useSession } from '@/lib/session';
import { useLabels } from '@/academy-categories/labels';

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
    /** Days before expiry the audience is reminded (1–7); null = no reminder */
    expiryReminderDays?: number | null;
    eventStartAt: string | null;
    eventEndAt: string | null;
    venue: string | null;
    meetingLink: string | null;
    targetStudents: Array<{ studentId: string; name: string; enrollmentNumber: string | null }> | null;
    targetBatchName: string | null;
}

const typeConfigBase: Record<string, { icon: React.ElementType; color: string; label: string; hint: string }> = {
    announcement: { icon: Megaphone, color: '#6C63FF', label: 'Announcement', hint: 'General news for everyone, such as new batches or results.' },
    notice: { icon: Info, color: '#06B6D4', label: 'Notice', hint: 'Official information or instructions, such as holidays or timetable changes.' },
    alert: { icon: AlertTriangle, color: '#EF4444', label: 'Alert', hint: 'Something that needs attention right away, such as a class cancellation.' },
    event: { icon: Calendar, color: '#10B981', label: 'Event', hint: 'Something happening at a place and time. Add the start, end and venue.' },
    meeting: { icon: Video, color: '#8B5CF6', label: 'Meeting', hint: 'An online meeting. Add the time and the link people should join with.' },
};

const fmtDateTime = (v: string) => new Date(v).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const toIso = (v: string) => (v ? new Date(v).toISOString() : null);
/** A saved instant as a datetime-local value in the user's own time zone (YYYY-MM-DDTHH:MM). */
const toLocalInput = (iso: string | Date | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
// Same limits as the API
const TITLE_MAX = 200;
const CONTENT_MAX = 5000;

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

type PickedStudent = { studentId: string; name: string; enrollmentNumber: string | null };

/** Custom batch dropdown that always opens below the trigger. */
function BatchTargetDropdown({
    value,
    onChange,
    batches,
    batchLabelLower,
    batchesLabel,
    studentsLabelLower,
}: {
    value: string;
    onChange: (next: string) => void;
    batches: Array<{ batchId: string; name: string; courseTitle?: string; enrolledCount?: number }>;
    batchLabelLower: string;
    batchesLabel: string;
    studentsLabelLower: string;
}) {
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState<{ left: number; top: number; width: number; maxHeight: number }>({ left: 0, top: 0, width: 320, maxHeight: 220 });
    const btnRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    const updatePos = () => {
        if (!btnRef.current) return;
        const r = btnRef.current.getBoundingClientRect();
        const avail = Math.max(150, window.innerHeight - r.bottom - 12);
        setPos({ left: r.left, top: r.bottom + 4, width: r.width, maxHeight: Math.min(240, avail) });
    };

    useEffect(() => {
        if (!open) return;
        const onDocClick = (e: MouseEvent) => {
            if (btnRef.current?.contains(e.target as Node) || menuRef.current?.contains(e.target as Node)) return;
            setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
        const onScrollResize = () => updatePos();
        document.addEventListener('mousedown', onDocClick);
        document.addEventListener('keydown', onKey);
        window.addEventListener('resize', onScrollResize);
        window.addEventListener('scroll', onScrollResize, true);
        return () => {
            document.removeEventListener('mousedown', onDocClick);
            document.removeEventListener('keydown', onKey);
            window.removeEventListener('resize', onScrollResize);
            window.removeEventListener('scroll', onScrollResize, true);
        };
    }, [open]);

    const options = [
        { value: 'all-batches', label: `All ${batchesLabel} (Every enrolled ${studentsLabelLower.replace(/s$/, '')})` },
        ...batches.map(b => ({
            value: b.batchId,
            label: `${b.name}${b.courseTitle ? ` — ${b.courseTitle}` : ''}${b.enrolledCount !== undefined ? ` (${b.enrolledCount} ${studentsLabelLower})` : ''}`,
        })),
    ];
    const selected = options.find(o => o.value === value);

    return (
        <>
            <button
                ref={btnRef}
                type="button"
                className="cs-input"
                onClick={() => { updatePos(); setOpen(o => !o); }}
                style={{
                    background: 'var(--cs-surface)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    width: '100%',
                    textAlign: 'left',
                    cursor: 'pointer',
                    color: selected ? 'var(--cs-text-primary)' : 'var(--cs-text-muted)',
                }}
                aria-expanded={open}
            >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {selected ? selected.label : `Choose a ${batchLabelLower}…`}
                </span>
                <ChevronDown size={15} style={{ flexShrink: 0, color: 'var(--cs-text-muted)' }} />
            </button>
            {open && typeof document !== 'undefined' && createPortal(
                <div
                    ref={menuRef}
                    style={{
                        position: 'fixed',
                        left: pos.left,
                        top: pos.top,
                        width: pos.width,
                        maxHeight: pos.maxHeight,
                        overflowY: 'auto',
                        zIndex: 10050,
                        background: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: '10px',
                        padding: '4px',
                        boxShadow: '0 14px 32px -6px rgba(15, 23, 42, 0.16), 0 4px 12px -2px rgba(15, 23, 42, 0.08)',
                    }}
                >
                    {options.map(opt => {
                        const active = opt.value === value;
                        return (
                            <button
                                key={opt.value}
                                type="button"
                                onClick={() => { onChange(opt.value); setOpen(false); }}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '8px',
                                    width: '100%',
                                    padding: '8px 10px',
                                    border: 'none',
                                    borderRadius: '7px',
                                    background: active ? '#EEF2FF' : 'transparent',
                                    color: active ? '#4F46E5' : '#0F172A',
                                    fontWeight: active ? 600 : 500,
                                    fontSize: '13px',
                                    textAlign: 'left',
                                    cursor: 'pointer',
                                }}
                                onMouseEnter={e => { if (!active) e.currentTarget.style.background = '#F8FAFC'; }}
                                onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent'; }}
                            >
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{opt.label}</span>
                                {active && <Check size={14} style={{ flexShrink: 0 }} />}
                            </button>
                        );
                    })}
                </div>,
                document.body
            )}
        </>
    );
}

/** Search-and-pick for sending a notice to particular students. */
function StudentPicker({ value, onChange }: { value: PickedStudent[]; onChange: (next: PickedStudent[]) => void }) {
    const L = useLabels();
    const { data: branches } = useApi<Array<{ branchId: string; name: string }>>('/branches');
    const { data: courses } = useApi<Array<{ courseId: string; title: string; branchId?: string | null }>>('/courses?branchId=all');
    const { data: batches } = useApi<Array<{ batchId: string; name: string; courseId?: string; branchId?: string | null }>>('/batches?branchId=all');
    const [branchId, setBranchId] = useState('all');
    const [courseId, setCourseId] = useState('all');
    const [batchId, setBatchId] = useState('all');
    const [search, setSearch] = useState('');
    const [results, setResults] = useState<PickedStudent[]>([]);
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);
    const [menuPos, setMenuPos] = useState<{ left: number; width: number; top?: number; bottom?: number }>({ left: 0, width: 320 });
    const wrapRef = useRef<HTMLDivElement>(null);

    const courseOptions = useMemo(
        () => (courses ?? []).filter(c => branchId === 'all' || !c.branchId || c.branchId === branchId),
        [courses, branchId]
    );
    const batchOptions = useMemo(
        () => (batches ?? []).filter(b => {
            if (branchId !== 'all' && b.branchId && b.branchId !== branchId) return false;
            if (courseId !== 'all' && b.courseId !== courseId) return false;
            return true;
        }),
        [batches, branchId, courseId]
    );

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
                const qs = new URLSearchParams({ limit: '200' });
                if (q) qs.set('q', q);
                if (branchId !== 'all') qs.set('branchId', branchId);
                if (courseId !== 'all') qs.set('courseId', courseId);
                if (batchId !== 'all') qs.set('batchId', batchId);
                const base = `/students?${qs.toString()}`;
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
    }, [search, open, branchId, courseId, batchId]);

    const add = (s: PickedStudent) => {
        if (!value.some(v => v.studentId === s.studentId)) onChange([...value, s]);
        setSearch('');
        setOpen(false);
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                <select
                    className="cs-input"
                    value={branchId}
                    onChange={e => {
                        setBranchId(e.target.value);
                        setCourseId('all');
                        setBatchId('all');
                    }}
                    style={{ background: '#FFFFFF', height: '38px', padding: '0 28px 0 10px', lineHeight: '38px', fontSize: '12.5px' }}
                    aria-label="Filter by Branch"
                >
                    <option value="all">All Branches</option>
                    {(branches ?? []).map(b => (
                        <option key={b.branchId} value={b.branchId}>{b.name}</option>
                    ))}
                </select>
                <select
                    className="cs-input"
                    value={courseId}
                    onChange={e => {
                        setCourseId(e.target.value);
                        setBatchId('all');
                    }}
                    style={{ background: '#FFFFFF', height: '38px', padding: '0 28px 0 10px', lineHeight: '38px', fontSize: '12.5px' }}
                    aria-label={`Filter by ${L.course}`}
                >
                    <option value="all">All {L.courses}</option>
                    {courseOptions.map(c => (
                        <option key={c.courseId} value={c.courseId}>{c.title}</option>
                    ))}
                </select>
                <select
                    className="cs-input"
                    value={batchId}
                    onChange={e => setBatchId(e.target.value)}
                    style={{ background: '#FFFFFF', height: '38px', padding: '0 28px 0 10px', lineHeight: '38px', fontSize: '12.5px' }}
                    aria-label={`Filter by ${L.batch}`}
                >
                    <option value="all">All {L.batches}</option>
                    {batchOptions.map(b => (
                        <option key={b.batchId} value={b.batchId}>{b.name}</option>
                    ))}
                </select>
            </div>
            <div ref={wrapRef} style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#64748B', pointerEvents: 'none' }} />
                <input
                    className="cs-input"
                    placeholder={`Click to browse or type ${L.studentLower} name / ID…`}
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
                        onMouseDown={e => { e.preventDefault(); e.stopPropagation(); }}
                        onClick={e => e.stopPropagation()}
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
                        {loading && <div style={{ padding: '12px', fontSize: '12px', color: '#64748B', textAlign: 'center' }}>Loading {L.studentsLower}…</div>}
                        {!loading && results.length === 0 && <div style={{ padding: '12px', fontSize: '12px', color: '#64748B', textAlign: 'center' }}>No {L.studentsLower} found.</div>}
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

const emptyForm = { title: '', content: '', noticeType: 'notice', priority: 'normal', targetAudience: 'all', targetBatchId: '', channels: ['in-app'], status: 'published', scheduledAt: '', expiresAt: '', expiryReminderDays: '1', eventStartAt: '', eventEndAt: '', venue: '', meetingLink: '', targetStudents: [] as PickedStudent[] };

export default function NoticesPage() {
    const L = useLabels();
    const audienceLabel: Record<string, string> = {
        all: 'All Users',
        guardians: 'Guardians',
        students: L.students,
        staff: 'Staff',
        batch: L.batch,
        individual: `Particular ${L.student}(s)`,
    };
    const typeConfig: Record<string, { icon: React.ElementType; color: string; label: string; hint: string }> = {
        ...typeConfigBase,
        announcement: { ...typeConfigBase.announcement, hint: `General news for everyone, such as new ${L.batchesLower} or results.` },
        notice: {
            ...typeConfigBase.notice,
            hint: L.sessionLower === 'class'
                ? typeConfigBase.notice.hint
                : `Official information or instructions, such as holidays or ${L.sessionLower} schedule changes.`,
        },
        alert: { ...typeConfigBase.alert, hint: `Something that needs attention right away, such as a ${L.sessionLower} cancellation.` },
    };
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
    const [timeErrors, setTimeErrors] = useState<{ scheduledAt?: string; expiresAt?: string }>({});
    // The send time and expiry the edited notice already has: the API lets an edit keep them even once passed
    const [savedTimes, setSavedTimes] = useState({ scheduledAt: '', expiresAt: '' });
    const nowInput = toLocalInput(new Date());
    const [saving, setSaving] = useState(false);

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
        setTimeErrors({});
        if (!form.title.trim() || !form.content.trim()) {
            setFormError('Title and message are required.');
            setSaving(false);
            return;
        }
        if (form.title.trim().length > TITLE_MAX || form.content.trim().length > CONTENT_MAX) {
            setFormError(`Title can be at most ${TITLE_MAX} characters and the message at most ${CONTENT_MAX}.`);
            setSaving(false);
            return;
        }
        if (form.targetAudience === 'students' && !form.targetBatchId) {
            setFormError(`Please select which ${L.batchLower} ${L.studentsLower} you want to send this notice to.`);
            setSaving(false);
            return;
        }
        if (form.targetAudience === 'individual' && form.targetStudents.length === 0) {
            setFormError(`Please choose at least one ${L.studentLower} to send this notice to.`);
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
        // Send time and expiry (datetime-local values in local time compare as strings)
        const now = toLocalInput(new Date());
        const errs: typeof timeErrors = {};
        if (form.status === 'scheduled' && form.scheduledAt <= now && !(editingId && form.scheduledAt === savedTimes.scheduledAt)) {
            errs.scheduledAt = 'Scheduled send time must be in the future.';
        }
        if (form.expiresAt) {
            const eventEnd = isEvent || isMeeting ? form.eventEndAt || form.eventStartAt : '';
            if (form.expiresAt <= now && !(editingId && form.expiresAt === savedTimes.expiresAt)) errs.expiresAt = 'Expiry must be in the future.';
            else if (form.status === 'scheduled' && form.scheduledAt && form.expiresAt <= form.scheduledAt) errs.expiresAt = 'Expiry must be after the scheduled send time.';
            else if (eventEnd && form.expiresAt <= eventEnd) errs.expiresAt = `Expiry must be after the ${isMeeting ? 'meeting' : 'event'} ${form.eventEndAt ? 'ends' : 'starts'}.`;
        }
        if (errs.scheduledAt || errs.expiresAt) {
            setTimeErrors(errs);
            // A draft shows no expiry field, so its message goes to the form's banner
            if (form.status === 'draft') setFormError(errs.expiresAt ?? null);
            setSaving(false);
            return;
        }
        try {
            const { targetStudents, ...rest } = form;
            const payload = {
                ...rest,
                title: form.title.trim(),
                content: form.content.trim(),
                targetStudentIds: form.targetAudience === 'individual' ? targetStudents.map(s => s.studentId) : null,
                eventStartAt: isEvent || isMeeting ? toIso(form.eventStartAt) : null,
                eventEndAt: isEvent || isMeeting ? toIso(form.eventEndAt) : null,
                venue: isEvent ? form.venue.trim() : null,
                meetingLink: isMeeting ? form.meetingLink.trim() : null,
                targetBatchId: form.targetAudience === 'students' && form.targetBatchId !== 'all-batches' ? form.targetBatchId : null,
                // Sent as instants (with the offset) so the server reads the user's local time correctly
                scheduledAt: form.status === 'scheduled' ? toIso(form.scheduledAt) : null,
                expiresAt: toIso(form.expiresAt),
                expiryReminderDays: form.expiresAt && form.expiryReminderDays ? Number(form.expiryReminderDays) : null,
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
            <Topbar title={L.noticesPageTitle} subtitle={L.noticesPageSubtitle} />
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
                                                                        try {
                                                                            await api('/notices', { method: 'PUT', body: JSON.stringify({ noticeId: n.noticeId, action: 'publish' }) });
                                                                            reload();
                                                                        } catch (err) {
                                                                            void errorDialog((err as Error).message, 'Could not publish');
                                                                        }
                                                                    }}
                                                                >
                                                                    <Send size={11} /> Publish Now
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                className="btn-ghost"
                                                                title="Edit Notice"
                                                                style={{ padding: '5px 10px', fontSize: '12px', fontWeight: 600, color: 'var(--cs-primary)', background: 'rgba(108,99,255,0.08)', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                                                                onClick={() => {
                                                                    const toLocal = toLocalInput;
                                                                    setEditingId(n.noticeId);
                                                                    setSavedTimes({ scheduledAt: n.status === 'scheduled' ? toLocal(n.publishedAt) : '', expiresAt: toLocal(n.expiresAt) });
                                                                    setTimeErrors({});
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
                                                                        // datetime-local needs date and time; a date-only value showed as blank
                                                                        expiresAt: toLocal(n.expiresAt),
                                                                        expiryReminderDays: n.expiresAt ? (n.expiryReminderDays ? String(n.expiryReminderDays) : '') : '1',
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
                                                                <Pencil size={13} /> Edit
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="btn-ghost"
                                                                title="Delete Notice"
                                                                style={{ padding: '5px 10px', fontSize: '12px', fontWeight: 600, color: '#DC2626', background: 'rgba(239,68,68,0.08)', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                                                                onClick={async () => {
                                                                    const what = n.noticeType === 'event' ? 'event' : n.noticeType === 'meeting' ? 'meeting' : 'notice';
                                                                    const ok = await confirmDialog(`Delete this ${what}?`,
                                                                        `"${n.title}" will be removed for everyone${n.status === 'published' ? ', including parents who can see it in their portal' : ''}. This can't be undone.`,
                                                                        'Delete', { icon: 'warning', cancelText: 'Keep it' });
                                                                    if (!ok) return;
                                                                    try {
                                                                        await api(`/notices?noticeId=${encodeURIComponent(n.noticeId)}`, { method: 'DELETE' });
                                                                        reload();
                                                                    } catch (err) {
                                                                        void errorDialog((err as Error).message, 'Could not delete');
                                                                    }
                                                                }}
                                                            >
                                                                <Trash2 size={13} /> Delete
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
                                                        {n.expiresAt && n.expiryReminderDays ? ` • Reminder ${n.expiryReminderDays === 7 ? '1 week' : `${n.expiryReminderDays} day${n.expiryReminderDays > 1 ? 's' : ''}`} before` : ''}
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
                            <input className="cs-input" required maxLength={TITLE_MAX} placeholder="e.g. Holiday on Monday" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
                        </div>
                        <div>
                            <label className="cs-label">Message <span style={{ color: '#EF4444' }}>*</span></label>
                            <textarea className="cs-input" required rows={3} maxLength={CONTENT_MAX} value={form.content} onChange={e => setForm({ ...form, content: e.target.value })} style={{ resize: 'vertical' }} />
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
                                        <UserCheck size={14} color="#6C63FF" /> Which {L.studentsLower} should receive this? <span style={{ color: '#EF4444' }}>*</span>
                                    </label>
                                    {form.targetStudents.length > 0 && (
                                        <span style={{ fontSize: '11px', color: '#6C63FF', fontWeight: 600 }}>{form.targetStudents.length} selected</span>
                                    )}
                                </div>
                                <StudentPicker value={form.targetStudents} onChange={next => setForm(f => ({ ...f, targetStudents: next }))} />
                                <div style={{ fontSize: '12px', color: 'var(--cs-text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <Info size={13} color="var(--cs-text-muted)" />
                                    {form.targetStudents.length === 0
                                        ? `Search and add one or more ${L.studentsLower}.`
                                        : `Only the selected ${L.studentsLower} and their parents will see this notice.`}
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
                                            <input type="url" className="cs-input" required maxLength={500} placeholder="https://meet.google.com/... or https://zoom.us/..." value={form.meetingLink}
                                                onChange={e => setForm({ ...form, meetingLink: e.target.value })} style={{ background: 'var(--cs-surface)' }} />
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
                                        <Users size={14} color="#6C63FF" /> Which {L.batchLower} {L.studentsLower} do you want to send to?
                                    </label>
                                    <span style={{ fontSize: '11px', color: '#6C63FF', fontWeight: 600 }}>{L.batch} Target</span>
                                </div>
                                <BatchTargetDropdown
                                    value={form.targetBatchId}
                                    onChange={next => setForm({ ...form, targetBatchId: next })}
                                    batches={batches ?? []}
                                    batchLabelLower={L.batchLower}
                                    batchesLabel={L.batches}
                                    studentsLabelLower={L.studentsLower}
                                />
                                <div style={{ fontSize: '12px', color: 'var(--cs-text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <Info size={13} color="var(--cs-text-muted)" />
                                    {form.targetBatchId === 'all-batches'
                                        ? `Notice will be broadcast to all ${L.studentsLower} across every ${L.batchLower}.`
                                        : form.targetBatchId
                                        ? `Notice will be delivered to ${L.studentsLower} enrolled in "${batches?.find(b => b.batchId === form.targetBatchId)?.name ?? `the selected ${L.batchLower}`}".`
                                        : `Please select which ${L.batchLower} ${L.studentsLower} you want to send to.`}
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
                                            min={nowInput}
                                            aria-invalid={!!timeErrors.scheduledAt}
                                            onChange={e => { setForm({ ...form, scheduledAt: e.target.value }); setTimeErrors(t => ({ ...t, scheduledAt: undefined })); }}
                                            style={{ background: 'var(--cs-surface)' }}
                                        />
                                        <FieldError message={timeErrors.scheduledAt} />
                                    </div>
                                    <div>
                                        <label className="cs-label" style={{ fontWeight: 500, color: 'var(--cs-text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <Calendar size={14} /> Expiration Date (Optional)
                                        </label>
                                        <input
                                            type="datetime-local"
                                            className="cs-input"
                                            value={form.expiresAt}
                                            min={form.scheduledAt || nowInput}
                                            aria-invalid={!!timeErrors.expiresAt}
                                            onChange={e => { setForm({ ...form, expiresAt: e.target.value }); setTimeErrors(t => ({ ...t, expiresAt: undefined })); }}
                                            style={{ background: 'var(--cs-surface)' }}
                                        />
                                        <FieldError message={timeErrors.expiresAt} />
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
                                    min={nowInput}
                                    aria-invalid={!!timeErrors.expiresAt}
                                    onChange={e => { setForm({ ...form, expiresAt: e.target.value }); setTimeErrors(t => ({ ...t, expiresAt: undefined })); }}
                                    style={{ maxWidth: '300px' }}
                                />
                                <FieldError message={timeErrors.expiresAt} />
                            </div>
                        )}

                        {/* Reminder before the notice expires (sent once to the same audience) */}
                        {form.expiresAt && (
                            <div>
                                <label className="cs-label" style={{ fontSize: '12px', color: 'var(--cs-text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <Bell size={13} /> Reminder before expiry
                                </label>
                                <select className="cs-input" aria-label="Reminder before expiry" style={{ maxWidth: '300px' }}
                                    value={form.expiryReminderDays} onChange={e => setForm({ ...form, expiryReminderDays: e.target.value })}>
                                    <option value="">No reminder</option>
                                    <option value="1">1 day before</option>
                                    <option value="2">2 days before</option>
                                    <option value="3">3 days before</option>
                                    <option value="7">1 week before</option>
                                </select>
                                <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)', marginTop: '4px' }}>
                                    {form.expiryReminderDays
                                        ? 'Everyone who receives this notice gets one reminder notification at that time (parents in their portal).'
                                        : 'No reminder will be sent before this notice expires.'}
                                </div>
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
