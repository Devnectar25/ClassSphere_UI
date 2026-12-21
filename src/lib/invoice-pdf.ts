/**
 * Downloadable PDF of one installment invoice, with the same figures as the printed document and the same look as every
 * printable document (`@/lib/print-theme`): colour band, header with badge, headline panel, two cards, navy tables.
 */
import { formatDate } from '@/lib/api';
import { docDesignation, installmentLabel, invoiceFigures, type DocContext, type DocCourse, type DocInstallment, type DocLabels } from '@/lib/fee-documents';

type Rgb = [number, number, number];
const NAVY: Rgb = [30, 58, 138], INDIGO: Rgb = [79, 70, 229], SKY: Rgb = [14, 165, 233], DARK: Rgb = [15, 23, 42], MUTED: Rgb = [100, 116, 139];
const LIGHT: Rgb = [248, 250, 252], BORDER: Rgb = [226, 232, 240], TAG: Rgb = [238, 242, 255], TAG_TEXT: Rgb = [55, 48, 163], WHITE: Rgb = [255, 255, 255];
const TONES = {
    ok: { fill: [236, 253, 245] as Rgb, border: [167, 243, 208] as Rgb, text: [4, 120, 87] as Rgb, strong: [6, 95, 70] as Rgb },
    due: { fill: [255, 251, 235] as Rgb, border: [253, 230, 138] as Rgb, text: [180, 83, 9] as Rgb, strong: [146, 64, 14] as Rgb },
    bad: { fill: [254, 242, 242] as Rgb, border: [254, 202, 202] as Rgb, text: [185, 28, 28] as Rgb, strong: [153, 27, 27] as Rgb },
};

