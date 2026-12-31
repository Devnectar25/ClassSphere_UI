'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import {
    RotateCw, ShieldCheck, AlertCircle,
    FileImage, FileText, Phone, MapPin,
} from 'lucide-react';
import { useLabels } from '@/academy-categories/labels';
import { errorDialog } from '@/lib/dialogs';

export type IdCardStatus = 'pending' | 'active' | 'expired' | 'suspended' | 'replaced' | 'revoked';

export interface StudentIdCardData {
    cardId: string;
    tenantId: string;
    studentId: string;
    enrollmentId: string | null;
    cardNumber: string;
    verificationToken: string;
    issueDate: string;
    expiryDate: string;
    academicSession: string;
    status: IdCardStatus;
    effectiveStatus: IdCardStatus;
    missingFields: string[];
    version: number;
    replacedByCardId: string | null;
    statusReason: string | null;
    createdAt: string;
    updatedAt: string;
    student: {
        studentId: string;
        fullName: string;
        firstName: string;
        lastName: string;
        enrollmentNumber: string;
        admissionNumber: string;
        photoUrl: string | null;
        status: string;
        branchId: string | null;
        branchName: string | null;
        courseId: string | null;
        courseName: string | null;
        batchId: string | null;
        batchName: string | null;
    };
    branding: {
        tenantId: string;
        academyName: string;
        academySlug: string;
        logoUrl: string | null;
        primaryColor: string;
        secondaryColor: string;
        tagline: string | null;
        academyAddress: string | null;
        academyPhone: string | null;
        signatoryName: string | null;
        signatoryDesignation: string | null;
        signatorySignatureUrl: string | null;
        academicSession: string | null;
    };
}

export const CARD_STATUS_META: Record<IdCardStatus, { label: string; bg: string; color: string; border: string }> = {
    active: { label: 'Active', bg: '#ECFDF5', color: '#047857', border: '#A7F3D0' },
    pending: { label: 'Pending', bg: '#FFFBEB', color: '#B45309', border: '#FDE68A' },
    expired: { label: 'Expired', bg: '#F1F5F9', color: '#475569', border: '#CBD5E1' },
    suspended: { label: 'Suspended', bg: '#FEF3C7', color: '#92400E', border: '#FCD34D' },
    replaced: { label: 'Replaced', bg: '#EEF2FF', color: '#4338CA', border: '#C7D2FE' },
    revoked: { label: 'Revoked', bg: '#FEF2F2', color: '#B91C1C', border: '#FECACA' },
};

