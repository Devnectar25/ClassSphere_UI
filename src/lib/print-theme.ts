/**
 * One look for every printable document (receipts, invoices, statements, payslips, report cards, kit receipts):
 * a coloured band, the academy header with a document badge, a headline panel, information cards, navy-headed tables
 * and a footer. Colours print even when the browser's "Background graphics" option is off.
 *
 * Every value from data must go through `esc` (the helpers below do this for the values they are given).
 * The ID card has its own design and does not use this.
 */

export interface PrintBrand { name: string; logoUrl?: string | null; address?: string | null; phone?: string | null; email?: string | null }

export type Tone = 'ok' | 'due' | 'bad' | 'info' | 'muted';

export const esc = (v: unknown) => String(v ?? '—').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/** A label / value row inside a card. `cls`: 'big', 'mono', 'ok', 'due', 'bad'. */
export const field = (label: string, value: unknown, cls = '') =>
    `<div class="f"><span>${esc(label)}</span><b class="${cls}">${esc(value === '' || value === null || value === undefined ? '—' : value)}</b></div>`;

/** A field whose value is ready-made HTML (e.g. a chip). */
export const fieldHtml = (label: string, html: string) => `<div class="f"><span>${esc(label)}</span><b>${html}</b></div>`;

export const card = (title: string, rows: string) => `<div class="card"><h4>${esc(title)}</h4>${rows}</div>`;

/** Two (or three) cards side by side. */
export const cards = (...items: string[]) => `<div class="cards${items.length === 3 ? ' three' : ''}">${items.join('')}</div>`;

export const chip = (text: string, tone: Tone = 'info') => `<span class="chip ${tone}">${esc(text)}</span>`;

export const section = (title: string) => `<h3 class="sec">${esc(title)}</h3>`;

export const note = (html: string, tone: Tone = 'info') => `<div class="note ${tone}">${html}</div>`;

/** Headline panel: a label, a large value, a line under it and an optional round stamp. */
export function hero(o: { label: string; value: string; sub?: string | null; tone?: Tone; stamp?: { text: string; sub?: string } | null; side?: string }) {
    const tone = o.tone ?? 'ok';
    return `<div class="hero ${tone}"><div><div class="lbl">${esc(o.label)}</div><div class="amt">${esc(o.value)}</div>${o.sub ? `<div class="words">${esc(o.sub)}</div>` : ''}</div>
${o.side ?? ''}${o.stamp ? `<div class="stamp ${tone}${o.stamp.text.length <= 2 ? ' xl' : ''}">${esc(o.stamp.text)}${o.stamp.sub ? `<small>${esc(o.stamp.sub)}</small>` : ''}</div>` : ''}</div>`;
}

/** Small figure tiles in a row (e.g. Total / Percentage / Grade / Rank). */
export const stats = (items: Array<{ label: string; value: unknown; tone?: Tone }>) =>
    `<div class="stats">${items.map(s => `<div class="stat ${s.tone ?? ''}"><span>${esc(s.label)}</span><b>${esc(s.value)}</b></div>`).join('')}</div>`;

/** Right-aligned totals box: [label, value, tone?]; the last row is shown as the grand total. */
export function summary(rows: Array<[string, string, Tone?]>) {
    return `<div class="sumwrap"><div class="sum">${rows.map(([label, value, tone], i) =>
        `<div class="srow${i === rows.length - 1 ? ' grand' : ''}"><span>${esc(label)}</span><b class="${tone ?? ''}">${esc(value)}</b></div>`).join('')}</div></div>`;
}

/** Signature lines at the bottom of a document. */
export const signatures = (...labels: string[]) => `<div class="sigs">${labels.map(l => `<div><div class="sigline"></div>${esc(l)}</div>`).join('')}</div>`;

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen',
    'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const below100 = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);
const below1000 = (n: number) => [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : '', below100(n % 100)].filter(Boolean).join(' ');

/** Whole number in Indian words: 1,25,000 → "One Lakh Twenty Five Thousand". */
function indianWords(n: number): string {
    if (n === 0) return 'Zero';
    const parts: string[] = [];
    const crore = Math.floor(n / 10_000_000);
    if (crore) parts.push(`${indianWords(crore)} Crore`);
    const lakh = Math.floor((n % 10_000_000) / 100_000);
    if (lakh) parts.push(`${below100(lakh)} Lakh`);
    const thousand = Math.floor((n % 100_000) / 1000);
    if (thousand) parts.push(`${below100(thousand)} Thousand`);
    if (n % 1000) parts.push(below1000(n % 1000));
    return parts.join(' ');
}

