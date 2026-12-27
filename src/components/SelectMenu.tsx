'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

const ROW = 30;
/** Tallest menu: 10 options fit without scrolling (rows + padding + border) */
const MAX_MENU = 10 * ROW + 12;

export interface SelectMenuOption { value: string; label: string }

/**
 * Styled replacement for a native <select> (same look as the sport picker in CategorySelect).
 * Keyboard: Enter / Space / arrows open it, arrows + Home / End move, Enter picks, Escape or Tab closes.
 * The first row clears the choice, unless `required`. The menu always opens below its field: when the window has too little room
 * there, the dialog or page around it is scrolled up first; whatever is still short, the list scrolls.
 */
export default function SelectMenu({ value, options, onChange, placeholder, label, required, placement = 'bottom' }: {
    value: string; options: SelectMenuOption[]; onChange: (value: string) => void; placeholder: string; label: string; required?: boolean; placement?: 'top' | 'bottom';
}) {
    const [pos, setPos] = useState<{ left: number; width: number; maxHeight: number; top?: number; bottom?: number } | null>(null);
    const [active, setActive] = useState(0);
    const trigger = useRef<HTMLButtonElement>(null);
    const menu = useRef<HTMLDivElement>(null);
    const id = useId();
    const open = pos !== null;
    // A saved value that is no longer in the list stays visible and selectable
    const known = !value || options.some(o => o.value === value);
    const rows = [...(required ? [] : [{ value: '', label: placeholder }]), ...options, ...(known ? [] : [{ value, label: value }])];
    const selected = rows.findIndex(r => r.value === value);

    const openedAt = useRef(0);
    /** Space added under a dialog / page so the menu could open below; taken away again when it closes */
    const padded = useRef<{ host: HTMLElement; paddingBottom: string } | null>(null);
    const close = () => setPos(null);
    const show = () => {
        const el = trigger.current;
        if (!el) return;
        const wanted = Math.min(MAX_MENU, rows.length * ROW + 12);
        // Room below the field: inside a dialog the menu must stay within the dialog, elsewhere within the window
        const dialog = el.closest('.modal-content') as HTMLElement | null;
        const room = () => Math.min(window.innerHeight - 13, dialog ? dialog.getBoundingClientRect().bottom - 16 : Infinity) - el.getBoundingClientRect().bottom;
        const host: HTMLElement | null = dialog;
        if (placement === 'top') {
            const r = el.getBoundingClientRect();
            const above = r.top - Math.max(0, dialog?.getBoundingClientRect().top ?? 0) - 13;
            openedAt.current = Date.now();
            setPos({ left: r.left, width: r.width, maxHeight: Math.min(MAX_MENU, Math.max(3 * ROW, above)), bottom: window.innerHeight - r.top + 5 });
            setActive(Math.max(0, selected));
            return;
        }
        // Inside a dialog, scroll/pad only the dialog if needed so the menu stays within it; never scroll the main page
        for (let i = 0; host && i < 6 && room() < wanted; i++) {
            const need = Math.ceil(wanted - room());
            const before = host.scrollTop;
            host.scrollTop = before + need;
            if (host.scrollTop - before >= need) continue;
            if (!padded.current) padded.current = { host, paddingBottom: host.style.paddingBottom };
            host.style.paddingBottom = `${parseFloat(getComputedStyle(host).paddingBottom) + need}px`;
            host.scrollTop = host.scrollHeight;
        }
        const r = el.getBoundingClientRect();
        const below = room();
        const above = r.top - Math.max(0, dialog?.getBoundingClientRect().top ?? 0) - 13;
        openedAt.current = Date.now();
        if (!dialog && below < Math.min(wanted, 4 * ROW) && above > below) {
            setPos({ left: r.left, width: r.width, maxHeight: Math.min(MAX_MENU, Math.max(3 * ROW, above)), bottom: window.innerHeight - r.top + 5 });
        } else {
            setPos({ left: r.left, width: r.width, maxHeight: Math.max(3 * ROW, Math.min(MAX_MENU, below)), top: r.bottom + 5 });
        }
        setActive(Math.max(0, selected));
    };
    const pick = (i: number) => { onChange(rows[i].value); close(); trigger.current?.focus(); };

    // However the menu closes (or the field goes away), the space added for it is removed
    useEffect(() => {
        if (open) return;
        const p = padded.current;
        if (p) { p.host.style.paddingBottom = p.paddingBottom; padded.current = null; }
    }, [open]);
    useEffect(() => () => {
        const p = padded.current;
        if (p) p.host.style.paddingBottom = p.paddingBottom;
    }, []);
    useEffect(() => {
        if (!open) return;
        const outside = (e: Event) => {
            // The scroll that made room for the menu when it opened is not a reason to close it
            if (e.type === 'scroll' && Date.now() - openedAt.current < 250) return;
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
        if (!open || !menu.current) return;
        const container = menu.current;
        const item = container.children[active] as HTMLElement | undefined;
        if (!item) return;
        if (item.offsetTop < container.scrollTop) {
            container.scrollTop = item.offsetTop - 4;
        } else if (item.offsetTop + item.offsetHeight > container.scrollTop + container.clientHeight) {
            container.scrollTop = item.offsetTop + item.offsetHeight - container.clientHeight + 4;
        }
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
                    style={{ position: 'fixed', ...pos, overflowY: 'auto', scrollbarWidth: 'thin', boxSizing: 'border-box', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '4px', zIndex: 10050,
                        boxShadow: '0 14px 32px -6px rgba(15, 23, 42, 0.16), 0 4px 12px -2px rgba(15, 23, 42, 0.08)' }}>
                    {rows.map((r, i) => {
                        const on = i === selected && r.value !== '';
                        return (
                            <div key={r.value} id={`${id}-${i}`} role="option" aria-selected={i === selected} onMouseEnter={() => setActive(i)} onMouseDown={e => e.preventDefault()} onClick={() => pick(i)}
                                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', minHeight: ROW, padding: '4px 10px', borderRadius: '7px', fontSize: '13px', cursor: 'pointer',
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
