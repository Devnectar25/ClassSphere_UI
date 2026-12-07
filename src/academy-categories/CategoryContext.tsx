'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useWorkspace } from '@/lib/workspace';
import { useSession } from '@/lib/session';
import {
    CATEGORIES,
    mapAcademyTypeToCategory,
    type CategoryConfig,
    type CategoryKey,
} from './config';

const STORAGE_KEY = 'classsphere_academy_type_override';

interface CategoryContextValue {
    category: CategoryKey;
    config: CategoryConfig;
    setCategory: (key: CategoryKey | null) => void;
    t: (term: keyof CategoryConfig['terminology']) => string;
    toast: { id: number; text: string } | null;
    showToast: (text: string) => void;
}

const CategoryContext = createContext<CategoryContextValue | null>(null);

export function CategoryProvider({ children }: { children: React.ReactNode }) {
    const { workspace } = useWorkspace();
    const session = useSession();
    const pathname = usePathname();
    const router = useRouter();
    const [overrideKey, setOverrideKey] = useState<CategoryKey | null>(null);
    const [toast, setToast] = useState<{ id: number; text: string } | null>(null);

    useEffect(() => {
        try {
            const saved = window.localStorage.getItem(STORAGE_KEY) as CategoryKey | null;
            if (saved && saved in CATEGORIES) {
                setOverrideKey(saved);
            }
        } catch {
            // ignore storage errors
        }
    }, []);

    const academyType =
        workspace?.organization?.academyType
        ?? session?.memberships.find(m => m.tenantId === session.session.tenantId)?.academyType
        ?? null;

    const category: CategoryKey = useMemo(() => {
        if (overrideKey && overrideKey in CATEGORIES) return overrideKey;
        return mapAcademyTypeToCategory(academyType);
    }, [overrideKey, academyType]);

    const config = CATEGORIES[category] ?? CATEGORIES.academic;

    const showToast = useCallback((text: string) => {
        const id = Date.now();
        setToast({ id, text });
        setTimeout(() => {
            setToast(curr => (curr?.id === id ? null : curr));
        }, 3200);
    }, []);

    const setCategory = useCallback((key: CategoryKey | null) => {
        setOverrideKey(key);
        try {
            if (key) window.localStorage.setItem(STORAGE_KEY, key);
            else window.localStorage.removeItem(STORAGE_KEY);
        } catch {
            // ignore storage errors
        }
        const resolved = key ?? mapAcademyTypeToCategory(academyType);
        const nextCfg = CATEGORIES[resolved];
        if (resolved !== 'academic' && pathname) {
            const validRoutes = nextCfg.sidebar.flatMap(g => g.items.map(i => i.route));
            if (!validRoutes.includes(pathname)) {
                router.replace('/dashboard');
            }
        } else if (resolved === 'academic' && pathname) {
            const academicRoutes = [
                '/dashboard', '/dashboard/branches', '/dashboard/courses', '/dashboard/batches',
                '/dashboard/students', '/dashboard/id-cards', '/dashboard/guardians', '/dashboard/fees', '/dashboard/invoices',
                '/dashboard/payments', '/dashboard/attendance', '/dashboard/tests', '/dashboard/notices',
                '/dashboard/achievements', '/dashboard/staff', '/dashboard/reports', '/dashboard/settings',
            ];
            if (!academicRoutes.includes(pathname) && !pathname.startsWith('/dashboard/guardians/')) {
                router.replace('/dashboard');
            }
        }
    }, [academyType, pathname, router]);

    // Route guard: redirect to /dashboard if current route does not belong to the active category
    useEffect(() => {
        if (!pathname) return;
        if (category !== 'academic') {
            const validRoutes = config.sidebar.flatMap(g => g.items.map(i => i.route));
            if (!validRoutes.includes(pathname)) {
                router.replace('/dashboard');
            }
        }
    }, [pathname, category, config.sidebar, router]);

    const t = useCallback(
        (term: keyof CategoryConfig['terminology']) => config.terminology[term] ?? String(term),
        [config]
    );

    const value = useMemo<CategoryContextValue>(
        () => ({ category, config, setCategory, t, toast, showToast }),
        [category, config, setCategory, t, toast, showToast]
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

export function useAcademyCategory(): CategoryContextValue {
    const ctx = useContext(CategoryContext);
    if (!ctx) {
        throw new Error('useAcademyCategory must be used inside CategoryProvider');
    }
    return ctx;
}
