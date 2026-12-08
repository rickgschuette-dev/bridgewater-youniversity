// Bind this script to the RSVP spreadsheet. Run setup() once before deploying.
// Script properties RSVP_SHEET_ID and RSVP_SECRET are configured in the editor.
function setup() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!sheet) throw new Error('Open this script from the RSVP spreadsheet.');
  PropertiesService.getScriptProperties().setProperty('RSVP_SHEET_ID', sheet.getId());
  var tab = sheet.getSheetByName('RSVPs') || sheet.insertSheet('RSVPs');
  if (tab.getLastRow() === 0) {
    tab.appendRow(['Received', 'Full Name', 'Email', 'Phone', 'Submission Key']);
    tab.setFrozenRows(1);
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var payload = JSON.parse(e.postData.contents || '{}');
    var properties = PropertiesService.getScriptProperties();
    var secret = properties.getProperty('RSVP_SECRET');
    if (!secret || payload.secret !== secret) return respond_({ ok: false, error: 'Unauthorized' });
    if (!payload.name || !payload.email || !payload.phone) return respond_({ ok: false, error: 'Missing fields' });
    var spreadsheetId = properties.getProperty('RSVP_SHEET_ID');
    if (!spreadsheetId) return respond_({ ok: false, error: 'Setup has not been run' });
    lock.waitLock(30000);
    var tab = SpreadsheetApp.openById(spreadsheetId).getSheetByName('RSVPs');
    if (!tab) throw new Error('RSVPs tab not found');
    var key = String(payload.submissionKey || '');
    if (key && tab.getLastRow() > 1) {
      var keys = tab.getRange(2, 5, tab.getLastRow() - 1, 1).getValues();
      if (keys.some(function(row) { return row[0] === key; })) return respond_({ ok: true, duplicate: true });
    }
    tab.appendRow([new Date(), safe_(payload.name), safe_(payload.email), safe_(payload.phone), key]);
    return respond_({ ok: true });
  } catch (err) {
    console.error('RSVP sync error: ' + err.message);
    return respond_({ ok: false, error: 'Could not save RSVP' });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}
function safe_(value) { var s = String(value || '').trim(); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; }
function respond_(value) { return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON); }
