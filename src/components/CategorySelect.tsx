'use client';
import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';

const OTHER = '__other__';

/** Course category: every available category, or a new one typed by the user (supports multi-select when `multi` is true). */
export default function CategorySelect({
    id,
    value,
    options,
    onChange,
    multi = false,
    showChips = true,
}: {
    id: string;
    value: string;
    options: string[];
    onChange: (value: string) => void;
    multi?: boolean;
    showChips?: boolean;
}) {
    const [typing, setTyping] = useState(false);
    const [customText, setCustomText] = useState('');
    const [menuOpen, setMenuOpen] = useState(false);
    const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
    const triggerRef = useRef<HTMLDivElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    const updateMenuPos = () => {
        if (!triggerRef.current) return;
        const rect = triggerRef.current.getBoundingClientRect();
        const modalEl = triggerRef.current.closest('.modal-content');
        const bottomLimit = modalEl
            ? modalEl.getBoundingClientRect().bottom - 12
            : window.innerHeight - 16;
        const availableBelow = bottomLimit - (rect.bottom + 4);
        setMenuPos({
            top: rect.bottom + 4,
            left: rect.left,
            width: rect.width,
            maxHeight: Math.min(240, Math.max(110, availableBelow)),
        });
    };

    useEffect(() => {
        if (!menuOpen) return;
        const onDocClick = (e: MouseEvent) => {
            const target = e.target as Node;
            if (
                triggerRef.current && !triggerRef.current.contains(target) &&
                (!menuRef.current || !menuRef.current.contains(target))
            ) {
                setMenuOpen(false);
            }
        };
        const onReposition = () => updateMenuPos();
        document.addEventListener('mousedown', onDocClick);
        window.addEventListener('resize', onReposition);
        window.addEventListener('scroll', onReposition, true);
        return () => {
            document.removeEventListener('mousedown', onDocClick);
            window.removeEventListener('resize', onReposition);
            window.removeEventListener('scroll', onReposition, true);
        };
    }, [menuOpen]);

    if (multi) {
        const selected = value ? value.split(',').map(s => s.trim()).filter(Boolean) : [];
        const available = options.filter(o => !selected.some(s => s.toLowerCase() === o.toLowerCase()));

        const addItem = (raw: string) => {
            const clean = raw.trim();
            if (!clean) return;
            if (selected.some(s => s.toLowerCase() === clean.toLowerCase())) return;
            onChange([...selected, clean].join(', '));
        };

        const removeItem = (item: string) => {
            onChange(selected.filter(s => s !== item).join(', '));
        };

        return (
            <div ref={triggerRef} style={{ position: 'relative' }}>
                <input
                    type="text"
                    tabIndex={-1}
                    aria-hidden="true"
                    required={selected.length === 0 && !typing}
                    value={selected.length > 0 ? value : ''}
                    onChange={() => {}}
                    style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', width: 1, height: 1, bottom: 0, left: 0 }}
                />
                <button
                    id={id}
                    type="button"
                    className="cs-input"
                    onClick={() => {
                        if (!menuOpen) updateMenuPos();
                        setMenuOpen(o => !o);
                    }}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        width: '100%',
                        textAlign: 'left',
                        cursor: 'pointer',
                        color: 'var(--cs-text-primary)',
                    }}
                >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {typing ? 'Other (type your own)…' : selected.length === 0 ? 'Select sport(s)…' : '+ Add another sport…'}
                    </span>
                    <ChevronDown size={15} style={{ color: 'var(--cs-text-muted)', flexShrink: 0, transform: menuOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
                </button>

                {menuOpen && menuPos && typeof document !== 'undefined' && createPortal(
                    <div
                        ref={menuRef}
                        style={{
                            position: 'fixed',
                            top: menuPos.top,
                            left: menuPos.left,
                            width: menuPos.width,
                            maxHeight: menuPos.maxHeight,
                            overflowY: 'auto',
                            background: '#ffffff',
                            border: '1px solid #e2e8f0',
                            borderRadius: '10px',
                            boxShadow: '0 14px 32px -6px rgba(15, 23, 42, 0.16), 0 4px 12px -2px rgba(15, 23, 42, 0.08)',
                            zIndex: 10050,
                            padding: '4px',
                        }}
                    >
                        {available.map(c => (
                            <button
                                key={c}
                                type="button"
                                onClick={() => {
                                    addItem(c);
                                    setTyping(false);
                                    setMenuOpen(false);
                                }}
                                style={{
                                    display: 'block',
                                    width: '100%',
                                    textAlign: 'left',
                                    padding: '7px 10px',
                                    border: 'none',
                                    background: 'transparent',
                                    borderRadius: '7px',
                                    fontSize: '13px',
                                    color: '#0f172a',
                                    cursor: 'pointer',
                                }}
                                onMouseEnter={e => { e.currentTarget.style.background = '#EEF2FF'; }}
                                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                            >
                                {c}
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={() => {
                                setTyping(true);
                                setMenuOpen(false);
                            }}
                            style={{
                                display: 'block',
                                width: '100%',
                                textAlign: 'left',
                                padding: '7px 10px',
                                border: 'none',
                                background: 'transparent',
                                borderRadius: '7px',
                                fontSize: '13px',
                                color: '#4F46E5',
                                fontWeight: 600,
                                cursor: 'pointer',
                                borderTop: available.length > 0 ? '1px solid #f1f5f9' : 'none',
                                marginTop: available.length > 0 ? '2px' : 0,
                            }}
                            onMouseEnter={e => { e.currentTarget.style.background = '#EEF2FF'; }}
                            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                        >
                            Other (type your own)…
                        </button>
                    </div>,
                    document.body
                )}

                {typing && (
                    <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                        <input
                            className="cs-input"
                            autoFocus
                            maxLength={100}
                            aria-label="New sport"
                            placeholder="Type sport name and click Add"
                            value={customText}
                            onChange={e => setCustomText(e.target.value)}
                            onKeyDown={e => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    addItem(customText);
                                    setCustomText('');
                                    setTyping(false);
                                }
                            }}
                        />
                        <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => {
                                addItem(customText);
                                setCustomText('');
                                setTyping(false);
                            }}
                        >
                            Add
                        </button>
                    </div>
                )}

                {showChips && selected.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                        {selected.map(item => (
                            <span
                                key={item}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    padding: '3px 9px',
                                    borderRadius: '999px',
                                    background: 'rgba(79, 70, 229, 0.1)',
                                    color: 'var(--cs-primary, #4F46E5)',
                                    border: '1px solid rgba(79, 70, 229, 0.25)',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                }}
                            >
                                {item}
                                <button
                                    type="button"
                                    onClick={() => removeItem(item)}
                                    aria-label={`Remove ${item}`}
                                    style={{
                                        border: 'none',
                                        background: 'transparent',
                                        color: 'inherit',
                                        cursor: 'pointer',
                                        padding: 0,
                                        lineHeight: 1,
                                        fontSize: '14px',
                                        fontWeight: 700,
                                    }}
                                >
                                    ×
                                </button>
                            </span>
                        ))}
                    </div>
                )}
            </div>
        );
    }

    // A value outside the list (e.g. of an older course) stays selectable
    const list = value && !typing && !options.includes(value) ? [...options, value] : options;
    return (
        <>
            <select id={id} className="cs-input" required value={typing ? OTHER : value} onChange={e => {
                const other = e.target.value === OTHER;
                setTyping(other);
                onChange(other ? '' : e.target.value);
            }}>
                <option value="" disabled>Select a category</option>
                {list.map(c => <option key={c} value={c}>{c}</option>)}
                <option value={OTHER}>Other (type your own)…</option>
            </select>
            {typing && (
                <input className="cs-input" style={{ marginTop: '6px' }} required autoFocus maxLength={100} aria-label="New category" placeholder="New category name"
                    value={value} onChange={e => onChange(e.target.value)} />
            )}
        </>
    );
}
