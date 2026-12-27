'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
    ChevronDown, Check, UserX, Search, User, X
} from 'lucide-react';
import { initials } from '@/lib/api';
import { ROLE_LABELS } from '@/lib/session';

export interface StaffDropdownItem {
    userId: string;
    fullName: string;
    role: string;
    email?: string;
    phone?: string | null;
    branchId?: string | null;
    branchName?: string | null;
}

interface BranchManagerDropdownProps {
    selectedUserId: string;
    customName: string;
    isCustomMode: boolean;
    onChange: (userId: string, name: string) => void;
    onToggleCustomMode: (isCustom: boolean) => void;
    staffList?: StaffDropdownItem[] | null;
    currentBranchId?: string;
    placeholder?: string;
    /** Longest typed manager name accepted (the API allows 150). */
    maxLength?: number;
}

const ROLE_STYLES: Record<string, { bg: string; color: string; border: string }> = {
    BranchManager: { bg: '#ECFDF5', color: '#059669', border: '#A7F3D0' },
    TenantAdmin: { bg: '#FEF2F2', color: '#DC2626', border: '#FECACA' },
    Finance: { bg: '#FFFBEB', color: '#D97706', border: '#FDE68A' },
    Instructor: { bg: '#EEF2FF', color: '#4F46E5', border: '#C7D2FE' },
    Staff: { bg: '#F0F9FF', color: '#0284C7', border: '#BAE6FD' },
};

