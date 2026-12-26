// Parent form rules, the same as the API (ClassSphere_api/src/lib/api/validate.ts and /guardians), shared by the add, edit and import forms
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/;
const NAME_REGEX = /^[a-zA-Z\s'-]+$/;
export const RELATIONSHIPS = ['Mother', 'Father', 'Guardian', 'Grandparent', 'Other'];

export function emailProblem(value: string): string {
    const email = value.trim();
    if (!email) return 'Email is required.';
    if (email.length > 254 || email.split('@')[0].length > 64 || email.includes('..') || !EMAIL_REGEX.test(email)) return 'Please enter a valid email address.';
    return '';
}

export function nameProblem(value: string, label: string): string {
    const name = value.trim();
    if (!name) return `${label} is required.`;
    if (name.length > 100) return `${label} must be 100 characters or fewer.`;
    if (name.length < 2 || !NAME_REGEX.test(name)) return `${label} must be at least 2 characters and contain only letters.`;
    return '';
}

/** Mobile numbers as the API takes them: Indian 10 digits starting 6–9 (optionally +91), other +country numbers 7–15 digits. */
export function mobileProblem(phone: string): string {
    if (!/^\+?[\d\s\-()]+$/.test(phone)) return 'Enter a valid phone number.';
    const digits = phone.replace(/\D/g, '');
    if (!phone.startsWith('+') || digits.startsWith('91')) {
        let national = digits;
        if (phone.startsWith('+') || (digits.length === 12 && digits.startsWith('91'))) national = digits.slice(2);
        else if (digits.length === 11 && digits.startsWith('0')) national = digits.slice(1);
        return /^[6-9]\d{9}$/.test(national) && !/^(\d)\1{9}$/.test(national) ? '' : 'Enter a valid 10-digit mobile number starting with 6–9.';
    }
    return digits.length >= 7 && digits.length <= 15 ? '' : 'Enter a valid phone number with its country code.';
}

/** The portal password policy of the API (passwordProblem in validate.ts). */
export function passwordProblem(password: string): string {
    if (password.length < 8 || password.length > 64) return 'Password must be 8 to 64 characters.';
    if (/\s/.test(password)) return 'Password cannot contain spaces.';
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^a-zA-Z0-9\s]/.test(password)) {
        return 'Password must include an uppercase letter, a lowercase letter, a number and a special character.';
    }
    return '';
}

export const fieldErrorStyle = { color: 'var(--cs-danger)', fontSize: '12px', marginTop: '4px' } as const;
