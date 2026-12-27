'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { useAcademyCategory } from './CategoryContext';
import CategoryPageRenderer from './CategoryPageRenderer';

export default function DashboardContentSwitch({ children }: { children: React.ReactNode }) {
    const { category } = useAcademyCategory();
    const pathname = usePathname();

    return category === 'tuition'
        ? <>{children}</>
        : <CategoryPageRenderer category={category} pathname={pathname} />;
}