/** `labels` (from `useLabels()`) gives the academy's own words: Program / Training Batch / Training Fee in a sports academy. */
export async function downloadInvoicePdf(inst: DocInstallment, course: DocCourse, ctx: DocContext, labels?: DocLabels) {
    const l: DocLabels = labels ?? { course: 'Course', courseLower: 'course', batch: 'Batch', student: 'Student', tuitionFee: 'Tuition Fee' };
    // UMD build: avoids Turbopack resolving the optional canvg / html2canvas dependencies
    // @ts-expect-error - jsPDF UMD bundle has no types
    const loaded = await import('jspdf/dist/jspdf.umd.min.js');
    const JsPdf = loaded.jsPDF ?? loaded.default?.jsPDF ?? loaded.default;
    if (!JsPdf) throw new Error('PDF generator library could not be loaded.');
    const doc = new JsPdf({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    const W = 210, M = 15, R = W - M, BOTTOM = 272;
    const f = invoiceFigures(inst, l);
    // The built-in PDF font has no rupee sign
    const money = (v: number) => `${ctx.currency === 'INR' ? 'Rs. ' : `${ctx.currency} `}${(Number(v) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const text = (value: string, x: number, y: number, opt: { size?: number; bold?: boolean; color?: Rgb; right?: boolean; center?: boolean } = {}) => {
        doc.setFont('helvetica', opt.bold ? 'bold' : 'normal');
        doc.setFontSize(opt.size ?? 9);
        doc.setTextColor(...(opt.color ?? DARK));
        doc.text(value, x, y, opt.right ? { align: 'right' } : opt.center ? { align: 'center' } : undefined);
    };
    const fit = (value: string, width: number, size = 9): string => {
        doc.setFontSize(size);
        const lines = doc.splitTextToSize(value, width) as string[];
        return lines.length > 1 ? `${lines[0].slice(0, -1)}…` : lines[0] ?? '';
    };
    const box = (x: number, y0: number, w: number, h: number, fill: Rgb, border: Rgb, r = 3) => {
        doc.setFillColor(...fill);
        doc.setDrawColor(...border);
        doc.roundedRect(x, y0, w, h, r, r, 'FD');
    };
    let y = 0;
    const need = (height: number) => { if (y + height > BOTTOM) { doc.addPage(); y = 18; } };

    // Colour band
    const thirds = [NAVY, INDIGO, SKY];
    thirds.forEach((c, i) => { doc.setFillColor(...c); doc.rect((W / 3) * i, 0, W / 3 + 0.5, 3, 'F'); });

    // Header: monogram + academy, badge + number + date
    y = 14;
    doc.setFillColor(...NAVY);
    doc.roundedRect(M, y - 2, 13, 13, 2.5, 2.5, 'F');
    text((ctx.academy.name || 'A').trim().charAt(0).toUpperCase(), M + 6.5, y + 6.8, { size: 14, bold: true, color: WHITE, center: true });
    text(fit(ctx.academy.name, 100, 15), M + 17, y + 3, { size: 15, bold: true, color: NAVY });
    const contact = [ctx.academy.address, ctx.academy.phone, ctx.academy.email].filter(Boolean).join('  •  ');
    if (contact) text(fit(contact, 105, 8), M + 17, y + 8.5, { size: 8, color: MUTED });
    doc.setFillColor(...TAG);
    doc.roundedRect(R - 32, y - 3, 32, 7, 3.5, 3.5, 'F');
    text('FEE INVOICE', R - 16, y + 1.8, { size: 7.5, bold: true, color: TAG_TEXT, center: true });
    text(inst.invoiceNumber, R, y + 10, { size: 10, bold: true, right: true });
    text(`Issued ${formatDate(inst.issuedAt)}`, R, y + 14.5, { size: 8, color: MUTED, right: true });
    y += 22;

    // Headline panel
    const tone = f.settled ? TONES.ok : inst.status === 'overdue' ? TONES.bad : TONES.due;
    box(M, y, R - M, 26, tone.fill, tone.border);
    text(f.settled ? 'INSTALLMENT PAID' : 'BALANCE DUE', M + 7, y + 8, { size: 8, bold: true, color: tone.text });
    text(money(f.settled ? (f.paid || f.total) : f.balance), M + 7, y + 17.5, { size: 20, bold: true, color: tone.strong });
    if (!f.settled && f.balance > 0) text(`Due on ${formatDate(inst.dueDate)}`, M + 7, y + 22.5, { size: 8.5, color: tone.text });
    doc.setDrawColor(...tone.text);
    doc.setLineWidth(0.8);
    doc.circle(R - 16, y + 13, 10, 'S');
    doc.setLineWidth(0.2);
    text(f.settled ? 'PAID' : inst.status === 'overdue' ? 'OVERDUE' : 'DUE', R - 16, y + 14.5, { size: f.settled ? 11 : 8.5, bold: true, color: tone.text, center: true });
    y += 32;

    // Two cards
    const cardW = (R - M - 6) / 2;
    const cardRows = (x: number, title: string, rows: Array<[string, string]>) => {
        box(x, y, cardW, 8 + rows.length * 6.4 + 3, LIGHT, BORDER);
        text(title.toUpperCase(), x + 5, y + 6, { size: 7.5, bold: true, color: INDIGO });
        rows.forEach(([label, value], i) => {
            const ty = y + 12.5 + i * 6.4;
            text(label, x + 5, ty, { size: 8.5, color: MUTED });
            text(fit(value, cardW - 34, 8.5), x + cardW - 5, ty, { size: 8.5, bold: true, right: true });
        });
    };
    const billed: Array<[string, string]> = [[l.student, ctx.studentName], [`${l.student} ID`, ctx.studentCode], ['Guardian', ctx.guardianName ?? '—'], ['Branch', course.branchName ?? ctx.branchName ?? '—']];
    const details: Array<[string, string]> = [[l.course, `${course.courseTitle} (${course.courseCode})`], [l.batch, course.batchName ?? '—'],
        ['Installment', installmentLabel(inst, course)], ['Due date', formatDate(inst.dueDate)], ['Status', f.statusLabel]];
    cardRows(M, 'Billed to', billed);
    cardRows(M + cardW + 6, 'Invoice details', details);
    y += 8 + details.length * 6.4 + 3 + 8;

    // Table with navy header
    const tableHeader = (cols: Array<[string, number, boolean?]>) => {
        need(9);
        doc.setFillColor(...NAVY);
        doc.roundedRect(M, y, R - M, 8, 2, 2, 'F');
        doc.rect(M, y + 4, R - M, 4, 'F');
        cols.forEach(([h, x, right]) => text(h.toUpperCase(), x, y + 5.3, { size: 7.5, bold: true, color: WHITE, right }));
        y += 8;
    };
    const line = (label: string, value: string, opt: { bold?: boolean; color?: Rgb; fill?: boolean; sub?: string } = {}) => {
        const h = opt.sub ? 11 : 8;
        need(h);
        doc.setFillColor(...(opt.fill ? [241, 245, 249] as Rgb : WHITE));
        doc.setDrawColor(...BORDER);
        doc.rect(M, y, R - M, h, 'FD');
        text(fit(label, 120), M + 4, y + 5.3, { bold: opt.bold || !!opt.sub });
        if (opt.sub) text(fit(opt.sub, 120, 7.5), M + 4, y + 9, { size: 7.5, color: MUTED });
        text(value, R - 4, y + 5.3, { bold: true, color: opt.color, right: true });
        y += h;
    };
    tableHeader([['Description', M + 4], ['Amount', R - 4, true]]);
    f.lines.forEach((x, i) => line(i === 0 ? docDesignation(inst.designation, l) : x.label, `${x.amount < 0 ? '- ' : ''}${money(Math.abs(x.amount))}`, i === 0 ? { sub: x.label } : {}));
    line('Installment total', money(f.total), { bold: true, fill: true });
    line('Amount received', money(f.paid), { color: TONES.ok.text });
    if (f.movedToLater > 0) line('Unpaid balance added to later installments', money(f.movedToLater), { color: TONES.due.text });
    line('Balance due on this installment', money(f.balance), { bold: true, fill: true, color: f.balance > 0 ? TONES.bad.text : TONES.ok.text });
    y += 9;

    // Payments
    need(18);
    text('PAYMENTS RECEIVED', M, y, { size: 8.5, bold: true, color: NAVY });
    y += 3;
    if (f.payments.length === 0) {
        text('No payment received yet.', M, y + 5, { color: MUTED });
        y += 9;
    } else {
        const columns = [M + 4, M + 54, M + 84, M + 114];
        tableHeader([['Receipt', columns[0]], ['Date', columns[1]], ['Method', columns[2]], ['Reference', columns[3]], ['Amount', R - 4, true]]);
        f.payments.forEach((p, i) => {
            need(8);
            doc.setFillColor(...(i % 2 ? [251, 252, 254] as Rgb : WHITE));
            doc.setDrawColor(...BORDER);
            doc.rect(M, y, R - M, 7.5, 'FD');
            text(p.receiptNumber, columns[0], y + 5, { size: 8 });
            text(formatDate(p.createdAt), columns[1], y + 5, { size: 8 });
            text(fit(p.paymentMethod, 27, 8), columns[2], y + 5, { size: 8 });
            text(fit(p.reference || '—', 36, 8), columns[3], y + 5, { size: 8 });
            text(money(p.amount), R - 4, y + 5, { size: 8.5, bold: true, color: TONES.ok.text, right: true });
            y += 7.5;
        });
    }
    if (f.awaiting > 0) {
        y += 4;
        need(10);
        box(M, y, R - M, 9, [238, 242, 255], [199, 210, 254], 2);
        text(`${money(f.awaiting)} is awaiting verification and is not counted as received.`, M + 4, y + 5.8, { size: 8.5, color: TAG_TEXT });
        y += 9;
    }
    y += 8;

    // Course summary (right-aligned)
    const summaryRows: Array<[string, string, Rgb?]> = [
        [`${l.course} fee`, money(course.totalFee)], ...(course.creditApplied > 0 ? [['Credit applied', `- ${money(course.creditApplied)}`] as [string, string]] : []),
        ['Paid to date', money(course.paidAmount), TONES.ok.text], [`${l.course} balance`, money(course.balanceAmount), course.balanceAmount > 0 ? TONES.bad.text : TONES.ok.text],
    ];
    const sh = summaryRows.length * 6.5 + 6;
    need(sh + 2);
    const sx = W / 2 + 5;
    box(sx, y, R - sx, sh, LIGHT, BORDER);
    summaryRows.forEach(([label, value, color], i) => {
        const last = i === summaryRows.length - 1;
        if (last) { doc.setDrawColor(...NAVY); doc.setLineWidth(0.5); doc.line(sx + 4, y + 3 + i * 6.5, R - 4, y + 3 + i * 6.5); doc.setLineWidth(0.2); }
        text(label, sx + 4, y + 7.5 + i * 6.5, { size: 8.5, color: last ? DARK : MUTED, bold: last });
        text(value, R - 4, y + 7.5 + i * 6.5, { bold: true, color, right: true });
    });

    // Footer on every page
    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
        doc.setPage(p);
        doc.setDrawColor(...BORDER);
        doc.line(M, 280, R, 280);
        text(`Computer-generated document issued by ${fit(ctx.academy.name, 90, 7.5)}. No signature required.`, M, 285, { size: 7.5, color: MUTED });
        text(`${inst.invoiceNumber}${pages > 1 ? `  ·  Page ${p} of ${pages}` : ''}`, R, 285, { size: 7.5, color: MUTED, right: true });
    }
    doc.save(`Invoice-${inst.invoiceNumber}.pdf`);
}
