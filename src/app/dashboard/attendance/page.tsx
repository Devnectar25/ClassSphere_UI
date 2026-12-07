'use client';
import ExistingPage from './attendance';
import CategorySectionPage from '@/academy-categories/pages/CategorySectionPage';
import { useAcademyCategory } from '@/academy-categories/CategoryContext';

export default function Page() {
    const { category } = useAcademyCategory();
    if (category === 'academic') return <ExistingPage />;
    return <CategorySectionPage section="attendance" />;
}
