/**
 * ก้าว 12 — API ของแอปวางแผนเป้าหมาย (Apps Script แบบ Anyone + PIN)
 * ผูกกับไฟล์ Google Sheet นี้ แต่ละแท็บคือหนึ่งตาราง แถวแรกคือหัวคอลัมน์
 * Deploy > New deployment > Web app > Execute as: Me, Who has access: Anyone
 * ลืม PIN: รันฟังก์ชัน resetPin แล้วเปิดแอปตั้ง PIN ใหม่ภายใน 1 ชั่วโมง
 *
 * บรรทัดถัดไปจำกัดสิทธิ์ของสคริปต์ให้เข้าถึงได้เฉพาะไฟล์ Google Sheet นี้ ไม่ใช่ทุกไฟล์ในไดรฟ์
 * @OnlyCurrentDoc
 */
/* คอลัมน์ใหม่ต้องต่อท้ายเสมอ ห้ามแทรกกลางหรือสลับลำดับ เพราะแถวเดิมในชีตอ่านตามตำแหน่ง */
var SCHEMA = 2;
var TABLES = {
  goals:    { sheet: 'Goals',    cols: ['id', 'name', 'type', 'mode', 'status', 'rank:n', 'hue:n', 'unit', 'base:n', 'orig:n', 'target:n', 'current:n', 'deadline', 'year', 'why', 'fear', 'obstacle', 'ifThen', 'price', 'partner', 'createdAt', 'startedAt', 'doneAt', 'auto'] },
  actions:  { sheet: 'Actions',  cols: ['id', 'goalId', 'name', 'mini', 'days:l', 'createdAt', 'archived:b', 'kind', 'mins:n', 'perWeek:n', 'rate', 'ask', 'at', 'grace:n'] },
  logs:     { sheet: 'Logs',     cols: ['id', 'date', 'actionId', 'goalId', 'level', 'mins:n', 'rate:n', 'note', 'detail', 'next', 'at'] },
  wins:     { sheet: 'Wins',     cols: ['id', 'date', 'text', 'goalId'] },
  progress: { sheet: 'Progress', cols: ['id', 'goalId', 'date', 'value:n'] },
  reviews:  { sheet: 'Reviews',  cols: ['id', 'good', 'better', 'change', 'score:n', 'savedAt'] },
  learn:    { sheet: 'Learn',    cols: ['id', 'date', 'title', 'kind', 'goalId', 'pick', 'pickDate', 'doneDate', 'changed'] },
  milestones: { sheet: 'Milestones', cols: ['id', 'goalId', 'name', 'due', 'doneAt', 'rank:n'] },
  bucket:   { sheet: 'TryList',  cols: ['id', 'name', 'status', 'createdAt', 'rank:n'] },
  tries:    { sheet: 'Tries',    cols: ['id', 'date', 'itemId', 'name', 'mins:n', 'fun:n', 'again', 'note'] },
  marks:    { sheet: 'Marks',    cols: ['id', 'key', 'period', 'value', 'at'] },
  settings: { sheet: 'Settings', cols: ['id', 'value'] }
};
var MAX_FAILS = 5, LOCK_MIN = 15, TOKEN_DAYS = 180;

