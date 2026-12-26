'use client';

import React, { useState, useEffect } from 'react';
import Topbar from '@/components/Topbar';
import PageState from '@/components/PageState';
import { useLabels } from '@/academy-categories/labels';
import Modal from '@/components/Modal';
import CountryPhoneInput, { COUNTRIES, type CountryOption, validatePhoneNumber } from '@/components/CountryPhoneInput';
import FieldError from '@/components/FieldError';
import {
    Settings,
    Palette,
    CreditCard,
    Save,
    Upload,
    Check,
    AlertCircle,
    CheckCircle2,
    Loader2,
    Plus,
    Building,
    Clock,
} from 'lucide-react';
import { api, useApi, formatMoney } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useWorkspace, type Workspace } from '@/lib/workspace';

const tabs = [
    { id: 'general', label: 'General', icon: Settings },
    { id: 'branding', label: 'Branding', icon: Palette },
    { id: 'payments', label: 'Payments', icon: CreditCard },
];

/** Same rules as PUT /tenants (branding): colours are #RRGGBB, phone as the API's v.phone. */
const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
const MAX_IMAGE_BYTES = 512 * 1024;

/** Mirrors isValidMobile() behind the API's v.phone. */
function isValidMobile(phone: string) {
    if (!/^\+?[\d\s\-()]+$/.test(phone)) return false;
    const digits = phone.replace(/\D/g, '');
    const international = phone.startsWith('+');
    if (!international || digits.startsWith('91')) {
        let national = digits;
        if (international || (digits.length === 12 && digits.startsWith('91'))) national = digits.slice(2);
        else if (digits.length === 11 && digits.startsWith('0')) national = digits.slice(1);
        return /^[6-9]\d{9}$/.test(national) && !/^(\d)\1{9}$/.test(national);
    }
    return digits.length >= 7 && digits.length <= 15;
}

const colorError = (value: string, label: string) =>
    value.trim() && !HEX_COLOR.test(value.trim()) ? `${label} must be a hex colour like #1E3A8A.` : undefined;
const academyPhoneError = (value: string) =>
    value.trim() && !isValidMobile(value.trim()) ? 'Enter a valid contact number (10 digits starting 6–9, or with a country code).' : undefined;

function parsePhoneCountryAndNumber(rawPhone?: string): { country: CountryOption; number: string } {
    const defaultCountry = COUNTRIES.find(c => c.code === 'IN') || COUNTRIES[0];
    if (!rawPhone) return { country: defaultCountry, number: '' };
    const cleaned = rawPhone.trim();
    const sorted = [...COUNTRIES].sort((a, b) => b.dialCode.length - a.dialCode.length);
    for (const c of sorted) {
        if (cleaned.startsWith(c.dialCode)) {
            const digits = cleaned.slice(c.dialCode.length).replace(/\D/g, '');
            return { country: c, number: digits };
        }
    }
    const digits = cleaned.replace(/\D/g, '');
    return { country: defaultCountry, number: digits };
}

export default function SettingsPage() {
    const L = useLabels();
    const { workspace, reload } = useWorkspace();
    return (
        <>
            <Topbar title={L.settingsPageTitle} subtitle={L.settingsPageSubtitle} />
            <div className="page-body">
                {workspace ? <SettingsForm workspace={workspace} onSaved={reload} /> : <PageState error={null} />}
            </div>
        </>
    );
}

