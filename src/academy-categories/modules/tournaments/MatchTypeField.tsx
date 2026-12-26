'use client';

import { useState } from 'react';
import { MATCH_TYPES } from './types';

/**
 * Match type: the usual types in a dropdown, plus Other for a type typed in. Choosing Other swaps the dropdown for a
 * text box in the same place (same height as the fields beside it); "List" goes back to the dropdown.
 */
export default function MatchTypeField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
    const preset = MATCH_TYPES.some(m => m.id === value);
    const [typing, setTyping] = useState(!preset && value !== '');
    if (typing || !preset) {
        return (
            <div className="relative">
                <input className="cs-input" style={{ paddingRight: '64px' }} maxLength={60} autoFocus={typing && !value} value={value}
                    onChange={e => onChange(e.target.value)} placeholder="Type the match type" aria-label="Match type" />
                <button type="button" title="Choose from the list" onClick={() => { setTyping(false); onChange(MATCH_TYPES[0].id); }}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md bg-slate-100 px-2 py-1 text-[11.5px] font-semibold text-indigo-700">List</button>
            </div>
        );
    }
    return (
        <select className="cs-input" value={value} aria-label="Match type"
            onChange={e => { if (e.target.value === '__other__') { setTyping(true); onChange(''); } else onChange(e.target.value); }}>
            {MATCH_TYPES.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            <option value="__other__">Other</option>
        </select>
    );
}
