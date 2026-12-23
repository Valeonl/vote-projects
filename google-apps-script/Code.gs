/**
 * Сервер голосования (Google Apps Script + Google Таблица).
 *
 * Как развернуть — см. README.md, раздел «Подключение бэкенда».
 * Коротко: Google Таблица → Расширения → Apps Script → вставить этот код →
 * Развернуть → Новое развёртывание → Веб-приложение → «Запуск от имени: Я»,
 * «Доступ: Все» → скопировать URL вида https://script.google.com/macros/s/…/exec.
 *
 * ВНИМАНИЕ: ключи ниже — это единственная защита пульта ведущего.
 * В публичный репозиторий этот файл кладётся с заглушками, реальные ключи
 * вписываются только здесь, в Google.
 */

var ADMIN_KEY = 'PASTE_ADMIN_KEY';      // ключ пульта ведущего
var VIEW_KEY  = 'PASTE_VIEW_KEY';       // ключ страницы результатов (можно тот же)

var VOTES_SHEET = 'Голоса';
var HEADERS = ['Время', 'Раунд', 'Проект №', 'Название проекта', 'IP', 'Браузер'];
var DURATION_DEFAULT = 120;             // секунд

// Сколько голосов разрешено с одного IP за раунд.
// 1  — строго: один голос с адреса (по умолчанию);
// 0  — IP не проверяется, защита только по браузеру (нужно, если голосуют
//      из общей Wi-Fi-сети или мобильного оператора за NAT — там IP общий).
var IP_LIMIT = 1;

// ---------- точки входа ----------

function doGet(e) {
  var p = (e && e.parameter) || {};
  var cb = p.callback;
  var res;
  try {
    res = handle(p);
  } catch (err) {
    res = { ok: false, code: 'error', error: String(err && err.message ? err.message : err) };
  }
  res.serverNow = Date.now();
  if (cb) {
    return ContentService.createTextOutput(cb + '(' + JSON.stringify(res) + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(JSON.stringify(res))
    .setMimeType(ContentService.MimeType.JSON);
}

function handle(p) {
  var action = p.action || '';
  if (action === 'state') return getState();
  if (action === 'vote') return withLock(function () { return doVote(p); });
  if (action === 'admin') return withLock(function () { return doAdmin(p); });
  if (action === 'results') return doResults(p);
  return { ok: false, code: 'bad_request' };
}

function withLock(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

// ---------- состояние ----------

function props() { return PropertiesService.getScriptProperties(); }

function readState() {
  var s = props();
  var st = {
    phase: s.getProperty('phase') || 'idle',
    round: Number(s.getProperty('round') || 0),
    endsAt: Number(s.getProperty('endsAt') || 0),
    duration: Number(s.getProperty('duration') || DURATION_DEFAULT)
  };
  if (st.phase === 'open' && Date.now() > st.endsAt) {
    st.phase = 'closed';
    s.setProperty('phase', 'closed');
  }
  return st;
}

function writeState(st) {
  var s = props();
  s.setProperty('phase', st.phase);
  s.setProperty('round', String(st.round));
  s.setProperty('endsAt', String(st.endsAt));
  s.setProperty('duration', String(st.duration));
}

function getState() {
  var st = readState();
  return { ok: true, phase: st.phase, round: st.round, endsAt: st.endsAt, duration: st.duration };
}

// ---------- голосование ----------

function sheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(VOTES_SHEET);
  if (!sh) {
    sh = ss.insertSheet(VOTES_SHEET);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  }
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
  }
  return sh;
}

function doVote(p) {
  var st = readState();
  var now = Date.now();
  if (st.phase !== 'open' || now > st.endsAt) return { ok: false, code: 'closed' };

  var round = Number(p.round || 0);
  if (round !== st.round) return { ok: false, code: 'closed' };

  var choice = Number(p.choice || 0);
  if (!(choice >= 1 && choice <= 50)) return { ok: false, code: 'bad_request' };

  var ip = String(p.ip || '').trim().slice(0, 60);
  var vid = String(p.vid || '').trim().slice(0, 60);
  if (!ip && !vid) return { ok: false, code: 'bad_request' };

  var sh = sheet();
  var last = sh.getLastRow();
  var ipMatches = 0;
  if (last > 1) {
    var rows = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (Number(rows[i][1]) !== st.round) continue;
      var rowIp = String(rows[i][4] || '').trim();
      var rowVid = String(rows[i][5] || '').trim();
      if (vid && rowVid && rowVid === vid) return { ok: false, code: 'already' };
      if (ip && rowIp && rowIp === ip) ipMatches++;
    }
  }
  if (IP_LIMIT > 0 && ip && ipMatches >= IP_LIMIT) return { ok: false, code: 'already' };

  sh.appendRow([new Date(), st.round, choice, String(p.title || ''), ip, vid]);
  return { ok: true };
}

// ---------- пульт и результаты ----------

function isAdmin(key) { return key && key === ADMIN_KEY; }
function isViewer(key) { return key && (key === ADMIN_KEY || key === VIEW_KEY); }

function tallyForRound(round) {
  var sh = sheet();
  var tally = {};
  var total = 0;
  var last = sh.getLastRow();
  if (last > 1) {
    var rows = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (Number(rows[i][1]) !== round) continue;
      var c = Number(rows[i][2] || 0);
      tally[c] = (tally[c] || 0) + 1;
      total++;
    }
  }
  return { tally: tally, total: total };
}

function doResults(p) {
  if (!isViewer(String(p.key || ''))) return { ok: false, code: 'forbidden' };
  var st = readState();
  var round = Number(p.round || 0) || st.round;
  var t = tallyForRound(round);
  return { ok: true, phase: st.phase, round: round, endsAt: st.endsAt, duration: st.duration, tally: t.tally, total: t.total };
}

function doAdmin(p) {
  if (!isAdmin(String(p.key || ''))) return { ok: false, code: 'forbidden' };
  var sub = p.sub || '';
  var st = readState();
  var now = Date.now();

  if (sub === 'start') {
    var dur = Number(p.duration || DURATION_DEFAULT);
    if (!(dur >= 10 && dur <= 3600)) dur = DURATION_DEFAULT;
    var next = { phase: 'open', round: st.round + 1, endsAt: now + dur * 1000, duration: dur };
    writeState(next);
    return { ok: true, phase: next.phase, round: next.round, endsAt: next.endsAt, duration: next.duration };
  }

  if (sub === 'stop') {
    st.phase = 'closed';
    writeState(st);
    return { ok: true, phase: st.phase, round: st.round, endsAt: st.endsAt, duration: st.duration };
  }

  if (sub === 'reset') {
    var sh = sheet();
    var last = sh.getLastRow();
    if (last > 1) sh.getRange(2, 1, last - 1, HEADERS.length).clearContent();
    var fresh = { phase: 'idle', round: 0, endsAt: 0, duration: DURATION_DEFAULT };
    writeState(fresh);
    return { ok: true, phase: fresh.phase, round: fresh.round, endsAt: fresh.endsAt, duration: fresh.duration };
  }

  if (sub === 'results') {
    var round = Number(p.round || 0) || st.round;
    var t = tallyForRound(round);
    return { ok: true, phase: st.phase, round: round, endsAt: st.endsAt, duration: st.duration, tally: t.tally, total: t.total };
  }

  return { ok: false, code: 'bad_request' };
}