function fmtCardDate(d?: string | null): string {
    if (!d) return '—';
    const parsed = new Date(d.length === 10 ? `${d}T00:00:00` : d);
    if (Number.isNaN(parsed.getTime())) return d;
    return parsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getVerifyUrl(token: string): string {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://classsphere.app';
    return `${origin}/verify/id-card/${encodeURIComponent(token)}`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
    return new Promise(resolve => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let t = text;
    while (t.length > 3 && ctx.measureText(`${t}…`).width > maxWidth) {
        t = t.slice(0, -1);
    }
    return `${t}…`;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 2): string[] {
    const words = (text || '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return [''];
    const lines: string[] = [];
    let current = words[0];

    for (let i = 1; i < words.length; i++) {
        const candidate = `${current} ${words[i]}`;
        if (ctx.measureText(candidate).width <= maxWidth) {
            current = candidate;
        } else {
            lines.push(current);
            current = words[i];
            if (lines.length === maxLines - 1) {
                const rest = [current, ...words.slice(i + 1)].join(' ');
                lines.push(truncateText(ctx, rest, maxWidth));
                return lines;
            }
        }
    }
    lines.push(truncateText(ctx, current, maxWidth));
    return lines;
}

/**
 * Renders either the Front or Back vertical CR80 side to a high-DPI PNG data URL
 * (638 x 1011 px, exact 53.98:85.60 portrait CR80 ratio).
 */
export async function renderCardSideToDataUrl(card: StudentIdCardData, side: 'front' | 'back'): Promise<string> {
    const W = 638;
    const H = 1011;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;

    const primary = card.branding.primaryColor || '#1E3A8A';
    const secondary = card.branding.secondaryColor || '#0F172A';
    const status = card.effectiveStatus;
    const statusMeta = CARD_STATUS_META[status] ?? CARD_STATUS_META.pending;

    // Base white card background
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, 0, 0, W, H, 26);
    ctx.fill();

    // Subtle blue border
    ctx.strokeStyle = '#BFDBFE';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 1.5, 1.5, W - 3, H - 3, 25);
    ctx.stroke();

    if (side === 'front') {
        // Vertical Header Band
        const headerH = 236;
        const grad = ctx.createLinearGradient(0, 0, W, headerH);
        grad.addColorStop(0, primary);
        grad.addColorStop(1, secondary);
        ctx.save();
        drawRoundedRect(ctx, 0, 0, W, H, 26);
        ctx.clip();
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, headerH);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(0, headerH - 5, W, 5);
        ctx.restore();

        // 1. Academy Logo centered at top
        const logoSize = 74;
        const logoX = (W - logoSize) / 2;
        const logoY = 20;
        ctx.fillStyle = '#FFFFFF';
        drawRoundedRect(ctx, logoX, logoY, logoSize, logoSize, 16);
        ctx.fill();

        if (card.branding.logoUrl) {
            const logo = await loadImage(card.branding.logoUrl);
            if (logo) {
                const pad = 6;
                const box = logoSize - pad * 2;
                const scale = Math.min(box / logo.width, box / logo.height);
                const dw = logo.width * scale;
                const dh = logo.height * scale;
                ctx.drawImage(logo, logoX + (logoSize - dw) / 2, logoY + (logoSize - dh) / 2, dw, dh);
            }
        } else {
            ctx.fillStyle = primary;
            ctx.font = '800 28px Inter, Arial, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText((card.branding.academyName || 'CS').slice(0, 2).toUpperCase(), W / 2, logoY + logoSize / 2 + 1);
            ctx.textBaseline = 'alphabetic';
        }

        // 2. Academy Name (centered, wraps neatly up to 2 lines)
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 22px Inter, Arial, sans-serif';
        const nameLines = wrapLines(ctx, card.branding.academyName || 'Academy', W - 64, 2);
        const nameStartY = nameLines.length === 1 ? 124 : 118;
        nameLines.forEach((line, i) => {
            ctx.fillText(line, W / 2, nameStartY + i * 24);
        });

        // Subtle divider + 3. STUDENT IDENTITY CARD title
        const divY = nameLines.length === 1 ? 138 : 154;
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(W / 2 - 90, divY);
        ctx.lineTo(W / 2 + 90, divY);
        ctx.stroke();

        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.font = '700 13px Inter, Arial, sans-serif';
        ctx.fillText('S T U D E N T   I D E N T I T Y   C A R D', W / 2, divY + 20);

        // 4. Status Badge
        const badgeW = 122;
        const badgeH = 26;
        const badgeY = divY + 30;
        ctx.fillStyle = statusMeta.bg;
        drawRoundedRect(ctx, (W - badgeW) / 2, badgeY, badgeW, badgeH, 13);
        ctx.fill();
        ctx.fillStyle = statusMeta.color;
        ctx.font = '800 12px Inter, Arial, sans-serif';
        // The badge is the card's state, not the student's (that is the "Enrollment" row)
        ctx.fillText((status === 'pending' ? 'Card pending' : statusMeta.label).toUpperCase(), W / 2, badgeY + 17);

        // 5. Student Photograph centered below header
        const photoW = 166;
        const photoH = 198;
        const photoX = (W - photoW) / 2;
        const photoY = 258;
        ctx.fillStyle = '#F8FAFC';
        drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 16);
        ctx.fill();
        ctx.strokeStyle = primary;
        ctx.lineWidth = 3;
        drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 16);
        ctx.stroke();

        if (card.student.photoUrl) {
            const photo = await loadImage(card.student.photoUrl);
            if (photo) {
                ctx.save();
                drawRoundedRect(ctx, photoX + 3, photoY + 3, photoW - 6, photoH - 6, 13);
                ctx.clip();
                const scale = Math.max((photoW - 6) / photo.width, (photoH - 6) / photo.height);
                const dw = photo.width * scale;
                const dh = photo.height * scale;
                ctx.drawImage(photo, photoX + 3 + (photoW - 6 - dw) / 2, photoY + 3 + (photoH - 6 - dh) / 2, dw, dh);
                ctx.restore();
            }
        } else {
            ctx.fillStyle = '#94A3B8';
            ctx.font = '700 16px Inter, Arial, sans-serif';
            ctx.fillText('PHOTO', W / 2, photoY + 94);
            ctx.font = '600 13px Inter, Arial, sans-serif';
            ctx.fillText('NOT ADDED', W / 2, photoY + 116);
        }

        // 6. Student Full Name
        ctx.fillStyle = '#0F172A';
        ctx.font = '800 25px Inter, Arial, sans-serif';
        ctx.fillText(truncateText(ctx, card.student.fullName, W - 56), W / 2, 492);

        // 7. Student ID
        ctx.fillStyle = primary;
        ctx.font = '700 17px Inter, Arial, sans-serif';
        ctx.fillText(`Student ID: ${card.student.enrollmentNumber}`, W / 2, 520);

        // 8-12. Vertical Academic Details Box
        const boxX = 32;
        const boxY = 542;
        const boxW = W - 64;
        const boxH = 316;
        ctx.fillStyle = '#F8FAFC';
        drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 16);
        ctx.fill();
        ctx.strokeStyle = '#DBEAFE';
        ctx.lineWidth = 2;
        ctx.stroke();

        const rows: Array<[string, string]> = [
            ['Admission No.', card.student.admissionNumber || card.student.enrollmentNumber],
            ['Branch', card.student.branchName || 'Main Campus'],
            ['Course', card.student.courseName || 'Unassigned'],
            ['Batch', card.student.batchName || 'Unassigned'],
            ['Academic Session', card.academicSession],
            ['Enrollment', (card.student.status || 'active').toUpperCase()],
        ];

        rows.forEach(([label, val], idx) => {
            const ry = boxY + 36 + idx * 50;
            if (idx > 0) {
                ctx.strokeStyle = '#E2E8F0';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(boxX + 18, ry - 26);
                ctx.lineTo(boxX + boxW - 18, ry - 26);
                ctx.stroke();
            }
            ctx.textAlign = 'left';
            ctx.fillStyle = '#64748B';
            ctx.font = '700 14px Inter, Arial, sans-serif';
            ctx.fillText(label.toUpperCase(), boxX + 20, ry);

            ctx.textAlign = 'right';
            ctx.fillStyle = '#0F172A';
            ctx.font = '700 16px Inter, Arial, sans-serif';
            ctx.fillText(truncateText(ctx, val, 310), boxX + boxW - 20, ry);
        });

        // 13-15. Bottom Validity & Card Reference Section
        ctx.save();
        drawRoundedRect(ctx, 0, 0, W, H, 26);
        ctx.clip();
        ctx.fillStyle = '#EFF6FF';
        ctx.fillRect(0, H - 118, W, 118);
        ctx.fillStyle = primary;
        ctx.fillRect(0, H - 118, W, 4);
        ctx.restore();

        ctx.textAlign = 'left';
        ctx.fillStyle = '#475569';
        ctx.font = '600 14px Inter, Arial, sans-serif';
        ctx.fillText('ISSUE DATE', 36, H - 82);
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 16px Inter, Arial, sans-serif';
        ctx.fillText(fmtCardDate(card.issueDate), 36, H - 58);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#475569';
        ctx.font = '600 14px Inter, Arial, sans-serif';
        ctx.fillText('VALID UNTIL', W - 36, H - 82);
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 16px Inter, Arial, sans-serif';
        ctx.fillText(fmtCardDate(card.expiryDate), W - 36, H - 58);

        ctx.textAlign = 'center';
        ctx.fillStyle = primary;
        ctx.font = '800 15px Inter, Arial, sans-serif';
        ctx.fillText(`Card Ref: ${card.cardNumber}`, W / 2, H - 22);
        ctx.textAlign = 'left';
    } else {
        // BACK SIDE — PORTRAIT
        // 1-2. Compact Header + VERIFICATION & DETAILS
        const headerH = 112;
        const grad = ctx.createLinearGradient(0, 0, W, headerH);
        grad.addColorStop(0, primary);
        grad.addColorStop(1, secondary);
        ctx.save();
        drawRoundedRect(ctx, 0, 0, W, H, 26);
        ctx.clip();
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, headerH);
        ctx.restore();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 20px Inter, Arial, sans-serif';
        ctx.fillText(truncateText(ctx, card.branding.academyName || 'Academy', W - 48), W / 2, 48);

        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.font = '700 13px Inter, Arial, sans-serif';
        ctx.fillText('V E R I F I C A T I O N   &   D E T A I L S', W / 2, 82);

        // 3. Large Scannable QR Code centered
        const qrSize = 236;
        const qrX = (W - qrSize) / 2;
        const qrY = 140;
        const qrDataUrl = await QRCode.toDataURL(getVerifyUrl(card.verificationToken), {
            width: 300,
            margin: 1,
            color: { dark: '#0F172A', light: '#FFFFFF' },
        });
        const qrImg = await loadImage(qrDataUrl);

        ctx.fillStyle = '#FFFFFF';
        drawRoundedRect(ctx, qrX, qrY, qrSize, qrSize, 18);
        ctx.fill();
        ctx.strokeStyle = '#BFDBFE';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        if (qrImg) {
            ctx.drawImage(qrImg, qrX + 12, qrY + 12, qrSize - 24, qrSize - 24);
        }

        // 4. SCAN TO VERIFY & 5. Student ID / Card Ref
        ctx.fillStyle = '#475569';
        ctx.font = '800 14px Inter, Arial, sans-serif';
        ctx.fillText('SCAN TO VERIFY', W / 2, 404);

        ctx.fillStyle = primary;
        ctx.font = '700 16px Inter, Arial, sans-serif';
        ctx.fillText(`${card.student.enrollmentNumber}  •  ${card.cardNumber}`, W / 2, 430);

        // 6-9. Academy & Validity Details Box
        const infoX = 32;
        const infoY = 458;
        const infoW = W - 64;
        const infoH = 264;
        ctx.fillStyle = '#F8FAFC';
        drawRoundedRect(ctx, infoX, infoY, infoW, infoH, 16);
        ctx.fill();
        ctx.strokeStyle = '#DBEAFE';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = '#64748B';
        ctx.font = '700 13px Inter, Arial, sans-serif';
        ctx.fillText('ACADEMY ADDRESS', infoX + 20, infoY + 34);
        ctx.fillStyle = '#0F172A';
        ctx.font = '600 16px Inter, Arial, sans-serif';
        const addrLines = wrapLines(ctx, card.branding.academyAddress || 'Contact academy office for campus address', infoW - 40, 2);
        addrLines.forEach((line, i) => ctx.fillText(line, infoX + 20, infoY + 58 + i * 22));

        ctx.fillStyle = '#64748B';
        ctx.font = '700 13px Inter, Arial, sans-serif';
        ctx.fillText('CONTACT NUMBER', infoX + 20, infoY + 122);
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 16px Inter, Arial, sans-serif';
        ctx.fillText(card.branding.academyPhone || 'Not provided', infoX + 20, infoY + 146);

        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(infoX + 20, infoY + 174);
        ctx.lineTo(infoX + infoW - 20, infoY + 174);
        ctx.stroke();

        ctx.fillStyle = '#64748B';
        ctx.font = '700 13px Inter, Arial, sans-serif';
        ctx.fillText('ISSUE DATE', infoX + 20, infoY + 204);
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 16px Inter, Arial, sans-serif';
        ctx.fillText(fmtCardDate(card.issueDate), infoX + 20, infoY + 228);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#64748B';
        ctx.font = '700 13px Inter, Arial, sans-serif';
        ctx.fillText('EXPIRY DATE', infoX + infoW - 20, infoY + 204);
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 16px Inter, Arial, sans-serif';
        ctx.fillText(fmtCardDate(card.expiryDate), infoX + infoW - 20, infoY + 228);

        // 10-11. Authorized Signatory Block
        ctx.textAlign = 'center';
        if (card.branding.signatorySignatureUrl) {
            const sig = await loadImage(card.branding.signatorySignatureUrl);
            if (sig) {
                const scale = Math.min(300 / sig.width, 100 / sig.height);
                const dw = sig.width * scale;
                const dh = sig.height * scale;
                ctx.drawImage(sig, (W - dw) / 2, 706 + (100 - dh) / 2, dw, dh);
            }
        }
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(W / 2 - 110, 810);
        ctx.lineTo(W / 2 + 110, 810);
        ctx.stroke();

        ctx.fillStyle = '#0F172A';
        ctx.font = '700 17px Inter, Arial, sans-serif';
        ctx.fillText(card.branding.signatoryName || 'Authorized Signatory', W / 2, 836);
        ctx.fillStyle = '#64748B';
        ctx.font = '600 14px Inter, Arial, sans-serif';
        ctx.fillText(card.branding.signatoryDesignation || 'Academy Administration', W / 2, 860);

        // 12. Return Instruction Footer
        ctx.save();
        drawRoundedRect(ctx, 0, 0, W, H, 26);
        ctx.clip();
        ctx.fillStyle = '#EFF6FF';
        ctx.fillRect(0, H - 96, W, 96);
        ctx.fillStyle = primary;
        ctx.fillRect(0, H - 96, W, 3);
        ctx.restore();

        ctx.fillStyle = '#334155';
        ctx.font = '600 14px Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        const returnLines = wrapLines(ctx, 'If found, please return this card to the respective academy.', W - 56, 2);
        returnLines.forEach((line, i) => ctx.fillText(line, W / 2, H - 58 + i * 20));
        ctx.textAlign = 'left';
    }

    return canvas.toDataURL('image/png', 1.0);
}