export default function BranchManagerDropdown({
    selectedUserId,
    customName,
    isCustomMode,
    onChange,
    onToggleCustomMode,
    staffList = [],
    currentBranchId,
    placeholder = 'No Manager Assigned',
    maxLength = 150
}: BranchManagerDropdownProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const dropdownRef = useRef<HTMLDivElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);

    const updateMenuPosition = () => {
        if (!dropdownRef.current) return;
        const rect = dropdownRef.current.getBoundingClientRect();
        const modalEl = dropdownRef.current.closest('.modal-content');
        const bottomLimit = modalEl
            ? modalEl.getBoundingClientRect().bottom - 12
            : window.innerHeight - 16;
        const availableBelow = bottomLimit - (rect.bottom + 6);
        setMenuPos({
            top: rect.bottom + 6,
            left: rect.left,
            width: rect.width,
            maxHeight: Math.min(280, Math.max(96, availableBelow)),
        });
    };

    const toggleOpen = () => {
        if (!isOpen) {
            updateMenuPosition();
        }
        setIsOpen(prev => !prev);
    };

    // Close on click outside and keep position synced on scroll/resize
    useEffect(() => {
        function handleClickOutside(e: MouseEvent) {
            const target = e.target as Node;
            if (
                dropdownRef.current && !dropdownRef.current.contains(target) &&
                (!menuRef.current || !menuRef.current.contains(target))
            ) {
                setIsOpen(false);
                setSearchQuery('');
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        const handleReposition = () => updateMenuPosition();
        window.addEventListener('resize', handleReposition);
        window.addEventListener('scroll', handleReposition, true);
        return () => {
            window.removeEventListener('resize', handleReposition);
            window.removeEventListener('scroll', handleReposition, true);
        };
    }, [isOpen]);

    // Focus search on open
    useEffect(() => {
        if (isOpen && searchInputRef.current) {
            setTimeout(() => searchInputRef.current?.focus(), 50);
        }
    }, [isOpen]);

    const selectedStaff = useMemo(() => {
        if (!selectedUserId || !staffList) return null;
        return staffList.find(s => s.userId === selectedUserId) || null;
    }, [selectedUserId, staffList]);

    const filteredStaff = useMemo(() => {
        if (!staffList) return [];
        if (!searchQuery.trim()) return staffList;
        const q = searchQuery.toLowerCase().trim();
        return staffList.filter(s =>
            s.fullName.toLowerCase().includes(q) ||
            (s.email && s.email.toLowerCase().includes(q)) ||
            (s.role && s.role.toLowerCase().includes(q)) ||
            (ROLE_LABELS[s.role] && ROLE_LABELS[s.role].toLowerCase().includes(q))
        );
    }, [staffList, searchQuery]);

    // If custom mode is active, render the clean custom input UI
    if (isCustomMode) {
        return (
            <div style={{ position: 'relative', width: '100%' }}>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    background: '#FFFFFF',
                    border: '1.5px solid var(--cs-primary, #6C63FF)',
                    borderRadius: '10px',
                    padding: '0 12px',
                    height: '42px',
                    boxShadow: '0 0 0 3px rgba(108, 99, 255, 0.12)',
                    transition: 'all 0.15s ease'
                }}>
                    <User size={16} style={{ color: 'var(--cs-primary, #6C63FF)', marginRight: '10px', flexShrink: 0 }} />
                    <input
                        type="text"
                        value={customName}
                        maxLength={maxLength}
                        onChange={e => {
                            const val = e.target.value;
                            const matched = staffList?.find(s => s.fullName.toLowerCase() === val.trim().toLowerCase());
                            onChange(matched?.userId || '', val);
                        }}
                        placeholder="Enter Branch Manager name (e.g. Dr. Rajesh Sharma)"
                        autoFocus
                        style={{
                            width: '100%',
                            border: 'none',
                            outline: 'none',
                            fontSize: '13px',
                            fontWeight: 500,
                            color: 'var(--cs-text-primary, #0F172A)',
                            background: 'transparent'
                        }}
                    />
                    {customName && (
                        <button
                            type="button"
                            onClick={() => onChange('', '')}
                            title="Clear"
                            style={{
                                border: 'none',
                                background: 'transparent',
                                color: 'var(--cs-text-muted, #94A3B8)',
                                cursor: 'pointer',
                                padding: '4px',
                                display: 'flex',
                                alignItems: 'center'
                            }}
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>
                <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginTop: '4px',
                    padding: '0 2px'
                }}>
                    <span style={{ fontSize: '11px', color: 'var(--cs-text-muted, #64748B)' }}>
                        Custom manager name (will create or link account automatically)
                    </span>
                    <button
                        type="button"
                        onClick={() => onToggleCustomMode(false)}
                        style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--cs-primary, #6C63FF)',
                            fontSize: '11.5px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            padding: '2px 0'
                        }}
                    >
                        ← Choose from Staff List
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div ref={dropdownRef} style={{ position: 'relative', width: '100%' }}>
            {/* Custom Styled Trigger Box */}
            <button
                type="button"
                onClick={toggleOpen}
                style={{
                    width: '100%',
                    height: '42px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0 12px',
                    background: '#FFFFFF',
                    border: isOpen
                        ? '1.5px solid var(--cs-primary, #6C63FF)'
                        : '1px solid var(--cs-border, #E2E8F0)',
                    borderRadius: '10px',
                    boxShadow: isOpen
                        ? '0 0 0 3px rgba(108, 99, 255, 0.12)'
                        : '0 1px 2px rgba(0, 0, 0, 0.03)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    textAlign: 'left',
                    outline: 'none',
                    userSelect: 'none'
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0, flex: 1 }}>
                    {selectedStaff ? (
                        <>
                            <div style={{
                                width: 26,
                                height: 26,
                                borderRadius: '50%',
                                background: 'linear-gradient(135deg, #6C63FF 0%, #4F46E5 100%)',
                                color: '#FFFFFF',
                                fontSize: '11px',
                                fontWeight: 700,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                            }}>
                                {initials(selectedStaff.fullName)}
                            </div>
                            <span style={{
                                fontSize: '13px',
                                fontWeight: 600,
                                color: 'var(--cs-text-primary, #0F172A)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap'
                            }}>
                                {selectedStaff.fullName}
                            </span>
                            {/* Role Chip */}
                            <span style={{
                                fontSize: '10.5px',
                                fontWeight: 700,
                                padding: '2px 7px',
                                borderRadius: '6px',
                                background: ROLE_STYLES[selectedStaff.role]?.bg || '#F1F5F9',
                                color: ROLE_STYLES[selectedStaff.role]?.color || '#475569',
                                border: `1px solid ${ROLE_STYLES[selectedStaff.role]?.border || '#E2E8F0'}`,
                                textTransform: 'capitalize',
                                whiteSpace: 'nowrap'
                            }}>
                                {ROLE_LABELS[selectedStaff.role] || selectedStaff.role}
                            </span>
                        </>
                    ) : customName ? (
                        <>
                            <div style={{
                                width: 26,
                                height: 26,
                                borderRadius: '50%',
                                background: '#F1F5F9',
                                color: '#475569',
                                fontSize: '11px',
                                fontWeight: 700,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                            }}>
                                {initials(customName)}
                            </div>
                            <span style={{
                                fontSize: '13px',
                                fontWeight: 600,
                                color: 'var(--cs-text-primary, #0F172A)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap'
                            }}>
                                {customName}
                            </span>
                            <span style={{
                                fontSize: '10px',
                                fontWeight: 600,
                                padding: '2px 6px',
                                borderRadius: '4px',
                                background: '#FEF3C7',
                                color: '#B45309',
                                border: '1px solid #FDE68A'
                            }}>
                                Custom Name
                            </span>
                        </>
                    ) : (
                        <>
                            <div style={{
                                width: 26,
                                height: 26,
                                borderRadius: '50%',
                                background: '#F8FAFC',
                                border: '1px dashed #CBD5E1',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                            }}>
                                <UserX size={13} style={{ color: '#94A3B8' }} />
                            </div>
                            <span style={{ fontSize: '13px', color: 'var(--cs-text-secondary, #64748B)', fontWeight: 500 }}>
                                {placeholder}
                            </span>
                        </>
                    )}
                </div>

                <ChevronDown
                    size={16}
                    style={{
                        color: isOpen ? 'var(--cs-primary, #6C63FF)' : '#94A3B8',
                        flexShrink: 0,
                        marginLeft: '8px',
                        transform: isOpen ? 'rotate(180deg)' : 'none',
                        transition: 'transform 0.2s ease'
                    }}
                />
            </button>

            {/* Custom Popover Dropdown Menu (always opens below via portal) */}
            {isOpen && menuPos && typeof document !== 'undefined' && createPortal(
                <div
                    ref={menuRef}
                    style={{
                        position: 'fixed',
                        top: menuPos.top,
                        left: menuPos.left,
                        width: menuPos.width,
                        maxHeight: menuPos.maxHeight,
                        background: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: '12px',
                        boxShadow: '0 16px 36px -6px rgba(15, 23, 42, 0.16), 0 6px 14px -4px rgba(15, 23, 42, 0.08)',
                        zIndex: 10050,
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden',
                    }}
                >
                    {/* Search Input (Shown if staff list has multiple members) */}
                    {(staffList && staffList.length > 2) && (
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '9px 12px',
                            background: '#F8FAFC',
                            borderBottom: '1px solid #E2E8F0',
                            flexShrink: 0,
                        }}>
                            <Search size={14} style={{ color: '#64748B', flexShrink: 0 }} />
                            <input
                                ref={searchInputRef}
                                type="text"
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                placeholder="Search staff by name or role..."
                                style={{
                                    width: '100%',
                                    border: 'none',
                                    outline: 'none',
                                    background: 'transparent',
                                    fontSize: '12.5px',
                                    color: '#0F172A',
                                    fontWeight: 500
                                }}
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    aria-label="Clear search"
                                    style={{
                                        border: 'none',
                                        background: 'transparent',
                                        color: '#94A3B8',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        padding: '2px'
                                    }}
                                >
                                    <X size={13} />
                                </button>
                            )}
                        </div>
                    )}

                    {/* Scrollable Options List */}
                    <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '6px' }}>
                        {/* Option 1: No Manager Assigned */}
                        <div
                            onClick={() => {
                                onChange('', '');
                                setIsOpen(false);
                            }}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '7px 10px',
                                borderRadius: '8px',
                                cursor: 'pointer',
                                background: (!selectedUserId && !customName) ? '#EEF2FF' : 'transparent',
                                transition: 'background 0.12s ease'
                            }}
                            onMouseEnter={e => {
                                if (selectedUserId || customName) e.currentTarget.style.background = '#F8FAFC';
                            }}
                            onMouseLeave={e => {
                                if (selectedUserId || customName) e.currentTarget.style.background = 'transparent';
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                                <div style={{
                                    width: 24,
                                    height: 24,
                                    borderRadius: '6px',
                                    background: '#F1F5F9',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#64748B'
                                }}>
                                    <UserX size={13} />
                                </div>
                                <span style={{
                                    fontSize: '12.5px',
                                    fontWeight: 600,
                                    color: (!selectedUserId && !customName) ? '#4F46E5' : '#475569'
                                }}>
                                    No Manager Assigned
                                </span>
                            </div>
                            {(!selectedUserId && !customName) && (
                                <Check size={14} style={{ color: '#4F46E5', flexShrink: 0 }} />
                            )}
                        </div>

                        {/* Divider */}
                        <div style={{ height: '1px', background: '#F1F5F9', margin: '4px 4px' }} />

                        {/* Staff Members List */}
                        {filteredStaff.length === 0 ? (
                            <div style={{ padding: '14px 12px', textAlign: 'center', fontSize: '12px', color: '#94A3B8' }}>
                                No matching staff members found
                            </div>
                        ) : (
                            filteredStaff.map(s => {
                                const isSelected = selectedUserId === s.userId;
                                const isManagingOther = s.branchId && s.branchId !== currentBranchId && s.branchName;

                                return (
                                    <div
                                        key={s.userId}
                                        onClick={() => {
                                            onChange(s.userId, s.fullName);
                                            setIsOpen(false);
                                        }}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            padding: '7px 10px',
                                            borderRadius: '8px',
                                            cursor: 'pointer',
                                            background: isSelected ? '#EEF2FF' : 'transparent',
                                            transition: 'background 0.12s ease',
                                            gap: '8px'
                                        }}
                                        onMouseEnter={e => {
                                            if (!isSelected) e.currentTarget.style.background = '#F8FAFC';
                                        }}
                                        onMouseLeave={e => {
                                            if (!isSelected) e.currentTarget.style.background = 'transparent';
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0, flex: 1 }}>
                                            <div style={{
                                                width: 26,
                                                height: 26,
                                                borderRadius: '7px',
                                                background: isSelected ? '#4F46E5' : '#EEF2FF',
                                                color: isSelected ? '#FFFFFF' : '#4F46E5',
                                                fontSize: '10.5px',
                                                fontWeight: 700,
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                flexShrink: 0
                                            }}>
                                                {initials(s.fullName)}
                                            </div>

                                            <div style={{ minWidth: 0, flex: 1 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                    <span style={{
                                                        fontSize: '12.5px',
                                                        fontWeight: 600,
                                                        color: isSelected ? '#4F46E5' : '#0F172A',
                                                        overflow: 'hidden',
                                                        textOverflow: 'ellipsis',
                                                        whiteSpace: 'nowrap'
                                                    }}>
                                                        {s.fullName}
                                                    </span>
                                                    <span style={{
                                                        fontSize: '10px',
                                                        fontWeight: 600,
                                                        padding: '1px 6px',
                                                        borderRadius: '5px',
                                                        background: ROLE_STYLES[s.role]?.bg || '#F1F5F9',
                                                        color: ROLE_STYLES[s.role]?.color || '#475569',
                                                        border: `1px solid ${ROLE_STYLES[s.role]?.border || '#E2E8F0'}`,
                                                        flexShrink: 0
                                                    }}>
                                                        {ROLE_LABELS[s.role] || s.role}
                                                    </span>
                                                </div>

                                                {(s.email || isManagingOther) && (
                                                    <div style={{
                                                        fontSize: '11px',
                                                        color: '#64748B',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: '5px',
                                                        marginTop: '1px',
                                                        overflow: 'hidden',
                                                        textOverflow: 'ellipsis',
                                                        whiteSpace: 'nowrap'
                                                    }}>
                                                        {s.email && (
                                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                {s.email}
                                                            </span>
                                                        )}
                                                        {isManagingOther && (
                                                            <span style={{ color: '#D97706', fontWeight: 500, flexShrink: 0 }}>
                                                                · {s.branchName}
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {isSelected && (
                                            <Check size={14} style={{ color: '#4F46E5', flexShrink: 0 }} />
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}
