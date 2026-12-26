'use client';

import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * Opens a notification's record: on a page opened with ?focus=<id> it waits for the row or card marked
 * data-focus-id="<id>" (lists load after the page), scrolls it into view and highlights it for a few seconds.
 * A record that is not on the current page (another page of the list, filtered out) is simply not highlighted.
 */
export default function FocusHighlighter() {
    const pathname = usePathname();
    const focusId = useSearchParams().get('focus');

    useEffect(() => {
        if (!focusId) return;
        let tries = 0;
        let restore: (() => void) | null = null;
        let clearTimer: ReturnType<typeof setTimeout> | null = null;
        const timer = setInterval(() => {
            tries += 1;
            const el = document.querySelector<HTMLElement>(`[data-focus-id="${CSS.escape(focusId)}"]`);
            if (!el && tries < 40) return;
            clearInterval(timer);
            if (!el) return;
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const { outline, outlineOffset, boxShadow, transition } = el.style;
            el.style.transition = 'box-shadow 0.3s ease, outline-color 0.3s ease';
            el.style.outline = '2px solid #6C63FF';
            el.style.outlineOffset = '2px';
            el.style.boxShadow = '0 0 0 6px rgba(108, 99, 255, 0.15)';
            restore = () => Object.assign(el.style, { outline, outlineOffset, boxShadow, transition });
            clearTimer = setTimeout(() => { restore?.(); restore = null; }, 3500);
        }, 250);
        return () => {
            clearInterval(timer);
            if (clearTimer) clearTimeout(clearTimer);
            restore?.();
        };
    }, [pathname, focusId]);

    return null;
}