export async function downloadIdCardPng(card: StudentIdCardData, side: 'front' | 'back' | 'both' = 'both') {
    const triggerDownload = (url: string, filename: string) => {
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
    };
    if (side === 'both') {
        const [frontUrl, backUrl] = await Promise.all([
            renderCardSideToDataUrl(card, 'front'),
            renderCardSideToDataUrl(card, 'back'),
        ]);
        const loadImg = (src: string) =>
            new Promise<HTMLImageElement>((resolve, reject) => {
                const img = new Image();
                img.onload = () => resolve(img);
                img.onerror = reject;
                img.src = src;
            });
        const [frontImg, backImg] = await Promise.all([loadImg(frontUrl), loadImg(backUrl)]);
        const pad = 24;
        const gap = 28;
        const cardW = frontImg.width || 638;
        const cardH = frontImg.height || 1011;
        const canvas = document.createElement('canvas');
        canvas.width = pad * 2 + cardW * 2 + gap;
        canvas.height = pad * 2 + cardH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.fillStyle = '#F8FAFC';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(frontImg, pad, pad, cardW, cardH);
            ctx.drawImage(backImg, pad + cardW + gap, pad, cardW, cardH);
            triggerDownload(canvas.toDataURL('image/png', 1.0), `${card.cardNumber}-front-back.png`);
            return;
        }
    }
    const dataUrl = await renderCardSideToDataUrl(card, side === 'both' ? 'front' : side);
    triggerDownload(dataUrl, `${card.cardNumber}-${side === 'both' ? 'front' : side}.png`);
}

