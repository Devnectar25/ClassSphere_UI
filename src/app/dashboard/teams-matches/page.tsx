'use client';
import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

/** Teams & Matches is now a tab of Tournaments & Matches: old links and bookmarks open that tab (keeping ?focus=). */
export default function Page() {
    const router = useRouter();
    const params = useSearchParams();
    useEffect(() => {
        const focus = params.get('focus');
        const view = params.get('view') === 'matches' ? 'matches' : 'teams';
        router.replace(`/dashboard/tournaments?view=${view}${focus ? `&focus=${encodeURIComponent(focus)}` : ''}`);
    }, [params, router]);
    return <div className="page-body"><div className="cs-card p-10 text-center text-sm text-slate-500">Opening Tournaments &amp; Matches…</div></div>;
}