/** "Rupees One Thousand Eight Hundred Only" for INR; null for other currencies. */
export function amountInWords(amount: number, currency: string): string | null {
    if (currency !== 'INR' || !Number.isFinite(amount) || amount < 0) return null;
    const total = Math.round(amount * 100);
    const paise = total % 100;
    return `Rupees ${indianWords(Math.floor(total / 100))}${paise ? ` and ${below100(paise)} Paise` : ''} Only`;
}

const CSS = `
@page{size:A4 portrait;margin:12mm}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:'Segoe UI',Inter,system-ui,Arial,sans-serif;color:#0f172a;font-size:13px;line-height:1.5;background:#fff}
.sheet{max-width:780px;margin:24px auto;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden}
.bar{height:8px;background:linear-gradient(90deg,#1e3a8a,#4f46e5 55%,#0ea5e9)}
.head{display:flex;justify-content:space-between;align-items:flex-start;gap:24px;padding:22px 28px 18px}
.brand{display:flex;gap:14px;align-items:center;min-width:0}
.logo{max-height:56px;max-width:120px;object-fit:contain}
.monogram{width:52px;height:52px;border-radius:12px;background:#1e3a8a;color:#fff;font-size:24px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.name{font-size:21px;font-weight:800;color:#1e3a8a;letter-spacing:-.01em}
.contact{color:#64748b;font-size:11.5px;margin-top:2px}.dot{margin:0 6px;color:#cbd5e1}
.title{text-align:right;flex-shrink:0}
.tag{display:inline-block;background:#eef2ff;color:#3730a3;font-weight:800;font-size:11px;letter-spacing:.14em;padding:5px 12px;border-radius:999px;text-transform:uppercase}
.no{font-family:Consolas,monospace;font-weight:700;font-size:13.5px;margin-top:8px}
.date{color:#64748b;font-size:12px}
.content{padding:0 28px}
.content>*+*{margin-top:16px}
.hero{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:20px 24px;border-radius:12px;border:1px solid}
.hero.ok{background:linear-gradient(135deg,#ecfdf5,#f0fdfa);border-color:#a7f3d0}.hero.ok .lbl,.hero.ok .words{color:#047857}.hero.ok .amt{color:#065f46}
.hero.due{background:linear-gradient(135deg,#fffbeb,#fef3c7);border-color:#fde68a}.hero.due .lbl,.hero.due .words{color:#b45309}.hero.due .amt{color:#92400e}
.hero.bad{background:linear-gradient(135deg,#fef2f2,#fee2e2);border-color:#fecaca}.hero.bad .lbl,.hero.bad .words{color:#b91c1c}.hero.bad .amt{color:#991b1b}
.hero.info,.hero.muted{background:linear-gradient(135deg,#eef2ff,#e0f2fe);border-color:#c7d2fe}.hero.info .lbl,.hero.info .words{color:#4338ca}.hero.info .amt{color:#1e3a8a}
.lbl{font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}
.amt{font-size:32px;font-weight:800;letter-spacing:-.02em;line-height:1.15;margin-top:2px}
.words{font-size:12px;margin-top:4px;font-style:italic}
.stamp{flex-shrink:0;width:96px;height:96px;border-radius:50%;border:3px solid;display:flex;flex-direction:column;align-items:center;justify-content:center;
  transform:rotate(-12deg);font-weight:800;letter-spacing:.1em;font-size:17px;background:#fff;text-align:center;line-height:1.1}
.stamp.xl{font-size:36px;letter-spacing:0}.stamp small{font-size:8.5px;letter-spacing:.1em;font-weight:700;margin-top:3px}
.stamp.ok{border-color:#059669;color:#059669}.stamp.due{border-color:#d97706;color:#d97706}.stamp.bad{border-color:#dc2626;color:#dc2626}.stamp.info,.stamp.muted{border-color:#4f46e5;color:#4f46e5}
.cards{display:grid;grid-template-columns:1fr 1fr;gap:16px}.cards.three{grid-template-columns:1fr 1fr 1fr}
.card{border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;background:#f8fafc;min-width:0}
.card h4{margin:0 0 8px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#4f46e5}
.f{display:flex;justify-content:space-between;gap:14px;padding:4px 0;border-bottom:1px dashed #e2e8f0}.f:last-child{border-bottom:none}
.f span{color:#64748b;white-space:nowrap}.f b{text-align:right;font-weight:600;word-break:break-word}
b.big{font-size:15px;font-weight:700}.mono{font-family:Consolas,monospace}
.ok{color:#047857}.due{color:#b45309}.bad{color:#b91c1c}
.chip{display:inline-block;padding:2px 10px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:.03em;white-space:nowrap}
.chip.ok{background:#dcfce7;color:#15803d}.chip.due{background:#fef3c7;color:#b45309}.chip.bad{background:#fee2e2;color:#b91c1c}.chip.info{background:#e0e7ff;color:#3730a3}.chip.muted{background:#f1f5f9;color:#475569}
h3.sec{margin:22px 0 8px;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#1e3a8a}
table.tbl{width:100%;border-collapse:separate;border-spacing:0;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden}
.tbl th{background:#1e3a8a;color:#fff;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;text-align:left;padding:10px 12px;font-weight:700}
.tbl td{padding:10px 12px;border-top:1px solid #e2e8f0;vertical-align:top}
.tbl tbody tr:nth-child(even) td{background:#fbfcfe}
.tbl .n{text-align:right;white-space:nowrap}.tbl .nw{white-space:nowrap}.tbl .c{text-align:center}.sub{color:#64748b;font-size:11.5px;margin-top:2px}
.tbl tr.total td{background:#f1f5f9;font-weight:800;font-size:13.5px}
.tbl tr.strong td{font-weight:700}
.empty{color:#64748b;font-style:italic;padding:10px 2px}
.note{padding:12px 16px;border-radius:10px;font-size:12.5px;border:1px solid}
.note.info{background:#eef2ff;color:#3730a3;border-color:#c7d2fe}.note.ok{background:#ecfdf5;color:#047857;border-color:#a7f3d0}
.note.due{background:#fffbeb;color:#92400e;border-color:#fde68a}.note.bad{background:#fef2f2;color:#991b1b;border-color:#fecaca}.note.muted{background:#f8fafc;color:#475569;border-color:#e2e8f0}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px}
.stat{border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;background:#f8fafc}
.stat span{display:block;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:#64748b;font-weight:700}.stat b{font-size:20px;font-weight:800;color:#1e3a8a}
.stat.ok b{color:#047857}.stat.due b{color:#b45309}.stat.bad b{color:#b91c1c}
.sumwrap{display:flex;justify-content:flex-end}.sum{min-width:320px;border:1px solid #e2e8f0;border-radius:12px;padding:10px 16px;background:#f8fafc}
.srow{display:flex;justify-content:space-between;gap:20px;padding:5px 0}.srow span{color:#64748b}.srow.grand{border-top:2px solid #1e3a8a;margin-top:4px;padding-top:8px;font-size:14.5px}
.srow.grand span{color:#0f172a;font-weight:700}.srow.grand b{font-weight:800}
.sigs{display:grid;grid-template-columns:1fr 1fr;gap:48px;margin-top:48px!important;color:#64748b;font-size:12px;text-align:center}.sigline{border-top:1px solid #94a3b8;margin-bottom:6px}
.foot{display:flex;justify-content:space-between;gap:16px;margin-top:24px;padding:12px 28px 16px;border-top:1px solid #e2e8f0;color:#94a3b8;font-size:11px}
@media print{.sheet{margin:0;border-radius:10px}}
`;

