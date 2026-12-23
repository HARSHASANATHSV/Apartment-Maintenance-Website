/**
 * Google Sheets Two-Way Integration Helper
 * Supports:
 *   1. Clipboard TSV copy for instant paste into Google Sheets
 *   2. Published Google Sheet CSV URL import
 *   3. Live Google Apps Script Web App JSON push & pull sync
 */
(function (global) {
  'use strict';

  function buildMonthTsv(month, state) {
    const calc = global.AMVSeed.calculateMonth(month, state.expenditures);
    const cols = month.columns || [];
    const lines = [];
    lines.push(cols.map(function (c) { return c.label; }).join('\t'));

    calc.rows.forEach(function (r) {
      const cells = cols.map(function (col) {
        const id = col.id;
        if (id === 'flatNo') return r.flatNo;
        if (id === 'prevReading') return r.prevReading !== null ? r.prevReading : '';
        if (id === 'currReading') return r.currReading !== null ? r.currReading : '';
        if (id === 'units') return r.units;
        if (id === 'elecCharge') return r.elecCharge;
        if (id === 'commonShare') return r.commonShare;
        if (id === 'additionalCharge') return r.additionalCharge;
        if (id === 'prevBalance') return r.prevBalance;
        if (id === 'totalDue') return r.totalDue;
        if (id === 'paidAmount') return r.paidAmount;
        if (id === 'balance') return r.balance;
        if (id === 'status') return r.status;
        if (id === 'notes') return (r.notes || '').replace(/\t|\r|\n/g, ' ');
        return (r.custom && r.custom[id] !== undefined && r.custom[id] !== null) ? r.custom[id] : '';
      });
      lines.push(cells.join('\t'));
    });

    return lines.join('\n');
  }

  async function copyMonthForGoogleSheets(month, state) {
    const tsv = buildMonthTsv(month, state);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(tsv);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = tsv;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    return true;
  }

  async function fetchGoogleSheetCsv(csvUrl) {
    const resp = await fetch(csvUrl);
    if (!resp.ok) throw new Error('HTTP ' + resp.status + ' while fetching Google Sheet CSV');
    const text = await resp.text();
    return global.AMVXlsx.parseDelimitedText(text, ',');
  }

  /**
   * Build clean JSON payload representing every month sheet, expenditures,
   * annual matrix, and transactions for Google Apps Script Web App sync.
   */
  function buildSyncPayload(state) {
    const sheets = {};
    (state.monthOrder || []).forEach(function (mKey) {
      const m = state.months[mKey];
      if (!m) return;
      const calc = global.AMVSeed.calculateMonth(m, state.expenditures);
      const cols = m.columns || [];
      const rows = [cols.map(function (c) { return c.label; })];
      calc.rows.forEach(function (r) {
        rows.push(cols.map(function (col) {
          if (col.id in r) return r[col.id] === null ? '' : r[col.id];
          return (r.custom && r.custom[col.id] !== undefined) ? r.custom[col.id] : '';
        }));
      });
      sheets[m.label] = rows;
    });

    const expRows = [['Month', 'Date', 'Category', 'Type', 'Amount', 'In Common Split', 'Vendor', 'Mode', 'RefNo', 'Notes']];
    (state.expenditures || []).forEach(function (e) {
      expRows.push([e.monthKey, e.date, e.categoryName, e.type, e.amount, e.includeInSplit !== false ? 'Yes' : 'No', e.vendor || '', e.paymentMode || '', e.refNo || '', e.notes || '']);
    });
    sheets['Expenditures'] = expRows;

    const txnRows = [['Date', 'Month', 'Flat No', 'Receipt No', 'Amount', 'Mode', 'Reference', 'Notes']];
    (state.transactions || []).forEach(function (t) {
      txnRows.push([t.date, t.monthKey, t.flatNo, t.receiptNo || '', t.amount, t.mode || '', t.reference || '', t.notes || '']);
    });
    sheets['Transactions'] = txnRows;

    return {
      action: 'syncAll',
      apartmentName: state.apartment.name,
      syncedAt: new Date().toISOString(),
      sheets: sheets,
      rawState: state
    };
  }

  async function pushToAppsScript(url, state) {
    if (!url) throw new Error('Please enter a Google Apps Script Web App URL first.');
    const payload = buildSyncPayload(state);
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    if (!resp.ok) throw new Error('Apps Script returned HTTP ' + resp.status);
    return await resp.json();
  }

  async function pullFromAppsScript(url) {
    if (!url) throw new Error('Please enter a Google Apps Script Web App URL first.');
    const sep = url.indexOf('?') === -1 ? '?' : '&';
    const resp = await fetch(url + sep + 'action=getState');
    if (!resp.ok) throw new Error('Apps Script returned HTTP ' + resp.status);
    return await resp.json();
  }

  global.AMVSheets = {
    buildMonthTsv: buildMonthTsv,
    copyMonthForGoogleSheets: copyMonthForGoogleSheets,
    fetchGoogleSheetCsv: fetchGoogleSheetCsv,
    pushToAppsScript: pushToAppsScript,
    pullFromAppsScript: pullFromAppsScript
  };
})(window);
