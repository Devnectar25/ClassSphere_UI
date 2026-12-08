'use client';

import { useAcademyCategory } from '@/academy-categories/CategoryContext';
import { OfflineWarmup } from './OfflineSupport';

/** Saves every page in this academy's menu for offline use. */
export default function DashboardOfflineWarmup() {
    const { config } = useAcademyCategory();
    const paths = [...new Set(config.sidebar.flatMap(g => g.items.map(i => i.route)))];
    return <OfflineWarmup paths={paths} />;
}
