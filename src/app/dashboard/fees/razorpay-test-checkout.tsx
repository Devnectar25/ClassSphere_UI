'use client';
/**
 * Razorpay checkout in TEST MODE for the Dues page (no keys, no network, no money moves).
 * It walks through what a real checkout does: AutoPay first asks the payer to approve an e-mandate, then the payment is
 * taken. On success it returns test ids (order_TEST_…, pay_TEST_…, sub_TEST_…) that are recorded with the payment.
 * The server refuses these ids in production, and the option is only offered outside production.
 */
import { useState } from 'react';
import { CheckCircle2, CreditCard, Landmark, Loader2, Lock, Repeat, Smartphone, X, XCircle } from 'lucide-react';
import { formatMoney } from '@/lib/api';

export interface TestGatewayResult { orderId: string; paymentId: string; mandateId: string | null; instrument: string }

/** Test checkout is a development aid only. */
export const RAZORPAY_TEST_ENABLED = process.env.NODE_ENV !== 'production';

const testId = (prefix: string) => `${prefix}_TEST_${Math.random().toString(36).slice(2, 10).toUpperCase()}${Date.now().toString(36).slice(-4).toUpperCase()}`;

type Method = 'upi' | 'card' | 'netbanking';
const METHODS: Array<{ key: Method; label: string; icon: typeof Smartphone }> = [
    { key: 'upi', label: 'UPI', icon: Smartphone },
    { key: 'card', label: 'Card', icon: CreditCard },
    { key: 'netbanking', label: 'Netbanking', icon: Landmark },
];
const BANKS = ['HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Axis Bank', 'Kotak Mahindra Bank'];

