import { Suspense } from 'react';
import Sidebar from '@/components/Sidebar';
import { DashboardHeader } from '@/components/Topbar';
import PageState from '@/components/PageState';
import AuthGuard from '@/components/AuthGuard';
import { StaffAccessNotice } from '@/components/StaffAccess';
import { WorkspaceProvider } from '@/lib/workspace';
import { CategoryProvider } from '@/academy-categories/CategoryContext';
import DashboardOfflineWarmup from '@/components/DashboardOfflineWarmup';
import RoutePermissionGuard from '@/components/RoutePermissionGuard';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    return (
        <AuthGuard area="academy">
        <WorkspaceProvider>
            <CategoryProvider>
            <DashboardOfflineWarmup />
            {/* Viewport-high shell: full-width header on top, Sidebar + scrolling <main> below */}
            <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden', background: 'var(--cs-bg)' }}>
                <DashboardHeader />
                <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
                    <Sidebar />
                    <main style={{ flex: 1, overflow: 'auto', minWidth: 0 }}>
                        <StaffAccessNotice />
                        {/* Pages read the current date/time, so they render at request time */}
                        <Suspense fallback={<div style={{ padding: '20px' }}><PageState error={null} /></div>}>
                            <RoutePermissionGuard>{children}</RoutePermissionGuard>
                        </Suspense>
                    </main>
                </div>
            </div>
            </CategoryProvider>
        </WorkspaceProvider>
        </AuthGuard>
    );
}
