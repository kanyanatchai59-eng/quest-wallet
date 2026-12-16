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
var CACHE_SEC = 21600, CHUNK = 90000, MAX_CHUNKS = 40;

function doPost(e) {
  var body;
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var r = route_(String(req.a || ''), req.p || {});
    body = r && r.__raw ? '{"ok":true,"r":' + r.__raw + '}' : JSON.stringify({ ok: true, r: r });
  } catch (err) {
    body = JSON.stringify({ ok: false, e: String((err && err.message) || err) });
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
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
  if (a === 'load') return load_(p);
  if (a === 'save') return save_(p.ops || []);
  if (a === 'logout') { dropToken_(p.token); return true; }
  throw new Error('unknown action');
}

/* ---------- PIN และ token ---------- */
function props_() { return PropertiesService.getScriptProperties(); }
var PC_ = null;                                   // อ่าน Script Properties ครั้งเดียวต่อคำขอ
function prop_(k) { if (!PC_) PC_ = props_().getProperties() || {}; return PC_[k] == null ? null : PC_[k]; }
function put_(o) { props_().setProperties(o); if (PC_) Object.keys(o).forEach(function (k) { PC_[k] = String(o[k]); }); }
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
  put_({ tokens: JSON.stringify(t) });
  return tok;
}
function dropToken_(tok) { var t = tokens_(); delete t[tok]; put_({ tokens: JSON.stringify(t) }); }
function auth_(tok) { var t = tokens_(); if (!tok || !t[tok] || t[tok] < Date.now()) throw new Error('auth'); }
function pinSetup_(p) {
  if (prop_('pinHash') && Date.now() > Number(prop_('resetUntil') || 0)) throw new Error('ตั้ง PIN ไว้แล้ว ถ้าลืมให้รัน resetPin ใน Apps Script');
  if (!validPin_(p.pin)) throw new Error('PIN ต้องเป็นตัวเลข 6 หลัก');
  var salt = Utilities.getUuid();
  put_({ pinSalt: salt, pinHash: hash_(p.pin, salt), fails: '0', lockUntil: '0', resetUntil: '0', tokens: '{}' });
  return { token: newToken_() };
}
function login_(p) {
  var now = Date.now(), lock = Number(prop_('lockUntil') || 0);
  if (!prop_('pinHash')) throw new Error('ยังไม่ได้ตั้ง PIN');
  if (now < lock) throw new Error('ใส่ PIN ผิดหลายครั้ง ลองใหม่ในอีก ' + Math.ceil((lock - now) / 6e4) + ' นาที');
  if (validPin_(p.pin) && hash_(p.pin, prop_('pinSalt')) === prop_('pinHash')) { put_({ fails: '0' }); return { token: newToken_() }; }
  var f = Number(prop_('fails') || 0) + 1;
  if (f >= MAX_FAILS) {
    put_({ fails: '0', lockUntil: String(now + LOCK_MIN * 6e4) });
    throw new Error('ใส่ PIN ผิด ' + MAX_FAILS + ' ครั้ง ล็อก ' + LOCK_MIN + ' นาที');
  }
  put_({ fails: String(f) });
  throw new Error('PIN ไม่ถูกต้อง (เหลือ ' + (MAX_FAILS - f) + ' ครั้ง)');
}
/** ลืม PIN: รันฟังก์ชันนี้จากหน้า Apps Script แล้วเปิดแอปตั้ง PIN ใหม่ภายใน 1 ชั่วโมง */
function resetPin() { put_({ resetUntil: String(Date.now() + 36e5), tokens: '{}', fails: '0', lockUntil: '0' }); }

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
/* จำว่าหัวคอลัมน์ของแท็บไหนตรวจแล้ว (1 ชั่วโมง) ตอนบันทึกจะได้ไม่ต้องอ่านหัวคอลัมน์ซ้ำทุกครั้ง */
var HDR_ = {};
function hdrOk_(key) {
  if (HDR_[key]) return true;
  try { if (CacheService.getScriptCache().get('hdr:' + SCHEMA + ':' + key)) { HDR_[key] = 1; return true; } } catch (e) { /* ข้าม */ }
  return false;
}
function hdrMark_(keys) {
  var o = {}; keys.forEach(function (k) { HDR_[k] = 1; o['hdr:' + SCHEMA + ':' + k] = '1'; });
  try { CacheService.getScriptCache().putAll(o, CACHE_SEC); } catch (e) { /* ข้าม */ }
}
function sheet_(key) {
  var def = TABLES[key], names = def.cols.map(colName_), sh = ss_().getSheetByName(def.sheet);
  if (!sh) { sh = ss_().insertSheet(def.sheet); header_(sh, names); hdrMark_([key]); return sh; }
  if (hdrOk_(key)) return sh;
  var have = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0] : [];
  if (have.slice(0, names.length).join('|') !== names.join('|')) header_(sh, names);
  hdrMark_([key]);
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
/* ---------- เลขรุ่นข้อมูล + แคชรายแท็บ: เปิดแอปโดยไม่ต้องอ่านทุกแท็บทุกครั้ง ----------
   ver  = เลขรุ่นของข้อมูลทั้งหมด เปลี่ยนทุกครั้งที่บันทึก แอปส่ง ver ที่ตัวเองมีมา ถ้าตรงกันตอบ same ทันที ไม่อ่านชีต
   tv   = เลขรุ่นของแต่ละแท็บ แท็บที่ไม่ถูกแก้ใช้ข้อมูลที่แคชไว้ (CacheService) อ่านชีตจริงเฉพาะแท็บที่เปลี่ยน
   การอ่านแบบเต็มกับการบันทึกใช้ล็อกเดียวกัน จึงไม่มีทางแคชข้อมูลครึ่ง ๆ กลาง ๆ */
