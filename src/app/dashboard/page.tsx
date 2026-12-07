'use client';

import ExistingDashboard from './dashboard';
import CategoryDashboard from '@/academy-categories/pages/CategoryDashboard';
import { useAcademyCategory } from '@/academy-categories/CategoryContext';

export default function DashboardPage() {
    const { category } = useAcademyCategory();
    if (category === 'academic') return <ExistingDashboard />;
    return <CategoryDashboard />;
}
