import Link from 'next/link';
import { Shield, Check, Users } from 'lucide-react';

const BRAND_POINTS = [
    'Batches, attendance and fees in one place',
    'Student admissions & conflict-free scheduling',
    'GST invoices, payment tracking and revenue analytics',
];

/** Left brand panel shared by the sign-in and registration pages (styles: .reg-aside* in globals.css). */
export default function AuthBrandPanel() {
    return (
        <aside className="reg-aside">
            <Link href="/" aria-label="ClassSphere home" style={{ display: 'flex', alignItems: 'center', gap: '12px', textDecoration: 'none', alignSelf: 'flex-start' }}>
                <div style={{ width: 44, height: 44, borderRadius: '12px', background: 'linear-gradient(135deg, #4F46E5, #06B6D4)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 16px rgba(79,70,229,0.32)' }}>
                    <Shield size={22} color="white" />
                </div>
                <span style={{ fontWeight: 800, fontSize: '26px', color: '#0F172A', letterSpacing: '-0.01em' }}>
                    Class<span className="gradient-text">Sphere</span>
                </span>
            </Link>

            <div style={{ marginTop: 'clamp(16px, 3vh, 28px)', marginBottom: 'auto' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11.5px', fontWeight: 700, letterSpacing: '0.15em', color: '#4338CA', marginBottom: 'clamp(10px, 1.8vh, 16px)' }}>
                    <span style={{ width: 26, height: 2, background: '#4F46E5', borderRadius: 2 }} />
                    THE ACADEMY OPERATING SYSTEM
                </div>
                <h2 className="reg-aside-title" style={{ fontWeight: 800, lineHeight: 1.12, letterSpacing: '-0.03em', color: '#0F172A' }}>
                    Run your academy
                    <br />
                    <span className="gradient-text">without the paperwork.</span>
                </h2>
                <p className="reg-aside-intro" style={{ color: '#64748B', lineHeight: 1.6 }}>
                    A unified, powerful operating system built exclusively for academy and institute owners.
                </p>
                <div style={{ background: 'rgba(255,255,255,0.85)', border: '1px solid rgba(255,255,255,0.95)', borderRadius: '16px', padding: '2px 20px', boxShadow: '0 10px 28px -14px rgba(79,70,229,0.28)', maxWidth: '470px' }}>
                    {BRAND_POINTS.map((pt, i) => (
                        <div key={pt} className="reg-aside-point" style={{ display: 'flex', alignItems: 'center', gap: '10px', borderTop: i ? '1px solid #EEF2FF' : 'none', padding: '8px 0', fontSize: '13.5px', fontWeight: 500, color: '#0F172A' }}>
                            <span style={{ width: 20, height: 20, borderRadius: '50%', background: '#E0E7FF', color: '#4F46E5', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                <Check size={11} strokeWidth={3} />
                            </span>
                            <span>{pt}</span>
                        </div>
                    ))}
                </div>
            </div>

            <div className="reg-aside-foot" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', borderTop: '1px solid rgba(79,70,229,0.12)', paddingTop: '14px', marginTop: '16px' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '12.5px', fontWeight: 500, color: '#475569' }}>
                    <Users size={15} color="#4F46E5" /> Built for Organisation Owners
                </span>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {['Multi-Branch', 'Role-Based', 'Parent Portal'].map(c => (
                        <span key={c} style={{ fontSize: '11.5px', fontWeight: 700, color: '#4338CA', background: '#FFFFFF', border: '1px solid #E0E7FF', borderRadius: '9999px', padding: '4px 10px' }}>{c}</span>
                    ))}
                </div>
            </div>
        </aside>
    );
}
