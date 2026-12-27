'use client';

import { useState } from 'react';

/**
 * A dropdown of fixed choices whose "Other" option lets the user type their own value. Choosing Other swaps the dropdown
 * for a text box in the same place (same height as the fields beside it); "List" goes back to the dropdown.
 * A value that is not one of the choices (saved earlier as typed) opens in the text box.
 */
export default function SelectWithOther({ value, onChange, options, label, otherLabel = 'Other', placeholder, maxLength = 60 }: {
    value: string; onChange: (value: string) => void; options: readonly string[]; label: string; otherLabel?: string; placeholder?: string; maxLength?: number;
}) {
    const known = options.filter(o => o !== otherLabel);
    const [typing, setTyping] = useState(value !== '' && !known.includes(value));
    if (typing) {
        return (
            <div className="relative">
                <input className="cs-input" style={{ paddingRight: '64px' }} maxLength={maxLength} autoFocus={!value} autoComplete="off" value={value}
                    onChange={e => onChange(e.target.value)} placeholder={placeholder ?? `Type the ${label.toLowerCase()}`} aria-label={label} />
                <button type="button" title="Choose from the list" onClick={() => { setTyping(false); onChange(known[0] ?? ''); }}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md bg-slate-100 px-2 py-1 text-[11.5px] font-semibold text-indigo-700">List</button>
            </div>
        );
    }
    return (
        <select className="cs-input" value={value} aria-label={label}
            onChange={e => { if (e.target.value === '__other__') { setTyping(true); onChange(''); } else onChange(e.target.value); }}>
            {known.map(o => <option key={o} value={o}>{o}</option>)}
            <option value="__other__">{otherLabel}</option>
        </select>
    );
}
