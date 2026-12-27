'use client';
import Topbar from '@/components/Topbar';
import { useAcademyCategory } from '@/academy-categories/CategoryContext';
import { useWorkspace } from '@/lib/workspace';
import TournamentDetails from '@/academy-categories/modules/tournaments/TournamentDetails';

/** One tournament: overview, matches, entries, teams, schedule, results, expenses and reports (?id=&tab=). */
export default function Page() {
    const { config } = useAcademyCategory();
    const { workspace } = useWorkspace();
    const label = config.sidebar.flatMap(g => g.items).find(i => i.section === 'tournaments')?.label ?? 'Tournaments';
    return (
        <>
            <Topbar title={`${label} — Details`} subtitle={`${config.subtitle} — ${workspace?.organization?.name ?? ''}`} />
            <div className="page-body space-y-5">
                <TournamentDetails />
            </div>
        </>
    );
}