export async function downloadIdCardPdf(card: StudentIdCardData) {
    const [frontUrl, backUrl] = await Promise.all([
        renderCardSideToDataUrl(card, 'front'),
        renderCardSideToDataUrl(card, 'back'),
    ]);
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [53.98, 85.6] });
    pdf.addImage(frontUrl, 'PNG', 0, 0, 53.98, 85.6);
    pdf.addPage([53.98, 85.6], 'portrait');
    pdf.addImage(backUrl, 'PNG', 0, 0, 53.98, 85.6);
    pdf.save(`${card.cardNumber}.pdf`);
}

export async function downloadBulkIdCardsPdf(cards: StudentIdCardData[], filename = 'student-id-cards-batch.pdf') {
    if (cards.length === 0) return;
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [53.98, 85.6] });
    for (let i = 0; i < cards.length; i++) {
        const [frontUrl, backUrl] = await Promise.all([
            renderCardSideToDataUrl(cards[i], 'front'),
            renderCardSideToDataUrl(cards[i], 'back'),
        ]);
        if (i > 0) pdf.addPage([53.98, 85.6], 'portrait');
        pdf.addImage(frontUrl, 'PNG', 0, 0, 53.98, 85.6);
        pdf.addPage([53.98, 85.6], 'portrait');
        pdf.addImage(backUrl, 'PNG', 0, 0, 53.98, 85.6);
    }
    pdf.save(filename);
}