function doPost(e) {
  var out;
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    out = { ok: true, r: route_(String(req.a || ''), req.p || {}) };
  } catch (err) {
    out = { ok: false, e: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  var out = { ok: true, r: 'kao12 api', schema: SCHEMA, sheet: false };
  try { out.sheet = !!ss_().getId(); } catch (err) { out.e = String((err && err.message) || err); }   // เช็กว่าเว็บแอปเข้าถึงไฟล์ชีตได้
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function route_(a, p) {
  if (a === 'status') return { hasPin: !!prop_('pinHash') && Date.now() > Number(prop_('resetUntil') || 0), schema: SCHEMA };
  if (a === 'pinSetup' || a === 'login') {
    var lock = LockService.getScriptLock(); lock.waitLock(20000);
    try { return a === 'login' ? login_(p) : pinSetup_(p); } finally { lock.releaseLock(); }
  }
  auth_(p.token);
  if (a === 'load') return loadAll_();
  if (a === 'save') return save_(p.ops || []);
  if (a === 'logout') { dropToken_(p.token); return true; }
  throw new Error('unknown action');
}

/* ---------- PIN และ token ---------- */
function props_() { return PropertiesService.getScriptProperties(); }
function prop_(k) { return props_().getProperty(k); }
function hash_(pin, salt) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pin, Utilities.Charset.UTF_8);
  return bytes.map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join('');
}
function validPin_(pin) { return /^\d{6}$/.test(String(pin || '')); }
function tokens_() { try { return JSON.parse(prop_('tokens') || '{}'); } catch (e) { return {}; } }
function newToken_() {
  var t = tokens_(), now = Date.now(), tok = Utilities.getUuid() + Utilities.getUuid();
  Object.keys(t).forEach(function (k) { if (t[k] < now) delete t[k]; });
  var keys = Object.keys(t).sort(function (a, b) { return t[a] - t[b]; });
  while (keys.length >= 8) delete t[keys.shift()];
  t[tok] = now + TOKEN_DAYS * 864e5;
  props_().setProperty('tokens', JSON.stringify(t));
  return tok;
}
function dropToken_(tok) { var t = tokens_(); delete t[tok]; props_().setProperty('tokens', JSON.stringify(t)); }
function auth_(tok) { var t = tokens_(); if (!tok || !t[tok] || t[tok] < Date.now()) throw new Error('auth'); }
function pinSetup_(p) {
  if (prop_('pinHash') && Date.now() > Number(prop_('resetUntil') || 0)) throw new Error('ตั้ง PIN ไว้แล้ว ถ้าลืมให้รัน resetPin ใน Apps Script');
  if (!validPin_(p.pin)) throw new Error('PIN ต้องเป็นตัวเลข 6 หลัก');
  var salt = Utilities.getUuid();
  props_().setProperties({ pinSalt: salt, pinHash: hash_(p.pin, salt), fails: '0', lockUntil: '0', resetUntil: '0', tokens: '{}' });
  return { token: newToken_() };
}
function login_(p) {
  var now = Date.now(), lock = Number(prop_('lockUntil') || 0);
  if (!prop_('pinHash')) throw new Error('ยังไม่ได้ตั้ง PIN');
  if (now < lock) throw new Error('ใส่ PIN ผิดหลายครั้ง ลองใหม่ในอีก ' + Math.ceil((lock - now) / 6e4) + ' นาที');
  if (validPin_(p.pin) && hash_(p.pin, prop_('pinSalt')) === prop_('pinHash')) { props_().setProperty('fails', '0'); return { token: newToken_() }; }
  var f = Number(prop_('fails') || 0) + 1;
  if (f >= MAX_FAILS) {
    props_().setProperties({ fails: '0', lockUntil: String(now + LOCK_MIN * 6e4) });
    throw new Error('ใส่ PIN ผิด ' + MAX_FAILS + ' ครั้ง ล็อก ' + LOCK_MIN + ' นาที');
  }
  props_().setProperty('fails', String(f));
  throw new Error('PIN ไม่ถูกต้อง (เหลือ ' + (MAX_FAILS - f) + ' ครั้ง)');
}
/** ลืม PIN: รันฟังก์ชันนี้จากหน้า Apps Script แล้วเปิดแอปตั้ง PIN ใหม่ภายใน 1 ชั่วโมง */
function resetPin() { props_().setProperties({ resetUntil: String(Date.now() + 36e5), tokens: '{}', fails: '0', lockUntil: '0' }); }

