'use client';

import { useState } from 'react';
import { Plus, Clock, Pencil, XCircle, CalendarPlus } from 'lucide-react';
import Modal from '@/components/Modal';
import { useApi } from '@/lib/api';
import { confirmDialog, successDialog } from '@/lib/dialogs';
import { useAcademyCategory } from '../CategoryContext';
import {
    Empty, Field, FormError, LoadError, Loading, ModalActions, Pill, PrimaryButton,
    check, firstError, localDate, studentName, useActiveStudents, useCan, useMoney, useSubmit, type BatchOption, type BranchOption,
} from './shared';

interface Booking {
    bookingId: string; bookingDate: string; startTime: string; endTime: string; bookedFor: string;
    studentId: string | null; batchId: string | null; purpose: string | null; amount: number; status: 'booked' | 'cancelled';
}
interface Facility {
    facilityId: string; name: string; facilityType: string; capacity: number; hourlyRate: number; openTime: string; closeTime: string;
    isActive: boolean; branchId: string | null; branchName: string | null; bookings: Booking[]; upcomingBookings: number;
}

const TYPES = ['Turf', 'Court', 'Pool', 'Ground', 'Nets', 'Gym', 'Studio', 'Hall', 'Track', 'Other'];
const hm = (t: string) => t.slice(0, 5);
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export default function Facilities() {
    const money = useMoney();
    const canBook = useCan('attendance.write');
    const canManage = useCan('branches.write');
    const [date, setDate] = useState(localDate());
    const { data, error, reload } = useApi<Facility[]>(`/facilities?date=${date}`);
    const [editing, setEditing] = useState<Facility | 'new' | null>(null);
    const [booking, setBooking] = useState<Facility | null>(null);
    const action = useSubmit();
    const today = localDate();

    if (error) return <LoadError error={`Could not load facilities: ${error}`} />;
    if (!data) return <Loading />;

    const cancel = async (f: Facility, b: Booking) => {
        if (!(await confirmDialog(`Cancel ${b.bookedFor}'s booking?`, `${f.name} · ${hm(b.startTime)}–${hm(b.endTime)}`, 'Cancel booking', { icon: 'warning', cancelText: 'Back' }))) return;
        if (await action.run('/facilities', 'PUT', { action: 'cancel-booking', bookingId: b.bookingId })) {
            reload();
            void successDialog('Booking cancelled');
        }
    };
    const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <button type="button" className="btn-secondary text-xs" onClick={() => setDate(localDate())} disabled={date === today}>Today</button>
                    <input type="date" className="cs-input text-xs w-44" value={date} onChange={e => e.target.value && setDate(e.target.value)} aria-label="Booking date" />
                </div>
                {canManage && <PrimaryButton onClick={() => setEditing('new')}><Plus size={14} /> Add Facility</PrimaryButton>}
            </div>
            <FormError error={action.error} />

            {data.length === 0 ? (
                <Empty title="No facilities yet" text={canManage ? 'Add your turfs, courts, pools and halls to start taking bookings.' : 'Ask an administrator to add the facilities that can be booked.'} />
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {data.map(f => {
                        const live = f.bookings.filter(b => b.status === 'booked');
                        const bookedMinutes = live.reduce((s, b) => s + minutes(b.endTime) - minutes(b.startTime), 0);
                        const openMinutes = minutes(f.closeTime) - minutes(f.openTime);
                        return (
                            <div key={f.facilityId} className={`cs-card p-5 space-y-3 ${f.isActive ? '' : 'opacity-60'}`}>
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <div className="text-base font-extrabold text-slate-900">{f.name}</div>
                                        <div className="text-xs text-slate-500">
                                            {f.facilityType} · up to {f.capacity} · {Number(f.hourlyRate) > 0 ? `${money(f.hourlyRate)}/hr` : 'Free'} · {hm(f.openTime)}–{hm(f.closeTime)}
                                            {f.branchName ? ` · ${f.branchName}` : ''}
                                        </div>
                                    </div>
                                    {f.isActive ? <Pill tone="accent">{Math.round((bookedMinutes / openMinutes) * 100)}% booked</Pill> : <Pill tone="slate">Closed</Pill>}
                                </div>
                                {/* Day timeline */}
                                <div className="relative h-3 rounded-full bg-slate-100 overflow-hidden" aria-hidden>
                                    {live.map(b => (
                                        <span key={b.bookingId} className="absolute top-0 h-3 bg-indigo-400"
                                            style={{ left: `${((minutes(b.startTime) - minutes(f.openTime)) / openMinutes) * 100}%`, width: `${((minutes(b.endTime) - minutes(b.startTime)) / openMinutes) * 100}%` }} />
                                    ))}
                                </div>
                                <div className="space-y-1.5">
                                    {f.bookings.length === 0 && <div className="text-xs text-slate-400">No bookings on this day.</div>}
                                    {f.bookings.map(b => {
                                        const started = date < today || (date === today && minutes(b.startTime) <= nowMinutes);
                                        return (
                                            <div key={b.bookingId} className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs ${b.status === 'cancelled' ? 'border-slate-100 text-slate-400 line-through' : 'border-slate-200'}`}>
                                                <span className="inline-flex items-center gap-1.5 font-bold text-slate-800"><Clock size={12} /> {hm(b.startTime)}–{hm(b.endTime)}</span>
                                                <span className="flex-1 truncate text-slate-600">{b.bookedFor}{b.purpose ? ` · ${b.purpose}` : ''}</span>
                                                {Number(b.amount) > 0 && <span className="text-slate-500">{money(b.amount)}</span>}
                                                {canBook && b.status === 'booked' && !started && (
                                                    <button type="button" onClick={() => cancel(f, b)} disabled={action.busy} className="text-red-500 hover:text-red-700" title="Cancel booking"><XCircle size={14} /></button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                                <div className="pt-2 border-t border-slate-100 flex justify-between items-center">
                                    <span className="text-[11px] text-slate-400">{f.upcomingBookings} upcoming booking{f.upcomingBookings === 1 ? '' : 's'}</span>
                                    <div className="flex gap-2">
                                        {canManage && <button type="button" className="btn-secondary text-xs" onClick={() => setEditing(f)}><Pencil size={13} /> Edit</button>}
                                        {canBook && f.isActive && date >= today && (
                                            <PrimaryButton onClick={() => setBooking(f)}><CalendarPlus size={13} /> Book</PrimaryButton>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {editing && <FacilityModal facility={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
            {booking && <BookingModal facility={booking} date={date} onClose={() => setBooking(null)} onSaved={() => { setBooking(null); reload(); }} />}
        </div>
    );
}

function FacilityModal({ facility, onClose, onSaved }: { facility: Facility | null; onClose: () => void; onSaved: () => void }) {
    const { data: branches } = useApi<BranchOption[]>('/branches');
    const submit = useSubmit();
    const [f, setF] = useState({
        name: facility?.name ?? '', facilityType: facility?.facilityType ?? 'Turf', capacity: String(facility?.capacity ?? 20),
        hourlyRate: facility ? String(Number(facility.hourlyRate)) : '', openTime: facility ? hm(facility.openTime) : '06:00',
        closeTime: facility ? hm(facility.closeTime) : '22:00', branchId: facility?.branchId ?? '', isActive: facility?.isActive ?? true,
    });
    const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF(v => ({ ...v, [k]: e.target.value }));

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const err = firstError(
            check.text(f.name, 'Facility name', 2, 120),
            check.int(f.capacity, 'Capacity', 1, 10000),
            check.money(f.hourlyRate, 'Hourly rate', 1000000),
            !f.openTime || !f.closeTime ? 'Opening and closing times are required.' : f.closeTime <= f.openTime ? 'Closing time must be after opening time.' : '',
        );
        if (err) { submit.setError(err); return; }
        const body = { ...f, branchId: f.branchId || null, ...(facility ? { facilityId: facility.facilityId } : {}) };
        if (await submit.run('/facilities', facility ? 'PUT' : 'POST', body)) {
            void successDialog(facility ? 'Facility updated' : 'Facility added');
            onSaved();
        }
    };
    return (
        <Modal title={facility ? 'Edit Facility' : 'Add Facility'} onClose={onClose} maxWidth="500px">
            <form className="space-y-3" onSubmit={save} noValidate>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Name" required><input className="cs-input" maxLength={120} placeholder="e.g. Turf A" value={f.name} onChange={set('name')} /></Field>
                    <Field label="Type" required>
                        <select className="cs-input" value={f.facilityType} onChange={set('facilityType')}>{TYPES.map(t => <option key={t}>{t}</option>)}</select>
                    </Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Capacity (people)" required>
                        <input className="cs-input" inputMode="numeric" value={f.capacity} onChange={e => setF(v => ({ ...v, capacity: e.target.value.replace(/\D/g, '') }))} />
                    </Field>
                    <Field label="Hourly rate (₹)" hint="Leave empty for free use">
                        <input className="cs-input" inputMode="decimal" value={f.hourlyRate} onChange={e => setF(v => ({ ...v, hourlyRate: e.target.value.replace(/[^\d.]/g, '') }))} />
                    </Field>
                </div>
                <div className="grid grid-cols-3 gap-3">
                    <Field label="Opens" required><input type="time" className="cs-input" value={f.openTime} onChange={set('openTime')} /></Field>
                    <Field label="Closes" required><input type="time" className="cs-input" value={f.closeTime} onChange={set('closeTime')} /></Field>
                    <Field label="Branch">
                        <select className="cs-input" value={f.branchId} onChange={set('branchId')}>
                            <option value="">All branches</option>
                            {(branches ?? []).map(b => <option key={b.branchId} value={b.branchId}>{b.name}</option>)}
                        </select>
                    </Field>
                </div>
                {facility && (
                    <label className="flex items-center gap-2 text-xs text-slate-600">
                        <input type="checkbox" checked={f.isActive} onChange={e => setF(v => ({ ...v, isActive: e.target.checked }))} /> Open for bookings
                    </label>
                )}
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel={facility ? 'Save Changes' : 'Add Facility'} />
            </form>
        </Modal>
    );
}

function BookingModal({ facility, date, onClose, onSaved }: { facility: Facility; date: string; onClose: () => void; onSaved: () => void }) {
    const { t } = useAcademyCategory();
    const money = useMoney();
    const { students } = useActiveStudents();
    const { data: batches } = useApi<BatchOption[]>('/batches');
    const submit = useSubmit();
    const [who, setWho] = useState<'name' | 'student' | 'batch'>('batch');
    const [f, setF] = useState({ bookingDate: date, startTime: '', endTime: '', bookedFor: '', studentId: '', batchId: '', purpose: '' });
    const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF(v => ({ ...v, [k]: e.target.value }));
    const today = localDate();
    const length = f.startTime && f.endTime ? minutes(f.endTime) - minutes(f.startTime) : 0;
    const clash = facility.bookings.find(b => b.status === 'booked' && f.bookingDate === date && f.startTime && f.endTime && b.startTime.slice(0, 5) < f.endTime && b.endTime.slice(0, 5) > f.startTime);

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const now = new Date();
        const err = firstError(
            !f.bookingDate ? 'Date is required.' : f.bookingDate < today ? 'Bookings cannot be made for a past date.' : '',
            !f.startTime || !f.endTime ? 'Start and end times are required.' : '',
            length <= 0 ? 'End time must be after start time.' : length < 30 ? 'A booking must be at least 30 minutes.' : length > 720 ? 'A booking cannot be longer than 12 hours.' : '',
            f.startTime < hm(facility.openTime) || f.endTime > hm(facility.closeTime) ? `${facility.name} is open ${hm(facility.openTime)}–${hm(facility.closeTime)}.` : '',
            f.bookingDate === today && minutes(f.startTime) <= now.getHours() * 60 + now.getMinutes() ? 'This time has already passed today.' : '',
            who === 'student' && !f.studentId ? `Choose a ${t('student').toLowerCase()}.` : '',
            who === 'batch' && !f.batchId ? `Choose a ${t('batch').toLowerCase()}.` : '',
            who === 'name' ? check.text(f.bookedFor, 'Booked for', 2, 120) : '',
            clash ? `Already booked ${hm(clash.startTime)}–${hm(clash.endTime)} for ${clash.bookedFor}.` : '',
        );
        if (err) { submit.setError(err); return; }
        const body = {
            action: 'book', facilityId: facility.facilityId, bookingDate: f.bookingDate, startTime: f.startTime, endTime: f.endTime, purpose: f.purpose,
            bookedFor: who === 'name' ? f.bookedFor : null, studentId: who === 'student' ? f.studentId : null, batchId: who === 'batch' ? f.batchId : null,
        };
        if (await submit.run('/facilities', 'POST', body)) {
            void successDialog('Slot booked');
            onSaved();
        }
    };
    return (
        <Modal title={`Book ${facility.name}`} onClose={onClose} maxWidth="500px">
            <form className="space-y-3" onSubmit={save} noValidate>
                <div className="grid grid-cols-3 gap-3">
                    <Field label="Date" required><input type="date" className="cs-input" min={today} value={f.bookingDate} onChange={set('bookingDate')} /></Field>
                    <Field label="From" required><input type="time" className="cs-input" min={hm(facility.openTime)} max={hm(facility.closeTime)} step={900} value={f.startTime} onChange={set('startTime')} /></Field>
                    <Field label="To" required><input type="time" className="cs-input" min={hm(facility.openTime)} max={hm(facility.closeTime)} step={900} value={f.endTime} onChange={set('endTime')} /></Field>
                </div>
                <p className="text-[11px] text-slate-500">
                    Open {hm(facility.openTime)}–{hm(facility.closeTime)}{length > 0 && Number(facility.hourlyRate) > 0 ? ` · Charge ${money((Number(facility.hourlyRate) * length) / 60)}` : ''}
                </p>
                <Field label="Booked for" required>
                    <div className="flex gap-2 mb-2">
                        {([['batch', t('batch')], ['student', t('student')], ['name', 'Other']] as const).map(([id, label]) => (
                            <button key={id} type="button" onClick={() => setWho(id)}
                                className={`rounded-lg border px-3 py-1 text-xs font-bold ${who === id ? 'border-indigo-300 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-500'}`}>{label}</button>
                        ))}
                    </div>
                    {who === 'batch' && (
                        <select className="cs-input" value={f.batchId} onChange={set('batchId')}>
                            <option value="">Select {t('batch').toLowerCase()}</option>
                            {(batches ?? []).map(b => <option key={b.batchId} value={b.batchId}>{b.name}</option>)}
                        </select>
                    )}
                    {who === 'student' && (
                        <select className="cs-input" value={f.studentId} onChange={set('studentId')}>
                            <option value="">Select {t('student').toLowerCase()}</option>
                            {students.map(s => <option key={s.studentId} value={s.studentId}>{studentName(s)} ({s.enrollmentNumber})</option>)}
                        </select>
                    )}
                    {who === 'name' && <input className="cs-input" maxLength={120} placeholder="e.g. Corporate league, Guest player" value={f.bookedFor} onChange={set('bookedFor')} />}
                </Field>
                <Field label="Purpose"><input className="cs-input" maxLength={160} placeholder="e.g. Net practice" value={f.purpose} onChange={set('purpose')} /></Field>
                <FormError error={submit.error} />
                <ModalActions busy={submit.busy} onCancel={onClose} submitLabel="Book Slot" />
            </form>
        </Modal>
    );
}