/**
 * Prints front and back side by side at true CR80 size on one A4 sheet, with cutting lines. A card-sized page cannot be
 * used here: the margins chosen in the print window shrink it and the card spills over. The PDF export has card-sized pages.
 */
export async function printIdCard(card: StudentIdCardData) {
    const [frontUrl, backUrl] = await Promise.all([
        renderCardSideToDataUrl(card, 'front'),
        renderCardSideToDataUrl(card, 'back'),
    ]);
    const win = window.open('', '_blank', 'width=820,height=760');
    if (!win) {
        void errorDialog('Allow pop-ups for this site, then try again.', 'The print window was blocked');
        return;
    }
    win.document.write(`
        <!doctype html>
        <html>
        <head>
            <title>${card.cardNumber} — ${card.student.fullName.replace(/[<>&]/g, '')}</title>
            <style>
                @page { size: A4 portrait; margin: 12mm; }
                * { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                body { background: #fff; color: #64748b; font: 9pt 'Segoe UI', system-ui, sans-serif; text-align: center; }
                .cards { display: table; margin: 6mm auto 0; border-spacing: 6mm 0; break-inside: avoid; }
                .side { display: table-cell; }
                .cut { border: 0.3mm dashed #94a3b8; line-height: 0; margin-top: 2mm; }
                .cut img { width: 53.98mm; height: 85.6mm; }
                p { margin-top: 5mm; }
            </style>
        </head>
        <body>
            <div class="cards">
                <div class="side">Front<div class="cut"><img src="${frontUrl}" alt="Front" /></div></div>
                <div class="side">Back<div class="cut"><img src="${backUrl}" alt="Back" /></div></div>
            </div>
            <p>Print at 100% (actual size). Cut along the dashed lines.</p>
            <script>window.onload = () => { setTimeout(() => window.print(), 200); };</script>
        </body>
        </html>
    `);
    win.document.close();
}