/* ---------- อ่านเขียนชีต ---------- */
var SS_ = null;
function ss_() { return SS_ || (SS_ = SpreadsheetApp.getActiveSpreadsheet()); }
function colName_(c) { return c.split(':')[0]; }
function colType_(c) { return c.split(':')[1] || 's'; }
function header_(sh, names) {
  sh.getRange(1, 1, sh.getMaxRows(), names.length).setNumberFormat('@');
  sh.getRange(1, 1, 1, names.length).setValues([names]);
  sh.setFrozenRows(1);
}
function sheet_(key) {
  var def = TABLES[key], sh = ss_().getSheetByName(def.sheet);
  if (!sh) sh = ss_().insertSheet(def.sheet);
  var names = def.cols.map(colName_);
  var have = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0] : [];
  if (have.slice(0, names.length).join('|') !== names.join('|')) header_(sh, names);
  return sh;
}
function decode_(v, t) {
  if (t === 'n') return v === '' ? null : Number(v);
  if (t === 'b') return v === 'true' || v === 'TRUE';
  if (t === 'l') return v === '' ? [] : v.split(',').map(Number);
  return v;
}
function encode_(v, t) {
  if (v === null || v === undefined) return '';
  if (t === 'l') return (v || []).join(',');
  if (t === 'b') return v ? 'true' : 'false';
  var s = String(v);
  return /^[=+]/.test(s) ? ' ' + s : s;      // กันข้อความที่ขึ้นต้นด้วย = หรือ + ถูกอ่านเป็นสูตร
}
/** อ่านทั้งแท็บในคำสั่งเดียว (หัวคอลัมน์ + ข้อมูล) เพื่อให้โหลดเร็ว */
function readTable_(key) {
  var def = TABLES[key], names = def.cols.map(colName_), n = names.length, out = [];
  var sh = ss_().getSheetByName(def.sheet);
  if (!sh) { sheet_(key); return out; }
  var vals = sh.getDataRange().getDisplayValues();
  if (!vals.length || vals[0].slice(0, n).join('|') !== names.join('|')) header_(sh, names);
  for (var i = 1; i < vals.length; i++) {
    var row = vals[i];
    if (!row[0]) continue;
    var o = {};
    for (var c = 0; c < n; c++) o[names[c]] = decode_(c < row.length ? row[c] : '', colType_(def.cols[c]));
    out.push(o);
  }
  return out;
}
function loadAll_() {
  var out = { settings: {} };
  Object.keys(TABLES).forEach(function (k) {
    var rows = readTable_(k);
    if (k !== 'settings') { out[k] = rows; return; }
    rows.forEach(function (r) { try { out.settings[r.id] = JSON.parse(r.value); } catch (e) { out.settings[r.id] = r.value; } });
  });
  out.ts = Date.now(); out.schema = SCHEMA;
  return out;
}
function save_(ops) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var byT = {};
    ops.forEach(function (op) { if (op && TABLES[op.t] && op.id !== undefined && op.id !== '') (byT[op.t] = byT[op.t] || []).push(op); });
    Object.keys(byT).forEach(function (k) { applyOps_(k, byT[k]); });
  } finally { lock.releaseLock(); }
  return { n: ops.length, ts: Date.now(), schema: SCHEMA };
}
function applyOps_(key, ops) {
  var def = TABLES[key], sh = sheet_(key), n = def.cols.length, last = sh.getLastRow();
  var ids = last > 1 ? sh.getRange(2, 1, last - 1, 1).getDisplayValues() : [];
  var pos = {}, appends = [], dels = [];
  for (var i = 0; i < ids.length; i++) if (ids[i][0] !== '') pos[ids[i][0]] = i + 2;
  ops.forEach(function (op) {
    var id = String(op.id);
    if (op.del) {
      if (pos[id]) { dels.push(pos[id]); delete pos[id]; }
      appends = appends.filter(function (r) { return r[0] !== id; });
      return;
    }
    var src = key === 'settings' ? { value: JSON.stringify(op.row === undefined ? null : op.row) } : (op.row || {});
    var row = def.cols.map(function (c) { return colName_(c) === 'id' ? id : encode_(src[colName_(c)], colType_(c)); });
    if (pos[id]) { sh.getRange(pos[id], 1, 1, n).setNumberFormat('@').setValues([row]); return; }
    for (var j = 0; j < appends.length; j++) if (appends[j][0] === id) { appends[j] = row; return; }
    appends.push(row);
  });
  if (appends.length) {
    var start = sh.getLastRow() + 1, need = start + appends.length - 1 - sh.getMaxRows();
    if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need + 200);
    sh.getRange(start, 1, appends.length, n).setNumberFormat('@').setValues(appends);
  }
  dels.sort(function (a, b) { return b - a; }).forEach(function (r) { sh.deleteRow(r); });
}
/** สร้างแท็บและหัวคอลัมน์ให้ครบ (รันครั้งแรกเพื่อขออนุญาตเข้าถึงไฟล์นี้) */
function setup() { Object.keys(TABLES).forEach(sheet_); }
