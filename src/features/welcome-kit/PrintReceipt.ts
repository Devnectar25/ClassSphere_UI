import type { KitDistribution, KitItem } from './types';

export function printWelcomeKitReceipt(params: {
    academyName: string;
    studentLabel: string;
    programLabel: string;
    distribution: KitDistribution;
    itemsById: Record<string, KitItem>;
}) {
    const { academyName, studentLabel, programLabel, distribution, itemsById } = params;
    const win = window.open('', '_blank', 'width=720,height=840');
    if (!win) return;

    const issued = distribution.items.filter(i => i.qtyIssued > 0);
    const pending = distribution.items.filter(i => i.qtyIssued < i.qtyRequired);

    const rowHtml = (lines: typeof distribution.items, isPending: boolean) =>
        lines.map(line => {
            const item = itemsById[line.itemId];
            const sizeText = item?.hasSizes ? ` (${line.size})` : '';
            const qty = isPending ? line.qtyRequired - line.qtyIssued : line.qtyIssued;
            return `
                <tr>
                    <td>${item?.name ?? line.itemId}${sizeText}</td>
                    <td style="text-align:center;">${qty}</td>
                    <td>${isPending ? `${line.status}${line.note ? ` — ${line.note}` : ''}` : 'Issued'}</td>
                </tr>
            `;
        }).join('');

    win.document.write(`<!doctype html>
<html>
<head>
<title>Welcome Kit Receipt — ${distribution.id}</title>
<style>
  @page { size: A4; margin: 16mm; }
  body { font-family: system-ui, -apple-system, sans-serif; color: #0F172A; margin: 0; padding: 24px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #4F46E5; padding-bottom: 12px; margin-bottom: 16px; }
  h1 { margin: 0; font-size: 20px; color: #1E1B4B; }
  .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 24px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 12px 16px; font-size: 13px; margin-bottom: 18px; }
  h3 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.06em; color: #475569; margin: 16px 0 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { border: 1px solid #E2E8F0; padding: 8px 10px; text-align: left; }
  th { background: #F1F5F9; font-weight: 700; font-size: 11px; text-transform: uppercase; color: #475569; }
  .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 48px; font-size: 12px; color: #475569; }
  .sig-line { border-top: 1px solid #94A3B8; padding-top: 6px; text-align: center; }
  @media print { body { padding: 0; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${academyName || 'ClassSphere Academy'}</h1>
      <div style="font-size:12px;color:#64748B;margin-top:2px;">Welcome Kit Distribution Receipt</div>
    </div>
    <div style="text-align:right;font-size:12px;">
      <div><strong>Receipt:</strong> ${distribution.id}</div>
      <div><strong>Date:</strong> ${new Date(distribution.createdAt).toLocaleDateString()}</div>
    </div>
  </div>

  <div class="meta">
    <div><strong>${studentLabel}:</strong> ${distribution.studentName}</div>
    <div><strong>Branch:</strong> ${distribution.branchName || distribution.branchId}</div>
    <div><strong>${programLabel}:</strong> ${distribution.programName || 'General'}</div>
    <div><strong>Kit Template:</strong> ${distribution.templateName || 'Welcome Kit'}</div>
    <div><strong>Status:</strong> ${distribution.status}</div>
    <div><strong>Issued By:</strong> ${distribution.issuedBy}</div>
  </div>

  <h3>Issued Items (${issued.length})</h3>
  ${issued.length === 0 ? '<p style="font-size:12px;color:#64748B;">No items issued yet.</p>' : `
  <table>
    <thead><tr><th>Item</th><th style="text-align:center;">Qty</th><th>Status</th></tr></thead>
    <tbody>${rowHtml(issued, false)}</tbody>
  </table>`}

  <h3>Pending Items (${pending.length})</h3>
  ${pending.length === 0 ? '<p style="font-size:12px;color:#059669;">All kit items issued.</p>' : `
  <table>
    <thead><tr><th>Item</th><th style="text-align:center;">Qty Pending</th><th>Reason / Note</th></tr></thead>
    <tbody>${rowHtml(pending, true)}</tbody>
  </table>`}

  <div class="sigs">
    <div class="sig-line">Issued By (${distribution.issuedBy})</div>
    <div class="sig-line">${studentLabel} / Guardian Signature</div>
  </div>
  <script>window.onload = () => { setTimeout(() => window.print(), 200); };</script>
</body>
</html>`);
    win.document.close();
}
