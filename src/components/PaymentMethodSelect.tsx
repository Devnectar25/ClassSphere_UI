'use client';

import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Banknote, FileText, Smartphone, CreditCard, Landmark } from 'lucide-react';

export interface PaymentMethodOption {
    value: string;
    label: string;
    hint?: string;
    icon: React.ElementType;
}

export const PAYMENT_METHOD_OPTIONS: PaymentMethodOption[] = [
    { value: 'Cash', label: 'Cash', hint: 'Counter cash', icon: Banknote },
    { value: 'Cheque', label: 'Cheque', hint: 'Bank cheque / DD', icon: FileText },
    { value: 'UPI', label: 'UPI', hint: 'GPay, PhonePe, Paytm', icon: Smartphone },
    { value: 'Card', label: 'Card', hint: 'Debit / Credit card', icon: CreditCard },
    { value: 'BankWire', label: 'Bank Wire', hint: 'NEFT / RTGS / IMPS', icon: Landmark },
];

interface PaymentMethodSelectProps {
    value: string;
    onChange: (value: string) => void;
    options?: PaymentMethodOption[];
    disabled?: boolean;
}

export default function PaymentMethodSelect({
    value,
    onChange,
    options = PAYMENT_METHOD_OPTIONS,
    disabled = false,
}: PaymentMethodSelectProps) {
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    const selected = options.find(o => o.value === value) || options[0];
    const SelectedIcon = selected.icon;

    useEffect(() => {
        if (!open) return;

        const handleMouseDown = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                setOpen(false);
            }
        };

        document.addEventListener('mousedown', handleMouseDown);
        window.addEventListener('keydown', handleKeyDown, true);
        return () => {
            document.removeEventListener('mousedown', handleMouseDown);
            window.removeEventListener('keydown', handleKeyDown, true);
        };
    }, [open]);

    return (
        <div ref={containerRef} style={{ position: 'relative', width: '100%' }}>
            <button
                type="button"
                disabled={disabled}
                onClick={() => !disabled && setOpen(prev => !prev)}
                aria-haspopup="listbox"
                aria-expanded={open}
                style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '9px 12px',
                    borderRadius: '10px',
                    border: open ? '1.5px solid var(--cs-primary, #6C63FF)' : '1px solid var(--cs-border)',
                    background: 'var(--cs-surface, #FFFFFF)',
                    color: 'var(--cs-text-primary)',
                    fontSize: '13.5px',
                    fontWeight: 500,
                    cursor: disabled ? 'not-allowed' : 'pointer',
                    boxShadow: open ? '0 0 0 3px rgba(99, 102, 241, 0.14)' : 'none',
                    transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
                    textAlign: 'left',
                    opacity: disabled ? 0.6 : 1,
                }}
            >
                <span style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    <span
                        style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '7px',
                            background: 'var(--cs-surface-2, #F3F4F6)',
                            color: 'var(--cs-primary, #6C63FF)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                        }}
                    >
                        <SelectedIcon size={14} />
                    </span>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {selected.label}
                    </span>
                </span>
                <ChevronDown
                    size={16}
                    style={{
                        color: 'var(--cs-text-muted)',
                        flexShrink: 0,
                        transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.15s ease',
                    }}
                />
            </button>

            {open && (
                <div
                    role="listbox"
                    style={{
                        marginTop: '6px',
                        width: '100%',
                        background: 'var(--cs-surface, #FFFFFF)',
                        border: '1px solid var(--cs-border, #E5E7EB)',
                        borderRadius: '12px',
                        boxShadow: '0 8px 20px rgba(15, 23, 42, 0.08)',
                        padding: '5px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '2px',
                    }}
                >
                    {options.map(opt => {
                        const Icon = opt.icon;
                        const isSelected = opt.value === value;
                        return (
                            <button
                                key={opt.value}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => {
                                    onChange(opt.value);
                                    setOpen(false);
                                }}
                                style={{
                                    width: '100%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '10px',
                                    padding: '7px 10px',
                                    borderRadius: '8px',
                                    border: 'none',
                                    background: isSelected ? 'rgba(99, 102, 241, 0.08)' : 'transparent',
                                    color: isSelected ? 'var(--cs-primary, #6C63FF)' : 'var(--cs-text-primary)',
                                    cursor: 'pointer',
                                    textAlign: 'left',
                                    transition: 'background 0.12s ease',
                                }}
                                onMouseEnter={e => {
                                    if (!isSelected) e.currentTarget.style.background = 'var(--cs-surface-2, #F3F4F6)';
                                }}
                                onMouseLeave={e => {
                                    if (!isSelected) e.currentTarget.style.background = 'transparent';
                                }}
                            >
                                <span style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                                    <span
                                        style={{
                                            width: '26px',
                                            height: '26px',
                                            borderRadius: '7px',
                                            background: isSelected ? 'rgba(99, 102, 241, 0.14)' : 'var(--cs-surface-2, #F3F4F6)',
                                            color: isSelected ? 'var(--cs-primary, #6C63FF)' : 'var(--cs-text-secondary)',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0,
                                        }}
                                    >
                                        <Icon size={14} />
                                    </span>
                                    <span style={{ display: 'flex', alignItems: 'baseline', gap: '8px', minWidth: 0 }}>
                                        <span style={{ fontSize: '13px', fontWeight: isSelected ? 600 : 500 }}>
                                            {opt.label}
                                        </span>
                                        {opt.hint && (
                                            <span style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>
                                                {opt.hint}
                                            </span>
                                        )}
                                    </span>
                                </span>
                                {isSelected && <Check size={15} style={{ color: 'var(--cs-primary, #6C63FF)', flexShrink: 0 }} />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
