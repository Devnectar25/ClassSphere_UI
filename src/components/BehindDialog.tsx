'use client';
import { memo } from 'react';

/**
 * The page behind a dialog. While `paused` (a dialog covers it) it is not drawn again, so typing or choosing in the
 * dialog's form only redraws the form; it catches up with every change as soon as the dialog closes.
 * `render` must not call hooks.
 */
const BehindDialog = memo(
    function BehindDialog({ render }: { paused: boolean; render: () => React.ReactNode }) {
        return <>{render()}</>;
    },
    (_, next) => next.paused,
);
export default BehindDialog;
