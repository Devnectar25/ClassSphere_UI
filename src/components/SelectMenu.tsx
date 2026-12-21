'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

const ROW = 32;

export interface SelectMenuOption { value: string; label: string }

/**
 * Styled replacement for a native <select> (same look as the sport picker in CategorySelect).
 * Keyboard: Enter / Space / arrows open it, arrows + Home / End move, Enter picks, Escape or Tab closes.
 * The first row clears the choice. In a dialog the menu never leaves the dialog: it scrolls, or opens upwards when there is hardly any room below.
 */
export default function SelectMenu({ value, options, onChange, placeholder, label }: {
    value: string; options: SelectMenuOption[]; onChange: (value: string) => void; placeholder: string; label: string;
}) {
    const [pos, setPos] = useState<{ left: number; width: number; maxHeight: number; top?: number; bottom?: number } | null>(null);
    const [active, setActive] = useState(0);
    const trigger = useRef<HTMLButtonElement>(null);
    const menu = useRef<HTMLDivElement>(null);
    const id = useId();
    const open = pos !== null;
    // A saved value that is no longer in the list stays visible and selectable
    const known = !value || options.some(o => o.value === value);
    const rows = [{ value: '', label: placeholder }, ...options, ...(known ? [] : [{ value, label: value }])];
    const selected = rows.findIndex(r => r.value === value);

    const close = () => setPos(null);
    const show = () => {
        const r = trigger.current?.getBoundingClientRect();
        if (!r) return;
        const wanted = Math.min(280, rows.length * ROW + 10);
        // Inside a dialog the menu stays within the dialog; elsewhere within the window. It scrolls when it is cut short.
        const box = trigger.current?.closest('.modal-content')?.getBoundingClientRect();
        const below = Math.min(window.innerHeight, box?.bottom ?? Infinity) - r.bottom - 13, above = r.top - Math.max(0, box?.top ?? 0) - 13;
        const up = below < Math.min(wanted, 4 * ROW) && above > below;
        setPos({ left: r.left, width: r.width, maxHeight: Math.min(280, up ? above : below), ...(up ? { bottom: window.innerHeight - r.top + 5 } : { top: r.bottom + 5 }) });
        setActive(Math.max(0, selected));
    };
    const pick = (i: number) => { onChange(rows[i].value); close(); trigger.current?.focus(); };

    useEffect(() => {
        if (!open) return;
        const outside = (e: Event) => {
            const t = e.target as Node;
            if (!trigger.current?.contains(t) && !menu.current?.contains(t)) setPos(null);
        };
        const resize = () => setPos(null);
        document.addEventListener('mousedown', outside);
        window.addEventListener('scroll', outside, true); // the page or dialog moved under the menu
        window.addEventListener('resize', resize);
        return () => {
            document.removeEventListener('mousedown', outside);
            window.removeEventListener('scroll', outside, true);
            window.removeEventListener('resize', resize);
        };
    }, [open]);
    useEffect(() => {
        if (open) menu.current?.children[active]?.scrollIntoView({ block: 'nearest' });
    }, [open, active]);

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (!open) {
            if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(); }
            return;
        }
        if (e.key === 'Tab') { close(); return; }
        const next = e.key === 'ArrowDown' ? Math.min(rows.length - 1, active + 1) : e.key === 'ArrowUp' ? Math.max(0, active - 1)
            : e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : null;
        if (next !== null) { e.preventDefault(); setActive(next); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } // closes the menu, not the dialog around it
    };

    return (
        <>
            <button ref={trigger} type="button" className="cs-input" role="combobox" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`}
                aria-activedescendant={open ? `${id}-${active}` : undefined} onClick={() => (open ? close() : show())} onKeyDown={onKeyDown}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', width: '100%', textAlign: 'left', cursor: 'pointer', color: value ? 'var(--cs-text-primary)' : 'var(--cs-text-muted)' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{rows[selected]?.label ?? placeholder}</span>
                <ChevronDown size={15} style={{ color: 'var(--cs-text-muted)', flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
            </button>
            {pos && createPortal(
                <div ref={menu} id={`${id}-list`} role="listbox" aria-label={label}
                    style={{ position: 'fixed', ...pos, overflowY: 'auto', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '4px', zIndex: 10050,
                        boxShadow: '0 14px 32px -6px rgba(15, 23, 42, 0.16), 0 4px 12px -2px rgba(15, 23, 42, 0.08)' }}>
                    {rows.map((r, i) => {
                        const on = i === selected && r.value !== '';
                        return (
                            <div key={r.value} id={`${id}-${i}`} role="option" aria-selected={i === selected} onMouseEnter={() => setActive(i)} onMouseDown={e => e.preventDefault()} onClick={() => pick(i)}
                                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', minHeight: ROW, padding: '5px 10px', borderRadius: '7px', fontSize: '13px', cursor: 'pointer',
                                    fontWeight: on ? 600 : 400, color: on ? '#4F46E5' : r.value ? '#0f172a' : '#64748b', background: i === active ? '#EEF2FF' : 'transparent' }}>
                                {r.label}
                                {on && <Check size={15} style={{ flexShrink: 0 }} />}
                            </div>
                        );
                    })}
                </div>,
                document.body
            )}
        </>
    );
}
