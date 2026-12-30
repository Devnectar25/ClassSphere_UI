import { useEffect, useRef } from 'react';

/** How long a pop-up stays after its email was sent, so the "Email sent" message can be read. */
export const AUTO_CLOSE_MS = 3500;

/**
 * Closes a pop-up a few seconds after `done` turns true (e.g. its email was sent).
 * Closing it by hand first cancels the timer; a new `onClose` from a re-render does not restart it.
 */
export function useAutoClose(done: boolean, onClose: () => void, ms = AUTO_CLOSE_MS) {
    const close = useRef(onClose);
    useEffect(() => { close.current = onClose; }, [onClose]);
    useEffect(() => {
        if (!done) return;
        const timer = setTimeout(() => close.current(), ms);
        return () => clearTimeout(timer);
    }, [done, ms]);
}