export default function RazorpayTestCheckout({ amount, currency, academyName, payerName, description, autopay, onSuccess, onClose, doneLabel = 'Record payment & issue receipt' }: {
    amount: number;
    currency: string;
    academyName: string;
    payerName: string;
    description: string;
    autopay: boolean;
    onSuccess: (r: TestGatewayResult) => void;
    onClose: () => void;
    /** Text of the button after a successful payment */
    doneLabel?: string;
}) {
    const [step, setStep] = useState<'mandate' | 'pay' | 'processing' | 'done' | 'failed'>(autopay ? 'mandate' : 'pay');
    const [method, setMethod] = useState<Method>('upi');
    const [vpa, setVpa] = useState('success@razorpay');
    const [bank, setBank] = useState(BANKS[0]);
    const [mandateId, setMandateId] = useState<string | null>(null);
    const [result, setResult] = useState<TestGatewayResult | null>(null);
    const money = formatMoney(amount, currency, 2);
    const instrument = method === 'upi' ? `UPI ${vpa}` : method === 'card' ? 'Card •••• 1111 (Visa, test)' : `Netbanking ${bank}`;

    const run = (fail: boolean) => {
        setStep('processing');
        setTimeout(() => {
            if (fail) { setStep('failed'); return; }
            const r = { orderId: testId('order'), paymentId: testId('pay'), mandateId, instrument };
            setResult(r);
            setStep('done');
        }, 1300);
    };
    const approveMandate = () => {
        setStep('processing');
        setTimeout(() => { setMandateId(testId('sub')); setStep('pay'); }, 1000);
    };

    const tab = (m: typeof METHODS[number]) => {
        const Icon = m.icon;
        const active = method === m.key;
        return (
            <button key={m.key} type="button" onClick={() => setMethod(m.key)}
                style={{ flex: 1, padding: '10px 6px', borderRadius: '10px', border: `1.5px solid ${active ? '#2563EB' : '#E2E8F0'}`, background: active ? '#EFF6FF' : '#fff',
                    color: active ? '#1D4ED8' : '#334155', fontSize: '12.5px', fontWeight: 600, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                <Icon size={18} /> {m.label}
            </button>
        );
    };

    return (
        <div role="dialog" aria-modal="true" aria-label="Razorpay test checkout"
            style={{ position: 'fixed', inset: 0, zIndex: 10060, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
            <div style={{ width: '100%', maxWidth: '400px', background: '#fff', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 30px 60px -20px rgba(15,23,42,0.5)' }}>
                {/* Header */}
                <div style={{ background: 'linear-gradient(135deg, #0B1E3F, #1E40AF)', color: '#fff', padding: '16px 18px', position: 'relative' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', opacity: 0.85 }}>
                        <span style={{ fontWeight: 800, letterSpacing: '.02em' }}>Razorpay</span>
                        <span style={{ background: '#F59E0B', color: '#1F2937', fontWeight: 800, fontSize: '10px', padding: '2px 7px', borderRadius: '999px', letterSpacing: '.06em' }}>TEST MODE</span>
                    </div>
                    <div style={{ fontSize: '16px', fontWeight: 700, marginTop: '8px' }}>{academyName}</div>
                    <div style={{ fontSize: '12px', opacity: 0.8, marginTop: '2px' }}>{description}</div>
                    <div style={{ fontSize: '24px', fontWeight: 800, marginTop: '10px' }}>{money}</div>
                    {step !== 'processing' && step !== 'done' && (
                        <button type="button" onClick={onClose} aria-label="Close checkout"
                            style={{ position: 'absolute', top: 12, right: 12, background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: '8px', color: '#fff', padding: '4px', cursor: 'pointer' }}>
                            <X size={16} />
                        </button>
                    )}
                </div>

                <div style={{ padding: '18px' }}>
                    {step === 'mandate' && (
                        <>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 700, color: '#0F172A' }}><Repeat size={16} color="#2563EB" /> Approve AutoPay mandate</div>
                            <p style={{ fontSize: '12.5px', color: '#475569', margin: '6px 0 12px', lineHeight: 1.5 }}>
                                {payerName} authorises {academyName} to collect fee installments automatically, up to the amount below, on each due date.
                            </p>
                            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '10px 12px', fontSize: '12.5px', display: 'grid', gap: '6px' }}>
                                <Row label="Maximum per debit" value={money} />
                                <Row label="Frequency" value="As per installment schedule" />
                                <Row label="Valid until" value="Fee fully paid or cancelled" />
                                <Row label="Mandate type" value="UPI AutoPay (test)" />
                            </div>
                            <button type="button" className="btn-primary" onClick={approveMandate} style={{ width: '100%', justifyContent: 'center', marginTop: '14px', height: '42px' }}>
                                Approve mandate
                            </button>
                        </>
                    )}

                    {step === 'pay' && (
                        <>
                            {mandateId && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#047857', background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: '8px', padding: '7px 10px', marginBottom: '12px' }}>
                                    <CheckCircle2 size={14} /> AutoPay mandate approved · <span style={{ fontFamily: 'monospace' }}>{mandateId}</span>
                                </div>
                            )}
                            <div style={{ fontSize: '12px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: '8px' }}>Pay with</div>
                            <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>{METHODS.map(tab)}</div>
                            {method === 'upi' && (
                                <label style={{ display: 'block', fontSize: '12px', color: '#475569' }}>UPI ID
                                    <input className="cs-input" value={vpa} onChange={e => setVpa(e.target.value)} style={{ width: '100%', marginTop: '4px' }} />
                                    <span style={{ fontSize: '11px', color: '#94A3B8' }}>Test id: success@razorpay</span>
                                </label>
                            )}
                            {method === 'card' && (
                                <div style={{ display: 'grid', gap: '8px', fontSize: '12px', color: '#475569' }}>
                                    <label>Card number<input className="cs-input" readOnly value="4111 1111 1111 1111" style={{ width: '100%', marginTop: '4px' }} /></label>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                                        <label>Expiry<input className="cs-input" readOnly value="12 / 30" style={{ width: '100%', marginTop: '4px' }} /></label>
                                        <label>CVV<input className="cs-input" readOnly value="123" style={{ width: '100%', marginTop: '4px' }} /></label>
                                    </div>
                                </div>
                            )}
                            {method === 'netbanking' && (
                                <label style={{ display: 'block', fontSize: '12px', color: '#475569' }}>Bank
                                    <select className="cs-input" value={bank} onChange={e => setBank(e.target.value)} style={{ width: '100%', marginTop: '4px' }}>
                                        {BANKS.map(b => <option key={b}>{b}</option>)}
                                    </select>
                                </label>
                            )}
                            <button type="button" className="btn-primary" onClick={() => run(false)} disabled={method === 'upi' && !vpa.includes('@')}
                                style={{ width: '100%', justifyContent: 'center', marginTop: '14px', height: '42px' }}>
                                Pay {money}
                            </button>
                            <button type="button" className="btn-ghost" onClick={() => run(true)} style={{ width: '100%', justifyContent: 'center', marginTop: '6px', fontSize: '12px', color: '#B91C1C' }}>
                                Simulate a failed payment
                            </button>
                        </>
                    )}

                    {step === 'processing' && (
                        <div style={{ textAlign: 'center', padding: '24px 0', color: '#475569', fontSize: '13px' }}>
                            <Loader2 size={30} className="animate-spin" style={{ margin: '0 auto 10px', color: '#2563EB' }} />
                            {autopay && !mandateId ? 'Waiting for mandate approval…' : 'Processing payment…'}
                        </div>
                    )}

                    {step === 'done' && result && (
                        <div style={{ textAlign: 'center' }}>
                            <CheckCircle2 size={44} color="#059669" style={{ margin: '4px auto 8px' }} />
                            <div style={{ fontSize: '16px', fontWeight: 800, color: '#065F46' }}>Payment successful</div>
                            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '10px 12px', fontSize: '12px', display: 'grid', gap: '5px', textAlign: 'left', margin: '12px 0' }}>
                                <Row label="Payment ID" value={result.paymentId} mono />
                                <Row label="Order ID" value={result.orderId} mono />
                                {result.mandateId && <Row label="AutoPay mandate" value={result.mandateId} mono />}
                                <Row label="Paid using" value={result.instrument} />
                            </div>
                            <button type="button" className="btn-primary" onClick={() => onSuccess(result)} style={{ width: '100%', justifyContent: 'center', height: '42px' }}>
                                {doneLabel}
                            </button>
                        </div>
                    )}

                    {step === 'failed' && (
                        <div style={{ textAlign: 'center' }}>
                            <XCircle size={44} color="#DC2626" style={{ margin: '4px auto 8px' }} />
                            <div style={{ fontSize: '16px', fontWeight: 800, color: '#991B1B' }}>Payment failed</div>
                            <p style={{ fontSize: '12.5px', color: '#64748B', margin: '6px 0 14px' }}>Nothing was recorded. The {autopay ? 'mandate stays approved; ' : ''}payer can try again.</p>
                            <button type="button" className="btn-primary" onClick={() => setStep('pay')} style={{ width: '100%', justifyContent: 'center', height: '40px' }}>Try again</button>
                        </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', fontSize: '11px', color: '#94A3B8', marginTop: '14px' }}>
                        <Lock size={11} /> Test mode: no real money is charged
                    </div>
                </div>
            </div>
        </div>
    );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
    return (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
            <span style={{ color: '#64748B' }}>{label}</span>
            <b style={{ color: '#0F172A', fontFamily: mono ? 'monospace' : undefined, wordBreak: 'break-all', textAlign: 'right' }}>{value}</b>
        </div>
    );
}
