// Google Apps Script webhook for https://openinaiagent.com/ (#updates and /uninstall/)
//
// Setup (60 seconds, free, zero third-party SaaS):
// 1. Open https://docs.google.com/spreadsheets/d/100NW2YpxCKI39sFsWfNHjEJ6XLw8dJ2116w88QY18Zs/edit while signed into thomas.o.clegg@gmail.com.
// 2. Click Extensions -> Apps Script, replace Code.gs with this file, and press Save.
// 3. Click Deploy -> New deployment -> Select type: Web app.
//    - Execute as: Me
//    - Who has access: Anyone
// 4. Click Deploy, copy the Web app URL (https://script.google.com/macros/s/.../exec),
//    and paste it into SHEET_WEBHOOK_URL in docs/index.html and docs/uninstall/index.html.
//
// Sending release notes later:
// Edit sendLatestReleaseNotes() at the bottom with your subject, plain-text notes and Web app URL,
// then select sendLatestReleaseNotes in the Apps Script toolbar and click Run. Every active row in
// the "Subscribers" tab receives its own email with a personal one-click unsubscribe link.

const UNINSTALL_SHEET = 'Uninstalls';
const SUBSCRIBERS_SHEET = 'Subscribers';
const NOTIFY_EMAIL = true;
const MAX_PER_10_MIN = 20;
const MAX_MAIL_PER_DAY = 15;
const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;

