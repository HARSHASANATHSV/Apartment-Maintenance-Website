/**
 * Anu Mithila Vana Apartment Maintenance Management Website
 * Main Application Controller, Spreadsheet Grid, Calculations & Role Portals
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'amv_apartment_state_v1';
  let state = null;
  let storageMode = 'browser'; // 'server' or 'browser'
  let session = null; // { role: 'admin' | 'resident', flatNo?: string }
  let activeView = 'dashboard';
  let activeMonthKey = '2026-12';
  let activeYear = '2026';
  let saveTimer = null;

  // Helpers
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtRs(val) {
    const n = Number(val) || 0;
    return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtNum(val) {
    if (val === null || val === undefined || val === '') return '';
    return Number(val).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }

  function statusPill(status) {
    const s = String(status || 'Pending');
    const cls = s === 'Paid' || s === 'Settled' ? 'pill-paid' : (s === 'Partial' ? 'pill-partial' : 'pill-pending');
    return '<span class="pill ' + cls + '">' + esc(s) + '</span>';
  }

  function toast(msg, isError) {
    const box = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = 'toast' + (isError ? ' error' : '');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3400);
  }

  function setSyncLabel(txt) {
    const el = document.getElementById('sync-status-badge');
    if (el) el.textContent = txt;
  }

  // Persistence Layer (Server JSON API if served via Start_Website.bat, else localStorage)
  async function initPersistence() {
    let loaded = null;
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        if (res.ok) {
          storageMode = 'server';
          const data = await res.json();
          if (data && data.months && data.monthOrder) {
            loaded = data;
          }
        }
      } catch (e) {
        storageMode = 'browser';
      }
    }

    if (!loaded) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.months && parsed.monthOrder) loaded = parsed;
        }
      } catch (e) {
        loaded = null;
      }
    }

    state = loaded || window.AMVSeed.createSeedState();
    if (!loaded && storageMode === 'server') {
      persistNow();
    } else {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
    }

    if (state.monthOrder && state.monthOrder.length) {
      activeMonthKey = state.monthOrder[state.monthOrder.length - 1];
      activeYear = activeMonthKey.slice(0, 4);
    }

    const pill = document.getElementById('login-storage-pill');
    if (pill) {
      pill.textContent = storageMode === 'server'
        ? 'Local Disk Sync Active (data/apartment_db.json)'
        : 'Browser Storage Active (Export Excel/JSON anytime)';
      pill.className = 'pill ' + (storageMode === 'server' ? 'pill-paid' : 'pill-muted');
    }
    const mi = document.getElementById('login-months-info');
    if (mi) {
      mi.textContent = 'Loaded Sheets: ' + state.monthOrder.map(function (k) {
        return state.months[k] ? state.months[k].label : k;
      }).join(', ');
    }
  }

  function scheduleSave() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
    if (storageMode === 'server') {
      setSyncLabel('Saving to disk...');
      clearTimeout(saveTimer);
      saveTimer = setTimeout(persistNow, 350);
    } else {
      setSyncLabel('Saved in browser (' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ')');
    }
  }

  async function persistNow() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
    if (storageMode === 'server') {
      try {
        const res = await fetch('/api/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(state)
        });
        if (res.ok) {
          setSyncLabel('Synced to disk (' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ')');
          return;
        }
      } catch (e) {}
      setSyncLabel('Saved in browser (disk unreachable)');
    }
  }

  // Modal Helper
  function openModal(title, htmlContent, onBind) {
    document.getElementById('modal-title').textContent = title;
    const body = document.getElementById('modal-body');
    body.innerHTML = htmlContent;
    document.getElementById('modal-backdrop').classList.remove('hidden');
    if (onBind) onBind(body);
  }

  function closeModal() {
    document.getElementById('modal-backdrop').classList.add('hidden');
    document.getElementById('modal-body').innerHTML = '';
  }

  // Login & Navigation
  function populateResidentDropdown() {
    const sel = document.getElementById('resident-flat');
    if (!sel || !state) return;
    sel.innerHTML = state.flats.map(function (f) {
      return '<option value="' + esc(f.flatNo) + '">Flat ' + esc(f.flatNo) + ' — ' + esc(f.ownerName) + '</option>';
    }).join('');
  }

  function startSession(sess) {
    session = sess;
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('hidden');
    document.getElementById('sidebar-apt-name').textContent = state.apartment.name;

    const isAdmin = session.role === 'admin';
    document.querySelectorAll('.admin-only').forEach(function (el) {
      el.classList.toggle('hidden', !isAdmin);
    });

    if (isAdmin) {
      document.getElementById('sidebar-role-label').textContent = 'Administrator (' + state.apartment.adminUser + ')';
      activeView = 'dashboard';
    } else {
      const f = state.flats.find(function (x) { return x.flatNo === session.flatNo; });
      document.getElementById('sidebar-role-label').textContent = 'Flat ' + session.flatNo + (f ? ' • ' + f.ownerName : '');
      activeView = 'resident_bills';
    }

    buildSidebarNav();
    refreshGlobalMonthPicker();
    renderActiveView();
  }

  function buildSidebarNav() {
    const nav = document.getElementById('sidebar-nav');
    const items = session.role === 'admin'
      ? [
        { id: 'dashboard', icon: '📊', label: 'Dashboard' },
        { id: 'sheet', icon: '📑', label: 'Monthly Sheets' },
        { id: 'expenditures', icon: '🧾', label: 'Common Expenditures' },
        { id: 'statement', icon: '⚖️', label: 'Income & Expenditure' },
        { id: 'yearly', icon: '📅', label: 'Year-Wise Sheets' },
        { id: 'transactions', icon: '💳', label: 'Transactions & Receipts' },
        { id: 'cctv', icon: '📹', label: 'CCTV & Maintenance' },
        { id: 'settings', icon: '🏠', label: 'Flats, Owners & Rates' },
        { id: 'integrations', icon: '🔗', label: 'Excel & Google Sheets' }
      ]
      : [
        { id: 'resident_bills', icon: '🧾', label: 'My Monthly Bills' },
        { id: 'resident_consumption', icon: '⚡', label: 'Electricity Usage' },
        { id: 'resident_receipts', icon: '💳', label: 'Payment Receipts' }
      ];

    nav.innerHTML = items.map(function (it) {
      return '<button type="button" class="nav-item' + (activeView === it.id ? ' active' : '') + '" data-view="' + it.id + '">' +
        '<span>' + it.icon + '</span><span>' + esc(it.label) + '</span></button>';
    }).join('');

    nav.querySelectorAll('.nav-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeView = btn.getAttribute('data-view');
        document.getElementById('sidebar').classList.remove('open');
        buildSidebarNav();
        renderActiveView();
      });
    });
  }

  function refreshGlobalMonthPicker() {
    const sel = document.getElementById('global-month-select');
    if (!sel) return;
    sel.innerHTML = (state.monthOrder || []).map(function (k) {
      const m = state.months[k];
      return '<option value="' + esc(k) + '"' + (k === activeMonthKey ? ' selected' : '') + '>' +
        esc(m ? m.label : k) + (m && m.locked ? ' 🔒' : '') + '</option>';
    }).join('');
  }

  function getActiveMonth() {
    if (!state.months[activeMonthKey] && state.monthOrder.length) {
      activeMonthKey = state.monthOrder[state.monthOrder.length - 1];
    }
    return state.months[activeMonthKey];
  }

  function getPreviousMonthKey(monthKey) {
    const idx = state.monthOrder.indexOf(monthKey);
    return idx > 0 ? state.monthOrder[idx - 1] : null;
  }

  function renderActiveView() {
    const month = getActiveMonth();
    const titleEl = document.getElementById('page-title');
    const subEl = document.getElementById('page-subtitle');
    const main = document.getElementById('main-content');
    const monthWrap = document.getElementById('global-month-wrap');
    monthWrap.classList.toggle('hidden', activeView === 'yearly' || activeView === 'cctv' || activeView === 'settings' || activeView === 'integrations');

    const titles = {
      dashboard: ['Apartment Dashboard', (month ? month.label : '') + ' collection, utilities & common split overview'],
      sheet: ['Monthly Maintenance Spreadsheet', 'Editable rows, columns & headings — isolated per month without affecting past records'],
      expenditures: ['Common-Area Expenditures', 'Track all apartment expenses, party hall bookings & custom categories'],
      statement: ['Consolidated Income & Expenditure Statement', 'Monthly & annual financial summary for committee review'],
      yearly: ['Year-Wise Consolidated Sheets', 'Annual 20-flat billing, electricity, payments & carry-forward matrix'],
      transactions: ['Transactions & Payment Receipts', 'Complete flat-wise payment log with downloadable PDF receipts'],
      cctv: ['CCTV Details & Apartment Maintenance Records', 'Surveillance camera status, NVR retention & asset AMC register'],
      settings: ['Flats, Owners, Rates & Access', 'Manage 20 flat owner details, resident login PINs & billing rates'],
      integrations: ['Excel (.xlsx) & Google Sheets Sync', 'Export multi-sheet workbooks, import spreadsheets & sync with Google Sheets'],
      resident_bills: ['My Monthly Maintenance Bills', 'Flat ' + (session.flatNo || '') + ' — View & download PDF / Excel bills'],
      resident_consumption: ['My Electricity Consumption', 'Flat ' + (session.flatNo || '') + ' — Meter readings, units & monthly trend'],
      resident_receipts: ['My Payment Receipts', 'Flat ' + (session.flatNo || '') + ' — Official payment history & receipts']
    };

    const meta = titles[activeView] || ['Portal', ''];
    titleEl.textContent = meta[0];
    subEl.textContent = meta[1];

    if (activeView === 'dashboard') renderDashboard(main);
    else if (activeView === 'sheet') renderSheetView(main);
    else if (activeView === 'expenditures') renderExpendituresView(main);
    else if (activeView === 'statement') renderStatementView(main);
    else if (activeView === 'yearly') renderYearlyView(main);
    else if (activeView === 'transactions') renderTransactionsView(main);
    else if (activeView === 'cctv') renderCctvView(main);
    else if (activeView === 'settings') renderSettingsView(main);
    else if (activeView === 'integrations') renderIntegrationsView(main);
    else if (activeView === 'resident_bills') renderResidentBills(main);
    else if (activeView === 'resident_consumption') renderResidentConsumption(main);
    else if (activeView === 'resident_receipts') renderResidentReceipts(main);
  }

  // ===========================================================================
  // 1. ADMIN DASHBOARD
  // ===========================================================================
  function renderDashboard(container) {
    const month = getActiveMonth();
    const calc = window.AMVSeed.calculateMonth(month, state.expenditures);
    const pendingRows = calc.rows.filter(function (r) { return r.rowType !== 'common' && r.balance > 0.5; });
    const paidCount = calc.rows.filter(function (r) { return r.rowType !== 'common' && r.balance <= 0.5; }).length;
    const pct = calc.totalBilled > 0 ? Math.round((calc.totalPaid / calc.totalBilled) * 100) : 0;

    container.innerHTML =
      '<div class="stats-grid">' +
      '  <div class="stat-card"><div class="stat-label">Total Billed (' + esc(month.label) + ')</div><div class="stat-value">' + fmtRs(calc.totalBilled) + '</div><div class="stat-sub">Elec: ' + fmtRs(calc.totalFlatElec) + ' | Common: ' + fmtRs(calc.totalCommonBilled) + '</div></div>' +
      '  <div class="stat-card"><div class="stat-label">Collected So Far</div><div class="stat-value" style="color:var(--primary)">' + fmtRs(calc.totalPaid) + '</div><div class="stat-sub">' + paidCount + ' of ' + calc.rows.length + ' flats settled (' + pct + '%)</div></div>' +
      '  <div class="stat-card"><div class="stat-label">Outstanding Balance</div><div class="stat-value" style="color:' + (calc.totalOutstanding > 0 ? 'var(--danger)' : 'var(--primary)') + '">' + fmtRs(calc.totalOutstanding) + '</div><div class="stat-sub">' + pendingRows.length + ' flats pending payment</div></div>' +
      '  <div class="stat-card"><div class="stat-label">Common Share / Flat</div><div class="stat-value">' + fmtRs(calc.commonSharePerFlat) + '</div><div class="stat-sub">Net Expenses ' + fmtRs(calc.netCommonExpenses) + ' - Flat Elec ' + fmtRs(calc.totalFlatElec) + '</div></div>' +
      '</div>' +

      '<div class="card">' +
      '  <div class="card-header">' +
      '    <h3>Quick Actions &amp; Calculation Transparency</h3>' +
      '    <div class="toolbar-group">' +
      '      <button type="button" class="btn btn-primary btn-sm" id="dash-new-month">+ Create Next Month (Carry-Forward)</button>' +
      '      <button type="button" class="btn btn-soft btn-sm" id="dash-record-pay">+ Record Payment</button>' +
      '      <button type="button" class="btn btn-outline btn-sm" id="dash-add-exp">+ Add Expense</button>' +
      '      <button type="button" class="btn btn-outline btn-sm" id="dash-open-sheet">Open Monthly Sheet</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="alert alert-info">' +
      '    <strong>Formula (' + esc(month.label) + '):</strong> ' +
      '    Net Common Expenses (<strong>' + fmtRs(calc.netCommonExpenses) + '</strong>) ' +
      '    − Flat Electricity Recovered (<strong>' + fmtRs(calc.totalFlatElec) + '</strong>)' +
      (calc.poolAdjustment ? ' + Sheet Adjustment (<strong>' + fmtRs(calc.poolAdjustment) + '</strong>)' : '') +
      '    = Net Common Pool <strong>' + fmtRs(calc.rawCommonPool) + '</strong> ÷ <strong>' + month.flatCount + ' Flats</strong> ' +
      '    = <strong>' + fmtRs(calc.commonSharePerFlat) + ' / flat</strong> ' +
      '    | Unit Rate: <strong>₹' + month.unitRate + '/unit</strong> | Total Units: <strong>' + fmtNum(calc.totalUnits) + '</strong>' +
      '  </div>' +
      '</div>' +

      '<div class="split-grid">' +
      '  <div class="card">' +
      '    <div class="card-header"><h3>Pending Dues (' + pendingRows.length + ' Flats)</h3><button type="button" class="btn btn-outline btn-xs" id="dash-goto-sheet">Edit in Sheet →</button></div>' +
      (pendingRows.length === 0
        ? '<p class="muted-text">All flats for ' + esc(month.label) + ' are settled!</p>'
        : '<div class="table-scroll"><table class="data-table"><thead><tr><th>Flat</th><th class="num">Total Due</th><th class="num">Paid</th><th class="num">Balance</th><th>Action</th></tr></thead><tbody>' +
          pendingRows.map(function (r) {
            return '<tr><td><strong>' + esc(r.flatNo) + '</strong></td>' +
              '<td class="num">' + fmtRs(r.totalDue) + '</td>' +
              '<td class="num">' + fmtRs(r.paidAmount) + '</td>' +
              '<td class="num" style="color:var(--danger);font-weight:700">' + fmtRs(r.balance) + '</td>' +
              '<td><button type="button" class="btn btn-soft btn-xs dash-pay-btn" data-flat="' + esc(r.flatNo) + '">Pay</button> ' +
              '<button type="button" class="btn btn-outline btn-xs dash-pdf-btn" data-flat="' + esc(r.flatNo) + '">PDF</button></td></tr>';
          }).join('') +
          '</tbody></table></div>') +
      '  </div>' +

      '  <div class="card">' +
      '    <div class="card-header"><h3>Common Expenditures (' + esc(month.label) + ')</h3><button type="button" class="btn btn-outline btn-xs" id="dash-goto-exp">Manage →</button></div>' +
      '    <div class="table-scroll"><table class="data-table"><thead><tr><th>Category</th><th>Notes</th><th class="num">Amount</th></tr></thead><tbody>' +
      state.expenditures.filter(function (e) { return e.monthKey === month.key; }).map(function (e) {
        return '<tr><td><strong>' + esc(e.categoryName) + '</strong>' + (e.includeInSplit === false ? ' <span class="pill pill-muted">Off-Split</span>' : '') + '</td>' +
          '<td class="muted-text">' + esc(e.notes || e.vendor || '-') + '</td>' +
          '<td class="num" style="font-weight:700;color:' + (e.type === 'income' ? 'var(--primary)' : 'var(--text)') + '">' + (e.type === 'income' ? '− ' : '') + fmtRs(e.amount) + '</td></tr>';
      }).join('') +
      '    </tbody></table></div>' +
      '  </div>' +
      '</div>';

    document.getElementById('dash-new-month').addEventListener('click', openNewMonthModal);
    document.getElementById('dash-record-pay').addEventListener('click', function () { openPaymentModal(null); });
    document.getElementById('dash-add-exp').addEventListener('click', function () { activeView = 'expenditures'; buildSidebarNav(); renderActiveView(); });
    document.getElementById('dash-open-sheet').addEventListener('click', function () { activeView = 'sheet'; buildSidebarNav(); renderActiveView(); });
    document.getElementById('dash-goto-sheet').addEventListener('click', function () { activeView = 'sheet'; buildSidebarNav(); renderActiveView(); });
    document.getElementById('dash-goto-exp').addEventListener('click', function () { activeView = 'expenditures'; buildSidebarNav(); renderActiveView(); });

    container.querySelectorAll('.dash-pay-btn').forEach(function (b) {
      b.addEventListener('click', function () { openPaymentModal(b.getAttribute('data-flat')); });
    });
    container.querySelectorAll('.dash-pdf-btn').forEach(function (b) {
      b.addEventListener('click', function () { downloadFlatBillPdf(b.getAttribute('data-flat')); });
    });
  }

  // ===========================================================================
  // 2. MONTHLY EDITABLE SPREADSHEET
  // ===========================================================================
  function renderSheetView(container) {
    const month = getActiveMonth();
    const calc = window.AMVSeed.calculateMonth(month, state.expenditures);
    const cols = month.columns || [];
    const locked = !!month.locked;

    let html = '<div class="card">';
    html += '<div class="sheet-toolbar">';
    html += '<div class="toolbar-group">';
    html += '<button type="button" class="btn btn-primary btn-sm" id="sh-new-month">+ New Month</button>';
    html += '<button type="button" class="btn btn-outline btn-sm" id="sh-sync-cf">↻ Sync Carry-Forward</button>';
    html += '<button type="button" class="btn ' + (locked ? 'btn-soft' : 'btn-outline') + ' btn-sm" id="sh-toggle-lock">' + (locked ? '🔒 Locked (Click to Unlock)' : '🔓 Editable (Lock Month)') + '</button>';
    html += '</div>';
    html += '<div class="toolbar-group">';
    html += '<button type="button" class="btn btn-outline btn-sm" id="sh-add-col" ' + (locked ? 'disabled' : '') + '>+ Add Column</button>';
    html += '<button type="button" class="btn btn-outline btn-sm" id="sh-manage-cols" ' + (locked ? 'disabled' : '') + '>⚙ Rename / Reorder Cols</button>';
    html += '<button type="button" class="btn btn-outline btn-sm" id="sh-add-row" ' + (locked ? 'disabled' : '') + '>+ Add Row</button>';
    html += '<button type="button" class="btn btn-soft btn-sm" id="sh-export-month">Export Sheet .xlsx</button>';
    html += '<button type="button" class="btn btn-outline btn-sm" id="sh-copy-gs">Copy for Google Sheets</button>';
    html += '</div>';
    html += '</div>';

    // Rate & split configuration strip (per-month isolated)
    html += '<div class="rate-strip">';
    html += '<div class="rate-field"><label>Month Title</label><input type="text" id="ms-label" value="' + esc(month.label) + '" ' + (locked ? 'disabled' : '') + ' /></div>';
    html += '<div class="rate-field"><label>Sheet Date</label><input type="date" id="ms-date" value="' + esc(month.sheetDate || '') + '" ' + (locked ? 'disabled' : '') + ' /></div>';
    html += '<div class="rate-field"><label>Elec Rate (₹/unit)</label><input type="number" step="0.05" id="ms-rate" value="' + esc(month.unitRate) + '" ' + (locked ? 'disabled' : '') + ' /></div>';
    html += '<div class="rate-field"><label>Split Flats Count</label><input type="number" min="1" id="ms-flats" value="' + esc(month.flatCount) + '" ' + (locked ? 'disabled' : '') + ' /></div>';
    html += '<div class="rate-field"><label>Rounding</label><select id="ms-round" ' + (locked ? 'disabled' : '') + '>' +
      '<option value="nearest_1"' + (month.rounding === 'nearest_1' ? ' selected' : '') + '>Nearest ₹1</option>' +
      '<option value="floor_1"' + (month.rounding === 'floor_1' ? ' selected' : '') + '>Round Down ₹1</option>' +
      '<option value="exact"' + (month.rounding === 'exact' ? ' selected' : '') + '>Exact (.00)</option>' +
      '</select></div>';
    html += '<div class="rate-field"><label>Pool Adj (₹)</label><input type="number" step="0.5" id="ms-adj" value="' + esc(month.commonPoolAdjustment || 0) + '" ' + (locked ? 'disabled' : '') + ' /></div>';
    html += '<div class="rate-field" style="flex:1;min-width:200px"><label>Month Sheet Notes</label><input type="text" id="ms-notes" value="' + esc(month.notes || '') + '" ' + (locked ? 'disabled' : '') + ' /></div>';
    html += '</div>';

    if (locked) {
      html += '<div class="alert alert-warn" style="margin-bottom:10px">This month is marked <strong>Locked</strong> to protect historical records. Click "Locked (Click to Unlock)" above if you need to modify entries.</div>';
    }

    // Spreadsheet Table
    html += '<div class="table-scroll"><table class="sheet-table" id="monthly-sheet-table"><thead><tr>';
    html += '<th style="width:42px">#</th>';
    cols.forEach(function (col, cIdx) {
      html += '<th style="min-width:' + (col.width || '96px') + '">';
      html += '<div class="th-inner">';
      html += '<span class="th-label" title="Click to rename column heading" data-col-idx="' + cIdx + '">' + esc(col.label) + '</span>';
      if (!locked) {
        html += '<span class="th-actions">';
        if (cIdx > 0) html += '<button type="button" class="col-move-left" data-col-idx="' + cIdx + '" title="Move Left">◀</button>';
        if (cIdx < cols.length - 1) html += '<button type="button" class="col-move-right" data-col-idx="' + cIdx + '" title="Move Right">▶</button>';
        html += '<button type="button" class="col-rename" data-col-idx="' + cIdx + '" title="Rename Heading">✎</button>';
        html += '<button type="button" class="col-delete" data-col-idx="' + cIdx + '" title="Delete Column">✕</button>';
        html += '</span>';
      }
      html += '</div></th>';
    });
    html += '<th style="min-width:146px">Actions</th>';
    html += '</tr></thead><tbody>';

    calc.rows.forEach(function (r, rIdx) {
      const rawRow = month.rows[rIdx];
      html += '<tr class="' + (r.rowType === 'common' ? 'row-common' : '') + '" data-row-idx="' + rIdx + '">';
      html += '<td class="muted-text" style="text-align:center">' + (rIdx + 1) + '</td>';

      cols.forEach(function (col, cIdx) {
        const id = col.id;
        html += '<td>' + renderCellInput(col, r, rawRow, rIdx, cIdx, locked) + '</td>';
      });

      html += '<td><div class="row-actions-cell">';
      if (!locked) {
        if (rIdx > 0) html += '<button type="button" class="icon-btn row-up" data-row-idx="' + rIdx + '" title="Move Up">▲</button>';
        if (rIdx < calc.rows.length - 1) html += '<button type="button" class="icon-btn row-down" data-row-idx="' + rIdx + '" title="Move Down">▼</button>';
        html += '<button type="button" class="icon-btn row-del" data-row-idx="' + rIdx + '" title="Delete Row" style="color:var(--danger)">✕</button>';
      }
      html += '<button type="button" class="btn btn-soft btn-xs row-pay" data-flat="' + esc(r.flatNo) + '">Pay</button>';
      html += '<button type="button" class="btn btn-outline btn-xs row-pdf" data-flat="' + esc(r.flatNo) + '" title="Download PDF Bill">PDF</button>';
      html += '<button type="button" class="btn btn-outline btn-xs row-xls" data-flat="' + esc(r.flatNo) + '" title="Download Excel Bill">XLS</button>';
      html += '</div></td></tr>';
    });

    html += '</tbody><tfoot><tr><td></td>';
    cols.forEach(function (col) {
      html += renderFooterCell(col, calc);
    });
    html += '<td></td></tr></tfoot></table></div>';

    html += '<div class="alert alert-info" style="margin-top:12px" id="sheet-formula-summary">' +
      '<strong>Calculation Summary:</strong> Net Common Expenses (' + fmtRs(calc.netCommonExpenses) + ') − Flat Elec (' + fmtRs(calc.totalFlatElec) + ')' +
      (calc.poolAdjustment ? ' + Adjustment (' + fmtRs(calc.poolAdjustment) + ')' : '') +
      ' = <strong>' + fmtRs(calc.rawCommonPool) + '</strong> ÷ ' + month.flatCount + ' = <strong>' + fmtRs(calc.commonSharePerFlat) + ' / flat</strong>. ' +
      '<span class="muted-text">(Yellow cells = manual/fixed override; clear cell to restore automatic calculation.)</span>' +
      '</div>';

    html += '</div>';
    container.innerHTML = html;

    bindSheetEvents(container, month, locked);
  }

  function renderCellInput(col, calcRow, rawRow, rIdx, cIdx, locked) {
    const id = col.id;
    const attrs = ' data-row="' + rIdx + '" data-col="' + cIdx + '" data-col-id="' + esc(id) + '"' + (locked ? ' disabled' : '');

    if (id === 'flatNo') {
      return '<input type="text" class="cell-input" style="font-weight:700" value="' + esc(rawRow.flatNo) + '"' + attrs + ' />';
    }
    if (id === 'prevReading') {
      return '<input type="number" step="any" class="cell-input num" placeholder="-" value="' + (rawRow.prevReading !== null && rawRow.prevReading !== undefined ? esc(rawRow.prevReading) : '') + '"' + attrs + ' />';
    }
    if (id === 'currReading') {
      return '<input type="number" step="any" class="cell-input num" placeholder="-" value="' + (rawRow.currReading !== null && rawRow.currReading !== undefined ? esc(rawRow.currReading) : '') + '"' + attrs + ' />';
    }
    if (id === 'units') {
      const hasOvr = rawRow.unitsOverride !== null && rawRow.unitsOverride !== undefined && rawRow.unitsOverride !== '';
      return '<input type="number" step="any" class="cell-input num' + (hasOvr ? ' override' : '') + '" title="' + (hasOvr ? 'Manual Units Override (clear to auto-calc)' : 'Auto: Curr - Prev (type to override)') + '" value="' + esc(calcRow.units) + '"' + attrs + ' />';
    }
    if (id === 'elecCharge') {
      const hasOvr = rawRow.elecOverride !== null && rawRow.elecOverride !== undefined && rawRow.elecOverride !== '';
      return '<input type="number" step="0.5" class="cell-input num' + (hasOvr ? ' override' : '') + '" title="' + (hasOvr ? 'Fixed/Min Elec Override (clear to auto-calc)' : 'Auto: Units × Rate (type to override)') + '" value="' + esc(calcRow.elecCharge) + '"' + attrs + ' />';
    }
    if (id === 'commonShare') {
      const hasOvr = rawRow.commonOverride !== null && rawRow.commonOverride !== undefined && rawRow.commonOverride !== '';
      return '<input type="number" step="0.5" class="cell-input num' + (hasOvr ? ' override' : '') + '" title="' + (hasOvr ? 'Manual Common Share Override (clear to auto-calc)' : 'Auto: Common Pool ÷ Flats (type to override)') + '" value="' + esc(calcRow.commonShare) + '"' + attrs + ' />';
    }
    if (id === 'additionalCharge') {
      return '<input type="number" step="0.5" class="cell-input num" value="' + esc(rawRow.additionalCharge || 0) + '"' + attrs + ' />';
    }
    if (id === 'prevBalance') {
      return '<input type="number" step="0.5" class="cell-input num" value="' + esc(rawRow.prevBalance || 0) + '"' + attrs + ' />';
    }
    if (id === 'totalDue') {
      return '<span class="cell-readonly num" style="font-weight:700" data-computed="totalDue" data-row="' + rIdx + '">' + fmtRs(calcRow.totalDue) + '</span>';
    }
    if (id === 'paidAmount') {
      return '<input type="number" step="0.5" class="cell-input num" style="color:var(--primary);font-weight:600" value="' + esc(rawRow.paidAmount || 0) + '"' + attrs + ' />';
    }
    if (id === 'balance') {
      return '<span class="cell-readonly num" style="font-weight:700;color:' + (calcRow.balance > 0.5 ? 'var(--danger)' : 'var(--primary)') + '" data-computed="balance" data-row="' + rIdx + '">' + fmtRs(calcRow.balance) + '</span>';
    }
    if (id === 'status') {
      return '<span class="cell-readonly" data-computed="status" data-row="' + rIdx + '">' + statusPill(calcRow.status) + '</span>';
    }
    if (id === 'notes') {
      return '<input type="text" class="cell-input" placeholder="..." value="' + esc(rawRow.notes || '') + '"' + attrs + ' />';
    }
    // Custom Column
    const val = rawRow.custom ? rawRow.custom[id] : '';
    const isNum = col.type === 'number' || col.type === 'currency';
    return '<input type="' + (isNum ? 'number' : 'text') + '" step="any" class="cell-input' + (isNum ? ' num' : '') + '" value="' + esc(val == null ? '' : val) + '"' + attrs + ' />';
  }

  function renderFooterCell(col, calc) {
    const id = col.id;
    if (id === 'flatNo') return '<td>TOTAL (' + calc.rows.length + ')</td>';
    if (id === 'units') return '<td class="num">' + fmtNum(calc.totalUnits) + '</td>';
    if (id === 'elecCharge') return '<td class="num">' + fmtRs(calc.totalFlatElec) + '</td>';
    if (id === 'commonShare') return '<td class="num">' + fmtRs(calc.totalCommonBilled) + '</td>';
    if (id === 'additionalCharge') return '<td class="num">' + fmtRs(calc.totalAdditional) + '</td>';
    if (id === 'prevBalance') return '<td class="num">' + fmtRs(calc.totalPrevBalance) + '</td>';
    if (id === 'totalDue') return '<td class="num">' + fmtRs(calc.totalBilled) + '</td>';
    if (id === 'paidAmount') return '<td class="num">' + fmtRs(calc.totalPaid) + '</td>';
    if (id === 'balance') return '<td class="num">' + fmtRs(calc.totalOutstanding) + '</td>';
    if (col.isCustom && (col.type === 'currency' || col.type === 'number')) {
      const sum = calc.rows.reduce(function (s, r) { return s + (Number(r.custom ? r.custom[id] : 0) || 0); }, 0);
      return '<td class="num">' + (col.type === 'currency' ? fmtRs(sum) : fmtNum(sum)) + '</td>';
    }
    return '<td></td>';
  }

  function bindSheetEvents(container, month, locked) {
    // Top actions
    document.getElementById('sh-new-month').addEventListener('click', openNewMonthModal);
    document.getElementById('sh-sync-cf').addEventListener('click', function () {
      if (month.locked) { toast('Unlock month first to sync carry-forward.', true); return; }
      syncCarryForward(month.key);
      renderSheetView(container);
    });
    document.getElementById('sh-toggle-lock').addEventListener('click', function () {
      month.locked = !month.locked;
      scheduleSave();
      renderSheetView(container);
      toast(month.locked ? month.label + ' locked against accidental edits.' : month.label + ' unlocked for editing.');
    });
    document.getElementById('sh-add-col').addEventListener('click', function () { openAddColumnModal(month); });
    document.getElementById('sh-manage-cols').addEventListener('click', function () { openManageColumnsModal(month); });
    document.getElementById('sh-add-row').addEventListener('click', function () { openAddRowModal(month); });
    document.getElementById('sh-export-month').addEventListener('click', function () {
      const sheetObj = window.AMVXlsx.buildMonthSheetForExcel(month, state);
      window.AMVXlsx.exportXlsx('Anu_Mithila_Vana_' + month.key + '.xlsx', [sheetObj]);
      toast('Exported ' + month.label + ' Excel (.xlsx)');
    });
    document.getElementById('sh-copy-gs').addEventListener('click', async function () {
      try {
        await window.AMVSheets.copyMonthForGoogleSheets(month, state);
        toast('Copied ' + month.label + ' table! Open Google Sheets and press Ctrl+V.');
      } catch (e) { toast('Clipboard copy failed: ' + e.message, true); }
    });

    // Month rate / meta strip
    if (!locked) {
      const bindMeta = function (elId, prop, isNum) {
        const el = document.getElementById(elId);
        if (!el) return;
        el.addEventListener('change', function () {
          month[prop] = isNum ? (Number(el.value) || 0) : el.value;
          scheduleSave();
          if (prop === 'label') refreshGlobalMonthPicker();
          renderSheetView(container);
        });
      };
      bindMeta('ms-label', 'label', false);
      bindMeta('ms-date', 'sheetDate', false);
      bindMeta('ms-rate', 'unitRate', true);
      bindMeta('ms-flats', 'flatCount', true);
      bindMeta('ms-round', 'rounding', false);
      bindMeta('ms-adj', 'commonPoolAdjustment', true);
      bindMeta('ms-notes', 'notes', false);
    }

    // Column heading actions
    container.querySelectorAll('.th-label, .col-rename').forEach(function (el) {
      el.addEventListener('click', function () {
        if (locked) return;
        const cIdx = Number(el.getAttribute('data-col-idx'));
        const col = month.columns[cIdx];
        const nextName = prompt('Rename column heading "' + col.label + '" to:', col.label);
        if (nextName !== null && nextName.trim()) {
          col.label = nextName.trim();
          scheduleSave();
          renderSheetView(container);
        }
      });
    });
    container.querySelectorAll('.col-move-left').forEach(function (b) {
      b.addEventListener('click', function () {
        const i = Number(b.getAttribute('data-col-idx'));
        if (i > 0) {
          const tmp = month.columns[i - 1];
          month.columns[i - 1] = month.columns[i];
          month.columns[i] = tmp;
          scheduleSave();
          renderSheetView(container);
        }
      });
    });
    container.querySelectorAll('.col-move-right').forEach(function (b) {
      b.addEventListener('click', function () {
        const i = Number(b.getAttribute('data-col-idx'));
        if (i < month.columns.length - 1) {
          const tmp = month.columns[i + 1];
          month.columns[i + 1] = month.columns[i];
          month.columns[i] = tmp;
          scheduleSave();
          renderSheetView(container);
        }
      });
    });
    container.querySelectorAll('.col-delete').forEach(function (b) {
      b.addEventListener('click', function () {
        const i = Number(b.getAttribute('data-col-idx'));
        const col = month.columns[i];
        if (col.id === 'flatNo') {
          toast('Cannot delete Flat No identifier column.', true);
          return;
        }
        const warn = col.core ? 'Warning: "' + col.label + '" is a core calculation column. Deleting it hides it from this month\'s sheet only (past months stay untouched). Continue?' : 'Delete column "' + col.label + '" from ' + month.label + '?';
        if (confirm(warn)) {
          month.columns.splice(i, 1);
          scheduleSave();
          renderSheetView(container);
        }
      });
    });

    // Cell editing + Enter navigation
    container.querySelectorAll('.cell-input').forEach(function (inp) {
      inp.addEventListener('change', function () {
        const rIdx = Number(inp.getAttribute('data-row'));
        const cIdx = Number(inp.getAttribute('data-col'));
        const colId = inp.getAttribute('data-col-id');
        const row = month.rows[rIdx];
        const val = inp.value.trim();

        if (colId === 'flatNo') {
          row.flatNo = val || row.flatNo;
        } else if (colId === 'prevReading') {
          row.prevReading = val === '' ? null : Number(val);
        } else if (colId === 'currReading') {
          row.currReading = val === '' ? null : Number(val);
        } else if (colId === 'units') {
          row.unitsOverride = val === '' ? null : Number(val);
        } else if (colId === 'elecCharge') {
          row.elecOverride = val === '' ? null : Number(val);
        } else if (colId === 'commonShare') {
          row.commonOverride = val === '' ? null : Number(val);
        } else if (colId === 'additionalCharge') {
          row.additionalCharge = val === '' ? 0 : Number(val);
        } else if (colId === 'prevBalance') {
          row.prevBalance = val === '' ? 0 : Number(val);
        } else if (colId === 'paidAmount') {
          row.paidAmount = val === '' ? 0 : Number(val);
        } else if (colId === 'notes') {
          row.notes = inp.value;
        } else {
          if (!row.custom) row.custom = {};
          const colDef = month.columns[cIdx];
          row.custom[colId] = (colDef && (colDef.type === 'number' || colDef.type === 'currency'))
            ? (val === '' ? '' : Number(val))
            : inp.value;
        }

        scheduleSave();
        renderSheetView(container);
      });

      inp.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          const rIdx = Number(inp.getAttribute('data-row'));
          const colId = inp.getAttribute('data-col-id');
          inp.blur();
          setTimeout(function () {
            const next = container.querySelector('.cell-input[data-row="' + (rIdx + 1) + '"][data-col-id="' + colId + '"]');
            if (next) { next.focus(); next.select(); }
          }, 15);
        }
      });
    });

    // Row Actions
    container.querySelectorAll('.row-up').forEach(function (b) {
      b.addEventListener('click', function () {
        const i = Number(b.getAttribute('data-row-idx'));
        if (i > 0) {
          const tmp = month.rows[i - 1];
          month.rows[i - 1] = month.rows[i];
          month.rows[i] = tmp;
          scheduleSave();
          renderSheetView(container);
        }
      });
    });
    container.querySelectorAll('.row-down').forEach(function (b) {
      b.addEventListener('click', function () {
        const i = Number(b.getAttribute('data-row-idx'));
        if (i < month.rows.length - 1) {
          const tmp = month.rows[i + 1];
          month.rows[i + 1] = month.rows[i];
          month.rows[i] = tmp;
          scheduleSave();
          renderSheetView(container);
        }
      });
    });
    container.querySelectorAll('.row-del').forEach(function (b) {
      b.addEventListener('click', function () {
        const i = Number(b.getAttribute('data-row-idx'));
        if (confirm('Delete row "' + month.rows[i].flatNo + '" from ' + month.label + ' only?')) {
          month.rows.splice(i, 1);
          scheduleSave();
          renderSheetView(container);
        }
      });
    });
    container.querySelectorAll('.row-pay').forEach(function (b) {
      b.addEventListener('click', function () { openPaymentModal(b.getAttribute('data-flat')); });
    });
    container.querySelectorAll('.row-pdf').forEach(function (b) {
      b.addEventListener('click', function () { downloadFlatBillPdf(b.getAttribute('data-flat')); });
    });
    container.querySelectorAll('.row-xls').forEach(function (b) {
      b.addEventListener('click', function () { downloadFlatBillExcel(b.getAttribute('data-flat')); });
    });
  }

  function openAddColumnModal(month) {
    openModal('Add New Column to ' + month.label,
      '<form id="add-col-form">' +
      '<div class="form-group"><label>Column Heading</label><input type="text" id="ac-label" placeholder="e.g. Parking Fee, Corpus Fund, Late Fee" required /></div>' +
      '<div class="form-group"><label>Column Data Type</label><select id="ac-type">' +
      '  <option value="currency">Currency (₹)</option>' +
      '  <option value="number">Number</option>' +
      '  <option value="text">Text / Remarks</option>' +
      '</select></div>' +
      '<div class="form-group"><label><input type="checkbox" id="ac-add-total" checked /> Include this currency column in Flat Total Due</label></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Add Column to ' + esc(month.label) + '</button>' +
      '</form>',
      function (body) {
        body.querySelector('#add-col-form').addEventListener('submit', function (e) {
          e.preventDefault();
          const label = body.querySelector('#ac-label').value.trim();
          const type = body.querySelector('#ac-type').value;
          const addToTotal = type === 'currency' && body.querySelector('#ac-add-total').checked;
          const newCol = {
            id: 'custom_' + Date.now(),
            label: label,
            type: type,
            editable: true,
            isCustom: true,
            addToTotal: addToTotal,
            width: '120px'
          };
          // Insert before Notes column if present, else at end
          const notesIdx = month.columns.findIndex(function (c) { return c.id === 'notes'; });
          if (notesIdx !== -1) month.columns.splice(notesIdx, 0, newCol);
          else month.columns.push(newCol);

          month.rows.forEach(function (r) {
            if (!r.custom) r.custom = {};
            r.custom[newCol.id] = type === 'currency' ? 0 : '';
          });
          scheduleSave();
          closeModal();
          renderActiveView();
          toast('Column "' + label + '" added to ' + month.label + ' (past months unchanged).');
        });
      });
  }

  function openManageColumnsModal(month) {
    function renderColList(body) {
      let html = '<p class="muted-text" style="margin-bottom:10px">Changes apply ONLY to <strong>' + esc(month.label) + '</strong>. Historical months stay untouched.</p>';
      html += '<div class="table-scroll"><table class="data-table"><thead><tr><th>Column Heading</th><th>Type</th><th>Order / Delete</th></tr></thead><tbody>';
      month.columns.forEach(function (col, idx) {
        html += '<tr>' +
          '<td><input type="text" class="mc-name" data-idx="' + idx + '" value="' + esc(col.label) + '" style="width:100%;padding:5px 8px" /></td>' +
          '<td><span class="pill pill-muted">' + esc(col.type) + (col.addToTotal ? ' (+Due)' : '') + '</span></td>' +
          '<td style="white-space:nowrap">' +
          '<button type="button" class="btn btn-outline btn-xs mc-up" data-idx="' + idx + '"' + (idx === 0 ? ' disabled' : '') + '>▲</button> ' +
          '<button type="button" class="btn btn-outline btn-xs mc-dn" data-idx="' + idx + '"' + (idx === month.columns.length - 1 ? ' disabled' : '') + '>▼</button> ' +
          (col.id !== 'flatNo' ? '<button type="button" class="btn btn-danger btn-xs mc-del" data-idx="' + idx + '">Delete</button>' : '') +
          '</td></tr>';
      });
      html += '</tbody></table></div><div style="margin-top:12px;text-align:right"><button type="button" class="btn btn-primary btn-sm" id="mc-done">Done</button></div>';
      body.innerHTML = html;

      body.querySelectorAll('.mc-name').forEach(function (inp) {
        inp.addEventListener('change', function () {
          const i = Number(inp.getAttribute('data-idx'));
          if (inp.value.trim()) {
            month.columns[i].label = inp.value.trim();
            scheduleSave();
          }
        });
      });
      body.querySelectorAll('.mc-up').forEach(function (b) {
        b.addEventListener('click', function () {
          const i = Number(b.getAttribute('data-idx'));
          const t = month.columns[i - 1]; month.columns[i - 1] = month.columns[i]; month.columns[i] = t;
          scheduleSave(); renderColList(body);
        });
      });
      body.querySelectorAll('.mc-dn').forEach(function (b) {
        b.addEventListener('click', function () {
          const i = Number(b.getAttribute('data-idx'));
          const t = month.columns[i + 1]; month.columns[i + 1] = month.columns[i]; month.columns[i] = t;
          scheduleSave(); renderColList(body);
        });
      });
      body.querySelectorAll('.mc-del').forEach(function (b) {
        b.addEventListener('click', function () {
          const i = Number(b.getAttribute('data-idx'));
          month.columns.splice(i, 1);
          scheduleSave(); renderColList(body);
        });
      });
      body.querySelector('#mc-done').addEventListener('click', function () {
        closeModal();
        renderActiveView();
      });
    }
    openModal('Manage Columns — ' + month.label, '', renderColList);
  }

  function openAddRowModal(month) {
    openModal('Add Row to ' + month.label,
      '<form id="add-row-form">' +
      '<div class="form-group"><label>Flat / Unit / Meter Label</label><input type="text" id="ar-flat" placeholder="e.g. Common, Shop-1, 501" required /></div>' +
      '<div class="form-group"><label>Row Type</label><select id="ar-type">' +
      '  <option value="flat">Residential Flat (included in flat total &amp; common split)</option>' +
      '  <option value="common">Common Meter / Reference Row (excluded from flat split)</option>' +
      '</select></div>' +
      '<div class="form-group"><label>Notes</label><input type="text" id="ar-notes" placeholder="Optional note" /></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Add Row</button>' +
      '</form>',
      function (body) {
        body.querySelector('#add-row-form').addEventListener('submit', function (e) {
          e.preventDefault();
          const flatNo = body.querySelector('#ar-flat').value.trim();
          const rowType = body.querySelector('#ar-type').value;
          const notes = body.querySelector('#ar-notes').value.trim();
          month.rows.push({
            id: 'row_' + Date.now(),
            flatNo: flatNo,
            rowType: rowType,
            prevReading: null,
            currReading: null,
            unitsOverride: null,
            elecOverride: null,
            commonOverride: rowType === 'common' ? 0 : null,
            additionalCharge: 0,
            prevBalance: 0,
            paidAmount: 0,
            notes: notes,
            custom: {}
          });
          scheduleSave();
          closeModal();
          renderActiveView();
          toast('Row "' + flatNo + '" added to ' + month.label);
        });
      });
  }

  function openNewMonthModal() {
    const lastKey = state.monthOrder[state.monthOrder.length - 1] || '2026-12';
    const parts = lastKey.split('-').map(Number);
    let yr = parts[0], mo = parts[1] + 1;
    if (mo > 12) { mo = 1; yr += 1; }
    const nextKey = yr + '-' + String(mo).padStart(2, '0');
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const nextLabel = monthNames[mo - 1] + ' ' + yr;

    openModal('Create New Monthly Sheet (Auto Carry-Forward)',
      '<form id="new-month-form">' +
      '<div class="form-grid">' +
      '  <div class="form-group"><label>Month Key (YYYY-MM)</label><input type="month" id="nm-key" value="' + nextKey + '" required /></div>' +
      '  <div class="form-group"><label>Display Title</label><input type="text" id="nm-label" value="' + nextLabel + '" required /></div>' +
      '</div>' +
      '<div class="form-grid">' +
      '  <div class="form-group"><label>Sheet Date</label><input type="date" id="nm-date" value="' + nextKey + '-20" required /></div>' +
      '  <div class="form-group"><label>Source Month for Carry-Forward</label><select id="nm-src">' +
      state.monthOrder.slice().reverse().map(function (k) {
        return '<option value="' + esc(k) + '">' + esc(state.months[k].label) + '</option>';
      }).join('') +
      '  </select></div>' +
      '</div>' +
      '<div class="form-group"><label><input type="checkbox" id="nm-cf-readings" checked /> Carry forward previous month closing meter readings</label></div>' +
      '<div class="form-group"><label><input type="checkbox" id="nm-cf-balances" checked /> Carry forward unpaid / credit balances automatically</label></div>' +
      '<div class="form-group"><label><input type="checkbox" id="nm-copy-sec" checked /> Carry forward recurring Security Salary &amp; Water Bill draft entries</label></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Create Month Sheet</button>' +
      '</form>',
      function (body) {
        body.querySelector('#nm-key').addEventListener('change', function (e) {
          const v = e.target.value;
          if (/^\d{4}-\d{2}$/.test(v)) {
            const p = v.split('-').map(Number);
            body.querySelector('#nm-label').value = monthNames[p[1] - 1] + ' ' + p[0];
            body.querySelector('#nm-date').value = v + '-20';
          }
        });
        body.querySelector('#new-month-form').addEventListener('submit', function (e) {
          e.preventDefault();
          const key = body.querySelector('#nm-key').value.trim();
          const label = body.querySelector('#nm-label').value.trim();
          const sheetDate = body.querySelector('#nm-date').value;
          const srcKey = body.querySelector('#nm-src').value;
          if (state.months[key]) {
            toast('Month ' + key + ' already exists!', true);
            return;
          }
          const srcMonth = state.months[srcKey];
          const srcCalc = window.AMVSeed.calculateMonth(srcMonth, state.expenditures);
          const cfReadings = body.querySelector('#nm-cf-readings').checked;
          const cfBalances = body.querySelector('#nm-cf-balances').checked;
          const copySec = body.querySelector('#nm-copy-sec').checked;

          const newRows = srcMonth.rows.map(function (orig) {
            const cRow = srcCalc.rows.find(function (x) { return x.flatNo === orig.flatNo; });
            const prevR = cfReadings && orig.currReading !== null && orig.currReading !== undefined ? orig.currReading : null;
            const prevB = cfBalances && cRow ? cRow.balance : 0;
            return {
              id: 'row_' + orig.flatNo + '_' + Date.now(),
              flatNo: orig.flatNo,
              rowType: orig.rowType || 'flat',
              prevReading: prevR,
              currReading: null,
              unitsOverride: null,
              elecOverride: null,
              commonOverride: orig.rowType === 'common' ? 0 : null,
              additionalCharge: 0,
              prevBalance: prevB,
              paidAmount: 0,
              notes: '',
              custom: {}
            };
          });

          state.months[key] = {
            key: key,
            label: label,
            sheetDate: sheetDate,
            unitRate: state.apartment.defaultUnitRate || srcMonth.unitRate || 10.5,
            flatCount: srcMonth.flatCount || 20,
            rounding: state.apartment.defaultRounding || srcMonth.rounding || 'nearest_1',
            commonPoolAdjustment: 0,
            locked: false,
            notes: 'Created from ' + srcMonth.label + ' with automatic carry-forward.',
            columns: JSON.parse(JSON.stringify(srcMonth.columns)),
            rows: newRows
          };
          state.monthOrder.push(key);
          state.monthOrder.sort();

          if (copySec) {
            state.expenditures.filter(function (ex) {
              return ex.monthKey === srcKey && (ex.categoryId === 'cat_security' || ex.categoryId === 'cat_water');
            }).forEach(function (ex, idx) {
              state.expenditures.push({
                id: 'exp_' + key + '_' + idx + '_' + Date.now(),
                monthKey: key,
                date: sheetDate,
                categoryId: ex.categoryId,
                categoryName: ex.categoryName,
                type: ex.type,
                amount: ex.amount,
                includeInSplit: true,
                vendor: ex.vendor,
                paymentMode: ex.paymentMode,
                refNo: '',
                notes: 'Carried recurring estimate (edit if changed)'
              });
            });
          }

          activeMonthKey = key;
          scheduleSave();
          closeModal();
          refreshGlobalMonthPicker();
          renderActiveView();
          toast('Created ' + label + ' with carry-forward from ' + srcMonth.label);
        });
      });
  }

  function syncCarryForward(targetMonthKey) {
    const prevKey = getPreviousMonthKey(targetMonthKey);
    if (!prevKey || !state.months[prevKey]) {
      toast('No previous month found before ' + targetMonthKey, true);
      return;
    }
    const prevCalc = window.AMVSeed.calculateMonth(state.months[prevKey], state.expenditures);
    const targetMonth = state.months[targetMonthKey];
    let updated = 0;
    targetMonth.rows.forEach(function (row) {
      const pRow = prevCalc.rows.find(function (x) { return x.flatNo === row.flatNo; });
      if (pRow) {
        if (pRow.currReading !== null && pRow.currReading !== undefined) row.prevReading = pRow.currReading;
        row.prevBalance = pRow.balance;
        updated++;
      }
    });
    scheduleSave();
    toast('Synced previous readings & balances for ' + updated + ' rows from ' + state.months[prevKey].label);
  }

  // ===========================================================================
  // 3. COMMON-AREA EXPENDITURES & CATEGORIES
  // ===========================================================================
  function renderExpendituresView(container) {
    const month = getActiveMonth();
    const filterMonth = container.getAttribute('data-exp-month') || month.key;
    const filterCat = container.getAttribute('data-exp-cat') || 'ALL';

    const items = state.expenditures.filter(function (e) {
      if (filterMonth !== 'ALL' && e.monthKey !== filterMonth) return false;
      if (filterCat !== 'ALL' && e.categoryId !== filterCat) return false;
      return true;
    });

    let totExp = 0, totInc = 0, totSplit = 0;
    items.forEach(function (e) {
      const amt = Number(e.amount) || 0;
      if (e.type === 'income') {
        totInc += amt;
        if (e.includeInSplit !== false) totSplit -= amt;
      } else {
        totExp += amt;
        if (e.includeInSplit !== false) totSplit += amt;
      }
    });

    let html = '<div class="stats-grid">' +
      '<div class="stat-card"><div class="stat-label">Total Expenditures</div><div class="stat-value">' + fmtRs(totExp) + '</div></div>' +
      '<div class="stat-card"><div class="stat-label">Credits / Party Hall Income</div><div class="stat-value" style="color:var(--primary)">' + fmtRs(totInc) + '</div></div>' +
      '<div class="stat-card"><div class="stat-label">Net Included in Common Split</div><div class="stat-value">' + fmtRs(totSplit) + '</div></div>' +
      '</div>';

    html += '<div class="card">' +
      '<div class="card-header"><h3>Add Common-Area Expenditure / Income</h3><button type="button" class="btn btn-outline btn-sm" id="exp-manage-cats">⚙ Manage Expense Categories (' + state.expenseCategories.length + ')</button></div>' +
      '<form id="add-exp-form">' +
      '<div class="form-grid">' +
      '  <div class="form-group"><label>Month</label><select id="exp-month">' +
      state.monthOrder.map(function (k) { return '<option value="' + esc(k) + '"' + (k === month.key ? ' selected' : '') + '>' + esc(state.months[k].label) + '</option>'; }).join('') +
      '  </select></div>' +
      '  <div class="form-group"><label>Date</label><input type="date" id="exp-date" value="' + new Date().toISOString().slice(0, 10) + '" required /></div>' +
      '  <div class="form-group"><label>Category</label><select id="exp-cat">' +
      state.expenseCategories.map(function (c) { return '<option value="' + esc(c.id) + '" data-type="' + esc(c.type) + '">' + esc(c.icon + ' ' + c.name) + '</option>'; }).join('') +
      '  </select></div>' +
      '  <div class="form-group"><label>Entry Type</label><select id="exp-type"><option value="expense">Expense (Outflow)</option><option value="income">Income / Credit (Reduces Split)</option></select></div>' +
      '  <div class="form-group"><label>Amount (₹)</label><input type="number" step="0.5" min="0" id="exp-amt" required /></div>' +
      '  <div class="form-group"><label>Vendor / Party</label><input type="text" id="exp-vendor" placeholder="Vendor or Flat No" /></div>' +
      '  <div class="form-group"><label>Payment Mode</label><select id="exp-mode"><option>UPI / Bank</option><option>Bank Transfer</option><option>Cash</option><option>Cheque</option><option>Adjustment</option></select></div>' +
      '  <div class="form-group"><label>Bill / Ref No</label><input type="text" id="exp-ref" placeholder="Invoice / Ref #" /></div>' +
      '</div>' +
      '<div class="form-grid">' +
      '  <div class="form-group" style="grid-column:span 2"><label>Description / Notes</label><input type="text" id="exp-notes" placeholder="e.g. Diesel 40L, Lift quarterly service, Party hall booking Flat 204..." /></div>' +
      '  <div class="form-group" style="justify-content:flex-end"><label><input type="checkbox" id="exp-split" checked /> Include in Monthly Common Split (÷ Flats)</label></div>' +
      '  <div class="form-group" style="justify-content:flex-end"><button type="submit" class="btn btn-primary">+ Save Entry</button></div>' +
      '</div>' +
      '</form></div>';

    html += '<div class="card"><div class="card-header"><h3>Expenditure Register</h3>' +
      '<div class="toolbar-group">' +
      '  <select id="exp-filter-month"><option value="ALL"' + (filterMonth === 'ALL' ? ' selected' : '') + '>All Months</option>' +
      state.monthOrder.map(function (k) { return '<option value="' + esc(k) + '"' + (filterMonth === k ? ' selected' : '') + '>' + esc(state.months[k].label) + '</option>'; }).join('') +
      '  </select>' +
      '  <select id="exp-filter-cat"><option value="ALL">All Categories</option>' +
      state.expenseCategories.map(function (c) { return '<option value="' + esc(c.id) + '"' + (filterCat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') +
      '  </select>' +
      '</div></div>';

    html += '<div class="table-scroll"><table class="data-table"><thead><tr><th>Date</th><th>Month</th><th>Category</th><th>Type</th><th>Vendor &amp; Notes</th><th>Mode / Ref</th><th>Split</th><th class="num">Amount</th><th>Actions</th></tr></thead><tbody>';
    items.forEach(function (e) {
      html += '<tr>' +
        '<td>' + esc(e.date) + '</td>' +
        '<td>' + esc(state.months[e.monthKey] ? state.months[e.monthKey].label : e.monthKey) + '</td>' +
        '<td><strong>' + esc(e.categoryName) + '</strong></td>' +
        '<td><span class="pill ' + (e.type === 'income' ? 'pill-paid' : 'pill-muted') + '">' + (e.type === 'income' ? 'Income' : 'Expense') + '</span></td>' +
        '<td>' + esc((e.vendor ? e.vendor + ' — ' : '') + (e.notes || '')) + '</td>' +
        '<td class="muted-text">' + esc((e.paymentMode || '') + (e.refNo ? ' #' + e.refNo : '')) + '</td>' +
        '<td>' + (e.includeInSplit !== false ? '✅ Yes' : '— No') + '</td>' +
        '<td class="num" style="font-weight:700;color:' + (e.type === 'income' ? 'var(--primary)' : 'var(--text)') + '">' + (e.type === 'income' ? '− ' : '') + fmtRs(e.amount) + '</td>' +
        '<td style="white-space:nowrap">' +
        '<button type="button" class="btn btn-outline btn-xs exp-edit" data-id="' + esc(e.id) + '">Edit</button> ' +
        '<button type="button" class="btn btn-danger btn-xs exp-del" data-id="' + esc(e.id) + '">Del</button>' +
        '</td></tr>';
    });
    if (!items.length) html += '<tr><td colspan="9" class="muted-text" style="text-align:center;padding:18px">No expenditure records for selected filter.</td></tr>';
    html += '</tbody></table></div></div>';

    container.innerHTML = html;

    const catSel = document.getElementById('exp-cat');
    catSel.addEventListener('change', function () {
      const opt = catSel.options[catSel.selectedIndex];
      const t = opt.getAttribute('data-type');
      if (t) document.getElementById('exp-type').value = t;
    });

    document.getElementById('add-exp-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      const cId = catSel.value;
      const cat = state.expenseCategories.find(function (c) { return c.id === cId; });
      state.expenditures.push({
        id: 'exp_' + Date.now(),
        monthKey: document.getElementById('exp-month').value,
        date: document.getElementById('exp-date').value,
        categoryId: cId,
        categoryName: cat ? cat.name : cId,
        type: document.getElementById('exp-type').value,
        amount: Number(document.getElementById('exp-amt').value) || 0,
        includeInSplit: document.getElementById('exp-split').checked,
        vendor: document.getElementById('exp-vendor').value.trim(),
        paymentMode: document.getElementById('exp-mode').value,
        refNo: document.getElementById('exp-ref').value.trim(),
        notes: document.getElementById('exp-notes').value.trim()
      });
      scheduleSave();
      toast('Expenditure entry saved! Monthly common share recalculated automatically.');
      renderExpendituresView(container);
    });

    document.getElementById('exp-filter-month').addEventListener('change', function (e) {
      container.setAttribute('data-exp-month', e.target.value);
      renderExpendituresView(container);
    });
    document.getElementById('exp-filter-cat').addEventListener('change', function (e) {
      container.setAttribute('data-exp-cat', e.target.value);
      renderExpendituresView(container);
    });
    document.getElementById('exp-manage-cats').addEventListener('click', function () { openManageCategoriesModal(container); });

    container.querySelectorAll('.exp-del').forEach(function (b) {
      b.addEventListener('click', function () {
        if (confirm('Delete this expenditure entry?')) {
          const id = b.getAttribute('data-id');
          state.expenditures = state.expenditures.filter(function (x) { return x.id !== id; });
          scheduleSave();
          renderExpendituresView(container);
        }
      });
    });
    container.querySelectorAll('.exp-edit').forEach(function (b) {
      b.addEventListener('click', function () {
        const exp = state.expenditures.find(function (x) { return x.id === b.getAttribute('data-id'); });
        if (!exp) return;
        openModal('Edit Expenditure Entry',
          '<form id="edit-exp-form">' +
          '<div class="form-grid">' +
          '<div class="form-group"><label>Date</label><input type="date" id="ee-date" value="' + esc(exp.date) + '" required /></div>' +
          '<div class="form-group"><label>Category</label><select id="ee-cat">' +
          state.expenseCategories.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === exp.categoryId ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="form-group"><label>Type</label><select id="ee-type"><option value="expense"' + (exp.type !== 'income' ? ' selected' : '') + '>Expense</option><option value="income"' + (exp.type === 'income' ? ' selected' : '') + '>Income / Credit</option></select></div>' +
          '<div class="form-group"><label>Amount (₹)</label><input type="number" step="0.5" id="ee-amt" value="' + esc(exp.amount) + '" required /></div>' +
          '<div class="form-group"><label>Vendor</label><input type="text" id="ee-vendor" value="' + esc(exp.vendor || '') + '" /></div>' +
          '<div class="form-group"><label>Ref No</label><input type="text" id="ee-ref" value="' + esc(exp.refNo || '') + '" /></div>' +
          '</div>' +
          '<div class="form-group"><label>Notes</label><input type="text" id="ee-notes" value="' + esc(exp.notes || '') + '" /></div>' +
          '<div class="form-group"><label><input type="checkbox" id="ee-split"' + (exp.includeInSplit !== false ? ' checked' : '') + ' /> Include in Monthly Common Split</label></div>' +
          '<button type="submit" class="btn btn-primary btn-block">Update Entry</button>' +
          '</form>',
          function (body) {
            body.querySelector('#edit-exp-form').addEventListener('submit', function (ev) {
              ev.preventDefault();
              const cId = body.querySelector('#ee-cat').value;
              const cat = state.expenseCategories.find(function (c) { return c.id === cId; });
              exp.date = body.querySelector('#ee-date').value;
              exp.categoryId = cId;
              exp.categoryName = cat ? cat.name : exp.categoryName;
              exp.type = body.querySelector('#ee-type').value;
              exp.amount = Number(body.querySelector('#ee-amt').value) || 0;
              exp.vendor = body.querySelector('#ee-vendor').value.trim();
              exp.refNo = body.querySelector('#ee-ref').value.trim();
              exp.notes = body.querySelector('#ee-notes').value.trim();
              exp.includeInSplit = body.querySelector('#ee-split').checked;
              scheduleSave();
              closeModal();
              renderExpendituresView(container);
              toast('Expenditure updated.');
            });
          });
      });
    });
  }

  function openManageCategoriesModal(parentContainer) {
    function renderBody(body) {
      let html = '<form id="add-cat-form" style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap">' +
        '<input type="text" id="nc-icon" value="📌" style="width:54px;text-align:center" />' +
        '<input type="text" id="nc-name" placeholder="New Category Name" required style="flex:1;min-width:160px" />' +
        '<select id="nc-type"><option value="expense">Expense</option><option value="income">Income/Credit</option></select>' +
        '<button type="submit" class="btn btn-primary btn-sm">+ Add Category</button>' +
        '</form><div class="table-scroll"><table class="data-table"><thead><tr><th>Category</th><th>Type</th><th>Actions</th></tr></thead><tbody>';

      state.expenseCategories.forEach(function (c, i) {
        html += '<tr><td><input type="text" class="cat-rename" data-idx="' + i + '" value="' + esc(c.name) + '" style="width:100%;padding:5px 8px" /></td>' +
          '<td>' + esc(c.type) + '</td>' +
          '<td><button type="button" class="btn btn-danger btn-xs cat-del" data-idx="' + i + '">Delete</button></td></tr>';
      });
      html += '</tbody></table></div>';
      body.innerHTML = html;

      body.querySelector('#add-cat-form').addEventListener('submit', function (e) {
        e.preventDefault();
        state.expenseCategories.push({
          id: 'cat_' + Date.now(),
          icon: body.querySelector('#nc-icon').value.trim() || '📌',
          name: body.querySelector('#nc-name').value.trim(),
          type: body.querySelector('#nc-type').value,
          defaultSplit: true
        });
        scheduleSave();
        renderBody(body);
        renderExpendituresView(parentContainer);
      });
      body.querySelectorAll('.cat-rename').forEach(function (inp) {
        inp.addEventListener('change', function () {
          const i = Number(inp.getAttribute('data-idx'));
          if (inp.value.trim()) {
            state.expenseCategories[i].name = inp.value.trim();
            scheduleSave();
            renderExpendituresView(parentContainer);
          }
        });
      });
      body.querySelectorAll('.cat-del').forEach(function (b) {
        b.addEventListener('click', function () {
          const i = Number(b.getAttribute('data-idx'));
          state.expenseCategories.splice(i, 1);
          scheduleSave();
          renderBody(body);
          renderExpendituresView(parentContainer);
        });
      });
    }
    openModal('Manage Expense Categories', '', renderBody);
  }

  // ===========================================================================
  // 4. CONSOLIDATED INCOME & EXPENDITURE STATEMENT
  // ===========================================================================
  function renderStatementView(container) {
    const month = getActiveMonth();
    const calc = window.AMVSeed.calculateMonth(month, state.expenditures);
    const monthExps = state.expenditures.filter(function (e) { return e.monthKey === month.key; });

    // Group expenses by category
    const byCat = {};
    let totalExpOut = 0;
    let totalOtherInc = 0;
    monthExps.forEach(function (e) {
      const key = e.categoryName + '|' + e.type;
      if (!byCat[key]) byCat[key] = { name: e.categoryName, type: e.type, amount: 0, count: 0 };
      byCat[key].amount += Number(e.amount) || 0;
      byCat[key].count += 1;
      if (e.type === 'income') totalOtherInc += Number(e.amount) || 0;
      else totalExpOut += Number(e.amount) || 0;
    });

    const netCashPosition = calc.totalPaid + totalOtherInc - totalExpOut;

    let html = '<div class="card">' +
      '<div class="card-header">' +
      '  <div><h3>Consolidated Income &amp; Expenditure — ' + esc(month.label) + '</h3><p class="muted-text">Sheet Date: ' + esc(month.sheetDate || '-') + '</p></div>' +
      '  <div class="toolbar-group no-print">' +
      '    <button type="button" class="btn btn-primary btn-sm" id="st-pdf">Download Statement PDF</button>' +
      '    <button type="button" class="btn btn-outline btn-sm" id="st-print">Print Statement</button>' +
      '  </div>' +
      '</div>' +
      '<div class="split-grid">' +
      '  <div><h4 style="margin-top:0;color:var(--primary-dark)">Income &amp; Resident Receivables</h4>' +
      '  <table class="data-table"><tbody>' +
      '    <tr><td>Individual Flat Electricity Billed (' + fmtNum(calc.totalUnits) + ' units)</td><td class="num"><strong>' + fmtRs(calc.totalFlatElec) + '</strong></td></tr>' +
      '    <tr><td>Common Maintenance Share Billed (' + month.flatCount + ' flats × ' + fmtRs(calc.commonSharePerFlat) + ')</td><td class="num"><strong>' + fmtRs(calc.totalCommonBilled) + '</strong></td></tr>' +
      '    <tr><td>Additional / Special Charges Billed</td><td class="num"><strong>' + fmtRs(calc.totalAdditional) + '</strong></td></tr>' +
      '    <tr><td>Previous Balances Carried In</td><td class="num"><strong>' + fmtRs(calc.totalPrevBalance) + '</strong></td></tr>' +
      '    <tr style="background:#f0fdf4"><td><strong>Gross Resident Billing</strong></td><td class="num"><strong>' + fmtRs(calc.totalBilled) + '</strong></td></tr>' +
      '    <tr><td>Actual Collections Received from Residents</td><td class="num" style="color:var(--primary);font-weight:700">' + fmtRs(calc.totalPaid) + '</td></tr>' +
      '    <tr><td>Pending Resident Dues (Receivable)</td><td class="num" style="color:var(--danger);font-weight:700">' + fmtRs(calc.totalOutstanding) + '</td></tr>' +
      '    <tr><td>Other Credits / Party Hall / Adjustments</td><td class="num" style="color:var(--primary);font-weight:700">' + fmtRs(totalOtherInc) + '</td></tr>' +
      '  </tbody></table></div>' +

      '  <div><h4 style="margin-top:0;color:var(--primary-dark)">Common-Area Expenditures by Category</h4>' +
      '  <table class="data-table"><tbody>' +
      Object.values(byCat).filter(function (c) { return c.type !== 'income'; }).map(function (c) {
        return '<tr><td>' + esc(c.name) + ' (' + c.count + ')</td><td class="num"><strong>' + fmtRs(c.amount) + '</strong></td></tr>';
      }).join('') +
      '    <tr style="background:#fef2f2"><td><strong>Total Common-Area Expenditure</strong></td><td class="num"><strong>' + fmtRs(totalExpOut) + '</strong></td></tr>' +
      '    <tr><td>Less Credits / Adjustments</td><td class="num">− ' + fmtRs(totalOtherInc) + '</td></tr>' +
      '    <tr style="background:#f0fdf4"><td><strong>Net Monthly Expense Pool</strong></td><td class="num"><strong>' + fmtRs(totalExpOut - totalOtherInc) + '</strong></td></tr>' +
      '    <tr><td><strong>Cash Surplus / (Deficit) Collected vs Spent</strong></td><td class="num" style="font-weight:700;color:' + (netCashPosition >= 0 ? 'var(--primary)' : 'var(--danger)') + '">' + fmtRs(netCashPosition) + '</td></tr>' +
      '  </tbody></table></div>' +
      '</div></div>';

    container.innerHTML = html;
    document.getElementById('st-pdf').addEventListener('click', function () {
      window.AMVPdf.generateStatementPDF(month, calc, state);
      toast('Statement PDF downloaded.');
    });
    document.getElementById('st-print').addEventListener('click', function () { window.print(); });
  }

  // ===========================================================================
  // 5. YEAR-WISE CONSOLIDATED SHEETS
  // ===========================================================================
  function renderYearlyView(container) {
    const years = Array.from(new Set(state.monthOrder.map(function (k) { return k.slice(0, 4); }))).sort();
    if (!years.includes(activeYear) && years.length) activeYear = years[years.length - 1];

    const yrMonths = state.monthOrder.filter(function (k) { return k.startsWith(activeYear + '-'); }).map(function (k) { return state.months[k]; });
    const calcs = yrMonths.map(function (m) { return window.AMVSeed.calculateMonth(m, state.expenditures); });

    let yrBilled = 0, yrPaid = 0, yrExp = 0, yrUnits = 0;
    calcs.forEach(function (c) {
      yrBilled += c.totalBilled;
      yrPaid += c.totalPaid;
      yrExp += c.netCommonExpenses;
      yrUnits += c.totalUnits;
    });

    let html = '<div class="card"><div class="card-header">' +
      '<div class="toolbar-group"><label style="font-weight:700">Select Year:</label><select id="yr-select">' +
      years.map(function (y) { return '<option value="' + esc(y) + '"' + (y === activeYear ? ' selected' : '') + '>' + esc(y) + '</option>'; }).join('') +
      '</select></div>' +
      '<button type="button" class="btn btn-primary btn-sm" id="yr-export">Export Full Annual Excel (.xlsx)</button>' +
      '</div>' +
      '<div class="stats-grid">' +
      '  <div class="stat-card"><div class="stat-label">' + esc(activeYear) + ' Total Billed</div><div class="stat-value">' + fmtRs(yrBilled) + '</div></div>' +
      '  <div class="stat-card"><div class="stat-label">' + esc(activeYear) + ' Total Collected</div><div class="stat-value" style="color:var(--primary)">' + fmtRs(yrPaid) + '</div></div>' +
      '  <div class="stat-card"><div class="stat-label">' + esc(activeYear) + ' Net Expenses</div><div class="stat-value">' + fmtRs(yrExp) + '</div></div>' +
      '  <div class="stat-card"><div class="stat-label">' + esc(activeYear) + ' Total Flat Units</div><div class="stat-value">' + fmtNum(yrUnits) + '</div></div>' +
      '</div></div>';

    // Month-by-month breakdown
    html += '<div class="card"><div class="card-header"><h3>Month-by-Month Summary (' + esc(activeYear) + ')</h3></div>' +
      '<div class="table-scroll"><table class="data-table"><thead><tr><th>Month</th><th class="num">Rate</th><th class="num">Units</th><th class="num">Flat Elec</th><th class="num">Common/Flat</th><th class="num">Net Expenses</th><th class="num">Total Billed</th><th class="num">Collected</th><th class="num">Outstanding</th></tr></thead><tbody>' +
      calcs.map(function (c) {
        return '<tr><td><strong>' + esc(c.label) + '</strong></td>' +
          '<td class="num">₹' + c.unitRate + '</td>' +
          '<td class="num">' + fmtNum(c.totalUnits) + '</td>' +
          '<td class="num">' + fmtRs(c.totalFlatElec) + '</td>' +
          '<td class="num">' + fmtRs(c.commonSharePerFlat) + '</td>' +
          '<td class="num">' + fmtRs(c.netCommonExpenses) + '</td>' +
          '<td class="num"><strong>' + fmtRs(c.totalBilled) + '</strong></td>' +
          '<td class="num" style="color:var(--primary)">' + fmtRs(c.totalPaid) + '</td>' +
          '<td class="num" style="color:' + (c.totalOutstanding > 0 ? 'var(--danger)' : 'var(--primary)') + ';font-weight:700">' + fmtRs(c.totalOutstanding) + '</td></tr>';
      }).join('') +
      '</tbody></table></div></div>';

    // 20-Flat Annual Consolidated Matrix
    html += '<div class="card"><div class="card-header"><h3>20-Flat Annual Ledger (' + esc(activeYear) + ')</h3></div>' +
      '<div class="table-scroll"><table class="data-table"><thead><tr><th>Flat</th><th>Owner</th>' +
      yrMonths.map(function (m) { return '<th class="num">' + esc(m.label.slice(0, 3)) + ' Due</th>'; }).join('') +
      '<th class="num">Annual Units</th><th class="num">Annual Billed</th><th class="num">Annual Paid</th><th class="num">Latest Balance</th></tr></thead><tbody>';

    state.flats.forEach(function (f) {
      let sumU = 0, sumB = 0, sumP = 0, lastBal = 0;
      const monthCells = calcs.map(function (c) {
        const r = c.rows.find(function (x) { return x.flatNo === f.flatNo; });
        if (!r) return '<td class="num">-</td>';
        sumU += r.units;
        sumB += r.totalDue;
        sumP += r.paidAmount;
        lastBal = r.balance;
        return '<td class="num">' + fmtRs(r.totalDue) + '</td>';
      }).join('');
      html += '<tr><td><strong>' + esc(f.flatNo) + '</strong></td><td>' + esc(f.ownerName) + '</td>' +
        monthCells +
        '<td class="num">' + fmtNum(sumU) + '</td>' +
        '<td class="num"><strong>' + fmtRs(sumB) + '</strong></td>' +
        '<td class="num" style="color:var(--primary)">' + fmtRs(sumP) + '</td>' +
        '<td class="num" style="font-weight:700;color:' + (lastBal > 0.5 ? 'var(--danger)' : 'var(--primary)') + '">' + fmtRs(lastBal) + '</td></tr>';
    });
    html += '</tbody></table></div></div>';

    container.innerHTML = html;
    document.getElementById('yr-select').addEventListener('change', function (e) {
      activeYear = e.target.value;
      renderYearlyView(container);
    });
    document.getElementById('yr-export').addEventListener('click', function () {
      window.AMVXlsx.exportFullWorkbook(state);
      toast('Exported full multi-sheet Excel workbook.');
    });
  }

  // ===========================================================================
  // 6. TRANSACTIONS & RECEIPTS
  // ===========================================================================
  function renderTransactionsView(container) {
    const fFlat = container.getAttribute('data-t-flat') || 'ALL';
    const fMonth = container.getAttribute('data-t-month') || 'ALL';

    const txns = state.transactions.slice().reverse().filter(function (t) {
      if (fFlat !== 'ALL' && t.flatNo !== fFlat) return false;
      if (fMonth !== 'ALL' && t.monthKey !== fMonth) return false;
      return true;
    });

    let html = '<div class="card"><div class="card-header"><h3>Payment &amp; Receipt History (' + txns.length + ')</h3>' +
      '<div class="toolbar-group">' +
      '  <select id="tf-month"><option value="ALL"' + (fMonth === 'ALL' ? ' selected' : '') + '>All Months</option>' +
      state.monthOrder.map(function (k) { return '<option value="' + esc(k) + '"' + (fMonth === k ? ' selected' : '') + '>' + esc(state.months[k].label) + '</option>'; }).join('') +
      '  </select>' +
      '  <select id="tf-flat"><option value="ALL"' + (fFlat === 'ALL' ? ' selected' : '') + '>All Flats</option>' +
      state.flats.map(function (f) { return '<option value="' + esc(f.flatNo) + '"' + (fFlat === f.flatNo ? ' selected' : '') + '>Flat ' + esc(f.flatNo) + '</option>'; }).join('') +
      '  </select>' +
      '  <button type="button" class="btn btn-primary btn-sm" id="tf-new-pay">+ Record Payment</button>' +
      '</div></div>';

    html += '<div class="table-scroll"><table class="data-table"><thead><tr><th>Date</th><th>Receipt #</th><th>Month</th><th>Flat</th><th>Mode</th><th>Reference</th><th>Notes</th><th class="num">Amount</th><th>Actions</th></tr></thead><tbody>';
    txns.forEach(function (t) {
      html += '<tr><td>' + esc(t.date) + '</td>' +
        '<td><code>' + esc(t.receiptNo || t.id) + '</code></td>' +
        '<td>' + esc(state.months[t.monthKey] ? state.months[t.monthKey].label : t.monthKey) + '</td>' +
        '<td><strong>' + esc(t.flatNo) + '</strong></td>' +
        '<td>' + esc(t.mode || '-') + '</td>' +
        '<td class="muted-text">' + esc(t.reference || '-') + '</td>' +
        '<td class="muted-text">' + esc(t.notes || '') + '</td>' +
        '<td class="num" style="font-weight:700;color:var(--primary)">' + fmtRs(t.amount) + '</td>' +
        '<td style="white-space:nowrap">' +
        '<button type="button" class="btn btn-outline btn-xs txn-pdf" data-id="' + esc(t.id) + '">Receipt PDF</button> ' +
        '<button type="button" class="btn btn-danger btn-xs txn-del" data-id="' + esc(t.id) + '">Reverse</button>' +
        '</td></tr>';
    });
    html += '</tbody></table></div></div>';
    container.innerHTML = html;

    document.getElementById('tf-month').addEventListener('change', function (e) {
      container.setAttribute('data-t-month', e.target.value);
      renderTransactionsView(container);
    });
    document.getElementById('tf-flat').addEventListener('change', function (e) {
      container.setAttribute('data-t-flat', e.target.value);
      renderTransactionsView(container);
    });
    document.getElementById('tf-new-pay').addEventListener('click', function () { openPaymentModal(null); });
    container.querySelectorAll('.txn-pdf').forEach(function (b) {
      b.addEventListener('click', function () {
        const t = state.transactions.find(function (x) { return x.id === b.getAttribute('data-id'); });
        if (t) {
          const flatInfo = state.flats.find(function (f) { return f.flatNo === t.flatNo; });
          window.AMVPdf.generateReceiptPDF(t, flatInfo, state);
          toast('Receipt PDF downloaded.');
        }
      });
    });
    container.querySelectorAll('.txn-del').forEach(function (b) {
      b.addEventListener('click', function () {
        const t = state.transactions.find(function (x) { return x.id === b.getAttribute('data-id'); });
        if (!t || !confirm('Reverse payment ' + t.receiptNo + ' (' + fmtRs(t.amount) + ') for Flat ' + t.flatNo + '?')) return;
        const m = state.months[t.monthKey];
        if (m) {
          const row = m.rows.find(function (r) { return r.flatNo === t.flatNo; });
          if (row) row.paidAmount = Math.max(0, (Number(row.paidAmount) || 0) - (Number(t.amount) || 0));
        }
        state.transactions = state.transactions.filter(function (x) { return x.id !== t.id; });
        scheduleSave();
        renderTransactionsView(container);
        toast('Payment reversed and flat balance updated.');
      });
    });
  }

  function openPaymentModal(preselectFlat) {
    const month = getActiveMonth();
    const calc = window.AMVSeed.calculateMonth(month, state.expenditures);
    const defaultFlat = preselectFlat || (calc.rows[0] ? calc.rows[0].flatNo : '001');
    const cRow = calc.rows.find(function (r) { return r.flatNo === defaultFlat; });
    const suggestedAmt = cRow && cRow.balance > 0 ? cRow.balance : (cRow ? cRow.totalDue : 0);

    openModal('Record Flat Payment (' + month.label + ')',
      '<form id="pay-form">' +
      '<div class="form-grid">' +
      '  <div class="form-group"><label>Month</label><select id="pf-month">' +
      state.monthOrder.map(function (k) { return '<option value="' + esc(k) + '"' + (k === month.key ? ' selected' : '') + '>' + esc(state.months[k].label) + '</option>'; }).join('') +
      '  </select></div>' +
      '  <div class="form-group"><label>Flat Number</label><select id="pf-flat">' +
      month.rows.filter(function (r) { return r.rowType !== 'common'; }).map(function (r) {
        return '<option value="' + esc(r.flatNo) + '"' + (r.flatNo === defaultFlat ? ' selected' : '') + '>Flat ' + esc(r.flatNo) + '</option>';
      }).join('') +
      '  </select></div>' +
      '  <div class="form-group"><label>Amount Paid (₹)</label><input type="number" step="0.5" min="0.5" id="pf-amt" value="' + esc(suggestedAmt) + '" required /></div>' +
      '  <div class="form-group"><label>Payment Date</label><input type="date" id="pf-date" value="' + new Date().toISOString().slice(0, 10) + '" required /></div>' +
      '  <div class="form-group"><label>Payment Mode</label><select id="pf-mode"><option>UPI</option><option>Bank Transfer</option><option>Cash</option><option>Cheque</option></select></div>' +
      '  <div class="form-group"><label>Reference / UTR No</label><input type="text" id="pf-ref" placeholder="UPI Ref / Cheque #" /></div>' +
      '</div>' +
      '<div class="form-group"><label>Notes</label><input type="text" id="pf-notes" value="' + esc(month.label + ' maintenance payment') + '" /></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Save Payment &amp; Generate Receipt</button>' +
      '</form>',
      function (body) {
        function refreshAmt() {
          const mk = body.querySelector('#pf-month').value;
          const fn = body.querySelector('#pf-flat').value;
          const mObj = state.months[mk];
          if (!mObj) return;
          const cObj = window.AMVSeed.calculateMonth(mObj, state.expenditures);
          const found = cObj.rows.find(function (r) { return r.flatNo === fn; });
          if (found) body.querySelector('#pf-amt').value = found.balance > 0 ? found.balance : found.totalDue;
        }
        body.querySelector('#pf-flat').addEventListener('change', refreshAmt);
        body.querySelector('#pf-month').addEventListener('change', refreshAmt);

        body.querySelector('#pay-form').addEventListener('submit', function (e) {
          e.preventDefault();
          const mk = body.querySelector('#pf-month').value;
          const fn = body.querySelector('#pf-flat').value;
          const amt = Number(body.querySelector('#pf-amt').value) || 0;
          const mObj = state.months[mk];
          const row = mObj ? mObj.rows.find(function (r) { return r.flatNo === fn; }) : null;
          if (row) {
            row.paidAmount = window.AMVSeed.round2((Number(row.paidAmount) || 0) + amt);
          }
          const receiptNo = 'AMV-' + mk.replace('-', '').slice(2) + '-' + fn + '-' + String(state.transactions.length + 1).slice(-2);
          state.transactions.push({
            id: 'txn_' + Date.now(),
            date: body.querySelector('#pf-date').value,
            monthKey: mk,
            flatNo: fn,
            kind: 'payment',
            amount: amt,
            mode: body.querySelector('#pf-mode').value,
            receiptNo: receiptNo,
            reference: body.querySelector('#pf-ref').value.trim(),
            notes: body.querySelector('#pf-notes').value.trim()
          });
          scheduleSave();
          closeModal();
          renderActiveView();
          toast('Payment ' + fmtRs(amt) + ' recorded for Flat ' + fn + ' (Receipt ' + receiptNo + ')');
        });
      });
  }

  // ===========================================================================
  // 7. CCTV DETAILS & APARTMENT MAINTENANCE RECORDS
  // ===========================================================================
  function renderCctvView(container) {
    let html = '<div class="card"><div class="card-header"><h3>CCTV Surveillance Cameras &amp; NVR Register</h3>' +
      '<button type="button" class="btn btn-primary btn-sm" id="add-cam-btn">+ Add Camera</button></div>' +
      '<div class="table-scroll"><table class="data-table"><thead><tr><th>Cam ID</th><th>Location</th><th>Channel</th><th>Type</th><th>Status</th><th>Last Checked</th><th>Retention</th><th>Vendor</th><th>Notes</th><th>Actions</th></tr></thead><tbody>';

    state.cctvCameras.forEach(function (c, idx) {
      html += '<tr><td><strong>' + esc(c.cameraNo) + '</strong></td><td>' + esc(c.location) + '</td><td>' + esc(c.channel) + '</td>' +
        '<td>' + esc(c.type) + '</td>' +
        '<td><span class="pill ' + (c.status === 'Online' ? 'pill-paid' : 'pill-pending') + '">' + esc(c.status) + '</span></td>' +
        '<td>' + esc(c.lastChecked) + '</td><td>' + esc(c.storageDays) + ' days</td><td>' + esc(c.vendor) + '</td>' +
        '<td class="muted-text">' + esc(c.notes) + '</td>' +
        '<td><button type="button" class="btn btn-outline btn-xs cam-toggle" data-idx="' + idx + '">Toggle Status</button> ' +
        '<button type="button" class="btn btn-danger btn-xs cam-del" data-idx="' + idx + '">Del</button></td></tr>';
    });
    html += '</tbody></table></div></div>';

    html += '<div class="card"><div class="card-header"><h3>Apartment Maintenance &amp; AMC Service Records</h3>' +
      '<button type="button" class="btn btn-primary btn-sm" id="add-asset-btn">+ Add Maintenance Record</button></div>' +
      '<div class="table-scroll"><table class="data-table"><thead><tr><th>Asset / System</th><th>Category</th><th>Vendor &amp; Contact</th><th>Last Service</th><th>Next Due</th><th>Status</th><th>Notes</th><th>Actions</th></tr></thead><tbody>';

    state.assetLogs.forEach(function (a, idx) {
      const cls = a.status === 'Up to Date' ? 'pill-paid' : (a.status === 'Due Soon' ? 'pill-partial' : 'pill-pending');
      html += '<tr><td><strong>' + esc(a.assetName) + '</strong></td><td>' + esc(a.category) + '</td>' +
        '<td>' + esc(a.vendor) + '<br><small class="muted-text">' + esc(a.contact) + '</small></td>' +
        '<td>' + esc(a.lastService) + '</td><td>' + esc(a.nextDue) + '</td>' +
        '<td><span class="pill ' + cls + '">' + esc(a.status) + '</span></td>' +
        '<td class="muted-text">' + esc(a.notes) + '</td>' +
        '<td><button type="button" class="btn btn-soft btn-xs asset-done" data-idx="' + idx + '">Mark Serviced</button> ' +
        '<button type="button" class="btn btn-danger btn-xs asset-del" data-idx="' + idx + '">Del</button></td></tr>';
    });
    html += '</tbody></table></div></div>';

    container.innerHTML = html;

    document.getElementById('add-cam-btn').addEventListener('click', function () {
      openModal('Add CCTV Camera',
        '<form id="cam-form"><div class="form-grid">' +
        '<div class="form-group"><label>Camera ID</label><input type="text" id="cf-no" placeholder="CAM-05" required /></div>' +
        '<div class="form-group"><label>Location</label><input type="text" id="cf-loc" placeholder="Terrace / Lift" required /></div>' +
        '<div class="form-group"><label>NVR Channel</label><input type="text" id="cf-ch" placeholder="CH-5" /></div>' +
        '<div class="form-group"><label>Camera Type</label><input type="text" id="cf-type" value="4MP IP Dome" /></div>' +
        '<div class="form-group"><label>Retention (Days)</label><input type="number" id="cf-days" value="30" /></div>' +
        '<div class="form-group"><label>AMC Vendor</label><input type="text" id="cf-ven" value="SecureVision Systems" /></div>' +
        '</div><div class="form-group"><label>Notes</label><input type="text" id="cf-notes" /></div>' +
        '<button type="submit" class="btn btn-primary btn-block">Add Camera</button></form>',
        function (body) {
          body.querySelector('#cam-form').addEventListener('submit', function (e) {
            e.preventDefault();
            state.cctvCameras.push({
              id: 'cam_' + Date.now(),
              cameraNo: body.querySelector('#cf-no').value.trim(),
              location: body.querySelector('#cf-loc').value.trim(),
              channel: body.querySelector('#cf-ch').value.trim(),
              type: body.querySelector('#cf-type').value.trim(),
              status: 'Online',
              lastChecked: new Date().toISOString().slice(0, 10),
              storageDays: Number(body.querySelector('#cf-days').value) || 30,
              vendor: body.querySelector('#cf-ven').value.trim(),
              notes: body.querySelector('#cf-notes').value.trim()
            });
            scheduleSave(); closeModal(); renderCctvView(container);
          });
        });
    });

    document.getElementById('add-asset-btn').addEventListener('click', function () {
      openModal('Add Apartment Maintenance / AMC Record',
        '<form id="asset-form"><div class="form-grid">' +
        '<div class="form-group"><label>Asset / Work</label><input type="text" id="af-name" placeholder="Sump Cleaning / Fire Extinguishers" required /></div>' +
        '<div class="form-group"><label>Category</label><select id="af-cat">' +
        state.expenseCategories.map(function (c) { return '<option value="' + esc(c.name) + '">' + esc(c.name) + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="form-group"><label>Vendor</label><input type="text" id="af-ven" required /></div>' +
        '<div class="form-group"><label>Contact</label><input type="text" id="af-cnt" /></div>' +
        '<div class="form-group"><label>Last Service</label><input type="date" id="af-last" value="' + new Date().toISOString().slice(0, 10) + '" /></div>' +
        '<div class="form-group"><label>Next Due</label><input type="date" id="af-next" /></div>' +
        '</div><div class="form-group"><label>Notes</label><input type="text" id="af-notes" /></div>' +
        '<button type="submit" class="btn btn-primary btn-block">Save Record</button></form>',
        function (body) {
          body.querySelector('#asset-form').addEventListener('submit', function (e) {
            e.preventDefault();
            state.assetLogs.push({
              id: 'asset_' + Date.now(),
              assetName: body.querySelector('#af-name').value.trim(),
              category: body.querySelector('#af-cat').value,
              vendor: body.querySelector('#af-ven').value.trim(),
              contact: body.querySelector('#af-cnt').value.trim(),
              lastService: body.querySelector('#af-last').value,
              nextDue: body.querySelector('#af-next').value,
              cost: 0,
              status: 'Up to Date',
              notes: body.querySelector('#af-notes').value.trim()
            });
            scheduleSave(); closeModal(); renderCctvView(container);
          });
        });
    });

    container.querySelectorAll('.cam-toggle').forEach(function (b) {
      b.addEventListener('click', function () {
        const c = state.cctvCameras[Number(b.getAttribute('data-idx'))];
        c.status = c.status === 'Online' ? 'Maintenance' : 'Online';
        c.lastChecked = new Date().toISOString().slice(0, 10);
        scheduleSave(); renderCctvView(container);
      });
    });
    container.querySelectorAll('.cam-del').forEach(function (b) {
      b.addEventListener('click', function () {
        state.cctvCameras.splice(Number(b.getAttribute('data-idx')), 1);
        scheduleSave(); renderCctvView(container);
      });
    });
    container.querySelectorAll('.asset-done').forEach(function (b) {
      b.addEventListener('click', function () {
        const a = state.assetLogs[Number(b.getAttribute('data-idx'))];
        a.lastService = new Date().toISOString().slice(0, 10);
        a.status = 'Up to Date';
        scheduleSave(); renderCctvView(container);
        toast(a.assetName + ' marked Up to Date.');
      });
    });
    container.querySelectorAll('.asset-del').forEach(function (b) {
      b.addEventListener('click', function () {
        state.assetLogs.splice(Number(b.getAttribute('data-idx')), 1);
        scheduleSave(); renderCctvView(container);
      });
    });
  }

  // ===========================================================================
  // 8. FLATS, OWNERS & RATES SETTINGS
  // ===========================================================================
  function renderSettingsView(container) {
    const apt = state.apartment;
    let html = '<div class="card"><div class="card-header"><h3>Apartment Profile, Billing Defaults &amp; Admin Credentials</h3></div>' +
      '<form id="apt-settings-form"><div class="form-grid">' +
      '  <div class="form-group"><label>Apartment Name</label><input type="text" id="as-name" value="' + esc(apt.name) + '" required /></div>' +
      '  <div class="form-group"><label>Default Unit Rate (₹/unit)</label><input type="number" step="0.05" id="as-rate" value="' + esc(apt.defaultUnitRate) + '" required /></div>' +
      '  <div class="form-group"><label>UPI ID (shown on Bills)</label><input type="text" id="as-upi" value="' + esc(apt.upiId || '') + '" /></div>' +
      '  <div class="form-group"><label>Bank Account Details</label><input type="text" id="as-bank" value="' + esc(apt.bankDetails || '') + '" /></div>' +
      '  <div class="form-group"><label>Admin Username</label><input type="text" id="as-user" value="' + esc(apt.adminUser) + '" required /></div>' +
      '  <div class="form-group"><label>Admin Password / PIN</label><input type="text" id="as-pin" value="' + esc(apt.adminPin) + '" required /></div>' +
      '</div><button type="submit" class="btn btn-primary btn-sm">Save Apartment Settings</button></form></div>';

    html += '<div class="card"><div class="card-header"><h3>20 Flats Directory &amp; Resident Login PINs</h3><span class="muted-text">Edit inline; changes save immediately</span></div>' +
      '<div class="table-scroll"><table class="data-table"><thead><tr><th>Flat</th><th>Floor</th><th>Owner / Resident Name</th><th>Phone</th><th>Occupancy</th><th>Resident PIN</th></tr></thead><tbody>';

    state.flats.forEach(function (f, idx) {
      html += '<tr><td><strong>' + esc(f.flatNo) + '</strong></td>' +
        '<td><input type="text" class="fl-edit" data-idx="' + idx + '" data-field="floor" value="' + esc(f.floor) + '" style="width:95px;padding:4px 7px" /></td>' +
        '<td><input type="text" class="fl-edit" data-idx="' + idx + '" data-field="ownerName" value="' + esc(f.ownerName) + '" style="width:100%;min-width:140px;padding:4px 7px" /></td>' +
        '<td><input type="text" class="fl-edit" data-idx="' + idx + '" data-field="phone" value="' + esc(f.phone || '') + '" style="width:120px;padding:4px 7px" /></td>' +
        '<td><select class="fl-edit" data-idx="' + idx + '" data-field="occupancy" style="padding:4px 7px">' +
        ['Occupied', 'Vacant', 'Tenant'].map(function (o) { return '<option value="' + o + '"' + (f.occupancy === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') +
        '</select></td>' +
        '<td><input type="text" class="fl-edit" data-idx="' + idx + '" data-field="pin" value="' + esc(f.pin) + '" style="width:90px;padding:4px 7px" /></td></tr>';
    });
    html += '</tbody></table></div></div>';

    container.innerHTML = html;

    document.getElementById('apt-settings-form').addEventListener('submit', function (e) {
      e.preventDefault();
      apt.name = document.getElementById('as-name').value.trim();
      apt.defaultUnitRate = Number(document.getElementById('as-rate').value) || 10.5;
      apt.upiId = document.getElementById('as-upi').value.trim();
      apt.bankDetails = document.getElementById('as-bank').value.trim();
      apt.adminUser = document.getElementById('as-user').value.trim();
      apt.adminPin = document.getElementById('as-pin').value.trim();
      document.getElementById('sidebar-apt-name').textContent = apt.name;
      scheduleSave();
      toast('Apartment settings saved.');
    });

    container.querySelectorAll('.fl-edit').forEach(function (inp) {
      inp.addEventListener('change', function () {
        const idx = Number(inp.getAttribute('data-idx'));
        const field = inp.getAttribute('data-field');
        state.flats[idx][field] = inp.value.trim();
        scheduleSave();
        populateResidentDropdown();
        toast('Updated Flat ' + state.flats[idx].flatNo);
      });
    });
  }

  // ===========================================================================
  // 9. EXCEL & GOOGLE SHEETS INTEGRATION HUB
  // ===========================================================================
  function renderIntegrationsView(container) {
    const month = getActiveMonth();
    const gsScript = [
      'function doPost(e) {',
      '  var payload = JSON.parse(e.postData.contents);',
      '  var ss = SpreadsheetApp.getActiveSpreadsheet();',
      '  Object.keys(payload.sheets || {}).forEach(function(name) {',
      '    var sh = ss.getSheetByName(name) || ss.insertSheet(name);',
      '    sh.clearContents();',
      '    var rows = payload.sheets[name];',
      '    if (rows && rows.length) sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);',
      '  });',
      '  var raw = ss.getSheetByName("_AMV_JSON") || ss.insertSheet("_AMV_JSON");',
      '  raw.clearContents();',
      '  raw.getRange(1, 1).setValue(JSON.stringify(payload.rawState));',
      '  raw.hideSheet();',
      '  return ContentService.createTextOutput(JSON.stringify({ ok: true, syncedAt: new Date().toISOString() })).setMimeType(ContentService.MimeType.JSON);',
      '}',
      'function doGet(e) {',
      '  var ss = SpreadsheetApp.getActiveSpreadsheet();',
      '  var raw = ss.getSheetByName("_AMV_JSON");',
      '  var val = raw ? raw.getRange(1, 1).getValue() : "";',
      '  return ContentService.createTextOutput(val || "{}").setMimeType(ContentService.MimeType.JSON);',
      '}'
    ].join('\n');

    let html = '<div class="split-grid">' +
      '<div class="card"><div class="card-header"><h3>Microsoft Excel (.xlsx) Integration</h3></div>' +
      '<p class="muted-text" style="margin-bottom:12px">Export multi-sheet Excel workbooks containing real formulas (<code>=Curr-Prev</code>, <code>=Units*Rate</code>, <code>=SUM</code>) for all months, annual summaries, expenditures, transactions, and CCTV logs.</p>' +
      '<div class="toolbar-group" style="margin-bottom:14px">' +
      '  <button type="button" class="btn btn-primary btn-sm" id="ig-exp-full">⬇ Export Full Workbook (.xlsx)</button>' +
      '  <button type="button" class="btn btn-soft btn-sm" id="ig-exp-month">⬇ Export ' + esc(month.label) + ' (.xlsx)</button>' +
      '</div>' +
      '<div class="form-group"><label>Import .xlsx or .csv into ' + esc(month.label) + ' (matches Flat No, Prev/Curr Reading, Paid, Notes)</label>' +
      '<input type="file" id="ig-import-file" accept=".xlsx,.csv,.tsv,.txt" /></div>' +
      '</div>' +

      '<div class="card"><div class="card-header"><h3>Google Sheets Integration</h3></div>' +
      '<p class="muted-text" style="margin-bottom:10px">Copy any month straight to Google Sheets, import from a Published Google Sheet CSV URL, or connect live via Google Apps Script.</p>' +
      '<div class="toolbar-group" style="margin-bottom:12px">' +
      '  <button type="button" class="btn btn-soft btn-sm" id="ig-copy-gs">📋 Copy ' + esc(month.label) + ' for Google Sheets</button>' +
      '</div>' +
      '<div class="form-group"><label>Import from Published Google Sheet CSV URL (File → Share → Publish to web → CSV)</label>' +
      '<div style="display:flex;gap:8px"><input type="url" id="ig-csv-url" placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv" value="' + esc(state.apartment.googleSheetCsvUrl || '') + '" style="flex:1" />' +
      '<button type="button" class="btn btn-outline btn-sm" id="ig-pull-csv">Pull CSV</button></div></div>' +
      '</div></div>';

    html += '<div class="card"><div class="card-header"><h3>Live Two-Way Google Apps Script Sync (Optional Cloud Sync)</h3></div>' +
      '<div class="form-group"><label>Google Apps Script Web App URL</label>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '  <input type="url" id="ig-gas-url" placeholder="https://script.google.com/macros/s/.../exec" value="' + esc(state.apartment.googleAppsScriptUrl || '') + '" style="flex:1;min-width:260px" />' +
      '  <button type="button" class="btn btn-primary btn-sm" id="ig-gas-push">⬆ Push All Sheets to Google</button>' +
      '  <button type="button" class="btn btn-outline btn-sm" id="ig-gas-pull">⬇ Pull from Google</button>' +
      '</div></div>' +
      '<p class="muted-text" style="margin:6px 0">To enable live sync: Open a Google Sheet → <strong>Extensions → Apps Script</strong> → paste the script below → <strong>Deploy → New Deployment → Web App (Anyone)</strong> → paste URL above.</p>' +
      '<pre class="code-box">' + esc(gsScript) + '</pre>' +
      '</div>';

    html += '<div class="card"><div class="card-header"><h3>Full Database Backup &amp; Reset</h3></div>' +
      '<div class="toolbar-group">' +
      '  <button type="button" class="btn btn-outline btn-sm" id="ig-json-save">⬇ Download JSON Backup</button>' +
      '  <label class="btn btn-outline btn-sm" style="cursor:pointer">⬆ Restore JSON Backup<input type="file" id="ig-json-load" accept=".json" class="hidden" /></label>' +
      '  <button type="button" class="btn btn-danger btn-sm" id="ig-reset-seed">Reset to Original 2-Month Seed Data</button>' +
      '</div></div>';

    container.innerHTML = html;

    document.getElementById('ig-exp-full').addEventListener('click', function () {
      window.AMVXlsx.exportFullWorkbook(state);
      toast('Full multi-sheet .xlsx workbook downloaded.');
    });
    document.getElementById('ig-exp-month').addEventListener('click', function () {
      window.AMVXlsx.exportXlsx('Anu_Mithila_Vana_' + month.key + '.xlsx', [window.AMVXlsx.buildMonthSheetForExcel(month, state)]);
      toast('Exported ' + month.label + ' .xlsx');
    });
    document.getElementById('ig-copy-gs').addEventListener('click', async function () {
      await window.AMVSheets.copyMonthForGoogleSheets(month, state);
      toast('Copied table for Google Sheets!');
    });

    document.getElementById('ig-import-file').addEventListener('change', async function (e) {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const sheets = await window.AMVXlsx.parseUploadedSpreadsheet(file);
        if (!sheets.length || !sheets[0].rows.length) throw new Error('No rows found in file.');
        const count = applyImportedRowsToMonth(month, sheets[0].rows);
        scheduleSave();
        toast('Imported ' + count + ' flat rows into ' + month.label + '!');
      } catch (err) {
        toast('Import failed: ' + err.message, true);
      }
    });

    document.getElementById('ig-pull-csv').addEventListener('click', async function () {
      const url = document.getElementById('ig-csv-url').value.trim();
      if (!url) return toast('Enter a published CSV URL first.', true);
      state.apartment.googleSheetCsvUrl = url;
      scheduleSave();
      try {
        const rows = await window.AMVSheets.fetchGoogleSheetCsv(url);
        const count = applyImportedRowsToMonth(month, rows);
        scheduleSave();
        toast('Pulled ' + count + ' rows from Google Sheet CSV into ' + month.label);
      } catch (err) {
        toast('CSV fetch failed: ' + err.message, true);
      }
    });

    document.getElementById('ig-gas-push').addEventListener('click', async function () {
      const url = document.getElementById('ig-gas-url').value.trim();
      state.apartment.googleAppsScriptUrl = url;
      scheduleSave();
      try {
        await window.AMVSheets.pushToAppsScript(url, state);
        toast('All sheets pushed to Google Sheets successfully!');
      } catch (err) {
        toast('Push failed: ' + err.message, true);
      }
    });

    document.getElementById('ig-gas-pull').addEventListener('click', async function () {
      const url = document.getElementById('ig-gas-url').value.trim();
      state.apartment.googleAppsScriptUrl = url;
      scheduleSave();
      try {
        const remote = await window.AMVSheets.pullFromAppsScript(url);
        if (remote && remote.months && remote.monthOrder) {
          state = remote;
          scheduleSave();
          refreshGlobalMonthPicker();
          toast('State pulled from Google Sheets!');
        } else {
          toast('No saved state found in Google Sheet yet.', true);
        }
      } catch (err) {
        toast('Pull failed: ' + err.message, true);
      }
    });

    document.getElementById('ig-json-save').addEventListener('click', function () {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Anu_Mithila_Vana_Backup_' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
      URL.revokeObjectURL(url);
    });
    document.getElementById('ig-json-load').addEventListener('change', async function (e) {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        if (!parsed.months || !parsed.monthOrder) throw new Error('Invalid backup file');
        state = parsed;
        scheduleSave();
        refreshGlobalMonthPicker();
        populateResidentDropdown();
        toast('Backup restored successfully!');
      } catch (err) { toast('Restore failed: ' + err.message, true); }
    });
    document.getElementById('ig-reset-seed').addEventListener('click', function () {
      if (confirm('Reset all data back to the original November & December 2026 handwritten sheets?')) {
        state = window.AMVSeed.createSeedState();
        activeMonthKey = '2026-12';
        scheduleSave();
        refreshGlobalMonthPicker();
        populateResidentDropdown();
        toast('Reset to original 2-month seed data.');
      }
    });
  }

  function applyImportedRowsToMonth(month, rows) {
    // Locate header row containing "Flat"
    let hIdx = rows.findIndex(function (r) {
      return r.some(function (c) { return /flat/i.test(String(c)); });
    });
    if (hIdx === -1) hIdx = 0;
    const headers = rows[hIdx].map(function (h) { return String(h || '').toLowerCase(); });
    const colOf = function (regex) { return headers.findIndex(function (h) { return regex.test(h); }); };

    const flatIdx = colOf(/flat/);
    const prevIdx = colOf(/prev.*read|pre.*read/);
    const currIdx = colOf(/curr.*read|^reading$/);
    const unitsIdx = colOf(/units/);
    const addIdx = colOf(/additional/);
    const pbIdx = colOf(/prev.*bal/);
    const paidIdx = colOf(/paid/);
    const notesIdx = colOf(/note|remark/);

    let updated = 0;
    for (let i = hIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      const fVal = String(r[flatIdx !== -1 ? flatIdx : 0] || '').trim();
      if (!fVal || /total/i.test(fVal)) continue;
      const target = month.rows.find(function (mr) { return mr.flatNo === fVal; });
      if (target) {
        if (prevIdx !== -1 && r[prevIdx] !== '' && !isNaN(Number(r[prevIdx]))) target.prevReading = Number(r[prevIdx]);
        if (currIdx !== -1 && r[currIdx] !== '' && !isNaN(Number(r[currIdx]))) target.currReading = Number(r[currIdx]);
        if (unitsIdx !== -1 && r[unitsIdx] !== '' && prevIdx === -1 && currIdx === -1 && !isNaN(Number(r[unitsIdx]))) target.unitsOverride = Number(r[unitsIdx]);
        if (addIdx !== -1 && r[addIdx] !== '' && !isNaN(Number(r[addIdx]))) target.additionalCharge = Number(r[addIdx]);
        if (pbIdx !== -1 && r[pbIdx] !== '' && !isNaN(Number(r[pbIdx]))) target.prevBalance = Number(r[pbIdx]);
        if (paidIdx !== -1 && r[paidIdx] !== '' && !isNaN(Number(r[paidIdx]))) target.paidAmount = Number(r[paidIdx]);
        if (notesIdx !== -1 && r[notesIdx] !== undefined) target.notes = String(r[notesIdx]);
        updated++;
      }
    }
    return updated;
  }

  // ===========================================================================
  // 10. RESIDENT (FLAT OWNER) PORTAL
  // ===========================================================================
  function getResidentFlat() {
    return state.flats.find(function (f) { return f.flatNo === session.flatNo; });
  }

  function renderResidentBills(container) {
    const flatNo = session.flatNo;
    const flatInfo = getResidentFlat();
    const month = getActiveMonth();
    const calc = window.AMVSeed.calculateMonth(month, state.expenditures);
    const row = calc.rows.find(function (r) { return r.flatNo === flatNo; });

    if (!row) {
      container.innerHTML = '<div class="card"><p>No billing record found for Flat ' + esc(flatNo) + ' in ' + esc(month.label) + '.</p></div>';
      return;
    }

    const monthExps = state.expenditures.filter(function (e) { return e.monthKey === month.key && e.includeInSplit !== false; });

    let html = '<div class="stats-grid">' +
      '<div class="stat-card"><div class="stat-label">Flat ' + esc(flatNo) + ' — ' + esc(month.label) + '</div><div class="stat-value">' + fmtRs(row.totalDue) + '</div><div class="stat-sub">Total Monthly Bill</div></div>' +
      '<div class="stat-card"><div class="stat-label">Electricity Consumed</div><div class="stat-value">' + fmtNum(row.units) + ' Units</div><div class="stat-sub">Charge: ' + fmtRs(row.elecCharge) + ' (₹' + month.unitRate + '/u)</div></div>' +
      '<div class="stat-card"><div class="stat-label">Amount Paid</div><div class="stat-value" style="color:var(--primary)">' + fmtRs(row.paidAmount) + '</div><div class="stat-sub">' + statusPill(row.status) + '</div></div>' +
      '<div class="stat-card"><div class="stat-label">Balance Outstanding</div><div class="stat-value" style="color:' + (row.balance > 0.5 ? 'var(--danger)' : 'var(--primary)') + '">' + fmtRs(row.balance) + '</div><div class="stat-sub">UPI: ' + esc(state.apartment.upiId || '-') + '</div></div>' +
      '</div>';

    html += '<div class="card">' +
      '<div class="card-header">' +
      '  <div><h3>Itemized Maintenance Bill — Flat ' + esc(flatNo) + ' (' + esc(flatInfo ? flatInfo.ownerName : '') + ')</h3><p class="muted-text">Billing Month: ' + esc(month.label) + ' | Sheet Date: ' + esc(month.sheetDate || '-') + '</p></div>' +
      '  <div class="toolbar-group no-print">' +
      '    <button type="button" class="btn btn-primary btn-sm" id="res-pdf">Download Bill (PDF)</button>' +
      '    <button type="button" class="btn btn-soft btn-sm" id="res-xls">Download Bill (Excel .xlsx)</button>' +
      '    <button type="button" class="btn btn-outline btn-sm" id="res-print">Print Bill</button>' +
      '  </div>' +
      '</div>' +
      '<table class="data-table"><thead><tr><th>Particulars</th><th>Meter / Calculation Details</th><th class="num">Amount</th></tr></thead><tbody>' +
      '  <tr><td>Previous Meter Reading</td><td class="muted-text">Opening meter index</td><td class="num">' + (row.prevReading !== null ? row.prevReading : 'Not Metered') + '</td></tr>' +
      '  <tr><td>Current Meter Reading</td><td class="muted-text">Closing meter index</td><td class="num">' + (row.currReading !== null ? row.currReading : 'Not Metered') + '</td></tr>' +
      '  <tr><td>Units Consumed</td><td class="muted-text">Current − Previous</td><td class="num"><strong>' + fmtNum(row.units) + ' units</strong></td></tr>' +
      '  <tr><td>Individual Electricity Charge</td><td class="muted-text">' + (row.elecOverride !== null ? 'Fixed / Minimum Electricity Charge' : (row.units + ' units × ₹' + month.unitRate + '/unit')) + '</td><td class="num"><strong>' + fmtRs(row.elecCharge) + '</strong></td></tr>' +
      '  <tr><td>Common Area &amp; Utility Maintenance Share</td><td class="muted-text">Net Common Pool (' + fmtRs(calc.rawCommonPool) + ') ÷ ' + month.flatCount + ' Flats</td><td class="num"><strong>' + fmtRs(row.commonShare) + '</strong></td></tr>' +
      '  <tr><td>Additional Charges</td><td class="muted-text">' + esc(row.notes || 'None') + '</td><td class="num">' + fmtRs(row.additionalCharge) + '</td></tr>' +
      '  <tr><td>Previous Balance Carried Forward</td><td class="muted-text">From prior month</td><td class="num">' + fmtRs(row.prevBalance) + '</td></tr>' +
      '  <tr style="background:#f0fdf4"><td><strong>TOTAL AMOUNT DUE</strong></td><td></td><td class="num"><strong>' + fmtRs(row.totalDue) + '</strong></td></tr>' +
      '  <tr><td>Less: Amount Paid</td><td></td><td class="num" style="color:var(--primary);font-weight:700">' + fmtRs(row.paidAmount) + '</td></tr>' +
      '  <tr style="background:' + (row.balance > 0.5 ? '#fef2f2' : '#dcfce7') + '"><td><strong>NET BALANCE OUTSTANDING</strong></td><td>' + statusPill(row.status) + '</td><td class="num" style="font-weight:700;font-size:15px">' + fmtRs(row.balance) + '</td></tr>' +
      '</tbody></table>' +
      '<div class="alert alert-info" style="margin-top:14px"><strong>Common Share Transparency (' + esc(month.label) + '):</strong> ' +
      monthExps.map(function (e) { return esc(e.categoryName) + ': ' + (e.type === 'income' ? '−' : '') + fmtRs(e.amount); }).join(' • ') +
      ' | Less Flat Electricity Recovered: ' + fmtRs(calc.totalFlatElec) + ' → Divided by ' + month.flatCount + ' flats = <strong>' + fmtRs(calc.commonSharePerFlat) + '</strong></div>' +
      '</div>';

    container.innerHTML = html;
    document.getElementById('res-pdf').addEventListener('click', function () {
      window.AMVPdf.generateBillPDF(row, flatInfo, month, calc, state);
      toast('PDF Bill downloaded!');
    });
    document.getElementById('res-xls').addEventListener('click', function () {
      window.AMVXlsx.exportFlatBillExcel(row, flatInfo, month, calc, state);
      toast('Excel Bill (.xlsx) downloaded!');
    });
    document.getElementById('res-print').addEventListener('click', function () { window.print(); });
  }

  function renderResidentConsumption(container) {
    const flatNo = session.flatNo;
    const history = state.monthOrder.map(function (k) {
      const m = state.months[k];
      const c = window.AMVSeed.calculateMonth(m, state.expenditures);
      const r = c.rows.find(function (x) { return x.flatNo === flatNo; });
      return { label: m.label, rate: m.unitRate, row: r };
    }).filter(function (x) { return !!x.row; });

    const maxU = Math.max(10, Math.max.apply(null, history.map(function (h) { return h.row.units || 0; })));

    let html = '<div class="card"><div class="card-header"><h3>Monthly Electricity Units Trend — Flat ' + esc(flatNo) + '</h3></div>' +
      '<div class="bar-chart">' +
      history.map(function (h) {
        const pct = Math.max(4, Math.round(((h.row.units || 0) / maxU) * 100));
        return '<div class="bar-col"><div class="bar-val">' + fmtNum(h.row.units) + 'u</div><div class="bar-fill" style="height:' + pct + '%"></div><div class="bar-lbl">' + esc(h.label) + '</div></div>';
      }).join('') +
      '</div></div>';

    html += '<div class="card"><div class="card-header"><h3>Meter Reading &amp; Bill History</h3></div>' +
      '<div class="table-scroll"><table class="data-table"><thead><tr><th>Month</th><th class="num">Prev Reading</th><th class="num">Curr Reading</th><th class="num">Units</th><th class="num">Elec Charge</th><th class="num">Common Share</th><th class="num">Total Due</th><th>Status</th></tr></thead><tbody>' +
      history.map(function (h) {
        const r = h.row;
        return '<tr><td><strong>' + esc(h.label) + '</strong></td>' +
          '<td class="num">' + (r.prevReading !== null ? r.prevReading : '-') + '</td>' +
          '<td class="num">' + (r.currReading !== null ? r.currReading : '-') + '</td>' +
          '<td class="num"><strong>' + fmtNum(r.units) + '</strong></td>' +
          '<td class="num">' + fmtRs(r.elecCharge) + '</td>' +
          '<td class="num">' + fmtRs(r.commonShare) + '</td>' +
          '<td class="num"><strong>' + fmtRs(r.totalDue) + '</strong></td>' +
          '<td>' + statusPill(r.status) + '</td></tr>';
      }).join('') +
      '</tbody></table></div></div>';

    container.innerHTML = html;
  }

  function renderResidentReceipts(container) {
    const flatNo = session.flatNo;
    const flatInfo = getResidentFlat();
    const myTxns = state.transactions.filter(function (t) { return t.flatNo === flatNo; }).slice().reverse();

    let html = '<div class="card"><div class="card-header"><h3>My Payment Receipts — Flat ' + esc(flatNo) + '</h3></div>';
    if (!myTxns.length) {
      html += '<p class="muted-text">No recorded payment receipts yet for Flat ' + esc(flatNo) + '. Payment details: UPI <code>' + esc(state.apartment.upiId || 'Ask Admin') + '</code></p>';
    } else {
      html += '<div class="table-scroll"><table class="data-table"><thead><tr><th>Date</th><th>Receipt #</th><th>Month</th><th>Mode</th><th>Reference</th><th class="num">Amount Paid</th><th>Download</th></tr></thead><tbody>' +
        myTxns.map(function (t) {
          return '<tr><td>' + esc(t.date) + '</td><td><code>' + esc(t.receiptNo || t.id) + '</code></td>' +
            '<td>' + esc(state.months[t.monthKey] ? state.months[t.monthKey].label : t.monthKey) + '</td>' +
            '<td>' + esc(t.mode || '-') + '</td><td class="muted-text">' + esc(t.reference || '-') + '</td>' +
            '<td class="num" style="font-weight:700;color:var(--primary)">' + fmtRs(t.amount) + '</td>' +
            '<td><button type="button" class="btn btn-primary btn-xs res-rcpt-pdf" data-id="' + esc(t.id) + '">Receipt PDF</button></td></tr>';
        }).join('') +
        '</tbody></table></div>';
    }
    html += '</div>';
    container.innerHTML = html;

    container.querySelectorAll('.res-rcpt-pdf').forEach(function (b) {
      b.addEventListener('click', function () {
        const t = myTxns.find(function (x) { return x.id === b.getAttribute('data-id'); });
        if (t) {
          window.AMVPdf.generateReceiptPDF(t, flatInfo, state);
          toast('Payment receipt PDF downloaded!');
        }
      });
    });
  }

  function downloadFlatBillPdf(flatNo) {
    const month = getActiveMonth();
    const calc = window.AMVSeed.calculateMonth(month, state.expenditures);
    const row = calc.rows.find(function (r) { return r.flatNo === flatNo; });
    const flatInfo = state.flats.find(function (f) { return f.flatNo === flatNo; });
    if (row) {
      window.AMVPdf.generateBillPDF(row, flatInfo, month, calc, state);
      toast('Downloaded PDF Bill for Flat ' + flatNo);
    }
  }

  function downloadFlatBillExcel(flatNo) {
    const month = getActiveMonth();
    const calc = window.AMVSeed.calculateMonth(month, state.expenditures);
    const row = calc.rows.find(function (r) { return r.flatNo === flatNo; });
    const flatInfo = state.flats.find(function (f) { return f.flatNo === flatNo; });
    if (row) {
      window.AMVXlsx.exportFlatBillExcel(row, flatInfo, month, calc, state);
      toast('Downloaded Excel Bill (.xlsx) for Flat ' + flatNo);
    }
  }

  // ===========================================================================
  // BOOTSTRAP & EVENT WIRING
  // ===========================================================================
  document.addEventListener('DOMContentLoaded', async function () {
    await initPersistence();
    populateResidentDropdown();

    // Login tab switch
    document.querySelectorAll('.login-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        document.querySelectorAll('.login-tab').forEach(function (t) { t.classList.remove('active'); });
        tab.classList.add('active');
        const mode = tab.getAttribute('data-login-mode');
        document.getElementById('admin-login-form').classList.toggle('hidden', mode !== 'admin');
        document.getElementById('resident-login-form').classList.toggle('hidden', mode !== 'resident');
        document.getElementById('login-error').classList.add('hidden');
      });
    });

    document.getElementById('fill-demo-admin').addEventListener('click', function () {
      document.getElementById('admin-username').value = state.apartment.adminUser;
      document.getElementById('admin-pin').value = state.apartment.adminPin;
    });
    document.getElementById('fill-demo-resident').addEventListener('click', function () {
      document.getElementById('resident-flat').value = '001';
      const f = state.flats.find(function (x) { return x.flatNo === '001'; });
      document.getElementById('resident-pin').value = f ? f.pin : '0010';
    });

    document.getElementById('admin-login-form').addEventListener('submit', function (e) {
      e.preventDefault();
      const u = document.getElementById('admin-username').value.trim();
      const p = document.getElementById('admin-pin').value.trim();
      if (u === state.apartment.adminUser && p === state.apartment.adminPin) {
        document.getElementById('login-error').classList.add('hidden');
        startSession({ role: 'admin' });
      } else {
        const err = document.getElementById('login-error');
        err.textContent = 'Invalid administrator username or password.';
        err.classList.remove('hidden');
      }
    });

    document.getElementById('resident-login-form').addEventListener('submit', function (e) {
      e.preventDefault();
      const fNo = document.getElementById('resident-flat').value;
      const pin = document.getElementById('resident-pin').value.trim();
      const flat = state.flats.find(function (f) { return f.flatNo === fNo; });
      if (flat && pin === flat.pin) {
        document.getElementById('login-error').classList.add('hidden');
        startSession({ role: 'resident', flatNo: fNo });
      } else {
        const err = document.getElementById('login-error');
        err.textContent = 'Incorrect Resident PIN for Flat ' + fNo + '.';
        err.classList.remove('hidden');
      }
    });

    document.getElementById('logout-btn').addEventListener('click', function () {
      session = null;
      document.getElementById('app-shell').classList.add('hidden');
      document.getElementById('login-screen').classList.remove('hidden');
      document.getElementById('admin-pin').value = '';
      document.getElementById('resident-pin').value = '';
    });

    document.getElementById('global-month-select').addEventListener('change', function (e) {
      activeMonthKey = e.target.value;
      renderActiveView();
    });

    document.getElementById('topbar-export-xlsx').addEventListener('click', function () {
      window.AMVXlsx.exportFullWorkbook(state);
      toast('Full multi-sheet Excel workbook (.xlsx) exported!');
    });

    document.getElementById('mobile-menu-btn').addEventListener('click', function () {
      document.getElementById('sidebar').classList.toggle('open');
    });

    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('modal-backdrop').addEventListener('click', function (e) {
      if (e.target.id === 'modal-backdrop') closeModal();
    });
  });
})();