/**
 * A complete printable page. `docType` is the badge (e.g. "Fee invoice"), `number` the document number, `date` the line
 * under it (already formatted). `body` is built from the helpers above. Prints on load unless `autoPrint` is false.
 */
export function printShell(o: { title: string; docType: string; number?: string | null; date?: string | null; brand: PrintBrand; body: string; footer?: string; autoPrint?: boolean }) {
    const b = o.brand;
    const logo = b.logoUrl ? `<img class="logo" src="${esc(b.logoUrl)}" alt="">` : `<div class="monogram">${esc((b.name || 'A').trim().charAt(0).toUpperCase())}</div>`;
    const contact = [b.address, b.phone, b.email].filter(Boolean).map(esc).join('<span class="dot">•</span>');
    const footer = o.footer ?? `Computer-generated document issued by ${esc(b.name)}. No signature required.`;
    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(o.title)}</title><style>${CSS}</style></head><body><div class="sheet"><div class="bar"></div>
<div class="head"><div class="brand">${logo}<div style="min-width:0"><div class="name">${esc(b.name)}</div><div class="contact">${contact || '&nbsp;'}</div></div></div>
<div class="title"><span class="tag">${esc(o.docType)}</span>${o.number ? `<div class="no">${esc(o.number)}</div>` : ''}${o.date ? `<div class="date">${esc(o.date)}</div>` : ''}</div></div>
<div class="content">${o.body}</div>
<div class="foot"><span>${footer}</span>${o.number ? `<span class="mono">${esc(o.number)}</span>` : ''}</div>
</div>${o.autoPrint === false ? '' : '<script>window.onload=function(){setTimeout(function(){window.print()},150)}<\/script>'}</body></html>`;
}

/** Opens a document for printing or saving as PDF; false when the browser blocked the window. */
export function openPrint(html: string): boolean {
    const w = window.open('', '_blank', 'width=860,height=980');
    if (!w) return false;
    w.document.write(html);
    w.document.close();
    return true;
}