// Neutralises Google Sheets and CSV/Excel formula prefixes (=, +, -, @, leading tab/CR) and control nulls.
function safeCell(value, maxLen) {
  const s = String(value == null ? '' : value).replace(/\u0000/g, '').slice(0, maxLen);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function allowBurst(prefix) {
  try {
    const cache = CacheService.getScriptCache();
    const bucket = prefix + '_burst_' + Math.floor(Date.now() / 600000);
    const count = Number(cache.get(bucket) || '0') + 1;
    cache.put(bucket, String(count), 660);
    return count <= MAX_PER_10_MIN;
  } catch (err) {
    return true;
  }
}

function allowDailyMail() {
  try {
    const cache = CacheService.getScriptCache();
    const dayKey = 'webhook_mail_' + new Date().toISOString().slice(0, 10);
    const sent = Number(cache.get(dayKey) || '0') + 1;
    cache.put(dayKey, String(sent), 86400);
    return sent <= MAX_MAIL_PER_DAY;
  } catch (err) {
    return false;
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function ensureSubscribersSheet(ss) {
  let sheet = ss.getSheetByName(SUBSCRIBERS_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(SUBSCRIBERS_SHEET);
    sheet.appendRow(['Timestamp (UTC)', 'Email', 'Source', 'Status', 'Unsubscribe Token']);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function handleSubscribe(ss, data) {
  const rawEmail = String(data.email || '').trim().toLowerCase().slice(0, 254);
  if (!EMAIL_RE.test(rawEmail)) {
    return jsonOut({ ok: false, error: 'Enter a valid email address.' });
  }
  const sheet = ensureSubscribersSheet(ss);
  const lastRow = sheet.getLastRow();
  const source = String(data.source || 'website').replace(/[^a-z0-9._-]/gi, '').slice(0, 40) || 'website';
  const now = safeCell(data.timestamp || new Date().toISOString(), 40);

  if (lastRow >= 2) {
    const existing = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
    for (let i = 0; i < existing.length; i++) {
      const rowEmail = String(existing[i][1] || '').replace(/^'+/, '').trim().toLowerCase();
      if (rowEmail === rawEmail) {
        if (String(existing[i][3] || '').trim() !== 'active') {
          sheet.getRange(i + 2, 1).setValue(now);
          sheet.getRange(i + 2, 4).setValue('active');
        }
        return jsonOut({ ok: true, already: true });
      }
    }
  }

  const token = Utilities.getUuid();
  sheet.appendRow([now, safeCell(rawEmail, 254), safeCell(source, 40), 'active', token]);

  if (NOTIFY_EMAIL && allowDailyMail()) {
    const owner = Session.getEffectiveUser().getEmail();
    if (owner) {
      MailApp.sendEmail({
        to: owner,
        subject: '[Open in AI Agent] New release-notes subscriber',
        body: 'Email: ' + rawEmail + '\nSource: ' + source + '\nTimestamp: ' + now,
      });
    }
  }
  return jsonOut({ ok: true });
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  if (params.action === 'unsubscribe' && params.token) {
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const token = String(params.token).trim();
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sheet = ss.getSheetByName(SUBSCRIBERS_SHEET);
      if (sheet && sheet.getLastRow() >= 2) {
        const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 5).getValues();
        for (let i = 0; i < rows.length; i++) {
          if (String(rows[i][4] || '').trim() === token) {
            sheet.getRange(i + 2, 4).setValue('unsubscribed');
            break;
          }
        }
      }
      return ContentService.createTextOutput(
        'You have been unsubscribed from Open in AI Agent release notes. You can close this tab.'
      ).setMimeType(ContentService.MimeType.TEXT);
    } finally {
      lock.releaseLock();
    }
  }
  return ContentService.createTextOutput('Open in AI Agent webhook is running.').setMimeType(ContentService.MimeType.TEXT);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    if (raw.length > 16384) {
      return jsonOut({ ok: false, error: 'Payload too large' });
    }
    const data = JSON.parse(raw);
    if (data.website) {
      // Honeypot triggered: drop quietly.
      return jsonOut({ ok: true });
    }
    const isSubscribe = data.kind === 'subscribe';
    if (!allowBurst(isSubscribe ? 'subscribe' : 'uninstall')) {
      return jsonOut({ ok: false, error: 'Rate limit exceeded' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (isSubscribe) return handleSubscribe(ss, data);

    let sheet = ss.getSheetByName(UNINSTALL_SHEET);
    if (!sheet) {
      sheet = ss.insertSheet(UNINSTALL_SHEET);
      sheet.appendRow(['Timestamp (UTC)', 'Version', 'Browser', 'Reasons', 'Comment', 'Follow-up Email']);
      sheet.setFrozenRows(1);
    }

    const rawEmail = String(data.email || '').trim().slice(0, 254);
    const validEmail = EMAIL_RE.test(rawEmail) ? rawEmail : '';
    const reasonsStr = Array.isArray(data.reasons)
      ? data.reasons.map((r) => String(r || '').replace(/[^a-z0-9-]/gi, '').slice(0, 32)).filter(Boolean).slice(0, 10).join(', ')
      : '';

    const row = [
      safeCell(data.timestamp || new Date().toISOString(), 40),
      safeCell(data.version || '', 24),
      safeCell(data.browser || '', 40),
      safeCell(reasonsStr, 200),
      safeCell(data.comment || '', 2000),
      safeCell(validEmail, 254),
    ];
    sheet.appendRow(row);

    if (NOTIFY_EMAIL && (reasonsStr || data.comment) && allowDailyMail()) {
      const owner = Session.getEffectiveUser().getEmail();
      if (owner) {
        const opts = {
          to: owner,
          subject: '[Open in AI Agent] Uninstall feedback (' + String(data.version || 'unknown').slice(0, 24) + ')',
          body:
            'Reasons: ' + (reasonsStr || 'none selected') + '\n' +
            'Version: ' + String(data.version || 'unknown').slice(0, 24) + ' (' + String(data.browser || 'unknown').slice(0, 40) + ')\n' +
            (validEmail ? 'Reply email: ' + validEmail + '\n' : '') +
            '\nComment:\n' + String(data.comment || '(no comment)').slice(0, 2000),
        };
        if (validEmail) opts.replyTo = validEmail;
        MailApp.sendEmail(opts);
      }
    }

    return jsonOut({ ok: true });
  } catch (err) {
    return jsonOut({ ok: false, error: 'Invalid request' });
  } finally {
    lock.releaseLock();
  }
}

// Manual broadcast helper: run from the Apps Script editor when shipping a major version.
function sendReleaseNotesToSubscribers(subject, plainBody, webAppUrl) {
  if (!subject || !plainBody || !/^https:\/\/script\.google\.com\//.test(webAppUrl || '')) {
    throw new Error('Provide subject, plainBody and the deployed https://script.google.com/.../exec webAppUrl.');
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SUBSCRIBERS_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 5).getValues();
  let sent = 0;
  for (let i = 0; i < rows.length; i++) {
    const email = String(rows[i][1] || '').replace(/^'+/, '').trim();
    const status = String(rows[i][3] || '').trim();
    let token = String(rows[i][4] || '').trim();
    if (status !== 'active' || !EMAIL_RE.test(email)) continue;
    if (!token) {
      token = Utilities.getUuid();
      sheet.getRange(i + 2, 5).setValue(token);
    }
    const unsub = webAppUrl + (webAppUrl.indexOf('?') >= 0 ? '&' : '?') + 'action=unsubscribe&token=' + encodeURIComponent(token);
    MailApp.sendEmail({
      to: email,
      name: 'Open in AI Agent',
      replyTo: 'quick.open.agent@gmail.com',
      subject: subject,
      body: plainBody + '\n\n---\nUnsubscribe in one click: ' + unsub,
    });
    sent++;
  }
  Logger.log('Sent release notes to ' + sent + ' active subscribers.');
  return sent;
}
