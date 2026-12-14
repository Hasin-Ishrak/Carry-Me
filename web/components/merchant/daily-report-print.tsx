'use client';

import { toast } from 'sonner';

import { formatDate, formatDateTime, formatMoney } from '@/lib/format';
import type { DailyReport } from '@/lib/types';

export interface PrintDailyReportsOptions {
  /** Force the merchant column even when every row shares one merchant. */
  showMerchant?: boolean;
  /** Extra context line printed under the report title. */
  subtitle?: string | null;
}

function esc(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toNumber(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const amount = typeof value === 'string' ? Number(value) : value;
  return Number.isFinite(amount) ? amount : 0;
}

function sortReports(reports: DailyReport[]): DailyReport[] {
  return [...reports].sort((a, b) => {
    const aTime = new Date(a.date).getTime();
    const bTime = new Date(b.date).getTime();
    return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
  });
}

function merchantLabel(report: DailyReport): string {
  return report.merchantName?.trim() || 'Unassigned merchant';
}

function topZoneLabel(report: DailyReport): string {
  if (!report.topZone) return '\u2014';
  const orders = report.topZoneOrders;
  return orders === undefined || orders === null
    ? report.topZone
    : `${report.topZone} \u00b7 ${orders}`;
}

const PRINT_STYLES = `
  @page { size: A4 portrait; margin: 14mm 12mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #ffffff; color: #0c1b2a; }
  body {
    font-family: "Helvetica Neue", Helvetica, Arial, sans-serif;
    font-size: 10pt;
    line-height: 1.42;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .mono { font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace; }
  .sheet { max-width: 186mm; margin: 0 auto; }
  .brand-rule { height: 3px; background: #1457ff; margin-bottom: 10px; }
  .brand-row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
  .brand { font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
    font-size: 9pt; letter-spacing: 0.26em; text-transform: uppercase; color: #1457ff; }
  .doc-no { font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
    font-size: 8pt; letter-spacing: 0.12em; text-transform: uppercase; color: #5b6b7b; }
  h1 { margin: 6px 0 0; font-size: 20pt; line-height: 1.1; letter-spacing: -0.01em; color: #0c1b2a; }
  .meta { margin-top: 8px; display: grid; grid-template-columns: 1fr 1fr; gap: 2px 16px; }
  .meta dt { font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
    font-size: 7.5pt; letter-spacing: 0.16em; text-transform: uppercase; color: #5b6b7b; }
  .meta dd { margin: 0 0 4px; font-size: 9.5pt; }
  .rule { height: 1px; background: #0c1b2a; opacity: 0.18; margin: 12px 0; }
  .totals { width: 100%; border-collapse: collapse; margin: 0 0 4px; }
  .totals td { width: 16.66%; padding: 7px 8px 8px; border: 1px solid rgba(12, 27, 42, 0.16);
    vertical-align: top; }
  .totals .label { display: block; font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
    font-size: 7pt; letter-spacing: 0.16em; text-transform: uppercase; color: #5b6b7b; }
  .totals .value { display: block; margin-top: 3px; font-size: 12pt; font-weight: 700;
    font-variant-numeric: tabular-nums; }
  .totals .value.money { font-size: 10.5pt; }
  table.ledger { width: 100%; border-collapse: collapse; }
  table.ledger thead th {
    font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
    font-size: 7pt; letter-spacing: 0.12em; text-transform: uppercase; color: #5b6b7b;
    text-align: left; padding: 6px 6px; border-bottom: 1.5px solid #0c1b2a;
  }
  table.ledger td { padding: 6px; border-bottom: 1px solid rgba(12, 27, 42, 0.14); vertical-align: top; }
  table.ledger tbody tr:nth-child(even) td { background: #f4f7f5; }
  .num { text-align: right; font-variant-numeric: tabular-nums;
    font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace; font-size: 9pt; }
  th.num { text-align: right; }
  .idx { width: 8mm; color: #5b6b7b;
    font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace; font-size: 8pt; }
  .date { font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace; font-size: 8.5pt; }
  tfoot td { border-top: 1.5px solid #0c1b2a; border-bottom: none; font-weight: 700; padding: 7px 6px; }
  .note { margin-top: 14px; padding: 9px 10px; border-left: 3px solid #1457ff; background: #f4f7f5;
    font-size: 8.5pt; color: #33485c; }
  .note strong { color: #0c1b2a; }
  .foot { margin-top: 10px; display: flex; justify-content: space-between; gap: 12px;
    font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
    font-size: 7.5pt; letter-spacing: 0.1em; text-transform: uppercase; color: #5b6b7b; }
`;

function buildTotals(reports: DailyReport[]) {
  return reports.reduce(
    (acc, report) => {
      acc.totalOrders += toNumber(report.totalOrders);
      acc.delivered += toNumber(report.delivered);
      acc.failed += toNumber(report.failed);
      acc.prepaid += toNumber(report.prepaidOrders);
      acc.revenue += toNumber(report.revenue);
      acc.cod += toNumber(report.codCollected);
      return acc;
    },
    { totalOrders: 0, delivered: 0, failed: 0, prepaid: 0, revenue: 0, cod: 0 },
  );
}

function buildReportHtml(
  reports: DailyReport[],
  showMerchant: boolean,
  subtitle?: string | null,
): string {
  const totals = buildTotals(reports);
  const names = Array.from(new Set(reports.map(merchantLabel)));
  const scope = names.length === 1 ? names[0] : 'All merchants';
  const dates = reports
    .map((report) => new Date(report.date).getTime())
    .filter((time) => Number.isFinite(time))
    .sort((a, b) => a - b);
  const coverage =
    dates.length > 0
      ? `${formatDate(new Date(dates[0]).toISOString())} \u2013 ${formatDate(
          new Date(dates[dates.length - 1]).toISOString(),
        )}`
      : '\u2014';
  const generated = formatDateTime(new Date().toISOString());

  const totalCells: Array<{ label: string; value: string; money?: boolean }> = [
    { label: 'Orders', value: String(totals.totalOrders) },
    { label: 'Delivered', value: String(totals.delivered) },
    { label: 'Failed', value: String(totals.failed) },
    { label: 'Prepaid', value: String(totals.prepaid) },
    { label: 'Revenue', value: formatMoney(totals.revenue), money: true },
    { label: 'COD collected', value: formatMoney(totals.cod), money: true },
  ];

  const rows = reports
    .map((report, index) => {
      const cells = [
        `<td class="idx">${esc(String(index + 1).padStart(2, '0'))}</td>`,
        `<td class="date">${esc(formatDate(report.date))}</td>`,
      ];
      if (showMerchant) {
        cells.push(`<td>${esc(merchantLabel(report))}</td>`);
      }
      cells.push(
        `<td class="num">${esc(toNumber(report.totalOrders))}</td>`,
        `<td class="num">${esc(toNumber(report.delivered))}</td>`,
        `<td class="num">${esc(toNumber(report.failed))}</td>`,
        `<td class="num">${esc(toNumber(report.prepaidOrders))}</td>`,
        `<td class="num">${esc(formatMoney(report.revenue))}</td>`,
        `<td class="num">${esc(formatMoney(report.codCollected))}</td>`,
        `<td>${esc(topZoneLabel(report))}</td>`,
      );
      return `<tr>${cells.join('')}</tr>`;
    })
    .join('');

  const headerCells = [
    '<th class="idx">#</th>',
    '<th>Date</th>',
    ...(showMerchant ? ['<th>Merchant</th>'] : []),
    '<th class="num">Orders</th>',
    '<th class="num">Delivered</th>',
    '<th class="num">Failed</th>',
    '<th class="num">Prepaid</th>',
    '<th class="num">Revenue</th>',
    '<th class="num">COD collected</th>',
    '<th>Top zone</th>',
  ];

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(`Carry Me daily close-out ${coverage}`)}</title>
<style>${PRINT_STYLES}</style>
</head>
<body>
<div class="sheet">
  <div class="brand-rule"></div>
  <div class="brand-row">
    <span class="brand">Carry Me</span>
    <span class="doc-no">Daily close-out ledger</span>
  </div>
  <h1>Daily sales close-out</h1>
  <dl class="meta">
    <div>
      <dt>Scope</dt>
      <dd>${esc(scope)}</dd>
    </div>
    <div>
      <dt>Coverage</dt>
      <dd>${esc(coverage)}</dd>
    </div>
    <div>
      <dt>Generated</dt>
      <dd>${esc(generated)}</dd>
    </div>
    <div>
      <dt>Records</dt>
      <dd>${esc(`${reports.length} ${reports.length === 1 ? 'close-out' : 'close-outs'}`)}</dd>
    </div>
  </dl>
  ${subtitle ? `<p class="mono" style="margin:8px 0 0;font-size:8pt;color:#5b6b7b;">${esc(subtitle)}</p>` : ''}
  <div class="rule"></div>
  <table class="totals" role="presentation">
    <tbody>
      <tr>
        ${totalCells
          .map(
            (cell) =>
              `<td><span class="label">${esc(cell.label)}</span><span class="value${
                cell.money ? ' money' : ''
              }">${esc(cell.value)}</span></td>`,
          )
          .join('')}
      </tr>
    </tbody>
  </table>
  <table class="ledger">
    <caption class="mono" style="caption-side:top;text-align:left;font-size:8pt;letter-spacing:.12em;text-transform:uppercase;color:#5b6b7b;padding:10px 0 4px;">Close-out lines</caption>
    <thead><tr>${headerCells.join('')}</tr></thead>
    <tbody>${rows}</tbody>
    <tfoot>
      <tr>
        <td class="idx"></td>
        <td class="date">Totals</td>
        ${showMerchant ? '<td></td>' : ''}
        <td class="num">${esc(totals.totalOrders)}</td>
        <td class="num">${esc(totals.delivered)}</td>
        <td class="num">${esc(totals.failed)}</td>
        <td class="num">${esc(totals.prepaid)}</td>
        <td class="num">${esc(formatMoney(totals.revenue))}</td>
        <td class="num">${esc(formatMoney(totals.cod))}</td>
        <td></td>
      </tr>
    </tfoot>
  </table>
  <p class="note"><strong>Cash note.</strong> Prepaid money is collected by the merchant at order intake. COD money is collected by the rider at handover and reconciled against this ledger.</p>
  <div class="foot">
    <span>Carry Me courier network</span>
    <span>${esc(`Generated ${generated}`)}</span>
  </div>
</div>
<script>
(function () {
  var fired = false;
  function run() {
    if (fired) return;
    fired = true;
    try { window.focus(); } catch (error) {}
    window.print();
  }
  if (document.readyState === 'complete') {
    setTimeout(run, 150);
  } else {
    window.addEventListener('load', function () { setTimeout(run, 150); });
  }
  window.addEventListener('afterprint', function () {
    try { window.close(); } catch (error) {}
  });
})();
</script>
</body>
</html>`;
}

/**
 * Opens a print-ready A4 close-out report in a new window and triggers the
 * browser print dialog. The user saves the result as PDF from that dialog.
 * Returns false when the pop-up was blocked or the document could not be built.
 */
export function printDailyReports(
  reports: DailyReport[],
  options: PrintDailyReportsOptions = {},
): boolean {
  const rows = sortReports(reports);

  if (rows.length === 0) {
    toast.error('Nothing to print', {
      description: 'Load the daily close-out ledger first.',
    });
    return false;
  }

  const merchants = new Set(rows.map(merchantLabel));
  const showMerchant = options.showMerchant ?? merchants.size > 1;
  const html = buildReportHtml(rows, showMerchant, options.subtitle);

  let win: Window | null = null;
  try {
    win = window.open('', '_blank', 'width=1024,height=768');
  } catch {
    win = null;
  }

  if (!win) {
    toast.error('Pop-up blocked', {
      description: 'Allow pop-ups for Carry Me, then choose Download PDF again.',
    });
    return false;
  }

  try {
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    return true;
  } catch {
    try {
      win.close();
    } catch {
      /* window already gone */
    }
    toast.error('Could not build the report', {
      description: 'Allow pop-ups for this site and try again.',
    });
    return false;
  }
}