function ver_() { return prop_('ver') || '0'; }
function tv_() { try { return JSON.parse(prop_('tv') || '{}') || {}; } catch (e) { return {}; } }
function bump_(keys) {                      // keys = แท็บที่ถูกแก้ / ไม่ส่ง = ถือว่าทุกแท็บเปลี่ยน
  var v = Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), tv = keys ? tv_() : { _: null };
  if (keys) keys.forEach(function (k) { tv[k] = v; }); else tv = { _: v };
  put_({ ver: v, tv: JSON.stringify(tv) });
  return v;
}
/** แก้ชีตด้วยมือ: เปลี่ยนเลขรุ่นของทุกแท็บ แอปจะโหลดข้อมูลใหม่เองในครั้งถัดไป */
function onEdit() { try { bump_(null); } catch (e) { /* บางบริบทไม่มีสิทธิ์: ข้ามได้ แอปยังอ่านชีตจริงเองวันละครั้ง */ } }
function ascii_(s) { return s.replace(/[\u007f-\uffff]/g, function (c) { return '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4); }); }
function cacheGetMany_(bases) {             // คืน { base: ข้อความ } เฉพาะรายการที่ได้ครบทุกก้อน
  var out = {};
  try {
    var c = CacheService.getScriptCache(), meta = c.getAll(bases.map(function (b) { return b + ':n'; })), keys = [], plan = {};
    bases.forEach(function (b) { var n = Number(meta[b + ':n'] || 0); if (!n) return; plan[b] = n; for (var i = 0; i < n; i++) keys.push(b + ':' + i); });
    if (!keys.length) return out;
    var got = c.getAll(keys);
    Object.keys(plan).forEach(function (b) {
      var parts = [];
      for (var i = 0; i < plan[b]; i++) { var v = got[b + ':' + i]; if (v == null) return; parts.push(v); }
      out[b] = parts.join('');
    });
  } catch (e) { /* แคชใช้ไม่ได้ก็อ่านชีตตามปกติ */ }
  return out;
}
function cachePutMany_(map) {               // ข้อความต้องเป็น ASCII ล้วน (ผ่าน ascii_ แล้ว) แบ่งก้อนละไม่เกิน 90KB
  try {
    var c = CacheService.getScriptCache(), o = {}, size = 0, metas = {}, any = false;
    var flush = function () { if (size) c.putAll(o, CACHE_SEC); o = {}; size = 0; };
    Object.keys(map).forEach(function (b) {
      var s = map[b], n = Math.max(1, Math.ceil(s.length / CHUNK));
      if (n > MAX_CHUNKS) return;
      for (var i = 0; i < n; i++) { var part = s.substr(i * CHUNK, CHUNK); if (size && size + part.length > 500000) flush(); o[b + ':' + i] = part; size += part.length || 1; }
      metas[b + ':n'] = String(n); any = true;
    });
    flush();
    if (any) c.putAll(metas, CACHE_SEC);
  } catch (e) { /* ข้าม */ }
}
function tableJson_(k) {
  var rows = readTable_(k);
  if (k !== 'settings') return ascii_(JSON.stringify(rows));
  var o = {};
  rows.forEach(function (r) { try { o[r.id] = JSON.parse(r.value); } catch (e) { o[r.id] = r.value; } });
  return ascii_(JSON.stringify(o));
}
function load_(p) {
  var v = ver_();
  if (!p.fresh && p.ver && p.ver === v) return { same: true, ver: v, schema: SCHEMA, ts: Date.now() };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    PC_ = null; v = ver_();                 // อ่านเลขรุ่นใหม่หลังได้ล็อก เผื่อมีการบันทึกที่เพิ่งจบ
    if (!p.fresh && p.ver && p.ver === v) return { same: true, ver: v, schema: SCHEMA, ts: Date.now() };
    var tv = tv_(), keys = Object.keys(TABLES), base = {}, have = {}, put = {}, read = [], parts = [];
    keys.forEach(function (k) { base[k] = 't:' + SCHEMA + ':' + k + ':' + (tv[k] || tv._ || '0'); });
    if (!p.fresh) have = cacheGetMany_(keys.map(function (k) { return base[k]; }));
    keys.forEach(function (k) {
      var s = have[base[k]];
      if (s == null) { s = tableJson_(k); put[base[k]] = s; read.push(k); }
      parts.push('"' + k + '":' + s);
    });
    if (read.length) { cachePutMany_(put); hdrMark_(read); }
    return { __raw: '{' + parts.join(',') + ',"ver":' + JSON.stringify(v) + ',"schema":' + SCHEMA + ',"ts":' + Date.now() + ',"read":' + read.length + '}' };
  } finally { lock.releaseLock(); }
}
/** วัดเวลาอ่านข้อมูล (ไม่เขียนลงชีต) ผลอยู่ในบันทึกการดำเนินการ มีแต่เวลาและจำนวนแถว ไม่มีเนื้อหา */
function bench() {
  var t0 = Date.now(), a = load_({ fresh: 1 }).__raw, t1 = Date.now(), b = load_({}).__raw, t2 = Date.now(), d = JSON.parse(a), cut = function (x) { return x.replace(/,"ts":.*$/, ''); };
  console.log(JSON.stringify({ readAllTabsMs: t1 - t0, fromCacheMs: t2 - t1, chars: a.length, sameContent: cut(a) === cut(b), tabsReadSecondTime: JSON.parse(b).read,
    rows: Object.keys(TABLES).map(function (k) { return k + ':' + (k === 'settings' ? Object.keys(d.settings).length : d[k].length); }).join(' ') }));
}
function save_(ops) {
  var lock = LockService.getScriptLock(), prev, v, touched = []; lock.waitLock(20000);
  try {
    var byT = {};
    PC_ = null; prev = ver_();
    ops.forEach(function (op) { if (op && TABLES[op.t] && op.id !== undefined && op.id !== '') (byT[op.t] = byT[op.t] || []).push(op); });
    try { Object.keys(byT).forEach(function (k) { touched.push(k); applyOps_(k, byT[k]); }); }
    finally { v = touched.length ? bump_(touched) : prev; }     // เขียนไปแล้วแม้บางส่วน ก็ต้องเปลี่ยนเลขรุ่นของแท็บนั้น
  } finally { lock.releaseLock(); }
  return { n: ops.length, ts: Date.now(), schema: SCHEMA, prev: prev, ver: v };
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
