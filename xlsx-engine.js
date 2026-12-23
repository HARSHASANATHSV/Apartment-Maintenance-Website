/**
 * Pure-JS Excel (.xlsx OOXML) & CSV/TSV Engine
 * Zero external dependencies — works offline & online in any modern browser.
 * Generates multi-sheet .xlsx workbooks with real Excel formulas and styling,
 * and imports .xlsx / .csv / .tsv spreadsheets back into the application.
 */
(function (global) {
  'use strict';

  // Precompute CRC-32 table for valid ZIP packaging
  const CRC_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function encodeUtf8(str) {
    return new TextEncoder().encode(str);
  }

  function xmlEscape(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function colLetter(colIdxZeroBased) {
    let n = colIdxZeroBased + 1;
    let s = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function sanitizeSheetName(name, used) {
    let clean = String(name || 'Sheet')
      .replace(/[\\/*?:\[\]]/g, '-')
      .trim()
      .slice(0, 31) || 'Sheet';
    let candidate = clean;
    let i = 2;
    while (used.has(candidate.toLowerCase())) {
      const suffix = ' (' + i + ')';
      candidate = clean.slice(0, 31 - suffix.length) + suffix;
      i++;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  }

  /**
   * Build ZIP file bytes (STORE method 0 — universal compatibility, fast, exact CRC32).
   */
  function buildZip(entries) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    entries.forEach(function (entry) {
      const nameBytes = encodeUtf8(entry.name);
      const dataBytes = typeof entry.content === 'string' ? encodeUtf8(entry.content) : entry.content;
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local File Header (30 bytes + filename)
      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true); // signature
      lv.setUint16(4, 20, true);         // version needed
      lv.setUint16(6, 0x0800, true);     // UTF-8 flag
      lv.setUint16(8, 0, true);          // method: store
      lv.setUint16(10, 0, true);         // mod time
      lv.setUint16(12, 0x5421, true);    // mod date
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);

      localParts.push(lh, dataBytes);

      // Central Directory Header (46 bytes + filename)
      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5421, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);

      centralParts.push(ch);
      offset += lh.length + dataBytes.length;
    });

    const centralSize = centralParts.reduce(function (s, p) { return s + p.length; }, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + centralSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    localParts.forEach(function (p) { out.set(p, pos); pos += p.length; });
    centralParts.forEach(function (p) { out.set(p, pos); pos += p.length; });
    out.set(eocd, pos);
    return out;
  }

  /**
   * Style indices in xl/styles.xml:
   * 0 = Default
   * 1 = Title (Bold 13pt, Forest Green text)
   * 2 = Header (Bold white text, Forest Green #166534 fill, thin border)
   * 3 = Text Cell (thin border)
   * 4 = Number Cell (#,##0.##, thin border)
   * 5 = Currency Cell (#,##0.00, thin border)
   * 6 = Total/Summary Label (Bold, light sage #DCFCE7 fill, thin border)
   * 7 = Total/Summary Currency (Bold, light sage #DCFCE7 fill, #,##0.00, thin border)
   * 8 = Subtitle / Muted text
   */
  function buildStylesXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<numFmts count="2">' +
      '<numFmt numFmtId="164" formatCode="#,##0.##"/>' +
      '<numFmt numFmtId="165" formatCode="₹#,##0.00"/>' +
      '</numFmts>' +
      '<fonts count="5">' +
      '<font><sz val="10"/><name val="Calibri"/><color rgb="FF1F2937"/></font>' +
      '<font><b/><sz val="13"/><name val="Calibri"/><color rgb="FF14532D"/></font>' +
      '<font><b/><sz val="10"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>' +
      '<font><b/><sz val="10"/><name val="Calibri"/><color rgb="FF14532D"/></font>' +
      '<font><i/><sz val="10"/><name val="Calibri"/><color rgb="FF4B5563"/></font>' +
      '</fonts>' +
      '<fills count="4">' +
      '<fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF166534"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>' +
      '</fills>' +
      '<borders count="2">' +
      '<border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border><left style="thin"><color rgb="FFD1D5DB"/></left><right style="thin"><color rgb="FFD1D5DB"/></right><top style="thin"><color rgb="FFD1D5DB"/></top><bottom style="thin"><color rgb="FFD1D5DB"/></bottom><diagonal/></border>' +
      '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="9">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      '<xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
      '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +
      '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
      '<xf numFmtId="165" fontId="3" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>';
  }

  /**
   * Builds one worksheet XML from array of rows.
   * Each cell can be primitive (string/number/null) or { v, f, s } where:
   *   v = cached value, f = Excel formula string (without leading =), s = style index.
   */
  function buildWorksheetXml(sheet) {
    const rows = sheet.rows || [];
    const colWidths = sheet.colWidths || [];
    let maxCols = 1;
    rows.forEach(function (r) {
      if (r && r.length > maxCols) maxCols = r.length;
    });

    // Compute auto widths if not explicitly given
    const widths = [];
    for (let c = 0; c < maxCols; c++) {
      let w = colWidths[c] || 11;
      for (let r = 0; r < rows.length; r++) {
        const cell = rows[r] ? rows[r][c] : null;
        if (cell !== null && cell !== undefined) {
          const val = (typeof cell === 'object' && cell !== null) ? cell.v : cell;
          if (val !== null && val !== undefined) {
            const len = String(val).length + 3;
            if (len > w && len <= 42) w = len;
          }
        }
      }
      widths.push(w);
    }

    let xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<cols>';
    widths.forEach(function (w, idx) {
      xml += '<col min="' + (idx + 1) + '" max="' + (idx + 1) + '" width="' + w + '" customWidth="1"/>';
    });
    xml += '</cols><sheetData>';

    rows.forEach(function (row, rIdx) {
      const rNum = rIdx + 1;
      const htAttr = (sheet.rowHeights && sheet.rowHeights[rIdx])
        ? ' ht="' + sheet.rowHeights[rIdx] + '" customHeight="1"' : '';
      xml += '<row r="' + rNum + '"' + htAttr + '>';
      (row || []).forEach(function (cell, cIdx) {
        if (cell === null || cell === undefined || cell === '') return;
        const ref = colLetter(cIdx) + rNum;
        let v = cell;
        let f = null;
        let s = null;
        if (typeof cell === 'object') {
          v = cell.v;
          f = cell.f || null;
          s = cell.s !== undefined ? cell.s : null;
        }
        const styleAttr = s !== null ? ' s="' + s + '"' : '';
        if (f) {
          const valTag = (v !== null && v !== undefined && !isNaN(Number(v)))
            ? '<v>' + Number(v) + '</v>' : '';
          xml += '<c r="' + ref + '"' + styleAttr + '><f>' + xmlEscape(f) + '</f>' + valTag + '</c>';
        } else if (typeof v === 'number' && !isNaN(v)) {
          xml += '<c r="' + ref + '"' + styleAttr + '><v>' + v + '</v></c>';
        } else {
          xml += '<c r="' + ref + '" t="inlineStr"' + styleAttr + '><is><t>' + xmlEscape(String(v)) + '</t></is></c>';
        }
      });
      xml += '</row>';
    });

    xml += '</sheetData></worksheet>';
    return xml;
  }

  /**
   * Generate a multi-sheet .xlsx Uint8Array from [{ name, rows, colWidths, rowHeights }].
   */
  function generateXlsxBytes(sheets) {
    const usedNames = new Set();
    const normalized = sheets.map(function (sh) {
      return {
        name: sanitizeSheetName(sh.name, usedNames),
        rows: sh.rows || [],
        colWidths: sh.colWidths || [],
        rowHeights: sh.rowHeights || {}
      };
    });

    const contentTypes = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
      '<Default Extension="xml" ContentType="application/xml"/>',
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
    ];

    const workbookSheets = [];
    const workbookRels = [];
    const entries = [
      {
        name: '_rels/.rels',
        content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
          '</Relationships>'
      },
      {
        name: 'xl/styles.xml',
        content: buildStylesXml()
      }
    ];

    normalized.forEach(function (sh, idx) {
      const n = idx + 1;
      const partPath = 'xl/worksheets/sheet' + n + '.xml';
      contentTypes.push('<Override PartName="/' + partPath + '" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>');
      workbookSheets.push('<sheet name="' + xmlEscape(sh.name) + '" sheetId="' + n + '" r:id="rId' + n + '"/>');
      workbookRels.push('<Relationship Id="rId' + n + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + n + '.xml"/>');
      entries.push({
        name: partPath,
        content: buildWorksheetXml(sh)
      });
    });

    contentTypes.push('</Types>');
    workbookRels.push('<Relationship Id="rId' + (normalized.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>');

    entries.push({
      name: '[Content_Types].xml',
      content: contentTypes.join('\n')
    });
    entries.push({
      name: 'xl/workbook.xml',
      content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets>' + workbookSheets.join('') + '</sheets></workbook>'
    });
    entries.push({
      name: 'xl/_rels/workbook.xml.rels',
      content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        workbookRels.join('') + '</Relationships>'
    });

    return buildZip(entries);
  }

  function downloadBlob(bytes, mime, filename) {
    const blob = new Blob([bytes], { type: mime });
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

  function exportXlsx(filename, sheets) {
    const bytes = generateXlsxBytes(sheets);
    downloadBlob(
      bytes,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename.endsWith('.xlsx') ? filename : filename + '.xlsx'
    );
    return bytes;
  }

  /**
   * Build structured Excel worksheet rows for a single Month Sheet with LIVE Excel formulas!
   */
  function buildMonthSheetForExcel(month, state) {
    const calc = global.AMVSeed.calculateMonth(month, state.expenditures);
    const cols = month.columns || [];
    const rows = [];

    rows.push([{ v: state.apartment.name + ' - ' + month.label + ' Maintenance Sheet', s: 1 }]);
    rows.push([{ v: 'Sheet Date: ' + (month.sheetDate || '') + ' | Electricity Rate: Rs.' + month.unitRate + '/unit | Flats: ' + month.flatCount, s: 8 }]);
    rows.push([]); // Row 3 blank

    // Row 4: Metadata / Parameter cells so formulas can reference them!
    // Put unitRate in B4, Common Share in D4, Total Expenses in F4
    rows.push([
      { v: 'Rate (Rs/Unit)', s: 6 },
      { v: Number(month.unitRate) || 0, s: 5 },
      { v: 'Common Share/Flat', s: 6 },
      { v: calc.commonSharePerFlat, s: 5 },
      { v: 'Net Common Expenses', s: 6 },
      { v: calc.netCommonExpenses, s: 5 }
    ]);
    rows.push([]); // Row 5 blank

    // Row 6: Table Headers
    const headerRowIdx = 6;
    rows.push(cols.map(function (c) { return { v: c.label, s: 2 }; }));

    const colIdxMap = {};
    cols.forEach(function (c, i) { colIdxMap[c.id] = i; });

    const dataStartRow = headerRowIdx + 1; // 7
    calc.rows.forEach(function (r, idx) {
      const excelRowNum = dataStartRow + idx;
      const outRow = cols.map(function (col) {
        const id = col.id;
        const prevCol = colIdxMap.prevReading !== undefined ? colLetter(colIdxMap.prevReading) : null;
        const currCol = colIdxMap.currReading !== undefined ? colLetter(colIdxMap.currReading) : null;
        const unitsCol = colIdxMap.units !== undefined ? colLetter(colIdxMap.units) : null;
        const elecCol = colIdxMap.elecCharge !== undefined ? colLetter(colIdxMap.elecCharge) : null;
        const commCol = colIdxMap.commonShare !== undefined ? colLetter(colIdxMap.commonShare) : null;
        const addCol = colIdxMap.additionalCharge !== undefined ? colLetter(colIdxMap.additionalCharge) : null;
        const pbCol = colIdxMap.prevBalance !== undefined ? colLetter(colIdxMap.prevBalance) : null;
        const totCol = colIdxMap.totalDue !== undefined ? colLetter(colIdxMap.totalDue) : null;
        const paidCol = colIdxMap.paidAmount !== undefined ? colLetter(colIdxMap.paidAmount) : null;

        if (id === 'flatNo') return { v: r.flatNo, s: 3 };
        if (id === 'prevReading') return r.prevReading !== null ? { v: r.prevReading, s: 4 } : { v: '', s: 3 };
        if (id === 'currReading') return r.currReading !== null ? { v: r.currReading, s: 4 } : { v: '', s: 3 };
        if (id === 'units') {
          if (r.unitsOverride === null && prevCol && currCol && r.prevReading !== null && r.currReading !== null) {
            return { v: r.units, f: 'MAX(0,' + currCol + excelRowNum + '-' + prevCol + excelRowNum + ')', s: 4 };
          }
          return { v: r.units, s: 4 };
        }
        if (id === 'elecCharge') {
          if (r.elecOverride === null && unitsCol) {
            return { v: r.elecCharge, f: unitsCol + excelRowNum + '*$B$4', s: 5 };
          }
          return { v: r.elecCharge, s: 5 };
        }
        if (id === 'commonShare') return { v: r.commonShare, s: 5 };
        if (id === 'additionalCharge') return { v: r.additionalCharge, s: 5 };
        if (id === 'prevBalance') return { v: r.prevBalance, s: 5 };
        if (id === 'totalDue') {
          const parts = [elecCol, commCol, addCol, pbCol].filter(Boolean).map(function (cl) { return cl + excelRowNum; });
          return parts.length ? { v: r.totalDue, f: parts.join('+'), s: 5 } : { v: r.totalDue, s: 5 };
        }
        if (id === 'paidAmount') return { v: r.paidAmount, s: 5 };
        if (id === 'balance') {
          if (totCol && paidCol) {
            return { v: r.balance, f: totCol + excelRowNum + '-' + paidCol + excelRowNum, s: 5 };
          }
          return { v: r.balance, s: 5 };
        }
        if (id === 'status') return { v: r.status, s: 3 };
        if (id === 'notes') return { v: r.notes || '', s: 3 };
        // Custom column
        const rawVal = r.custom ? r.custom[id] : '';
        if (col.type === 'currency') return { v: Number(rawVal) || 0, s: 5 };
        if (col.type === 'number') return rawVal !== '' && rawVal !== undefined && rawVal !== null ? { v: Number(rawVal) || 0, s: 4 } : { v: '', s: 3 };
        return { v: rawVal == null ? '' : String(rawVal), s: 3 };
      });
      rows.push(outRow);
    });

    // Totals row with SUM formulas
    const dataEndRow = dataStartRow + calc.rows.length - 1;
    const sumCols = new Set(['units', 'elecCharge', 'commonShare', 'additionalCharge', 'prevBalance', 'totalDue', 'paidAmount', 'balance']);
    const totalRow = cols.map(function (col, idx) {
      if (idx === 0) return { v: 'TOTAL', s: 6 };
      const cl = colLetter(idx);
      if (sumCols.has(col.id) || (col.isCustom && (col.type === 'currency' || col.type === 'number'))) {
        const isCurr = col.id !== 'units' && col.type !== 'number';
        let cached = 0;
        if (col.id === 'units') cached = calc.totalUnits;
        else if (col.id === 'elecCharge') cached = calc.totalFlatElec;
        else if (col.id === 'commonShare') cached = calc.totalCommonBilled;
        else if (col.id === 'additionalCharge') cached = calc.totalAdditional;
        else if (col.id === 'prevBalance') cached = calc.totalPrevBalance;
        else if (col.id === 'totalDue') cached = calc.totalBilled;
        else if (col.id === 'paidAmount') cached = calc.totalPaid;
        else if (col.id === 'balance') cached = calc.totalOutstanding;
        return {
          v: cached,
          f: 'SUM(' + cl + dataStartRow + ':' + cl + dataEndRow + ')',
          s: isCurr ? 7 : 6
        };
      }
      return { v: '', s: 6 };
    });
    rows.push(totalRow);

    return {
      name: month.label,
      rows: rows
    };
  }

  /**
   * Export complete multi-sheet workbook (all months + annual summaries + expenditures + transactions + CCTV & assets).
   */
  function exportFullWorkbook(state) {
    const sheets = [];
    (state.monthOrder || []).forEach(function (mKey) {
      const m = state.months[mKey];
      if (m) sheets.push(buildMonthSheetForExcel(m, state));
    });

    // Annual Summary sheet
    const years = Array.from(new Set((state.monthOrder || []).map(function (k) { return k.slice(0, 4); })));
    years.forEach(function (yr) {
      const yrMonths = (state.monthOrder || []).filter(function (k) { return k.startsWith(yr + '-'); }).map(function (k) { return state.months[k]; });
      const rows = [
        [{ v: state.apartment.name + ' - Annual Summary ' + yr, s: 1 }],
        [],
        [
          { v: 'Flat No', s: 2 },
          { v: 'Owner Name', s: 2 },
          { v: 'Total Units', s: 2 },
          { v: 'Total Elec (Rs)', s: 2 },
          { v: 'Total Common (Rs)', s: 2 },
          { v: 'Total Billed (Rs)', s: 2 },
          { v: 'Total Paid (Rs)', s: 2 },
          { v: 'Closing Balance (Rs)', s: 2 }
        ]
      ];
      const calcs = yrMonths.map(function (m) { return global.AMVSeed.calculateMonth(m, state.expenditures); });
      state.flats.forEach(function (f) {
        let u = 0, el = 0, cm = 0, bl = 0, pd = 0, lastBal = 0;
        calcs.forEach(function (c) {
          const r = c.rows.find(function (x) { return x.flatNo === f.flatNo; });
          if (r) {
            u += r.units;
            el += r.elecCharge;
            cm += r.commonShare;
            bl += r.totalDue;
            pd += r.paidAmount;
            lastBal = r.balance;
          }
        });
        rows.push([
          { v: f.flatNo, s: 3 },
          { v: f.ownerName, s: 3 },
          { v: u, s: 4 },
          { v: el, s: 5 },
          { v: cm, s: 5 },
          { v: bl, s: 5 },
          { v: pd, s: 5 },
          { v: lastBal, s: 5 }
        ]);
      });
      sheets.push({ name: 'Annual ' + yr, rows: rows });
    });

    // Expenditures Sheet
    const expRows = [
      [{ v: state.apartment.name + ' - Common Area Expenditures & Income', s: 1 }],
      [],
      [
        { v: 'Month', s: 2 }, { v: 'Date', s: 2 }, { v: 'Category', s: 2 },
        { v: 'Type', s: 2 }, { v: 'Amount (Rs)', s: 2 }, { v: 'In Common Split', s: 2 },
        { v: 'Vendor / Party', s: 2 }, { v: 'Payment Mode', s: 2 }, { v: 'Ref No', s: 2 }, { v: 'Notes', s: 2 }
      ]
    ];
    (state.expenditures || []).forEach(function (e) {
      expRows.push([
        { v: e.monthKey, s: 3 }, { v: e.date, s: 3 }, { v: e.categoryName, s: 3 },
        { v: e.type === 'income' ? 'Income/Credit' : 'Expense', s: 3 },
        { v: Number(e.amount) || 0, s: 5 },
        { v: e.includeInSplit !== false ? 'Yes' : 'No', s: 3 },
        { v: e.vendor || '', s: 3 }, { v: e.paymentMode || '', s: 3 },
        { v: e.refNo || '', s: 3 }, { v: e.notes || '', s: 3 }
      ]);
    });
    sheets.push({ name: 'Expenditures', rows: expRows });

    // Transactions Sheet
    const txnRows = [
      [{ v: state.apartment.name + ' - Transaction & Payment History', s: 1 }],
      [],
      [
        { v: 'Date', s: 2 }, { v: 'Month', s: 2 }, { v: 'Flat No', s: 2 },
        { v: 'Receipt No', s: 2 }, { v: 'Amount (Rs)', s: 2 }, { v: 'Mode', s: 2 },
        { v: 'Reference', s: 2 }, { v: 'Notes', s: 2 }
      ]
    ];
    (state.transactions || []).forEach(function (t) {
      txnRows.push([
        { v: t.date, s: 3 }, { v: t.monthKey, s: 3 }, { v: t.flatNo, s: 3 },
        { v: t.receiptNo || '', s: 3 }, { v: Number(t.amount) || 0, s: 5 },
        { v: t.mode || '', s: 3 }, { v: t.reference || '', s: 3 }, { v: t.notes || '', s: 3 }
      ]);
    });
    sheets.push({ name: 'Transactions', rows: txnRows });

    // CCTV & Asset Maintenance Sheet
    const assetRows = [
      [{ v: state.apartment.name + ' - CCTV & Asset Maintenance Register', s: 1 }],
      [],
      [{ v: 'CCTV CAMERAS', s: 6 }],
      [
        { v: 'Camera No', s: 2 }, { v: 'Location', s: 2 }, { v: 'Channel', s: 2 },
        { v: 'Type', s: 2 }, { v: 'Status', s: 2 }, { v: 'Last Checked', s: 2 },
        { v: 'Storage (Days)', s: 2 }, { v: 'Vendor', s: 2 }, { v: 'Notes', s: 2 }
      ]
    ];
    (state.cctvCameras || []).forEach(function (c) {
      assetRows.push([
        { v: c.cameraNo, s: 3 }, { v: c.location, s: 3 }, { v: c.channel, s: 3 },
        { v: c.type, s: 3 }, { v: c.status, s: 3 }, { v: c.lastChecked, s: 3 },
        { v: Number(c.storageDays) || 0, s: 4 }, { v: c.vendor, s: 3 }, { v: c.notes, s: 3 }
      ]);
    });
    assetRows.push([], [{ v: 'APARTMENT MAINTENANCE & AMC LOGS', s: 6 }]);
    assetRows.push([
      { v: 'Asset / System', s: 2 }, { v: 'Category', s: 2 }, { v: 'Vendor', s: 2 },
      { v: 'Contact', s: 2 }, { v: 'Last Service', s: 2 }, { v: 'Next Due', s: 2 },
      { v: 'Cost (Rs)', s: 2 }, { v: 'Status', s: 2 }, { v: 'Notes', s: 2 }
    ]);
    (state.assetLogs || []).forEach(function (a) {
      assetRows.push([
        { v: a.assetName, s: 3 }, { v: a.category, s: 3 }, { v: a.vendor, s: 3 },
        { v: a.contact, s: 3 }, { v: a.lastService, s: 3 }, { v: a.nextDue, s: 3 },
        { v: Number(a.cost) || 0, s: 5 }, { v: a.status, s: 3 }, { v: a.notes, s: 3 }
      ]);
    });
    sheets.push({ name: 'CCTV & Assets', rows: assetRows });

    const today = new Date().toISOString().slice(0, 10);
    return exportXlsx('Anu_Mithila_Vana_Maintenance_' + today + '.xlsx', sheets);
  }

  /**
   * Export a single resident flat bill to Excel (.xlsx).
   */
  function exportFlatBillExcel(flatRow, flatInfo, month, calc, state) {
    const rows = [
      [{ v: state.apartment.name + ' - Monthly Maintenance Bill', s: 1 }],
      [{ v: 'Billing Month: ' + month.label + ' | Sheet Date: ' + (month.sheetDate || ''), s: 8 }],
      [],
      [{ v: 'Flat Number', s: 6 }, { v: flatRow.flatNo, s: 3 }, { v: 'Owner / Resident', s: 6 }, { v: flatInfo ? flatInfo.ownerName : ('Flat ' + flatRow.flatNo), s: 3 }],
      [{ v: 'Bill Status', s: 6 }, { v: flatRow.status, s: 3 }, { v: 'Rate (Rs/Unit)', s: 6 }, { v: Number(month.unitRate) || 0, s: 5 }],
      [],
      [{ v: 'Description', s: 2 }, { v: 'Details', s: 2 }, { v: 'Amount (Rs)', s: 2 }],
      [{ v: 'Previous Meter Reading', s: 3 }, { v: flatRow.prevReading !== null ? flatRow.prevReading : '-', s: 4 }, { v: '', s: 3 }],
      [{ v: 'Current Meter Reading', s: 3 }, { v: flatRow.currReading !== null ? flatRow.currReading : '-', s: 4 }, { v: '', s: 3 }],
      [{ v: 'Units Consumed', s: 3 }, { v: flatRow.units, s: 4 }, { v: '', s: 3 }],
      [{ v: 'Individual Electricity Charge', s: 3 }, { v: flatRow.elecOverride !== null ? 'Fixed / Min Charge' : (flatRow.units + ' units x Rs.' + month.unitRate), s: 3 }, { v: flatRow.elecCharge, s: 5 }],
      [{ v: 'Common Area & Utility Maintenance Share', s: 3 }, { v: 'Net Common Pool / ' + month.flatCount + ' Flats', s: 3 }, { v: flatRow.commonShare, s: 5 }],
      [{ v: 'Additional / Special Charges', s: 3 }, { v: flatRow.notes || '-', s: 3 }, { v: flatRow.additionalCharge, s: 5 }],
      [{ v: 'Previous Balance Carried Forward', s: 3 }, { v: 'Arrears / Credit', s: 3 }, { v: flatRow.prevBalance, s: 5 }],
      [{ v: 'TOTAL AMOUNT DUE', s: 6 }, { v: '', s: 6 }, { v: flatRow.totalDue, f: 'SUM(C11:C14)', s: 7 }],
      [{ v: 'Amount Paid', s: 3 }, { v: '', s: 3 }, { v: flatRow.paidAmount, s: 5 }],
      [{ v: 'OUTSTANDING BALANCE', s: 6 }, { v: '', s: 6 }, { v: flatRow.balance, f: 'C15-C16', s: 7 }]
    ];

    return exportXlsx(
      'Anu_Mithila_Vana_Flat_' + flatRow.flatNo + '_' + month.key + '.xlsx',
      [{ name: 'Flat ' + flatRow.flatNo + ' Bill', rows: rows }]
    );
  }

  /**
   * Parse CSV or TSV text into 2D array of strings.
   */
  function parseDelimitedText(text, delimiter) {
    const clean = String(text || '').replace(/^\uFEFF/, '');
    if (!delimiter) {
      const firstLine = clean.split(/\r?\n/)[0] || '';
      delimiter = firstLine.indexOf('\t') !== -1 ? '\t' : ',';
    }
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const next = clean[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cell += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === delimiter) {
          row.push(cell.trim());
          cell = '';
        } else if (ch === '\r' && next === '\n') {
          row.push(cell.trim());
          rows.push(row);
          row = [];
          cell = '';
          i++;
        } else if (ch === '\n' || ch === '\r') {
          row.push(cell.trim());
          rows.push(row);
          row = [];
          cell = '';
        } else {
          cell += ch;
        }
      }
    }
    if (cell.length > 0 || row.length > 0) {
      row.push(cell.trim());
      rows.push(row);
    }
    return rows.filter(function (r) {
      return r.some(function (v) { return v !== ''; });
    });
  }

  /**
   * Pure-JS .xlsx ZIP reader (supports Stored method 0 and Deflate method 8 via DecompressionStream).
   */
  async function readZipEntries(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const dv = new DataView(arrayBuffer);
    // Find End of Central Directory (0x06054b50)
    let eocdOffset = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) throw new Error('Invalid XLSX/ZIP archive');

    const totalEntries = dv.getUint16(eocdOffset + 10, true);
    let cdOffset = dv.getUint32(eocdOffset + 16, true);
    const map = {};

    for (let e = 0; e < totalEntries; e++) {
      if (dv.getUint32(cdOffset, true) !== 0x02014b50) break;
      const method = dv.getUint16(cdOffset + 10, true);
      const compSize = dv.getUint32(cdOffset + 20, true);
      const nameLen = dv.getUint16(cdOffset + 28, true);
      const extraLen = dv.getUint16(cdOffset + 30, true);
      const commLen = dv.getUint16(cdOffset + 32, true);
      const localOffset = dv.getUint32(cdOffset + 42, true);

      const fileName = new TextDecoder().decode(bytes.slice(cdOffset + 46, cdOffset + 46 + nameLen));
      cdOffset += 46 + nameLen + extraLen + commLen;

      const lhNameLen = dv.getUint16(localOffset + 26, true);
      const lhExtraLen = dv.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + lhNameLen + lhExtraLen;
      const rawSlice = bytes.slice(dataStart, dataStart + compSize);

      if (method === 0) {
        map[fileName] = rawSlice;
      } else if (method === 8) {
        if (typeof DecompressionStream === 'undefined') {
          throw new Error('Browser does not support DecompressionStream for compressed XLSX. Please import as CSV.');
        }
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        writer.write(rawSlice);
        writer.close();
        const decompBuf = await new Response(ds.readable).arrayBuffer();
        map[fileName] = new Uint8Array(decompBuf);
      }
    }
    return map;
  }

  function colRefToIndex(ref) {
    const match = String(ref || '').match(/^([A-Z]+)/i);
    if (!match) return 0;
    const letters = match[1].toUpperCase();
    let idx = 0;
    for (let i = 0; i < letters.length; i++) {
      idx = idx * 26 + (letters.charCodeAt(i) - 64);
    }
    return idx - 1;
  }

  async function parseXlsxFile(arrayBuffer) {
    const entries = await readZipEntries(arrayBuffer);
    const decoder = new TextDecoder();
    const parser = new DOMParser();

    // Shared strings
    const sharedStrings = [];
    if (entries['xl/sharedStrings.xml']) {
      const ssDoc = parser.parseFromString(decoder.decode(entries['xl/sharedStrings.xml']), 'application/xml');
      const siNodes = ssDoc.getElementsByTagName('si');
      for (let i = 0; i < siNodes.length; i++) {
        const tNodes = siNodes[i].getElementsByTagName('t');
        let txt = '';
        for (let j = 0; j < tNodes.length; j++) txt += tNodes[j].textContent || '';
        sharedStrings.push(txt);
      }
    }

    // Workbook sheet names & rels
    const sheetsOut = [];
    const relTargets = {};
    if (entries['xl/_rels/workbook.xml.rels']) {
      const relDoc = parser.parseFromString(decoder.decode(entries['xl/_rels/workbook.xml.rels']), 'application/xml');
      const rels = relDoc.getElementsByTagName('Relationship');
      for (let i = 0; i < rels.length; i++) {
        const id = rels[i].getAttribute('Id');
        let target = rels[i].getAttribute('Target') || '';
        if (target.startsWith('/')) target = target.slice(1);
        if (!target.startsWith('xl/')) target = 'xl/' + target;
        relTargets[id] = target;
      }
    }

    let sheetDefs = [];
    if (entries['xl/workbook.xml']) {
      const wbDoc = parser.parseFromString(decoder.decode(entries['xl/workbook.xml']), 'application/xml');
      const shNodes = wbDoc.getElementsByTagName('sheet');
      for (let i = 0; i < shNodes.length; i++) {
        const name = shNodes[i].getAttribute('name') || ('Sheet ' + (i + 1));
        const rId = shNodes[i].getAttribute('r:id') || shNodes[i].getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
        const path = relTargets[rId] || ('xl/worksheets/sheet' + (i + 1) + '.xml');
        sheetDefs.push({ name: name, path: path });
      }
    } else {
      Object.keys(entries).filter(function (k) { return k.startsWith('xl/worksheets/sheet'); }).sort().forEach(function (p, i) {
        sheetDefs.push({ name: 'Sheet ' + (i + 1), path: p });
      });
    }

    sheetDefs.forEach(function (def) {
      if (!entries[def.path]) return;
      const wsDoc = parser.parseFromString(decoder.decode(entries[def.path]), 'application/xml');
      const rowNodes = wsDoc.getElementsByTagName('row');
      const rows = [];
      for (let r = 0; r < rowNodes.length; r++) {
        const cells = rowNodes[r].getElementsByTagName('c');
        const rowArr = [];
        for (let c = 0; c < cells.length; c++) {
          const cell = cells[c];
          const ref = cell.getAttribute('r');
          const cIdx = ref ? colRefToIndex(ref) : c;
          const t = cell.getAttribute('t');
          let val = '';
          if (t === 'inlineStr') {
            const tEl = cell.getElementsByTagName('t')[0];
            val = tEl ? tEl.textContent : '';
          } else {
            const vEl = cell.getElementsByTagName('v')[0];
            const raw = vEl ? vEl.textContent : '';
            if (t === 's') {
              val = sharedStrings[Number(raw)] !== undefined ? sharedStrings[Number(raw)] : '';
            } else {
              val = raw;
            }
          }
          rowArr[cIdx] = val;
        }
        for (let k = 0; k < rowArr.length; k++) {
          if (rowArr[k] === undefined) rowArr[k] = '';
        }
        if (rowArr.some(function (x) { return x !== ''; })) {
          rows.push(rowArr);
        }
      }
      sheetsOut.push({ name: def.name, rows: rows });
    });

    return sheetsOut;
  }

  async function parseUploadedSpreadsheet(file) {
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.xlsx')) {
      const buf = await file.arrayBuffer();
      return await parseXlsxFile(buf);
    }
    const text = await file.text();
    return [{ name: file.name.replace(/\.(csv|tsv|txt)$/i, ''), rows: parseDelimitedText(text) }];
  }

  global.AMVXlsx = {
    exportXlsx: exportXlsx,
    exportFullWorkbook: exportFullWorkbook,
    exportFlatBillExcel: exportFlatBillExcel,
    buildMonthSheetForExcel: buildMonthSheetForExcel,
    parseDelimitedText: parseDelimitedText,
    parseUploadedSpreadsheet: parseUploadedSpreadsheet,
    generateXlsxBytes: generateXlsxBytes
  };
})(window);
