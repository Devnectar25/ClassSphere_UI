'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useWorkspace } from '@/lib/workspace';
import { useSession } from '@/lib/session';
import {
    CATEGORIES,
    mapAcademyTypeToCategory,
    type CategoryConfig,
    type CategoryKey,
} from './config';

const LEGACY_KEYS = ['demoCategory', 'demoCategoryTenant', 'classsphere_academy_type_override'];

interface CategoryContextValue {
    category: CategoryKey;
    config: CategoryConfig;
    t: (term: keyof CategoryConfig['terminology']) => string;
    toast: { id: number; text: string } | null;
    showToast: (text: string) => void;
}

const CategoryContext = createContext<CategoryContextValue | null>(null);

export function CategoryProvider({ children }: { children: React.ReactNode }) {
    const { workspace } = useWorkspace();
    const session = useSession();
    const [toast, setToast] = useState<{ id: number; text: string } | null>(null);

    // Always follow the logged-in academy's registered academyType; clear any old demo overrides.
    useEffect(() => {
        try {
            for (const key of LEGACY_KEYS) {
                window.localStorage.removeItem(key);
            }
        } catch {
            // ignore storage errors
        }
    }, []);

    const academyType =
        workspace?.organization?.academyType
        ?? session?.memberships.find(m => m.tenantId === session.session.tenantId)?.academyType
        ?? null;

    const category: CategoryKey = useMemo(
        () => mapAcademyTypeToCategory(academyType),
        [academyType]
    );

    const config = CATEGORIES[category] ?? CATEGORIES.tuition;

    const showToast = useCallback((text: string) => {
        const id = Date.now();
        setToast({ id, text });
        setTimeout(() => {
            setToast(curr => (curr?.id === id ? null : curr));
        }, 3200);
    }, []);

    const t = useCallback(
        (term: keyof CategoryConfig['terminology']) => config.terminology[term] ?? String(term),
        [config]
    );

    const value = useMemo<CategoryContextValue>(
        () => ({
            category,
            config,
            t,
            toast,
            showToast,
        }),
        [category, config, t, toast, showToast]
    );

    return (
        <CategoryContext.Provider value={value}>
            {children}
            {toast && (
                <div
                    role="status"
                    style={{
                        position: 'fixed',
                        bottom: '20px',
                        right: '20px',
                        zIndex: 9999,
                        background: '#FFFFFF',
                        border: '1px solid #A7F3D0',
                        color: '#047857',
                        padding: '10px 16px',
                        borderRadius: '12px',
                        fontSize: '12.5px',
                        fontWeight: 700,
                        boxShadow: '0 10px 25px rgba(15, 23, 42, 0.12)',
                    }}
                >
                    ✓ {toast.text}
                </div>
            )}
        </CategoryContext.Provider>
    );
}

export function useOptionalAcademyCategory(): CategoryContextValue | null {
    return useContext(CategoryContext);
}

export function useAcademyCategory(): CategoryContextValue {
    const ctx = useContext(CategoryContext);
    if (!ctx) {
        throw new Error('useAcademyCategory must be used inside CategoryProvider');
    }
    return ctx;
}
