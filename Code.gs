/**
 * Google Apps Script Connector for Anu Mithila Vana Apartment Maintenance Website
 * Setup:
 *   1. Create a Google Sheet in Google Drive.
 *   2. Open Extensions -> Apps Script and paste this entire script.
 *   3. Click Deploy -> New deployment -> Web app -> Execute as: Me, Who has access: Anyone.
 *   4. Copy the Web App URL and paste it in the Website's "Excel & Google Sheets" tab.
 */

function doPost(e) {
  var payload = JSON.parse(e.postData.contents);
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  if (payload.sheets) {
    Object.keys(payload.sheets).forEach(function (sheetName) {
      var sh = ss.getSheetByName(sheetName) || ss.insertSheet(sheetName);
      sh.clearContents();
      var rows = payload.sheets[sheetName];
      if (rows && rows.length && rows[0].length) {
        sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
        sh.getRange(1, 1, 1, rows[0].length).setFontWeight('bold').setBackground('#166534').setFontColor('#ffffff');
      }
    });
  }

  if (payload.rawState) {
    var raw = ss.getSheetByName('_AMV_JSON') || ss.insertSheet('_AMV_JSON');
    raw.clearContents();
    raw.getRange(1, 1).setValue(JSON.stringify(payload.rawState));
    raw.hideSheet();
  }

  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, syncedAt: new Date().toISOString() }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var raw = ss.getSheetByName('_AMV_JSON');
  var val = raw ? raw.getRange(1, 1).getValue() : '';
  return ContentService
    .createTextOutput(val || '{}')
    .setMimeType(ContentService.MimeType.JSON);
}
