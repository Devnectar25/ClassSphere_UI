'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Trophy, Users } from 'lucide-react';
import { useAcademyCategory } from '../../CategoryContext';
import TeamsMatches from '../TeamsMatches';
import TournamentList from './TournamentList';

/**
 * Tournaments, teams and matches in one module: the Tournaments tab (Tournament Management) and, for academy types with
 * teams, the Teams & Matches tab (teams, squads, friendlies and league matches). ?view=tournaments | teams | matches.
 */
export default function TournamentsHub() {
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();
    const { config } = useAcademyCategory();
    const hasTeams = config.sidebar.some(g => g.items.some(i => i.section === 'teams-matches'));
    const view = params.get('view');
    const tab: 'tournaments' | 'teams' = hasTeams && (view === 'teams' || view === 'matches') ? 'teams' : 'tournaments';
    if (!hasTeams) return <TournamentList />;

    const go = (next: 'tournaments' | 'teams') => router.replace(next === 'tournaments' ? pathname : `${pathname}?view=teams`);
    const btn = (id: 'tournaments' | 'teams', label: string, Icon: typeof Trophy) => (
        <button key={id} type="button" onClick={() => go(id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${tab === id ? 'text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`}
            style={tab === id ? { backgroundColor: config.accentColor } : undefined}>
            <Icon size={15} /> {label}
        </button>
    );
    return (
        <div className="space-y-4">
            <div className="cs-card p-1.5 inline-flex gap-1">
                {btn('tournaments', 'Tournaments', Trophy)}
                {btn('teams', 'Teams & Matches', Users)}
            </div>
            {tab === 'tournaments' ? <TournamentList /> : <TeamsMatches key={view ?? 'teams'} initialTab={view === 'matches' ? 'matches' : 'teams'} />}
        </div>
    );
}
