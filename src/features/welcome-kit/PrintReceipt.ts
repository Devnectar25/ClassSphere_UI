import type { KitDistribution, KitItem } from './types';
import { card, cards, chip, esc, field, fieldHtml, hero, note, openPrint, printShell, section, signatures } from '@/lib/print-theme';

/** Welcome kit hand-over receipt, in the shared print look (`@/lib/print-theme`). */
export function printWelcomeKitReceipt(params: {
    academyName: string;
    studentLabel: string;
    programLabel: string;
    distribution: KitDistribution;
    itemsById: Record<string, KitItem>;
}) {
    const { academyName, studentLabel, programLabel, distribution, itemsById } = params;
    const issued = distribution.items.filter(i => i.qtyIssued > 0);
    const pending = distribution.items.filter(i => i.qtyIssued < i.qtyRequired);
    const issuedQty = issued.reduce((n, i) => n + i.qtyIssued, 0);
    const pendingQty = pending.reduce((n, i) => n + (i.qtyRequired - i.qtyIssued), 0);
    const complete = pending.length === 0;

    const rows = (lines: typeof distribution.items, isPending: boolean) => lines.map(line => {
        const item = itemsById[line.itemId];
        const name = `${item?.name ?? line.itemId}${item?.hasSizes && line.size ? ` (${line.size})` : ''}`;
        const qty = isPending ? line.qtyRequired - line.qtyIssued : line.qtyIssued;
        const status = isPending ? `${line.status}${line.note ? ` — ${line.note}` : ''}` : 'Issued';
        return `<tr><td><b>${esc(name)}</b></td><td class="c">${esc(qty)}</td><td>${isPending ? esc(status) : chip('Issued', 'ok')}</td></tr>`;
    }).join('');

    const body = `${hero({
        label: 'Welcome kit', value: complete ? 'All items issued' : `${pendingQty} item${pendingQty === 1 ? '' : 's'} pending`,
        sub: `${issuedQty} item${issuedQty === 1 ? '' : 's'} handed over`, tone: complete ? 'ok' : 'due',
        stamp: complete ? { text: 'DONE', sub: 'COMPLETE' } : { text: 'PART', sub: 'PENDING ITEMS' },
    })}
${cards(card(studentLabel, field('Name', distribution.studentName, 'big') + field('Branch', distribution.branchName || distribution.branchId) + field(programLabel, distribution.programName || 'General')),
        card('Kit', field('Kit template', distribution.templateName || 'Welcome Kit') + fieldHtml('Status', chip(distribution.status, complete ? 'ok' : 'due')) + field('Issued by', distribution.issuedBy)
            + field('Date', new Date(distribution.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }))))}
${section(`Issued items (${issued.length})`)}${issued.length === 0 ? '<div class="empty">No items issued yet.</div>'
        : `<table class="tbl"><thead><tr><th>Item</th><th class="c">Qty</th><th>Status</th></tr></thead><tbody>${rows(issued, false)}</tbody></table>`}
${section(`Pending items (${pending.length})`)}${pending.length === 0 ? note('All kit items have been issued.', 'ok')
        : `<table class="tbl"><thead><tr><th>Item</th><th class="c">Qty pending</th><th>Reason / note</th></tr></thead><tbody>${rows(pending, true)}</tbody></table>`}
${signatures(`Issued by (${distribution.issuedBy})`, `${studentLabel} / Guardian signature`)}`;

    openPrint(printShell({
        title: `Welcome Kit Receipt — ${distribution.id}`, docType: 'Kit receipt', number: distribution.id,
        date: new Date(distribution.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
        brand: { name: academyName || 'Academy' }, body, footer: `Welcome kit hand-over record of ${esc(academyName || 'the academy')}.`,
    }));
}
