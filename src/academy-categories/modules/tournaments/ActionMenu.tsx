'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical } from 'lucide-react';

export interface ActionItem {
    label: string;
    icon: React.ReactNode;
    onClick: () => void;
    /** 'danger' shows the item in red, after a divider */
    tone?: 'danger';
}

const MENU_WIDTH = 210;

/**
 * A "⋮" button opening a small menu of labelled actions (icon + words, so nothing has to be guessed).
 * The menu is drawn above the page, so it is never cut off by a table; it closes on a click outside, Escape or scroll.
 */
export default function ActionMenu({ label, items }: { label: string; items: ActionItem[] }) {
    const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const open = pos !== null;

    const toggle = () => {
        if (open || !buttonRef.current) { setPos(null); return; }
        const r = buttonRef.current.getBoundingClientRect();
        const height = items.length * 38 + 24;
        const up = window.innerHeight - r.bottom < height && r.top > height;
        setPos({ top: up ? r.top - 6 : r.bottom + 6, left: Math.max(8, Math.min(r.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8)), up });
    };

    useEffect(() => {
        if (!open) return;
        const outside = (e: MouseEvent) => {
            const t = e.target as Node;
            if (!buttonRef.current?.contains(t) && !menuRef.current?.contains(t)) setPos(null);
        };
        const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setPos(null); };
        const close = () => setPos(null);
        document.addEventListener('mousedown', outside);
        document.addEventListener('keydown', key);
        window.addEventListener('scroll', close, true);
        window.addEventListener('resize', close);
        return () => {
            document.removeEventListener('mousedown', outside);
            document.removeEventListener('keydown', key);
            window.removeEventListener('scroll', close, true);
            window.removeEventListener('resize', close);
        };
    }, [open]);

    if (items.length === 0) return <span className="inline-block h-8 w-8" aria-hidden />;
    const normal = items.filter(i => i.tone !== 'danger');
    const danger = items.filter(i => i.tone === 'danger');
    const item = (i: ActionItem) => (
        <button key={i.label} type="button" role="menuitem" onClick={() => { setPos(null); i.onClick(); }}
            className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[13px] font-medium transition-colors ${i.tone === 'danger' ? 'text-red-600 hover:bg-red-50' : 'text-slate-700 hover:bg-slate-100'}`}>
            <span className="flex w-4 justify-center">{i.icon}</span>{i.label}
        </button>
    );

    return (
        <>
            <button ref={buttonRef} type="button" onClick={toggle} aria-label={label} title="More actions" aria-haspopup="menu" aria-expanded={open}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${open ? 'border-slate-300 bg-slate-100 text-slate-900' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
                <MoreVertical size={16} />
            </button>
            {open && createPortal(
                <div ref={menuRef} role="menu" aria-label={label}
                    className="fixed z-[9999] rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
                    style={{ top: pos.top, left: pos.left, width: MENU_WIDTH, transform: pos.up ? 'translateY(-100%)' : undefined }}>
                    {normal.map(item)}
                    {danger.length > 0 && normal.length > 0 && <div className="my-1 h-px bg-slate-200" />}
                    {danger.map(item)}
                </div>,
                document.body,
            )}
        </>
    );
}
