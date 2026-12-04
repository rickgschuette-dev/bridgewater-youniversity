/**
 * Bridgewater YOU - "Email Your Teacher"
 *
 * WHAT THIS DOES
 * Residents fill in the "Email Your Teacher" box on the Class Discussion,
 * Seminar Discussion and class portal pages. The website sends the message
 * to the Netlify function /api/email-teacher, which passes it to this script.
 * This script looks the teacher up on the "Teacher Emails" tab of the
 * Winter_27_BWU_Teacher_Class_Proposals sheet and emails the teacher from
 * Rick's Google account. The teacher's Reply goes straight to the resident.
 * Teacher email addresses are never sent to the website.
 *
 * SAFETY LIMITS
 *  - Only addresses on the Teacher Emails tab can ever receive mail.
 *  - One resident email address can send at most 5 messages per hour.
 *  - At most 80 messages per day in total (Google allows 100 for a
 *    personal Gmail account, so this leaves room for your own scripts).
 *
 * TO UPDATE A TEACHER'S ADDRESS: edit the Teacher Emails tab. No code change
 * or redeploy is needed. The Teacher column must match the name shown on
 * the website exactly (capital letters do not matter).
 *
 * SAFE TEST: run testEmailTeacher() from the editor. It sends one sample
 * message to Rick Schuette (rick.g.schuette@gmail.com) only.
 */

var SHEET_ID = '10I3iP7nljMkt3EeF0WBb357RF8hhhKHPR7JGmzVDiv8';
var TAB_NAME = 'Teacher Emails';
var PER_SENDER_PER_HOUR = 5;
var PER_DAY_TOTAL = 80;

function doPost(e) {
  try {
    var data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    return reply_(sendTeacherMessage_(data));
  } catch (err) {
    console.error('Email Your Teacher error: ' + err);
    return reply_({ ok: false, error: 'Your message could not be sent. Please try again later.' });
  }
}

function sendTeacherMessage_(data) {
  var teacher = clean_(data.teacher, 100);
  var course = clean_(data.className, 150);
  var name = clean_(data.name, 100);
  var email = clean_(data.email, 150).toLowerCase();
  var message = String(data.message || '').trim().slice(0, 4000);

  if (!teacher || !name || !email || !message) {
    return { ok: false, error: 'Please fill in every box before sending.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Please check your email address. Your teacher needs it to reply to you.' };
  }

  var to = lookupTeacher_(teacher);
  if (!to) return { ok: false, error: 'We could not find that teacher. Please contact Rick Schuette.' };

  var cache = CacheService.getScriptCache();
  var senderKey = 'sender:' + email;
  var dayKey = 'day:' + Utilities.formatDate(new Date(), 'America/New_York', 'yyyy-MM-dd');
  var senderCount = Number(cache.get(senderKey) || 0);
  var dayCount = Number(cache.get(dayKey) || 0);
  if (senderCount >= PER_SENDER_PER_HOUR) {
    return { ok: false, error: 'You have sent several messages in the last hour. Please wait a while and try again.' };
  }
  if (dayCount >= PER_DAY_TOTAL || MailApp.getRemainingDailyQuota() < 5) {
    return { ok: false, error: 'Too many messages have been sent today. Please try again tomorrow.' };
  }

  var subject = 'Bridgewater YOU: message from ' + name + (course ? ' about ' + course : '');
  var body =
    'Hello ' + teacher + ',\n\n' +
    name + ' sent you this message through the Bridgewater YOU website' +
    (course ? ' about "' + course + '"' : '') + ':\n\n' +
    message + '\n\n' +
    '----------------------------------------\n' +
    'To answer, simply click Reply. Your reply goes directly to ' + name + ' at ' + email + '.\n' +
    'This message was sent from bridgewateryou.net.';

  MailApp.sendEmail({ to: to, replyTo: email, name: 'Bridgewater YOU', subject: subject, body: body });

  cache.put(senderKey, String(senderCount + 1), 3600);
  cache.put(dayKey, String(dayCount + 1), 21600);
  return { ok: true };
}

// Returns the teacher's address(es) as a comma-separated string, or '' if not found.
function lookupTeacher_(teacher) {
  var sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(TAB_NAME);
  if (!sheet) throw new Error('Tab "' + TAB_NAME + '" not found');
  var rows = sheet.getDataRange().getValues();
  var want = teacher.toLowerCase().replace(/\s+/g, ' ');
  for (var i = 1; i < rows.length; i++) {
    var rowName = String(rows[i][0] || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (rowName && rowName === want) {
      return String(rows[i][1] || '').split(/[,;]/)
        .map(function (a) { return a.trim(); })
        .filter(function (a) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a); })
        .join(',');
    }
  }
  return '';
}

function clean_(value, max) {
  return String(value || '').replace(/[\r\n]+/g, ' ').trim().slice(0, max);
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Safe test: sends one sample message to Rick only.
function testEmailTeacher() {
  var result = sendTeacherMessage_({
    teacher: 'Rick Schuette',
    className: 'Test message',
    name: 'Test Resident',
    email: 'rick.g.schuette@gmail.com',
    message: 'This is a test of the Email Your Teacher box. No action needed.'
  });
  Logger.log(JSON.stringify(result));
}
