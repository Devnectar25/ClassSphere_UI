'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { CheckCircle2, XCircle, AlertTriangle, Shield, Building2, Calendar, UserCheck } from 'lucide-react';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1';

interface VerificationResult {
    valid: boolean;
    cardNumber: string;
    studentName: string;
    studentId: string;
    admissionNumber: string;
    academyName: string;
    academyLogoUrl: string | null;
    primaryColor: string;
    branchName: string | null;
    status: 'pending' | 'active' | 'expired' | 'suspended' | 'replaced' | 'revoked';
    issueDate: string;
    expiryDate: string;
    academicSession: string;
}

// The token comes from the URL, which is only known at request time
export default function VerifyIdCardPage() {
    return (
        <Suspense fallback={null}>
            <VerifyIdCard />
        </Suspense>
    );
}

function VerifyIdCard() {
    const params = useParams<{ token: string }>();
    const token = params?.token || '';
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<VerificationResult | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!token) return;
        let active = true;
        fetch(`${API_BASE}/id-cards/verify?token=${encodeURIComponent(token)}`)
            .then(async res => {
                const json = await res.json();
                if (!res.ok) throw new Error(json.detail || json.title || 'Card not found');
                return json.data as VerificationResult;
            })
            .then(res => {
                if (active) setData(res);
            })
            .catch(err => {
                if (active) setError((err as Error).message);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => { active = false; };
    }, [token]);

    return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
                {loading ? (
                    <div className="p-10 text-center text-sm text-slate-500">Verifying student identity card…</div>
                ) : error || !data ? (
                    <div className="p-8 text-center space-y-3">
                        <XCircle className="w-12 h-12 text-red-500 mx-auto" />
                        <h1 className="text-lg font-extrabold text-slate-900">Invalid Verification Link</h1>
                        <p className="text-sm text-slate-500">{error || 'This QR code does not match any issued student ID card.'}</p>
                    </div>
                ) : (
                    <>
                        {/* Academy Header */}
                        <div
                            className="px-6 py-5 text-white flex items-center gap-3"
                            style={{ backgroundColor: data.primaryColor || '#1E3A8A' }}
                        >
                            <div className="h-12 w-12 rounded-xl bg-white flex items-center justify-center overflow-hidden shrink-0">
                                {data.academyLogoUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={data.academyLogoUrl} alt={data.academyName} className="h-full w-full object-contain p-1" />
                                ) : (
                                    <span className="font-extrabold text-base" style={{ color: data.primaryColor || '#1E3A8A' }}>
                                        {data.academyName.slice(0, 2).toUpperCase()}
                                    </span>
                                )}
                            </div>
                            <div className="min-w-0">
                                <div className="text-xs font-bold uppercase tracking-wider text-white/80">Official ID Verification</div>
                                <div className="text-base font-extrabold truncate">{data.academyName}</div>
                            </div>
                        </div>

                        {/* Status Banner */}
                        <div className={`px-6 py-3.5 border-b flex items-center gap-2.5 text-sm font-bold ${
                            data.valid
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : data.status === 'expired' || data.status === 'suspended'
                                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                                    : 'bg-red-50 border-red-200 text-red-800'
                        }`}>
                            {data.valid ? (
                                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
                            ) : data.status === 'expired' || data.status === 'suspended' ? (
                                <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600" />
                            ) : (
                                <XCircle className="w-5 h-5 shrink-0 text-red-600" />
                            )}
                            <span>
                                {data.valid
                                    ? 'Verified Active Student ID Card'
                                    : `Card Status: ${data.status.toUpperCase()} (Not Valid for Active Use)`}
                            </span>
                        </div>

                        {/* Public Limited Details */}
                        <div className="p-6 space-y-4 text-sm">
                            <div className="flex items-start gap-3">
                                <UserCheck className="w-4 h-4 text-slate-400 mt-1 shrink-0" />
                                <div>
                                    <div className="text-[11px] font-bold uppercase text-slate-400">Student Name</div>
                                    <div className="text-base font-extrabold text-slate-900">{data.studentName}</div>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                                <div>
                                    <div className="text-[11px] font-bold uppercase text-slate-400">Student ID</div>
                                    <div className="font-bold text-slate-800">{data.studentId}</div>
                                </div>
                                <div>
                                    <div className="text-[11px] font-bold uppercase text-slate-400">Card Ref No.</div>
                                    <div className="font-mono text-xs font-bold text-slate-800">{data.cardNumber}</div>
                                </div>
                                <div>
                                    <div className="text-[11px] font-bold uppercase text-slate-400">Branch</div>
                                    <div className="font-semibold text-slate-800 flex items-center gap-1">
                                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                                        {data.branchName || 'Main Campus'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] font-bold uppercase text-slate-400">Session</div>
                                    <div className="font-semibold text-slate-800">{data.academicSession}</div>
                                </div>
                            </div>

                            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                                <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5 text-slate-400" /> Issued: {data.issueDate}</span>
                                <span>Valid Until: <strong>{data.expiryDate}</strong></span>
                            </div>

                            <div className="pt-2 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                                <Shield className="w-3.5 h-3.5" />
                                Verified by ClassSphere Identity Registry
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
