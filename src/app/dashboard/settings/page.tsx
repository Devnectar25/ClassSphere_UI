'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import ExistingPage from './settings';
import { useSession } from '@/lib/session';

// Every academy type uses the real-data page; the sidebar and top bar supply the category's wording.
export default function Page() {
    const session = useSession();
    const router = useRouter();
    const isInstructor = session?.session.role === 'Instructor';

    useEffect(() => {
        if (isInstructor) router.replace('/dashboard');
    }, [isInstructor, router]);

    if (isInstructor) return null;
    return <ExistingPage />;
}
