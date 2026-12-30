'use client';
import { Suspense } from 'react';
import FinancePage from './finance';

export default function Page() {
    return (
        <Suspense fallback={null}>
            <FinancePage />
        </Suspense>
    );
}
