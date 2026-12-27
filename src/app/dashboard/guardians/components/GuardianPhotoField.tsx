'use client';

import React, { useRef, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { initials } from '@/lib/api';

const TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;
const SIZE = 320;

/** Square-crops and shrinks the picture to 320 px JPEG, so each saved photo is small (about 20–40 KB). */
function resize(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const side = Math.min(img.naturalWidth, img.naturalHeight);
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = Math.min(SIZE, side);
            const ctx = canvas.getContext('2d');
            if (!ctx) { URL.revokeObjectURL(url); reject(new Error('Could not read this image.')); return; }
            ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(url);
            resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read this image.')); };
        img.src = url;
    });
}

/** The parent's photo in the Add / Edit forms: upload, change or remove (initials are shown without one). */
export default function GuardianPhotoField({ value, onChange, name, disabled }: {
    value: string | null;
    onChange: (photo: string | null) => void;
    name: string;
    disabled?: boolean;
}) {
    const input = useRef<HTMLInputElement>(null);
    const [error, setError] = useState<string | null>(null);

    const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (!TYPES.includes(file.type)) { setError('Please choose a PNG, JPG or WebP image.'); return; }
        if (file.size > MAX_BYTES) { setError('Image must be 5 MB or smaller.'); return; }
        try {
            onChange(await resize(file));
            setError(null);
        } catch (err) {
            setError((err as Error).message);
        }
    };

    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{
                width: 64, height: 64, borderRadius: '50%', flexShrink: 0, overflow: 'hidden',
                background: 'linear-gradient(135deg, #6C63FF 0%, #8B5CF6 100%)', color: '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', fontWeight: 700,
                border: '2px solid var(--cs-border)',
            }}>
                {value
                    // eslint-disable-next-line @next/next/no-img-element -- the photo is a data URL
                    ? <img src={value} alt={name ? `Photo of ${name}` : 'Parent photo'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : (name.trim() ? initials(name) : <Camera size={22} />)}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div className="cs-label" style={{ marginBottom: 0 }}>Photo <span style={{ color: 'var(--cs-text-muted)', fontWeight: 500 }}>(optional)</span></div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button type="button" className="btn-secondary" disabled={disabled} onClick={() => input.current?.click()}
                        style={{ padding: '6px 12px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <Camera size={14} /> {value ? 'Change photo' : 'Upload photo'}
                    </button>
                    {value && (
                        <button type="button" className="btn-ghost" disabled={disabled} onClick={() => { onChange(null); setError(null); }}
                            style={{ padding: '6px 10px', fontSize: '12.5px', color: '#DC2626', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            <Trash2 size={13} /> Remove
                        </button>
                    )}
                </div>
                <div style={{ fontSize: '11.5px', color: error ? '#DC2626' : 'var(--cs-text-muted)' }}>
                    {error ?? 'PNG, JPG or WebP, up to 5 MB.'}
                </div>
                <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" onChange={pick} hidden />
            </div>
        </div>
    );
}
