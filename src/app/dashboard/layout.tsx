import { Suspense } from 'react';
import Sidebar from '@/components/Sidebar';
import PageState from '@/components/PageState';
import AuthGuard from '@/components/AuthGuard';
import { StaffAccessNotice } from '@/components/StaffAccess';
import { WorkspaceProvider } from '@/lib/workspace';
import { CategoryProvider } from '@/academy-categories/CategoryContext';
import DashboardOfflineWarmup from '@/components/DashboardOfflineWarmup';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    return (
        <AuthGuard area="academy">
        <WorkspaceProvider>
            <CategoryProvider>
            <DashboardOfflineWarmup />
            {/* Viewport-high shell: only <main> scrolls, so the sidebar and each page's sticky Topbar stay put */}
            <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--cs-bg)' }}>
                <Sidebar />
                <main style={{ flex: 1, overflow: 'auto', minWidth: 0 }}>
                    <StaffAccessNotice />
                    {/* Pages read the current date/time, so they render at request time */}
                    <Suspense fallback={<div style={{ padding: '20px' }}><PageState error={null} /></div>}>
                        {children}
                    </Suspense>
                </main>
            </div>
            </CategoryProvider>
        </WorkspaceProvider>
        </AuthGuard>
    );
}
