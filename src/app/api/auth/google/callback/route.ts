import { NextRequest, NextResponse } from 'next/server';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1';

export async function GET(req: NextRequest) {
    const code = req.nextUrl.searchParams.get('code');
    const state = req.nextUrl.searchParams.get('state');
    const err = req.nextUrl.searchParams.get('error');
    const noticesUrl = new URL('/dashboard/notices', req.nextUrl.origin);

    if (err || !code || !state) {
        noticesUrl.searchParams.set('googleError', err || 'Missing authorization code.');
        return NextResponse.redirect(noticesUrl);
    }

    try {
        const res = await fetch(`${API_BASE}/notices/google-meet`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'exchange', code, state }),
        });
        if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            noticesUrl.searchParams.set('googleError', body?.detail || 'Failed to connect Google Calendar.');
            return NextResponse.redirect(noticesUrl);
        }
        noticesUrl.searchParams.set('google', 'connected');
        return NextResponse.redirect(noticesUrl);
    } catch {
        noticesUrl.searchParams.set('googleError', 'Could not reach backend to complete Google OAuth.');
        return NextResponse.redirect(noticesUrl);
    }
}
