'use client';
import Swal from 'sweetalert2';

/** SweetAlert2 styled with the app's own buttons and font, used in place of window.confirm / prompt / alert. */
const AppSwal = Swal.mixin({
    buttonsStyling: false,
    reverseButtons: true,
    customClass: {
        // Above every app modal (they use z-index 9999), so a confirmation opened from a modal is clickable (QA S-001)
        container: 'cs-swal-container',
        popup: 'cs-swal-popup',
        confirmButton: 'btn-primary',
        cancelButton: 'btn-secondary',
        actions: 'cs-swal-actions',
    },
});

/** Asks a yes/no question; resolves true only when the user confirms. */
export async function confirmDialog(title: string, text?: string, confirmText = 'Confirm', options: { icon?: 'question' | 'warning' | 'info'; cancelText?: string } = {}) {
    const result = await AppSwal.fire({
        icon: options.icon ?? 'question', title, text, showCancelButton: true,
        confirmButtonText: confirmText, cancelButtonText: options.cancelText ?? 'Cancel', focusCancel: options.icon === 'warning',
    });
    return result.isConfirmed;
}

/** Shows a short success message that closes by itself. */
export async function successDialog(title: string, text?: string) {
    await AppSwal.fire({ icon: 'success', title, text, timer: 2200, timerProgressBar: true, showConfirmButton: false });
}

/** Asks for a line of text; resolves the trimmed value, or null when cancelled or left empty. */
export async function promptDialog(title: string, placeholder?: string, confirmText = 'Save', maxLength = 500) {
    const result = await AppSwal.fire({
        title, input: 'text', inputPlaceholder: placeholder, showCancelButton: true, confirmButtonText: confirmText, inputAttributes: { maxlength: String(maxLength) },
        inputValidator: (value: string | null | undefined) => (!String(value || '').trim() ? 'Please enter a value.' : String(value).trim().length > maxLength ? `Use at most ${maxLength} characters.` : null),
    });
    return result.isConfirmed ? String(result.value).trim() : null;
}

/** Shows an error message with a single OK button. */
export async function errorDialog(text: string, title = 'Something went wrong') {
    await AppSwal.fire({ icon: 'error', title, text, confirmButtonText: 'OK' });
}
