'use client';

import { formatDate, formatDateTime, formatMoney } from '@/lib/format';
import type { MerchantAnalytics } from '@/lib/types';

function esc(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function rateLabel(rate: number): string {
  return Number.isFinite(rate) ? `${Math.round(rate * 10) / 10}%` : '\u2014';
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
  .brand-rule { height: 3px; background: #b83a2e; margin-bottom: 10px; }
  .brand-row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
  .brand { font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
    font-size: 9pt; letter-spacing: 0.26em; text-transform: uppercase; color: #b83a2e; }
  .doc-no { font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
    font-size: 8pt; letter-spacing: 0.12em; text-transform: uppercase; color: #5b6b7b; }
  h1 { margin: 6px 0 0; font-size: 20pt; line-height: 1.1; letter-spacing: -0.01em; color: #0c1b2a; }
  .meta { margin-top: 8px; display: grid; grid-template-columns: 1fr 1fr; gap: 2px 16px; }
  .meta dt { font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
    font-size: 7.5pt; letter-spacing: 0.16em; text-transform: uppercase; color: #5b6b7b; }
  .meta dd { margin: 0 0 4px; font-size: 9.5pt; }
  .rule { height: 1px; background: #0c1b2a; opacity: 0.18; margin: 12px 0; }
  .totals { width: 100%; border-collapse: collapse; margin: 0 0 4px; table-layout: fixed; }
  .totals td { width: 25%; padding: 7px 8px 8px; border: 1px solid rgba(12, 27, 42, 0.16);
    vertical-align: top; }
  .totals .label { display: block; font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
    font-size: 7pt; letter-spacing: 0.14em; text-transform: uppercase; color: #5b6b7b; }
  .totals .value { display: block; margin-top: 3px; font-size: 12pt; font-weight: 700;
    font-variant-numeric: tabular-nums; }
  .totals .value.money { font-size: 10pt; }
  .section-title { margin: 16px 0 4px; font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
    font-size: 8pt; letter-spacing: 0.12em; text-transform: uppercase; color: #5b6b7b; }
  table.ledger { width: 100%; border-collapse: collapse; }
  table.ledger thead th {
    font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
    font-size: 7pt; letter-spacing: 0.12em; text-transform: uppercase; color: #5b6b7b;
    text-align: left; padding: 6px 6px; border-bottom: 1.5px solid #0c1b2a;
  }
  table.ledger td { padding: 6px; border-bottom: 1px solid rgba(12, 27, 42, 0.14); vertical-align: top; }
  table.ledger tbody tr:nth-child(even) td { background: #f4f7f5; }
  table.ledger tr { break-inside: avoid; }
  .num { text-align: right; font-variant-numeric: tabular-nums;
    font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace; font-size: 9pt; }
  th.num { text-align: right; }
  .idx { width: 8mm; color: #5b6b7b;
    font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace; font-size: 8pt; }
  .date { font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace; font-size: 8.5pt; }
  tfoot td { border-top: 1.5px solid #0c1b2a; border-bottom: none; font-weight: 700; padding: 7px 6px; }
  .note { margin-top: 14px; padding: 9px 10px; border-left: 3px solid #b83a2e; background: #f4f7f5;
    font-size: 8.5pt; color: #33485c; }
  .note strong { color: #0c1b2a; }
  .foot { margin-top: 10px; display: flex; justify-content: space-between; gap: 12px;
    font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
    font-size: 7.5pt; letter-spacing: 0.1em; text-transform: uppercase; color: #5b6b7b; }
`;

function buildAnalyticsHtml(analytics: MerchantAnalytics): string {
  const { totals } = analytics;
  const coverage = `${formatDate(analytics.from)} \u2013 ${formatDate(analytics.to)}`;
  const generated = formatDateTime(new Date().toISOString());

  const totalCells: Array<{ label: string; value: string; money?: boolean }> = [
    { label: 'Orders', value: String(totals.orders) },
    { label: 'Delivered', value: String(totals.delivered) },
    { label: 'Failed', value: String(totals.failed) },
    { label: 'Success rate', value: rateLabel(totals.successRate) },
    { label: 'Prepaid', value: String(totals.prepaid) },
    { label: 'Revenue', value: formatMoney(totals.revenue), money: true },
    { label: 'COD collected', value: formatMoney(totals.codCollected), money: true },
  ];

  const totalRows: string[] = [];
  for (let index = 0; index < totalCells.length; index += 4) {
    const row = totalCells.slice(index, index + 4);
    const cells = row.map(
      (cell) =>
        `<td><span class="label">${esc(cell.label)}</span><span class="value${
          cell.money ? ' money' : ''
        }">${esc(cell.value)}</span></td>`,
    );
    while (cells.length < 4) cells.push('<td></td>');
    totalRows.push(`<tr>${cells.join('')}</tr>`);
  }

  const topAreas = [...analytics.topAreas]
    .sort((a, b) => b.orders - a.orders)
    .slice(0, 8);
  const areaTotal = topAreas.reduce((sum, area) => sum + area.orders, 0);
  const areaRows = topAreas
    .map((area, index) => {
      const share = areaTotal > 0 ? Math.round((area.orders / areaTotal) * 100) : 0;
      return `<tr>
        <td class="idx">${esc(String(index + 1).padStart(2, '0'))}</td>
        <td>${esc(area.area)}</td>
        <td class="num">${esc(area.orders)}</td>
        <td class="num">${esc(`${share}%`)}</td>
      </tr>`;
    })
    .join('');

  const dailyRows = analytics.daily
    .map(
      (point, index) => `<tr>
        <td class="idx">${esc(String(index + 1).padStart(2, '0'))}</td>
        <td class="date">${esc(formatDate(point.date))}</td>
        <td class="num">${esc(point.orders)}</td>
        <td class="num">${esc(point.delivered)}</td>
        <td class="num">${esc(point.failed)}</td>
        <td class="num">${esc(formatMoney(point.codCollected))}</td>
      </tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(`Carry Me analytics ${coverage}`)}</title>
<style>${PRINT_STYLES}</style>
</head>
<body>
<div class="sheet">
  <div class="brand-rule"></div>
  <div class="brand-row">
    <span class="brand">Carry Me</span>
    <span class="doc-no">Merchant analytics</span>
  </div>
  <h1>Analytics report</h1>
  <dl class="meta">
    <div>
      <dt>Date range</dt>
      <dd>${esc(coverage)}</dd>
    </div>
    <div>
      <dt>Window</dt>
      <dd>${esc(`Last ${analytics.days} ${analytics.days === 1 ? 'day' : 'days'}`)}</dd>
    </div>
    <div>
      <dt>Generated</dt>
      <dd>${esc(generated)}</dd>
    </div>
    <div>
      <dt>Records</dt>
      <dd>${esc(`${analytics.daily.length} daily ${analytics.daily.length === 1 ? 'line' : 'lines'}`)}</dd>
    </div>
  </dl>
  <div class="rule"></div>
  <table class="totals" role="presentation">
    <tbody>${totalRows.join('')}</tbody>
  </table>
  ${
    topAreas.length > 0
      ? `<p class="section-title">Top delivery areas</p>
  <table class="ledger">
    <thead><tr><th class="idx">#</th><th>Area</th><th class="num">Orders</th><th class="num">Share</th></tr></thead>
    <tbody>${areaRows}</tbody>
  </table>`
      : '<p class="note"><strong>Delivery areas.</strong> No zonal delivery volume was recorded in this window.</p>'
  }
  <p class="section-title">Daily performance</p>
  <table class="ledger">
    <thead><tr>
      <th class="idx">#</th>
      <th>Date</th>
      <th class="num">Orders</th>
      <th class="num">Delivered</th>
      <th class="num">Failed</th>
      <th class="num">COD collected</th>
    </tr></thead>
    <tbody>${dailyRows}</tbody>
    <tfoot>
      <tr>
        <td class="idx"></td>
        <td class="date">Totals</td>
        <td class="num">${esc(totals.orders)}</td>
        <td class="num">${esc(totals.delivered)}</td>
        <td class="num">${esc(totals.failed)}</td>
        <td class="num">${esc(formatMoney(totals.codCollected))}</td>
      </tr>
    </tfoot>
  </table>
  <p class="note"><strong>Cash note.</strong> COD money is collected by the rider at handover and reconciled against this report. Prepaid money is collected by the merchant at order intake.</p>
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
 * Opens a print-ready A4 analytics report in a new window and triggers the
 * browser print dialog. Returns false when the pop-up was blocked or the
 * document could not be built. Callers must release the export reservation
 * when this returns false so no quota slot is consumed.
 */
export function printAnalyticsReport(analytics: MerchantAnalytics): boolean {
  const html = buildAnalyticsHtml(analytics);

  let win: Window | null = null;
  try {
    win = window.open('', '_blank', 'width=1024,height=768');
  } catch {
    win = null;
  }

  if (!win) return false;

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
    return false;
  }
}
