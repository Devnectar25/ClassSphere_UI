'use client';

import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Sparkles, RotateCcw } from 'lucide-react';
import { CATEGORY_LIST, type CategoryKey } from './config';
import { useAcademyCategory } from './CategoryContext';
import { CATEGORY_ICONS } from './icons';

export default function CategorySwitcherButton() {
    const { category, config, setCategory, showToast } = useAcademyCategory();
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const onClick = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener('mousedown', onClick);
        return () => document.removeEventListener('mousedown', onClick);
    }, []);

    const ActiveIcon = CATEGORY_ICONS[config.icon] ?? Sparkles;

    return (
        <div ref={ref} style={{ position: 'relative' }}>
            <button
                type="button"
                onClick={() => setOpen(o => !o)}
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '7px 12px',
                    borderRadius: '10px',
                    border: '1px solid var(--cs-border)',
                    background: 'var(--cs-surface-2, #F8FAFC)',
                    color: '#4F46E5',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                }}
                title="Switch academy panel by type"
            >
                <ActiveIcon size={15} />
                <span>{config.label}</span>
                <ChevronDown size={13} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
            </button>

            {open && (
                <div
                    style={{
                        position: 'absolute',
                        right: 0,
                        top: 'calc(100% + 8px)',
                        width: '250px',
                        background: '#FFFFFF',
                        border: '1px solid var(--cs-border)',
                        borderRadius: '14px',
                        boxShadow: '0 16px 36px rgba(15, 23, 42, 0.14)',
                        padding: '6px',
                        zIndex: 120,
                    }}
                >
                    <div style={{ padding: '6px 10px', fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94A3B8' }}>
                        Academy Type
                    </div>
                    {CATEGORY_LIST.map(cat => {
                        const Icon = CATEGORY_ICONS[cat.icon] ?? Sparkles;
                        const active = cat.key === category;
                        return (
                            <button
                                key={cat.key}
                                type="button"
                                onClick={() => {
                                    setCategory(cat.key as CategoryKey);
                                    setOpen(false);
                                    showToast(`Switched to ${cat.subtitle}`);
                                }}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '10px',
                                    width: '100%',
                                    padding: '8px 10px',
                                    borderRadius: '10px',
                                    border: 'none',
                                    background: active ? '#EEF2FF' : 'transparent',
                                    cursor: 'pointer',
                                    textAlign: 'left',
                                }}
                            >
                                <span
                                    style={{
                                        width: 28,
                                        height: 28,
                                        borderRadius: '8px',
                                        background: active ? '#4F46E5' : '#F1F5F9',
                                        color: active ? '#FFFFFF' : '#4F46E5',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        flexShrink: 0,
                                    }}
                                >
                                    <Icon size={14} />
                                </span>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F172A' }}>{cat.label}</div>
                                    <div style={{ fontSize: '11px', color: '#64748B' }}>{cat.tagline}</div>
                                </div>
                                {active && <Check size={14} color="#4F46E5" />}
                            </button>
                        );
                    })}
                    <div style={{ borderTop: '1px solid #F1F5F9', marginTop: '4px', paddingTop: '4px' }}>
                        <button
                            type="button"
                            onClick={() => {
                                setCategory(null);
                                setOpen(false);
                                showToast('Reset to registered academy type');
                            }}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                width: '100%',
                                padding: '7px 10px',
                                borderRadius: '8px',
                                border: 'none',
                                background: 'transparent',
                                color: '#64748B',
                                fontSize: '11.5px',
                                fontWeight: 600,
                                cursor: 'pointer',
                            }}
                        >
                            <RotateCcw size={13} /> Use Registered Academy Type
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