function SettingsForm({ workspace, onSaved }: { workspace: Workspace; onSaved: () => void }) {
    const org = workspace.organization;
    const [activeTab, setActiveTab] = useState('general');

    const session = useSession();
    const userRole = session?.session?.role;
    const isAdminOrFinance = Boolean(
        session?.user?.isPlatformAdmin ||
        userRole === 'TenantAdmin' ||
        userRole === 'PlatformAdmin' ||
        userRole === 'Finance'
    );

    // Late Fee Rules State
    const { data: rulesData, reload: reloadRules } = useApi<{
        tenantRule?: {
            ruleId: string;
            calcMethod: 'flat' | 'percent' | 'per_day';
            value: number;
            graceDays: number;
            capAmount: number | null;
            isActive: boolean;
        } | null;
        branchRules?: Array<{
            ruleId: string;
            branchId: string;
            branchName: string;
            calcMethod: 'flat' | 'percent' | 'per_day';
            value: number;
            graceDays: number;
            capAmount: number | null;
            isActive: boolean;
        }>;
    }>('/billing/late-fee-rules');

    const { data: branches } = useApi<Array<{ branchId: string; name: string }>>('/branches');

    const [ruleBranch, setRuleBranch] = useState<string>(''); // '' for academy default
    const [calcMethod, setCalcMethod] = useState<'flat' | 'percent' | 'per_day'>('flat');
    const [ruleValue, setRuleValue] = useState<string>('200');
    const [graceDays, setGraceDays] = useState<string>('5');
    const [capAmount, setCapAmount] = useState<string>('');
    const [ruleActive, setRuleActive] = useState<boolean>(true);
    const [savingRule, setSavingRule] = useState<boolean>(false);
    const [ruleNotice, setRuleNotice] = useState<string | null>(null);
    const [ruleError, setRuleError] = useState<string | null>(null);

    // Sync selected rule branch with fetched rules
    useEffect(() => {
        if (!rulesData) return;
        if (!ruleBranch) {
            // Academy default
            if (rulesData.tenantRule) {
                setCalcMethod(rulesData.tenantRule.calcMethod || 'flat');
                setRuleValue(String(rulesData.tenantRule.value ?? 200));
                setGraceDays(String(rulesData.tenantRule.graceDays ?? 5));
                setCapAmount(rulesData.tenantRule.capAmount !== null && rulesData.tenantRule.capAmount !== undefined ? String(rulesData.tenantRule.capAmount) : '');
                setRuleActive(rulesData.tenantRule.isActive ?? true);
            }
        } else {
            // Branch override
            const match = (rulesData.branchRules || []).find(b => b.branchId === ruleBranch);
            if (match) {
                setCalcMethod(match.calcMethod || 'flat');
                setRuleValue(String(match.value ?? 200));
                setGraceDays(String(match.graceDays ?? 5));
                setCapAmount(match.capAmount !== null && match.capAmount !== undefined ? String(match.capAmount) : '');
                setRuleActive(match.isActive ?? true);
            } else if (rulesData.tenantRule) {
                setCalcMethod(rulesData.tenantRule.calcMethod || 'flat');
                setRuleValue(String(rulesData.tenantRule.value ?? 200));
                setGraceDays(String(rulesData.tenantRule.graceDays ?? 5));
                setCapAmount(rulesData.tenantRule.capAmount !== null && rulesData.tenantRule.capAmount !== undefined ? String(rulesData.tenantRule.capAmount) : '');
                setRuleActive(true);
            }
        }
    }, [ruleBranch, rulesData]);

    const handleSaveRule = async (e: React.FormEvent) => {
        e.preventDefault();
        setRuleNotice(null);
        setRuleError(null);
        if (calcMethod === 'percent' && Number(ruleValue || 0) > 100) {
            setRuleError('A percentage late fee must be between 0 and 100.');
            return;
        }
        setSavingRule(true);
        try {
            await api('/billing/late-fee-rules', {
                method: 'PUT',
                body: JSON.stringify({
                    branchId: ruleBranch || null,
                    calcMethod,
                    value: Number(ruleValue || 0),
                    graceDays: Number(graceDays || 0),
                    capAmount: capAmount ? Number(capAmount) : null,
                    isActive: ruleActive,
                }),
            });
            setRuleNotice('Late fee rules updated successfully.');
            reloadRules();
        } catch (err) {
            setRuleError((err as Error).message);
        } finally {
            setSavingRule(false);
        }
    };

    // Registration stores the academy contact under settings.contact; later saves write settings.email / settings.phone
    const contact = (org.settings as { contact?: { email?: string; phone?: string } }).contact;
    const savedEmail = org.settings.email || contact?.email || '';
    const savedPhone = org.settings.phone || contact?.phone || '';
    const parsedPhone = parsePhoneCountryAndNumber(savedPhone);
    const initialCurrency = (typeof org.currency === 'string' && /^[A-Za-z]{3}$/.test(org.currency.trim()))
        ? org.currency.trim().toUpperCase()
        : 'INR';
    const [general, setGeneral] = useState({
        name: org.name,
        category: org.settings.category || org.academyType || '',
        email: savedEmail,
        city: org.settings.city ?? '',
        timezone: org.timezone,
        currency: initialCurrency,
    });
    const [phoneCountry, setPhoneCountry] = useState<CountryOption>(parsedPhone.country);
    const [phone, setPhone] = useState(parsedPhone.number);
    const [phoneError, setPhoneError] = useState('');
    const [phoneTouched, setPhoneTouched] = useState(false);

    const [showSaveConfirm, setShowSaveConfirm] = useState(false);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const [branding, setBranding] = useState({
        primaryColor: org.branding.primaryColor ?? '#1E3A8A',
        secondaryColor: org.branding.secondaryColor ?? '#0F172A',
        tagline: org.branding.tagline ?? '',
        logoUrl: org.branding.logoUrl ?? '',
        academyAddress: org.branding.academyAddress ?? org.settings.address ?? org.settings.city ?? '',
        academyPhone: org.branding.academyPhone ?? (savedPhone || ''),
        signatoryName: org.branding.signatoryName ?? '',
        signatoryDesignation: org.branding.signatoryDesignation ?? '',
        signatorySignatureUrl: org.branding.signatorySignatureUrl ?? '',
    });
    // As in the API, the contact number is checked only when it changes (older saved values never block a save)
    const [savedAcademyPhone] = useState(() => branding.academyPhone);
    const brandingPhoneError = branding.academyPhone.trim() !== savedAcademyPhone.trim() ? academyPhoneError(branding.academyPhone) : undefined;
    const [triggers, setTriggers] = useState(org.settings.notificationTriggers ?? []);
    const [status, setStatus] = useState<string | null>(null);

    // Logo is stored with the academy branding as a data URL (max 512 KB)
    const pickLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        // The file picker's accept filter can be bypassed ("All files"), so check the type as well
        if (!IMAGE_TYPES.includes(file.type)) {
            setStatus('Logo must be a PNG, JPG, WEBP or SVG image.');
            e.target.value = '';
            return;
        }
        if (file.size > MAX_IMAGE_BYTES) {
            setStatus('Logo must be 512 KB or smaller.');
            e.target.value = '';
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            setBranding(b => ({ ...b, logoUrl: String(reader.result) }));
            setStatus(null);
        };
        reader.readAsDataURL(file);
    };

    // Signature: same type and size checks as the logo (the API refuses anything else)
    const pickSignature = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!IMAGE_TYPES.includes(file.type)) {
            setStatus('Signatory signature must be a PNG, JPG, WEBP or SVG image.');
            e.target.value = '';
            return;
        }
        if (file.size > MAX_IMAGE_BYTES) {
            setStatus('Signatory signature must be 512 KB or smaller.');
            e.target.value = '';
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            setBranding(b => ({ ...b, signatorySignatureUrl: String(reader.result) }));
            setStatus(null);
        };
        reader.readAsDataURL(file);
    };

    const saveBranding = () => {
        const problem = colorError(branding.primaryColor, 'Primary colour') ?? colorError(branding.secondaryColor, 'Secondary colour')
            ?? brandingPhoneError;
        if (problem) {
            setStatus(problem);
            return;
        }
        const trimmed = { ...branding };
        for (const key of ['primaryColor', 'secondaryColor', 'tagline', 'academyAddress', 'academyPhone', 'signatoryName', 'signatoryDesignation'] as const) {
            trimmed[key] = trimmed[key].trim();
        }
        void save({ branding: trimmed });
    };

    const save = async (payload: object) => {
        setStatus('Saving…');
        try {
            await api('/tenants', { method: 'PUT', body: JSON.stringify(payload) });
            setStatus('Saved.');
            onSaved();
        } catch (err) {
            setStatus((err as Error).message);
        }
    };

    const handleSaveClick = (e: React.FormEvent) => {
        e.preventDefault();
        setFormError(null);
        setActionBanner(null);

        if (!general.name.trim()) {
            setFormError('Academy Name is required.');
            return;
        }
        if (general.name.trim().length < 2 || general.name.trim().length > 200) {
            setFormError('Academy Name must be 2 to 200 characters.');
            return;
        }
        // Saved as the academy type, a 50-character column
        if (general.category.trim().length > 50) {
            setFormError('Class Category must be 50 characters or fewer.');
            return;
        }
        // Copied into the primary branch's city (100 characters)
        if (general.city.trim().length > 100) {
            setFormError('City / Location must be 100 characters or fewer.');
            return;
        }

        if (general.email.trim() && !/^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(general.email.trim())) {
            setFormError('Please enter a valid email address.');
            return;
        }

        // Validate mobile phone with country-specific digits (10 digits for India starting with 6-9)
        setPhoneTouched(true);
        const pErr = validatePhoneNumber(phone, phoneCountry, true);
        if (pErr) {
            setPhoneError(pErr);
            setFormError(pErr);
            return;
        }

        setPhoneError('');
        setShowSaveConfirm(true);
    };

    const handleConfirmSave = async () => {
        setSaving(true);
        setFormError(null);
        try {
            const phoneDigits = phone.replace(/\D/g, '');
            const finalPhone = phoneDigits ? `${phoneCountry.dialCode} ${phoneDigits}`.trim() : '';

            await api('/tenants', {
                method: 'PUT',
                body: JSON.stringify({
                    name: general.name.trim(),
                    timezone: general.timezone,
                    currency: general.currency.toUpperCase(),
                    settings: {
                        category: general.category.trim(),
                        email: general.email.trim().toLowerCase(),
                        phone: finalPhone,
                        city: general.city.trim(),
                    },
                }),
            });

            setShowSaveConfirm(false);
            onSaved();
            setActionBanner({ type: 'success', text: 'Academy settings have been saved successfully!' });
        } catch (err) {
            setFormError((err as Error).message || 'Failed to save settings.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            {/* Horizontal Tabs */}
            <div className="tab-list" style={{ alignSelf: 'flex-start', flexWrap: 'wrap' }}>
                {tabs.map(tab => {
                    const isActive = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            onClick={() => {
                                setActiveTab(tab.id);
                                setStatus(null);
                                setFormError(null);
                                setActionBanner(null);
                            }}
                            className={`tab-trigger${isActive ? ' active' : ''}`}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '10px 20px',
                                fontSize: '13px',
                                fontWeight: isActive ? 700 : 500,
                                color: isActive ? 'var(--cs-primary)' : undefined,
                            }}
                        >
                            <tab.icon size={16} color={isActive ? 'var(--cs-primary)' : undefined} />
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {/* Content */}
            {activeTab === 'general' && (
                <div className="cs-card" style={{ padding: '24px' }}>
                    <div className="section-title" style={{ marginBottom: '4px' }}>General Settings</div>
                    <div className="section-subtitle" style={{ marginBottom: '24px' }}>
                        Your academy&apos;s basic profile, contact information and configuration
                    </div>

                    {actionBanner && (
                        <div
                            style={{
                                marginBottom: '20px',
                                padding: '12px 16px',
                                borderRadius: '8px',
                                background: actionBanner.type === 'success' ? '#ECFDF5' : '#FEF2F2',
                                border: `1px solid ${actionBanner.type === 'success' ? '#A7F3D0' : '#FCA5A5'}`,
                                color: actionBanner.type === 'success' ? '#065F46' : '#991B1B',
                                fontSize: '13px',
                                fontWeight: 500,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {actionBanner.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                                <span>{actionBanner.text}</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setActionBanner(null)}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: '0 4px', fontSize: '14px' }}
                            >
                                ✕
                            </button>
                        </div>
                    )}

                    {formError && !showSaveConfirm && (
                        <div
                            style={{
                                marginBottom: '20px',
                                padding: '12px 16px',
                                borderRadius: '8px',
                                background: '#FEF2F2',
                                border: '1px solid #FECACA',
                                color: '#B91C1C',
                                fontSize: '13px',
                                fontWeight: 500,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                            }}
                        >
                            <AlertCircle size={16} style={{ flexShrink: 0 }} />
                            <span>{formError}</span>
                        </div>
                    )}

                    <form onSubmit={handleSaveClick} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '18px', maxWidth: '560px' }}>
                        <div>
                            <label className="cs-label">
                                Academy Name <span style={{ color: '#EF4444' }}>*</span>
                            </label>
                            <input
                                className="cs-input"
                                required
                                minLength={2}
                                maxLength={200}
                                placeholder="Academy Name"
                                value={general.name}
                                onChange={e => setGeneral({ ...general, name: e.target.value })}
                            />
                        </div>

                        <div>
                            <label className="cs-label">Class Category</label>
                            <input
                                className="cs-input"
                                maxLength={50}
                                placeholder="e.g. Dance Academy, Music, Test Prep"
                                value={general.category}
                                onChange={e => setGeneral({ ...general, category: e.target.value })}
                            />
                        </div>

                        <div>
                            <label className="cs-label">Email Address</label>
                            <input
                                className="cs-input"
                                type="email"
                                maxLength={254}
                                placeholder="academy@example.com"
                                value={general.email}
                                onChange={e => setGeneral({ ...general, email: e.target.value })}
                            />
                        </div>

                        <div>
                            <label className="cs-label">
                                Mobile Number <span style={{ color: '#EF4444' }}>*</span>
                            </label>
                            <CountryPhoneInput
                                value={phone}
                                selectedCountry={phoneCountry}
                                onCountryChange={country => {
                                    setPhoneCountry(country);
                                    if (phoneTouched) {
                                        setPhoneError(validatePhoneNumber(phone, country, true));
                                    }
                                }}
                                onChange={(val: string, country: CountryOption) => {
                                    setPhone(val);
                                    if (country) setPhoneCountry(country);
                                    if (phoneTouched) {
                                        setPhoneError(validatePhoneNumber(val, country || phoneCountry, true));
                                    }
                                }}
                                onBlur={() => {
                                    setPhoneTouched(true);
                                    setPhoneError(validatePhoneNumber(phone, phoneCountry, true));
                                }}
                                touched={phoneTouched}
                                error={phoneError}
                                required={true}
                                placeholder="10-digit mobile number"
                            />
                        </div>

                        <div>
                            <label className="cs-label">City / Location</label>
                            <input
                                className="cs-input"
                                maxLength={100}
                                placeholder="e.g. Pune, Mumbai, Dhule"
                                value={general.city}
                                onChange={e => setGeneral({ ...general, city: e.target.value })}
                            />
                        </div>

                        <div style={{ marginTop: '8px' }}>
                            <button
                                type="submit"
                                className="btn-primary"
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    height: '38px',
                                    padding: '0 20px',
                                    fontSize: '13px',
                                    fontWeight: 600,
                                    borderRadius: '8px',
                                    cursor: 'pointer',
                                }}
                            >
                                <Save size={15} /> Save Changes
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Save Changes Confirmation Popup Modal */}
            {showSaveConfirm && (
                <Modal
                    title="Confirm Save Changes"
                    onClose={() => !saving && setShowSaveConfirm(false)}
                    maxWidth="520px"
                >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '12px',
                                padding: '12px 16px',
                                background: 'var(--cs-surface-2)',
                                borderRadius: '10px',
                                border: '1px solid var(--cs-border)',
                            }}
                        >
                            <div
                                style={{
                                    width: 40,
                                    height: 40,
                                    borderRadius: '10px',
                                    background: 'rgba(79, 70, 229, 0.12)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                }}
                            >
                                <Save size={20} color="var(--cs-primary)" />
                            </div>
                            <div>
                                <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--cs-text-primary)' }}>
                                    Update Academy Profile
                                </div>
                                <div style={{ fontSize: '12px', color: 'var(--cs-text-muted)', marginTop: '2px' }}>
                                    Review the updated profile details below before applying changes.
                                </div>
                            </div>
                        </div>

                        {formError && (
                            <div
                                style={{
                                    padding: '10px 14px',
                                    borderRadius: '8px',
                                    background: '#FEF2F2',
                                    border: '1px solid #FECACA',
                                    color: '#B91C1C',
                                    fontSize: '13px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                }}
                            >
                                <AlertCircle size={16} />
                                <span>{formError}</span>
                            </div>
                        )}

                        <div
                            style={{
                                background: 'var(--cs-surface)',
                                border: '1px solid var(--cs-border)',
                                borderRadius: '10px',
                                padding: '14px',
                                fontSize: '13px',
                                display: 'grid',
                                gridTemplateColumns: '130px 1fr',
                                rowGap: '10px',
                            }}
                        >
                            <span style={{ color: 'var(--cs-text-muted)' }}>Academy Name:</span>
                            <span style={{ fontWeight: 600 }}>{general.name}</span>

                            <span style={{ color: 'var(--cs-text-muted)' }}>Class Category:</span>
                            <span>{general.category || '—'}</span>

                            <span style={{ color: 'var(--cs-text-muted)' }}>Email Address:</span>
                            <span>{general.email || '—'}</span>

                            <span style={{ color: 'var(--cs-text-muted)' }}>Mobile Number:</span>
                            <span style={{ fontWeight: 600, color: 'var(--cs-primary)', fontFamily: 'monospace' }}>
                                {phoneCountry.flag} {phoneCountry.dialCode} {phone}
                            </span>

                            <span style={{ color: 'var(--cs-text-muted)' }}>City / Location:</span>
                            <span>{general.city || '—'}</span>
                        </div>

                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'flex-end',
                                gap: '10px',
                                paddingTop: '10px',
                                borderTop: '1px solid var(--cs-border)',
                            }}
                        >
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setShowSaveConfirm(false)}
                                disabled={saving}
                                style={{ height: '36px', padding: '0 16px', fontSize: '13px' }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="btn-primary"
                                onClick={handleConfirmSave}
                                disabled={saving}
                                style={{
                                    height: '36px',
                                    padding: '0 18px',
                                    fontSize: '13px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                }}
                            >
                                {saving ? (
                                    <>
                                        <Loader2 size={14} className="spin" /> Saving Changes…
                                    </>
                                ) : (
                                    <>
                                        <Check size={14} /> Confirm & Save
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </Modal>
            )}

            {activeTab === 'branding' && (
                <div className="cs-card" style={{ padding: '20px' }}>
                    <div className="section-title" style={{ marginBottom: '4px' }}>Branding</div>
                    <div className="section-subtitle" style={{ marginBottom: '24px' }}>
                        Your logo and colors appear on the parent portal and academy workspace
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', maxWidth: '560px' }}>
                        <div>
                            <label className="cs-label">Academy Logo</label>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                                <div
                                    style={{
                                        width: 96,
                                        height: 96,
                                        borderRadius: '12px',
                                        border: '2px dashed var(--cs-border)',
                                        background: 'var(--cs-surface-2)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        overflow: 'hidden',
                                        flexShrink: 0,
                                    }}
                                >
                                    {branding.logoUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={branding.logoUrl} alt="Academy logo" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                                    ) : (
                                        <span style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}>No logo</span>
                                    )}
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                    <label className="btn-secondary" style={{ fontSize: '13px', cursor: 'pointer' }}>
                                        <Upload size={14} /> Upload logo
                                        <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" style={{ display: 'none' }} onChange={pickLogo} />
                                    </label>
                                    {branding.logoUrl && (
                                        <button className="btn-ghost" style={{ fontSize: '12px' }} onClick={() => setBranding({ ...branding, logoUrl: '' })}>
                                            Remove logo
                                        </button>
                                    )}
                                    <span style={{ fontSize: '11px', color: 'var(--cs-text-muted)' }}>PNG, JPG, WEBP or SVG, up to 512 KB</span>
                                </div>
                            </div>
                        </div>
                        <div style={{ paddingTop: '10px', borderTop: '1px solid var(--cs-border)' }}>
                            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--cs-text-primary)', marginBottom: '10px' }}>
                                Student ID Card &amp; Signatory Details
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '14px' }}>
                                <div>
                                    <label className="cs-label">Primary Color</label>
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                        <input type="color" value={branding.primaryColor || '#1E3A8A'} onChange={e => setBranding({ ...branding, primaryColor: e.target.value })} />
                                        <input className="cs-input" maxLength={7} value={branding.primaryColor} onChange={e => setBranding({ ...branding, primaryColor: e.target.value })} />
                                    </div>
                                    <FieldError message={colorError(branding.primaryColor, 'Primary colour')} />
                                </div>
                                <div>
                                    <label className="cs-label">Secondary Color</label>
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                        <input type="color" value={branding.secondaryColor || '#0F172A'} onChange={e => setBranding({ ...branding, secondaryColor: e.target.value })} />
                                        <input className="cs-input" maxLength={7} value={branding.secondaryColor} onChange={e => setBranding({ ...branding, secondaryColor: e.target.value })} />
                                    </div>
                                    <FieldError message={colorError(branding.secondaryColor, 'Secondary colour')} />
                                </div>
                            </div>
                            <div style={{ marginBottom: '14px' }}>
                                <label className="cs-label">Academy Tagline</label>
                                <input className="cs-input" maxLength={150} value={branding.tagline} onChange={e => setBranding({ ...branding, tagline: e.target.value })} />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                                <div>
                                    <label className="cs-label">Academy Address (ID Card Back)</label>
                                    <input className="cs-input" maxLength={300} placeholder="e.g. 2nd Floor, MG Road, Pune" value={branding.academyAddress} onChange={e => setBranding({ ...branding, academyAddress: e.target.value })} />
                                </div>
                                <div>
                                    <label className="cs-label">Academy Contact Number</label>
                                    <input className="cs-input" maxLength={20} placeholder="e.g. +91 98765 43210" value={branding.academyPhone} onChange={e => setBranding({ ...branding, academyPhone: e.target.value })} />
                                    <FieldError message={brandingPhoneError} />
                                </div>
                                <div>
                                    <label className="cs-label">Authorized Signatory Name</label>
                                    <input className="cs-input" maxLength={100} placeholder="e.g. Dr. Ananya Kulkarni" value={branding.signatoryName} onChange={e => setBranding({ ...branding, signatoryName: e.target.value })} />
                                </div>
                                <div>
                                    <label className="cs-label">Signatory Designation</label>
                                    <input className="cs-input" maxLength={100} placeholder="e.g. Principal / Director" value={branding.signatoryDesignation} onChange={e => setBranding({ ...branding, signatoryDesignation: e.target.value })} />
                                </div>
                            </div>
                            <div style={{ marginTop: '14px' }}>
                                <label className="cs-label">Authorized Signatory Signature (Optional)</label>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                    {branding.signatorySignatureUrl && (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={branding.signatorySignatureUrl} alt="Signatory signature" style={{ height: 40, maxWidth: 140, objectFit: 'contain', border: '1px solid var(--cs-border)', borderRadius: '6px', padding: '2px 6px', background: '#fff' }} />
                                    )}
                                    <label className="btn-secondary" style={{ fontSize: '12px', cursor: 'pointer' }}>
                                        <Upload size={13} /> Upload signature
                                        <input
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                            style={{ display: 'none' }}
                                            onChange={pickSignature}
                                        />
                                    </label>
                                    {branding.signatorySignatureUrl && (
                                        <button type="button" className="btn-ghost" style={{ fontSize: '12px' }} onClick={() => setBranding({ ...branding, signatorySignatureUrl: '' })}>
                                            Remove
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                        <SaveButton status={status} label="Save Branding" onClick={saveBranding} />
                    </div>
                </div>
            )}

            {activeTab === 'payments' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                    {/* Late Fee Rules Section (Admin / Finance only) */}
                    <div className="cs-card" style={{ padding: '24px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '6px' }}>
                            <div className="section-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Clock size={18} color="#6C63FF" /> Late Fee Rules & Overdue Policy
                            </div>
                            <span className="badge badge-primary" style={{ fontSize: '11px' }}>
                                Admin & Finance
                            </span>
                        </div>
                        <div className="section-subtitle" style={{ marginBottom: '20px' }}>
                            Configure automated late fee rules, grace periods, maximum charge caps, and optional branch overrides.
                        </div>

                        {!isAdminOrFinance ? (
                            <div className="alert alert-warning" style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <AlertCircle size={16} /> Only academy administrators and finance managers can configure late fee rules.
                            </div>
                        ) : (
                            <form onSubmit={handleSaveRule} style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '640px' }}>
                                {ruleNotice && (
                                    <div className="alert alert-success" style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <CheckCircle2 size={16} /> {ruleNotice}
                                    </div>
                                )}
                                {ruleError && (
                                    <div className="alert alert-danger" style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <AlertCircle size={16} /> {ruleError}
                                    </div>
                                )}

                                {/* Branch Scope */}
                                <div>
                                    <label className="cs-label">Scope / Branch Target</label>
                                    <select
                                        className="cs-input"
                                        value={ruleBranch}
                                        onChange={e => setRuleBranch(e.target.value)}
                                        style={{ height: '38px' }}
                                    >
                                        <option value="">Academy Default (All Branches)</option>
                                        {(branches || []).map(b => (
                                            <option key={b.branchId} value={b.branchId}>
                                                Branch Override: {b.name}
                                            </option>
                                        ))}
                                    </select>
                                    <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)', marginTop: '4px' }}>
                                        {ruleBranch
                                            ? 'Configuring specific rule override for this branch. Invoices for other branches follow Academy Default.'
                                            : 'This default rule applies to all academy branches unless explicitly overridden.'}
                                    </div>
                                </div>

                                {/* Active Toggle */}
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--cs-surface-2)', padding: '12px 16px', borderRadius: '10px', border: '1px solid var(--cs-border)' }}>
                                    <div>
                                        <div style={{ fontWeight: 600, fontSize: '13px' }}>Rule Status</div>
                                        <div style={{ fontSize: '11.5px', color: 'var(--cs-text-muted)' }}>Enable or disable automated late fees for this scope</div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setRuleActive(!ruleActive)}
                                        style={{
                                            width: 44,
                                            height: 24,
                                            borderRadius: '12px',
                                            border: 'none',
                                            background: ruleActive ? '#10B981' : 'var(--cs-surface-3)',
                                            cursor: 'pointer',
                                            position: 'relative',
                                        }}
                                    >
                                        <div
                                            style={{
                                                position: 'absolute',
                                                top: 2,
                                                left: ruleActive ? 22 : 2,
                                                width: 20,
                                                height: 20,
                                                borderRadius: '50%',
                                                background: 'white',
                                                transition: 'left 0.2s',
                                            }}
                                        />
                                    </button>
                                </div>

                                {/* Calculation Method */}
                                <div>
                                    <label className="cs-label">Calculation Method *</label>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                                        {[
                                            { id: 'flat', label: 'Flat Fee', desc: 'Fixed one-time charge once overdue' },
                                            { id: 'percent', label: 'Percentage (%)', desc: 'Percent of original tuition fee' },
                                            { id: 'per_day', label: 'Daily Fee', desc: 'Per overdue day past grace period' },
                                        ].map(m => (
                                            <div
                                                key={m.id}
                                                onClick={() => setCalcMethod(m.id as 'flat' | 'percent' | 'per_day')}
                                                style={{
                                                    padding: '12px',
                                                    borderRadius: '8px',
                                                    border: calcMethod === m.id ? '2px solid #6C63FF' : '1px solid var(--cs-border)',
                                                    background: calcMethod === m.id ? 'rgba(108, 99, 255, 0.05)' : 'var(--cs-surface-2)',
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                <div style={{ fontWeight: 600, fontSize: '13px', color: calcMethod === m.id ? '#6C63FF' : 'var(--cs-text-primary)' }}>
                                                    {m.label}
                                                </div>
                                                <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '2px' }}>
                                                    {m.desc}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Values and Grace Days */}
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                                    <div>
                                        <label className="cs-label">
                                            {calcMethod === 'percent' ? 'Rate Percentage (%) *' : calcMethod === 'per_day' ? 'Fee Per Day (Amount) *' : 'Flat Amount *'}
                                        </label>
                                        <input
                                            className="cs-input"
                                            type="number"
                                            min="0"
                                            max={calcMethod === 'percent' ? '100' : undefined}
                                            step={calcMethod === 'percent' ? '0.1' : '1'}
                                            required
                                            value={ruleValue}
                                            onChange={e => setRuleValue(e.target.value)}
                                            placeholder={calcMethod === 'percent' ? 'e.g. 5' : 'e.g. 200'}
                                        />
                                    </div>

                                    <div>
                                        <label className="cs-label">Grace Period (Days) *</label>
                                        <input
                                            className="cs-input"
                                            type="number"
                                            min="0"
                                            step="1"
                                            required
                                            value={graceDays}
                                            onChange={e => setGraceDays(e.target.value)}
                                            placeholder="e.g. 5"
                                        />
                                        <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '2px' }}>
                                            Days past due before late fees apply
                                        </div>
                                    </div>
                                </div>

                                {/* Cap Amount */}
                                <div>
                                    <label className="cs-label">Maximum Late Fee Cap (Optional)</label>
                                    <input
                                        className="cs-input"
                                        type="number"
                                        min="0"
                                        step="1"
                                        value={capAmount}
                                        onChange={e => setCapAmount(e.target.value)}
                                        placeholder="e.g. 1000 (leave empty for no cap limit)"
                                    />
                                    <div style={{ fontSize: '11px', color: 'var(--cs-text-muted)', marginTop: '2px' }}>
                                        Late fees will never exceed this threshold for any single invoice
                                    </div>
                                </div>

                                <div style={{ paddingTop: '8px' }}>
                                    <button
                                        type="submit"
                                        className="btn-primary"
                                        disabled={savingRule}
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        {savingRule ? (
                                            <>
                                                <Loader2 size={14} className="spin" /> Saving Rules…
                                            </>
                                        ) : (
                                            <>
                                                <Save size={14} /> Save Late Fee Rule
                                            </>
                                        )}
                                    </button>
                                </div>
                            </form>
                        )}

                        {/* Active Branch Overrides Overview */}
                        {rulesData?.branchRules && rulesData.branchRules.length > 0 && (
                            <div style={{ marginTop: '32px', paddingTop: '20px', borderTop: '1px solid var(--cs-border)' }}>
                                <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '8px' }}>Configured Branch Overrides</div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                    {rulesData.branchRules.map(b => (
                                        <div
                                            key={b.ruleId}
                                            style={{
                                                background: 'var(--cs-surface-2)',
                                                border: '1px solid var(--cs-border)',
                                                borderRadius: '8px',
                                                padding: '10px 14px',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                            }}
                                        >
                                            <div>
                                                <span style={{ fontWeight: 600, fontSize: '13px' }}>{b.branchName}</span>
                                                <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)', marginLeft: '10px' }}>
                                                    Method: <strong>{b.calcMethod}</strong> • Value: <strong>{b.value}{b.calcMethod === 'percent' ? '%' : ''}</strong> • Grace: <strong>{b.graceDays}d</strong> {b.capAmount ? `• Cap: ${b.capAmount}` : ''}
                                                </span>
                                            </div>
                                            <span className={`badge ${b.isActive ? 'badge-success' : 'badge-secondary'}`}>
                                                {b.isActive ? 'Active' : 'Disabled'}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

        </>
    );
}

function SaveButton({ status, label, onClick }: { status: string | null; label: string; onClick: () => void }) {
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '8px' }}>
            <button className="btn-primary" onClick={onClick}>
                <Save size={15} /> {label}
            </button>
            {status && <span style={{ fontSize: '13px', color: 'var(--cs-text-muted)' }}>{status}</span>}
        </div>
    );
}
