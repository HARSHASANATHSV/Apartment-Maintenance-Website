/**
 * Pure-JS PDF 1.4 Generator (Zero external dependencies)
 * Produces crisp A4 PDF bills, payment receipts, and monthly Income & Expenditure statements.
 * Uses clean WinAnsi ASCII ("Rs.") so every PDF viewer renders amounts without glyph errors.
 */
(function (global) {
  'use strict';

  function sanitizePdf(str) {
    return String(str == null ? '' : str)
      .replace(/₹/g, 'Rs.')
      .replace(/[—–]/g, '-')
      .replace(/[•]/g, '*')
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');
  }

  function fmtMoney(n) {
    const num = Number(n) || 0;
    return 'Rs.' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  /**
   * Minimal vector + text A4 PDF Builder (595.28 x 841.89 pt).
   */
  function createCanvas() {
    const cmds = [];
    const H = 842; // top-down coordinate helper: y_pdf = H - y_top

    function setFill(r, g, b) {
      cmds.push(r.toFixed(3) + ' ' + g.toFixed(3) + ' ' + b.toFixed(3) + ' rg');
    }
    function setStroke(r, g, b) {
      cmds.push(r.toFixed(3) + ' ' + g.toFixed(3) + ' ' + b.toFixed(3) + ' RG');
    }
    function rect(x, topY, w, h, mode) {
      const y = H - topY - h;
      cmds.push(x.toFixed(1) + ' ' + y.toFixed(1) + ' ' + w.toFixed(1) + ' ' + h.toFixed(1) + ' re ' + (mode || 'f'));
    }
    function line(x1, topY1, x2, topY2, lw) {
      cmds.push((lw || 0.7).toFixed(2) + ' w ' + x1.toFixed(1) + ' ' + (H - topY1).toFixed(1) + ' m ' +
        x2.toFixed(1) + ' ' + (H - topY2).toFixed(1) + ' l S');
    }
    function text(x, topY, str, size, bold, colorRgb) {
      const c = colorRgb || [0.12, 0.16, 0.22];
      const font = bold ? '/F2' : '/F1';
      cmds.push('BT ' + font + ' ' + (size || 10) + ' Tf ' +
        c[0].toFixed(3) + ' ' + c[1].toFixed(3) + ' ' + c[2].toFixed(3) + ' rg ' +
        '1 0 0 1 ' + x.toFixed(1) + ' ' + (H - topY).toFixed(1) + ' Tm (' + sanitizePdf(str) + ') Tj ET');
    }
    function rightText(rightX, topY, str, size, bold, colorRgb) {
      const s = String(str == null ? '' : str).replace(/₹/g, 'Rs.');
      const approxW = s.length * (size || 10) * (bold ? 0.54 : 0.50);
      text(Math.max(40, rightX - approxW), topY, s, size, bold, colorRgb);
    }

    function toPdfBytes() {
      const stream = cmds.join('\n');
      const objs = [
        '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
        '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
        '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >> endobj\n',
        '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
        '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj\n',
        '6 0 obj << /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream\nendobj\n'
      ];

      let pdf = '%PDF-1.4\n';
      const offsets = [0];
      objs.forEach(function (o) {
        offsets.push(pdf.length);
        pdf += o;
      });
      const xrefPos = pdf.length;
      pdf += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
      for (let i = 1; i < offsets.length; i++) {
        pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
      }
      pdf += 'trailer << /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF';
      return new TextEncoder().encode(pdf);
    }

    return { setFill: setFill, setStroke: setStroke, rect: rect, line: line, text: text, rightText: rightText, toPdfBytes: toPdfBytes };
  }

  function downloadPdf(bytes, filename) {
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function generateBillPDF(flatRow, flatInfo, month, calc, state) {
    const p = createCanvas();

    // Header Banner
    p.setFill(0.086, 0.396, 0.204); // #166534
    p.rect(36, 32, 523, 68, 'f');
    p.text(52, 58, (state.apartment.name || 'ANU MITHILA VANA APARTMENT').toUpperCase(), 15, true, [1, 1, 1]);
    p.text(52, 76, 'MONTHLY MAINTENANCE & ELECTRICITY BILL', 10, false, [0.86, 0.98, 0.90]);
    p.rightText(544, 58, month.label.toUpperCase(), 12, true, [1, 1, 1]);
    p.rightText(544, 76, 'Sheet Date: ' + (month.sheetDate || '-'), 9, false, [0.86, 0.98, 0.90]);

    // Flat Info Box
    p.setFill(0.97, 0.985, 0.975);
    p.setStroke(0.82, 0.87, 0.83);
    p.rect(36, 114, 523, 66, 'B');
    p.text(50, 134, 'Flat Number:', 9.5, true);
    p.text(130, 134, flatRow.flatNo + ' (' + (flatInfo ? flatInfo.floor : 'Apartment') + ')', 10, true, [0.086, 0.396, 0.204]);
    p.text(50, 152, 'Resident / Owner:', 9.5, true);
    p.text(145, 152, flatInfo ? flatInfo.ownerName : ('Resident ' + flatRow.flatNo), 9.5, false);
    p.text(50, 169, 'Occupancy:', 9.5, true);
    p.text(130, 169, flatInfo ? flatInfo.occupancy : 'Occupied', 9.5, false);

    p.text(350, 134, 'Bill Status:', 9.5, true);
    const statusColor = flatRow.status === 'Paid' || flatRow.status === 'Settled'
      ? [0.08, 0.5, 0.24] : [0.78, 0.2, 0.15];
    p.text(425, 134, flatRow.status.toUpperCase(), 10, true, statusColor);
    p.text(350, 152, 'Electricity Rate:', 9.5, true);
    p.text(440, 152, 'Rs.' + month.unitRate + ' / unit', 9.5, false);
    p.text(350, 169, 'Active Flats Split:', 9.5, true);
    p.text(445, 169, String(month.flatCount) + ' Flats', 9.5, false);

    // Table Header
    let y = 198;
    p.setFill(0.10, 0.34, 0.20);
    p.rect(36, y, 523, 24, 'f');
    p.text(48, y + 16, 'PARTICULARS', 9.5, true, [1, 1, 1]);
    p.text(285, y + 16, 'CALCULATION / METER', 9.5, true, [1, 1, 1]);
    p.rightText(546, y + 16, 'AMOUNT', 9.5, true, [1, 1, 1]);

    y += 24;
    const items = [
      ['Previous Electricity Meter Reading', flatRow.prevReading !== null ? String(flatRow.prevReading) : 'Not Metered', '-'],
      ['Current Electricity Meter Reading', flatRow.currReading !== null ? String(flatRow.currReading) : 'Not Metered', '-'],
      ['Electricity Units Consumed', String(flatRow.units) + ' Units', '-'],
      [
        'Flat Electricity Charges',
        flatRow.elecOverride !== null
          ? 'Fixed / Minimum Charge Applied'
          : (flatRow.units + ' units x Rs.' + month.unitRate + '/unit'),
        fmtMoney(flatRow.elecCharge)
      ],
      [
        'Common Area & Utility Maintenance Share',
        'Net Common Pool (Rs.' + calc.rawCommonPool.toLocaleString('en-IN') + ') / ' + month.flatCount + ' flats',
        fmtMoney(flatRow.commonShare)
      ],
      ['Additional / Special Charges', flatRow.notes ? flatRow.notes.slice(0, 40) : 'None', fmtMoney(flatRow.additionalCharge)],
      ['Previous Balance Carried Forward', flatRow.prevBalance > 0 ? 'Unpaid Arrears' : (flatRow.prevBalance < 0 ? 'Credit Balance' : 'Nil'), fmtMoney(flatRow.prevBalance)]
    ];

    items.forEach(function (row, idx) {
      if (idx % 2 === 1) {
        p.setFill(0.97, 0.98, 0.97);
        p.rect(36, y, 523, 24, 'f');
      }
      p.text(48, y + 16, row[0], 9.5, false);
      p.text(285, y + 16, row[1], 9, false, [0.35, 0.4, 0.45]);
      p.rightText(546, y + 16, row[2], 9.5, true);
      p.setStroke(0.88, 0.90, 0.89);
      p.line(36, y + 24, 559, y + 24, 0.5);
      y += 24;
    });

    // Summary Rows
    y += 6;
    p.setFill(0.92, 0.97, 0.93);
    p.rect(36, y, 523, 26, 'f');
    p.text(48, y + 17, 'TOTAL AMOUNT DUE', 10.5, true, [0.086, 0.396, 0.204]);
    p.rightText(546, y + 17, fmtMoney(flatRow.totalDue), 10.5, true, [0.086, 0.396, 0.204]);

    y += 28;
    p.text(48, y + 15, 'Less: Amount Paid So Far', 9.5, false);
    p.rightText(546, y + 15, fmtMoney(flatRow.paidAmount), 9.5, true, [0.08, 0.5, 0.24]);

    y += 24;
    p.setFill(flatRow.balance > 0 ? 0.996 : 0.91, flatRow.balance > 0 ? 0.94 : 0.97, flatRow.balance > 0 ? 0.93 : 0.93);
    p.setStroke(flatRow.balance > 0 ? 0.85 : 0.2, flatRow.balance > 0 ? 0.4 : 0.6, flatRow.balance > 0 ? 0.35 : 0.35);
    p.rect(36, y, 523, 30, 'B');
    p.text(48, y + 20, 'NET BALANCE OUTSTANDING', 11, true, flatRow.balance > 0 ? [0.75, 0.15, 0.12] : [0.086, 0.396, 0.204]);
    p.rightText(546, y + 20, fmtMoney(flatRow.balance), 12, true, flatRow.balance > 0 ? [0.75, 0.15, 0.12] : [0.086, 0.396, 0.204]);

    // Common Expenses Transparency Breakdown
    y += 50;
    p.text(36, y, 'APARTMENT COMMON EXPENDITURE BREAKDOWN (' + month.label.toUpperCase() + ')', 9.5, true, [0.086, 0.396, 0.204]);
    y += 10;
    p.setStroke(0.82, 0.87, 0.83);
    p.line(36, y, 559, y, 0.8);
    y += 16;

    const exps = (state.expenditures || []).filter(function (e) {
      return e.monthKey === month.key && e.includeInSplit !== false;
    });
    exps.slice(0, 8).forEach(function (e) {
      const prefix = e.type === 'income' ? '(-) Credit: ' : '';
      p.text(44, y, prefix + e.categoryName + (e.notes ? ' - ' + e.notes.slice(0, 38) : ''), 8.5, false, [0.28, 0.33, 0.38]);
      p.rightText(546, y, (e.type === 'income' ? '-' : '') + fmtMoney(e.amount), 8.5, true);
      y += 15;
    });
    p.setStroke(0.82, 0.87, 0.83);
    p.line(36, y - 4, 559, y - 4, 0.5);
    y += 10;
    p.text(44, y, 'Less Total Flat Electricity Recovered: ' + fmtMoney(calc.totalFlatElec) + '  |  Net Common Pool / ' + month.flatCount + ' = ' + fmtMoney(calc.commonSharePerFlat), 8.8, true);

    // Payment Instructions Footer
    p.setFill(0.97, 0.98, 0.97);
    p.setStroke(0.82, 0.87, 0.83);
    p.rect(36, 738, 523, 62, 'B');
    p.text(48, 756, 'PAYMENT INSTRUCTIONS', 9, true, [0.086, 0.396, 0.204]);
    p.text(48, 772, 'UPI ID: ' + (state.apartment.upiId || 'Not Configured') + '   |   Bank: ' + (state.apartment.bankDetails || ''), 8.5, false);
    p.text(48, 788, 'Generated on ' + new Date().toLocaleDateString('en-IN') + ' by Anu Mithila Vana Maintenance Portal.', 8, false, [0.45, 0.5, 0.55]);

    const bytes = p.toPdfBytes();
    downloadPdf(bytes, 'Anu_Mithila_Vana_Flat_' + flatRow.flatNo + '_' + month.key + '.pdf');
    return bytes;
  }

  function generateReceiptPDF(txn, flatInfo, state) {
    const p = createCanvas();
    p.setFill(0.086, 0.396, 0.204);
    p.rect(36, 36, 523, 64, 'f');
    p.text(52, 62, (state.apartment.name || 'ANU MITHILA VANA APARTMENT').toUpperCase(), 15, true, [1, 1, 1]);
    p.text(52, 80, 'OFFICIAL MAINTENANCE PAYMENT RECEIPT', 10, false, [0.86, 0.98, 0.90]);
    p.rightText(544, 64, 'RECEIPT #' + (txn.receiptNo || txn.id), 11, true, [1, 1, 1]);

    p.setFill(0.98, 0.99, 0.98);
    p.setStroke(0.8, 0.86, 0.82);
    p.rect(36, 120, 523, 195, 'B');

    const fields = [
      ['Receipt Number', txn.receiptNo || txn.id],
      ['Payment Date', txn.date],
      ['Flat Number', txn.flatNo + (flatInfo ? ' - ' + flatInfo.ownerName : '')],
      ['Billing Month', txn.monthKey],
      ['Payment Mode', txn.mode || 'UPI / Bank'],
      ['Transaction / Ref No', txn.reference || '-'],
      ['Remarks', txn.notes || 'Maintenance & Electricity Payment']
    ];
    let y = 148;
    fields.forEach(function (f) {
      p.text(54, y, f[0] + ':', 10, true);
      p.text(200, y, f[1], 10, false);
      y += 23;
    });

    p.setFill(0.91, 0.97, 0.93);
    p.rect(36, 332, 523, 44, 'B');
    p.text(54, 359, 'AMOUNT RECEIVED WITH THANKS', 11.5, true, [0.086, 0.396, 0.204]);
    p.rightText(542, 359, fmtMoney(txn.amount), 14, true, [0.086, 0.396, 0.204]);

    p.text(54, 420, 'This is a computer-generated receipt from Anu Mithila Vana Apartment Maintenance System.', 9, false, [0.4, 0.45, 0.5]);

    const bytes = p.toPdfBytes();
    downloadPdf(bytes, 'Receipt_' + (txn.receiptNo || txn.flatNo) + '.pdf');
    return bytes;
  }

  function generateStatementPDF(month, calc, state) {
    const p = createCanvas();
    p.setFill(0.086, 0.396, 0.204);
    p.rect(36, 30, 523, 56, 'f');
    p.text(50, 54, (state.apartment.name || 'ANU MITHILA VANA').toUpperCase() + ' - INCOME & EXPENDITURE STATEMENT', 12.5, true, [1, 1, 1]);
    p.text(50, 72, 'Period: ' + month.label + '  |  Sheet Date: ' + (month.sheetDate || ''), 9.5, false, [0.86, 0.98, 0.90]);

    let y = 108;
    p.text(36, y, '1. CONSOLIDATED SUMMARY', 10.5, true, [0.086, 0.396, 0.204]);
    y += 14;
    const summaryRows = [
      ['Total Individual Electricity Billed (20 Flats)', fmtMoney(calc.totalFlatElec)],
      ['Total Common Maintenance Billed', fmtMoney(calc.totalCommonBilled)],
      ['Total Additional Charges + Prev Balances', fmtMoney(calc.totalAdditional + calc.totalPrevBalance)],
      ['Gross Amount Billed to Residents', fmtMoney(calc.totalBilled)],
      ['Actual Collections Received', fmtMoney(calc.totalPaid)],
      ['Pending Receivables (Outstanding)', fmtMoney(calc.totalOutstanding)],
      ['Total Common-Area Expenditure (Net)', fmtMoney(calc.netCommonExpenses)],
      ['Common Share Per Flat', fmtMoney(calc.commonSharePerFlat)]
    ];
    summaryRows.forEach(function (r, i) {
      if (i % 2 === 0) {
        p.setFill(0.97, 0.98, 0.97);
        p.rect(36, y, 523, 20, 'f');
      }
      p.text(46, y + 14, r[0], 9.5, false);
      p.rightText(546, y + 14, r[1], 9.5, true);
      y += 20;
    });

    y += 18;
    p.text(36, y, '2. ITEMIZED COMMON-AREA EXPENDITURES', 10.5, true, [0.086, 0.396, 0.204]);
    y += 10;
    p.setFill(0.10, 0.34, 0.20);
    p.rect(36, y, 523, 22, 'f');
    p.text(44, y + 15, 'Date', 9, true, [1, 1, 1]);
    p.text(115, y + 15, 'Category', 9, true, [1, 1, 1]);
    p.text(260, y + 15, 'Vendor / Notes', 9, true, [1, 1, 1]);
    p.rightText(546, y + 15, 'Amount', 9, true, [1, 1, 1]);
    y += 22;

    const exps = (state.expenditures || []).filter(function (e) { return e.monthKey === month.key; });
    exps.slice(0, 18).forEach(function (e) {
      p.text(44, y + 14, e.date || '', 8.5, false);
      p.text(115, y + 14, (e.categoryName || '').slice(0, 22), 8.5, true);
      p.text(260, y + 14, ((e.vendor || '') + ' ' + (e.notes || '')).trim().slice(0, 34), 8.5, false, [0.35, 0.4, 0.45]);
      p.rightText(546, y + 14, (e.type === 'income' ? '-' : '') + fmtMoney(e.amount), 8.5, true);
      p.setStroke(0.9, 0.92, 0.91);
      p.line(36, y + 19, 559, y + 19, 0.4);
      y += 19;
    });

    const bytes = p.toPdfBytes();
    downloadPdf(bytes, 'Anu_Mithila_Vana_Statement_' + month.key + '.pdf');
    return bytes;
  }

  global.AMVPdf = {
    generateBillPDF: generateBillPDF,
    generateReceiptPDF: generateReceiptPDF,
    generateStatementPDF: generateStatementPDF
  };
})(window);
