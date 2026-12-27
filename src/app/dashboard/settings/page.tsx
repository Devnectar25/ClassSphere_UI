'use client';
import ExistingPage from './settings';

// Every academy type uses the real-data page; the sidebar and top bar supply the category's wording.
// Access (settings.write) is enforced for every role by RoutePermissionGuard in the dashboard layout.
export default function Page() {
    return <ExistingPage />;
}
