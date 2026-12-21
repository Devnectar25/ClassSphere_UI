/** Printable test report card, shared by the Tests page and the parent portal. */
import { formatDate } from '@/lib/api';
import { card, cards, chip, esc, field, hero, printShell, section, stats, type PrintBrand, type Tone } from '@/lib/print-theme';

export interface ReportCardData {
    studentName: string;
    enrollmentNumber?: string | null;
    batchName?: string | null;
    testTitle: string;
    testType?: string | null;
    testDate: string;
    subjects: Array<{ name: string; maxMarks: number | string; marks?: number | string | null; absent?: boolean; grade?: string | null; remarks?: string | null }>;
    total: number | string | null;
    maxTotal: number | string;
    percentage: number | string | null;
    grade?: string | null;
    rank?: number | string | null;
    classSize?: number | string | null;
}

const pctTone = (pct: number): Tone => (pct >= 75 ? 'ok' : pct >= 40 ? 'due' : 'bad');

export function reportCardHtml(r: ReportCardData, brand: PrintBrand, studentLabel = 'Student') {
    const pct = Number(r.percentage);
    const tone = Number.isFinite(pct) ? pctTone(pct) : 'info';
    const rows = r.subjects.map(s => {
        const sp = !s.absent && Number(s.maxMarks) > 0 && s.marks !== null && s.marks !== undefined && s.marks !== '' ? (Number(s.marks) / Number(s.maxMarks)) * 100 : null;
        return `<tr><td><b>${esc(s.name)}</b></td><td class="n">${s.absent ? chip('Absent', 'bad') : `<b>${esc(s.marks)}</b>`}</td><td class="n">${esc(s.maxMarks)}</td>
<td class="n">${sp === null ? '—' : `${sp.toFixed(1)}%`}</td><td class="c">${s.grade ? chip(s.grade, sp === null ? 'muted' : pctTone(sp)) : '—'}</td><td>${esc(s.remarks || '—')}</td></tr>`;
    }).join('');
    const body = `${hero({ label: `${r.testTitle}${r.testType ? ` · ${r.testType}` : ''}`, value: Number.isFinite(pct) ? `${pct}%` : '—',
        sub: `${r.total ?? '—'} of ${r.maxTotal} marks`, tone, stamp: r.grade ? { text: String(r.grade), sub: 'GRADE' } : null })}
${cards(card(studentLabel, field('Name', r.studentName, 'big') + field('Enrollment no.', r.enrollmentNumber, 'mono') + field('Batch', r.batchName)),
        card('Test', field('Test', r.testTitle) + field('Type', r.testType) + field('Date', formatDate(r.testDate))))}
${stats([
        { label: 'Total', value: `${r.total ?? '—'} / ${r.maxTotal}` },
        { label: 'Percentage', value: Number.isFinite(pct) ? `${pct}%` : '—', tone },
        { label: 'Grade', value: r.grade ?? '—', tone },
        { label: 'Rank', value: r.rank ? `${r.rank}${r.classSize ? ` of ${r.classSize}` : ''}` : '—' },
    ])}
${section('Subject-wise marks')}<table class="tbl"><thead><tr><th>Subject</th><th class="n">Marks</th><th class="n">Max</th><th class="n">%</th><th class="c">Grade</th><th>Remarks</th></tr></thead><tbody>${rows}</tbody></table>`;
    return printShell({ title: `Report Card — ${r.studentName}`, docType: 'Report card', number: r.enrollmentNumber || null, date: formatDate(r.testDate), brand, body,
        footer: `Computer-generated report card issued by ${esc(brand.name)}.` });
}
