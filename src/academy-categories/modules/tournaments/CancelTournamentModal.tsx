'use client';

import { useState } from 'react';
import { AlertTriangle, Ban } from 'lucide-react';
import Modal from '@/components/Modal';
import { Field, FormError, useSubmit } from '../shared';
import type { Tournament } from './types';

/**
 * Cancelling a tournament: says plainly what happens, takes an optional reason for parents, and asks for a clear yes.
 * Calls back with how many paid entry fees now need a refund decision.
 */
export default function CancelTournamentModal({ t, onClose, onCancelled }: { t: Tournament; onClose: () => void; onCancelled: (paidEntriesNeedingRefund: number) => void }) {
    const action = useSubmit();
    const [reason, setReason] = useState('');
    const players = t.tournamentType === 'team' ? `${t.teams} team${t.teams === 1 ? '' : 's'} and ${t.entries} player${t.entries === 1 ? '' : 's'}` : `${t.entries} participant${t.entries === 1 ? '' : 's'}`;
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        const res = await action.run('/tournaments', 'PUT', { tournamentId: t.tournamentId, action: 'cancel', reason: reason.trim() || null }) as { paidEntriesNeedingRefund?: number } | null;
        if (res) onCancelled(res.paidEntriesNeedingRefund ?? 0);
    };
    return (
        <Modal title="Cancel tournament" onClose={onClose} maxWidth="520px">
            <form onSubmit={submit} noValidate className="space-y-4">
                <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
                    <div className="text-sm text-amber-900">
                        <div className="font-bold">Cancel &ldquo;{t.title}&rdquo;?</div>
                        <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[13px] text-amber-800">
                            {t.matches > 0 && <li>Its {t.matches} match{t.matches === 1 ? '' : 'es'} {t.matches === 1 ? 'is' : 'are'} cancelled and facility bookings released.</li>}
                            {t.entries + t.teams > 0 ? <>
                                <li>The entries of {players} are cancelled; unpaid entry fee invoices are voided.</li>
                                <li>Paid entry fees are kept for a refund decision, and parents of entered students are told.</li>
                            </> : t.matches === 0 && <li>It has no matches or entries yet.</li>}
                            <li>This cannot be undone.</li>
                        </ul>
                    </div>
                </div>
                <FormError error={action.error} />
                <Field label="Reason" hint="Optional. Shown to the parents of entered students.">
                    <textarea className="cs-input" rows={3} maxLength={200} autoComplete="off" value={reason} onChange={e => setReason(e.target.value)}
                        placeholder="e.g. Postponed due to heavy rain; a new date will be announced." autoFocus />
                    <div className="mt-1 text-right text-[11px] text-slate-400">{reason.length}/200</div>
                </Field>
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                    <button type="button" className="btn-secondary text-sm" onClick={onClose} disabled={action.busy}>Keep tournament</button>
                    <button type="submit" disabled={action.busy}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-60">
                        <Ban size={15} /> {action.busy ? 'Cancelling…' : 'Cancel tournament'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