export default function StudentIdCard({
    card,
    showActions = true,
    compact = false,
}: {
    card: StudentIdCardData;
    showActions?: boolean;
    compact?: boolean;
}) {
    const L = useLabels();
    const [side, setSide] = useState<'front' | 'back'>('front');
    const [qrSrc, setQrSrc] = useState<string>('');
    const [exporting, setExporting] = useState<'pdf' | 'png' | 'print' | null>(null);

    const primary = card.branding.primaryColor || '#1E3A8A';
    const secondary = card.branding.secondaryColor || '#0F172A';
    const statusMeta = CARD_STATUS_META[card.effectiveStatus] ?? CARD_STATUS_META.pending;

    useEffect(() => {
        let active = true;
        QRCode.toDataURL(getVerifyUrl(card.verificationToken), {
            width: 260,
            margin: 1,
            color: { dark: '#0F172A', light: '#FFFFFF' },
        })
            .then(url => {
                if (active) setQrSrc(url);
            })
            .catch(() => {});
        return () => { active = false; };
    }, [card.verificationToken]);

    const handleAction = async (kind: 'pdf' | 'png' | 'print') => {
        setExporting(kind);
        try {
            if (kind === 'pdf') await downloadIdCardPdf(card);
            else if (kind === 'png') await downloadIdCardPng(card, 'both');
            else await printIdCard(card);
        } finally {
            setExporting(null);
        }
    };

    return (
        <div className={`flex flex-col items-center w-full mx-auto ${compact ? 'gap-2 max-w-[295px]' : 'gap-3.5 max-w-[380px]'}`}>
            {/* Pending / Branding alerts */}
            {card.effectiveStatus === 'pending' && card.missingFields.length > 0 && (
                <div className="flex w-full items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-800">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                        <strong>Card Pending:</strong> Missing {card.missingFields.join(', ')}.
                    </div>
                </div>
            )}

            {!card.branding.logoUrl && !compact && (
                <div className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                    Academy logo not uploaded yet — using academy monogram fallback.
                </div>
            )}

            {/* Vertical CR80 Proportional Card Container (53.98mm x 85.60mm) */}
            <div
                className={`relative w-full overflow-hidden rounded-2xl border-2 border-blue-200/80 bg-white shadow-xl select-none ${compact ? 'max-w-[264px]' : 'max-w-[340px]'}`}
                style={{ aspectRatio: '53.98 / 85.60' }}
            >
                {side === 'front' ? (
                    <div className="flex h-full w-full flex-col justify-between">
                        {/* Header */}
                        <div
                            className={`flex flex-col items-center text-center text-white border-b-2 border-white/20 ${compact ? 'px-3 pt-2.5 pb-2' : 'px-4 pt-3.5 pb-2.5'}`}
                            style={{ background: `linear-gradient(155deg, ${primary}, ${secondary})` }}
                        >
                            <div className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white shadow-sm mb-1 ${compact ? 'h-9 w-9' : 'h-11 w-11 mb-1.5'}`}>
                                {card.branding.logoUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={card.branding.logoUrl}
                                        alt={card.branding.academyName}
                                        className="h-full w-full object-contain p-1"
                                    />
                                ) : (
                                    <span className="text-sm font-extrabold" style={{ color: primary }}>
                                        {(card.branding.academyName || 'CS').slice(0, 2).toUpperCase()}
                                    </span>
                                )}
                            </div>
                            <div className={`line-clamp-2 font-extrabold leading-snug tracking-tight px-1 ${compact ? 'text-[12px]' : 'text-[13px]'}`}>
                                {card.branding.academyName}
                            </div>
                            <div className="my-0.5 h-px w-24 bg-white/30" />
                            <div className="text-[8.5px] font-bold tracking-[0.16em] text-white/90 uppercase">
                                {L.student} Identity Card
                            </div>
                            <span
                                className="mt-1 rounded-full px-2.5 py-0.5 text-[8.5px] font-extrabold uppercase tracking-wider shadow-xs"
                                style={{ backgroundColor: statusMeta.bg, color: statusMeta.color }}
                            >
                                {card.effectiveStatus === 'pending' ? 'Card pending' : statusMeta.label}
                            </span>
                        </div>

                        {/* Photo & Identity */}
                        <div className={`flex flex-1 flex-col items-center justify-between ${compact ? 'px-3 py-1.5' : 'px-4 py-2.5'}`}>
                            <div className="flex flex-col items-center">
                                <div
                                    className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 bg-slate-50 shadow-xs ${compact ? 'h-[68px] w-[58px]' : 'h-[96px] w-[80px]'}`}
                                    style={{ borderColor: primary }}
                                >
                                    {card.student.photoUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={card.student.photoUrl}
                                            alt={card.student.fullName}
                                            className="h-full w-full object-cover"
                                        />
                                    ) : (
                                        <div className="text-center px-1 text-[9px] font-semibold text-slate-400 leading-tight">
                                            NO<br />PHOTO
                                        </div>
                                    )}
                                </div>

                                <div className={compact ? 'mt-1 text-center' : 'mt-2 text-center'}>
                                    <div className={`font-extrabold text-slate-900 leading-tight ${compact ? 'text-[12.5px]' : 'text-[14px]'}`}>
                                        {card.student.fullName}
                                    </div>
                                    <div className={`font-bold mt-0.5 ${compact ? 'text-[9.5px]' : 'text-[10.5px]'}`} style={{ color: primary }}>
                                        {L.student} ID: {card.student.enrollmentNumber}
                                    </div>
                                </div>
                            </div>

                            {/* Academic Details Box */}
                            <div className={`w-full rounded-xl border border-blue-100 bg-slate-50/90 divide-y divide-slate-200/80 ${compact ? 'px-2.5 py-1 text-[9px]' : 'px-3 py-2 text-[10px]'}`}>
                                <div className={`flex items-center justify-between gap-2 ${compact ? 'py-0.5' : 'py-1'}`}>
                                    <span className="font-bold uppercase text-slate-400 shrink-0">Admission No.</span>
                                    <span className="font-bold text-slate-800 truncate">{card.student.admissionNumber}</span>
                                </div>
                                <div className={`flex items-center justify-between gap-2 ${compact ? 'py-0.5' : 'py-1'}`}>
                                    <span className="font-bold uppercase text-slate-400 shrink-0">Branch</span>
                                    <span className="font-bold text-slate-800 truncate">{card.student.branchName || 'Main Campus'}</span>
                                </div>
                                <div className={`flex items-center justify-between gap-2 ${compact ? 'py-0.5' : 'py-1'}`}>
                                    <span className="font-bold uppercase text-slate-400 shrink-0">{L.course}</span>
                                    <span className="font-bold text-slate-800 truncate">{card.student.courseName || 'Unassigned'}</span>
                                </div>
                                <div className={`flex items-center justify-between gap-2 ${compact ? 'py-0.5' : 'py-1'}`}>
                                    <span className="font-bold uppercase text-slate-400 shrink-0">{L.batch}</span>
                                    <span className="font-bold text-slate-800 truncate">{card.student.batchName || 'Unassigned'}</span>
                                </div>
                                <div className={`flex items-center justify-between gap-2 ${compact ? 'py-0.5' : 'py-1'}`}>
                                    <span className="font-bold uppercase text-slate-400 shrink-0">Session</span>
                                    <span className="font-bold text-slate-800 truncate">{card.academicSession}</span>
                                </div>
                                <div className={`flex items-center justify-between gap-2 ${compact ? 'py-0.5' : 'py-1'}`}>
                                    <span className="font-bold uppercase text-slate-400 shrink-0">Enrollment</span>
                                    <span className="font-bold uppercase text-slate-800 truncate">{card.student.status}</span>
                                </div>
                            </div>
                        </div>

                        {/* Validity & Card Ref Footer */}
                        <div
                            className={`border-t-2 bg-blue-50/70 ${compact ? 'px-3 py-1.5 text-[8.5px]' : 'px-4 py-2 text-[9.5px]'}`}
                            style={{ borderTopColor: primary }}
                        >
                            <div className="flex items-center justify-between text-slate-600">
                                <div>
                                    <span className="block text-[8px] font-bold uppercase text-slate-400">Issue Date</span>
                                    <span className="font-bold text-slate-800">{fmtCardDate(card.issueDate)}</span>
                                </div>
                                <div className="text-right">
                                    <span className="block text-[8px] font-bold uppercase text-slate-400">Valid Until</span>
                                    <span className="font-bold text-slate-800">{fmtCardDate(card.expiryDate)}</span>
                                </div>
                            </div>
                            <div className="mt-1 text-center font-mono text-[9.5px] font-extrabold" style={{ color: primary }}>
                                {card.cardNumber}
                            </div>
                        </div>
                    </div>
                ) : (
                    /* BACK SIDE — VERTICAL */
                    <div className="flex h-full w-full flex-col justify-between">
                        {/* Compact Header */}
                        <div
                            className={`text-center text-white ${compact ? 'px-3 py-1.5' : 'px-4 py-2.5'}`}
                            style={{ background: `linear-gradient(155deg, ${primary}, ${secondary})` }}
                        >
                            <div className={`truncate font-extrabold ${compact ? 'text-[11px]' : 'text-[12px]'}`}>{card.branding.academyName}</div>
                            <div className="text-[8px] font-bold tracking-[0.16em] text-white/85 uppercase mt-0.5">
                                Verification &amp; Details
                            </div>
                        </div>

                        {/* QR + Academy & Signatory Details */}
                        <div className={`flex flex-1 flex-col items-center justify-between ${compact ? 'px-3 py-1.5' : 'px-4 py-3'}`}>
                            <div className="flex flex-col items-center">
                                <div className={`rounded-xl border-2 border-blue-100 bg-white p-1 shadow-xs ${compact ? 'h-[86px] w-[86px]' : 'h-[118px] w-[118px] p-1.5'}`}>
                                    {qrSrc && (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={qrSrc} alt="Verification QR" className="h-full w-full object-contain" />
                                    )}
                                </div>
                                <span className={`font-extrabold uppercase tracking-widest text-slate-500 ${compact ? 'mt-1 text-[8px]' : 'mt-1.5 text-[9px]'}`}>
                                    Scan to Verify
                                </span>
                                <span className={`font-bold mt-0.5 ${compact ? 'text-[8.5px]' : 'text-[9.5px]'}`} style={{ color: primary }}>
                                    {card.student.enrollmentNumber} • {card.cardNumber}
                                </span>
                            </div>

                            <div className={`w-full rounded-xl border border-blue-100 bg-slate-50/90 ${compact ? 'px-2.5 py-1.5 text-[9px] space-y-1' : 'px-3 py-2 text-[10px] space-y-1.5'}`}>
                                <div className="flex items-start gap-1.5">
                                    <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-slate-400" />
                                    <div className="min-w-0">
                                        <div className="text-[7.5px] font-bold uppercase text-slate-400">Academy Address</div>
                                        <div className="line-clamp-2 font-semibold text-slate-800 leading-tight">
                                            {card.branding.academyAddress || 'Contact academy office for campus address'}
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-start gap-1.5">
                                    <Phone className="w-3 h-3 shrink-0 mt-0.5 text-slate-400" />
                                    <div>
                                        <div className="text-[7.5px] font-bold uppercase text-slate-400">Contact Number</div>
                                        <div className="font-bold text-slate-800">{card.branding.academyPhone || 'Not provided'}</div>
                                    </div>
                                </div>
                                <div className={`flex items-center justify-between border-t border-slate-200 pt-1 ${compact ? 'text-[8.5px]' : 'text-[9.5px]'}`}>
                                    <div>
                                        <span className="block text-[7.5px] font-bold uppercase text-slate-400">Issue Date</span>
                                        <span className="font-bold text-slate-800">{fmtCardDate(card.issueDate)}</span>
                                    </div>
                                    <div className="text-right">
                                        <span className="block text-[7.5px] font-bold uppercase text-slate-400">Expiry Date</span>
                                        <span className="font-bold text-slate-800">{fmtCardDate(card.expiryDate)}</span>
                                    </div>
                                </div>
                            </div>

                            {/* Signatory */}
                            <div className="flex flex-col items-center text-center pt-0.5">
                                {card.branding.signatorySignatureUrl && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={card.branding.signatorySignatureUrl}
                                        alt="Signatory signature"
                                        className={`max-w-[200px] object-contain mb-1 ${compact ? 'h-10' : 'h-16'}`}
                                    />
                                )}
                                <div className="w-40 border-t border-slate-300 pt-0.5">
                                    <div className={`font-bold text-slate-900 ${compact ? 'text-[9px]' : 'text-[10px]'}`}>
                                        {card.branding.signatoryName || 'Authorized Signatory'}
                                    </div>
                                    <div className={`font-semibold text-slate-500 ${compact ? 'text-[8px]' : 'text-[8.5px]'}`}>
                                        {card.branding.signatoryDesignation || 'Academy Administration'}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Return Instruction Footer */}
                        <div
                            className={`border-t-2 bg-blue-50/70 text-center font-semibold text-slate-600 leading-tight ${compact ? 'px-2.5 py-1.5 text-[8px]' : 'px-3 py-2 text-[9px]'}`}
                            style={{ borderTopColor: primary }}
                        >
                            If found, please return this card to the respective academy.
                        </div>
                    </div>
                )}
            </div>

            {/* Card Controls */}
            {showActions ? (
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-center gap-2 mt-1">
                    <button
                        type="button"
                        onClick={() => setSide(s => (s === 'front' ? 'back' : 'front'))}
                        className="btn-secondary text-xs whitespace-nowrap"
                        style={{ padding: '7px 12px' }}
                    >
                        <RotateCw size={14} />
                        {side === 'front' ? 'View Back Side' : 'View Front Side'}
                    </button>
                    <button
                        type="button"
                        disabled={exporting !== null}
                        onClick={() => handleAction('png')}
                        className="btn-secondary text-xs whitespace-nowrap"
                        style={{ padding: '7px 12px' }}
                    >
                        <FileImage size={14} />
                        {exporting === 'png' ? 'Exporting…' : 'PNG'}
                    </button>
                    <button
                        type="button"
                        disabled={exporting !== null}
                        onClick={() => handleAction('pdf')}
                        className="btn-secondary text-xs whitespace-nowrap"
                        style={{ padding: '7px 12px' }}
                    >
                        <FileText size={14} />
                        {exporting === 'pdf' ? 'Generating…' : 'PDF (CR80)'}
                    </button>
                </div>
            ) : compact ? (
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
                    <button
                        type="button"
                        onClick={() => setSide('front')}
                        className={`rounded-lg px-3 py-1 text-[11px] font-semibold transition ${
                            side === 'front' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        Front Side
                    </button>
                    <button
                        type="button"
                        onClick={() => setSide('back')}
                        className={`rounded-lg px-3 py-1 text-[11px] font-semibold transition ${
                            side === 'back' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        Back Side
                    </button>
                </div>
            ) : null}
        </div>
    );
}
