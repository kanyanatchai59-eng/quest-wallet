/* เป้า 2027 — แอปวางแผนเป้าหมายรอบ 12 สัปดาห์
   หน้าแอปอยู่บน GitHub Pages ข้อมูลอยู่ใน Google Sheet ผ่าน Apps Script (config.js)
   ถ้า config.js ยังไม่มีลิงก์ API แอปจะทำงานโหมดในเครื่อง (localStorage)
   กติกาเงินอ่านรายการจาก Quest Wallet (../config.js) แบบอ่านอย่างเดียว แล้วคำนวณในเครื่อง */
(function () {
'use strict';

/* ---------- ตัวช่วย ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const p = String(s).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const monday = s => addDays(s, -((parse(s).getDay() + 6) % 7));
const TODAY = () => ymd(new Date());
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const trim = v => String(v == null ? '' : v).trim();
const fmtN = n => (Math.round(num(n) * 10) / 10).toLocaleString('en-US');
const pc = x => x == null ? '–' : Math.round(x * 100) + '%';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const DOW = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
const DOW_FULL = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const fmt = s => { const d = parse(s); return d.getDate() + ' ' + MON[d.getMonth()]; };
const fmtDur = m => { m = Math.round(num(m)); return m >= 60 ? Math.floor(m / 60) + ' ชม.' + (m % 60 ? ' ' + (m % 60) + ' นาที' : '') : m + ' นาที'; };
const clock = ms => { const x = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(x / 3600), m = Math.floor(x % 3600 / 60); return (h ? h + ':' + pad(m) : m) + ':' + pad(x % 60); };
const nowHM = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const hm = v => { const p = String(v || '').split(':'); return num(p[0]) * 60 + num(p[1]); };
const hmAdd = (v, n) => { const x = ((hm(v) + num(n)) % 1440 + 1440) % 1440; return pad(Math.floor(x / 60)) + ':' + pad(x % 60); };
const baht = n => (num(n) < 0 ? '−' : '') + '฿' + Math.abs(Math.round(num(n))).toLocaleString('en-US');
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const rawLS = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
const LS = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* พื้นที่เต็มหรือถูกปิด */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* ข้าม */ } }
};
const I = {
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11v12H9l-6-6zM12.5 9.5l5 5M17.5 9.5l-5 5"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.5"/></svg>'
};

/* ---------- ข้อมูลและการซิงก์ ---------- */
const K = { cache: 'gp.cache.v1', out: 'gp.outbox.v1', token: 'gp.token', drafts: 'gp.drafts.v1', dismiss: 'gp.dismiss.v1', mode: 'gp.mode', timer: 'gp.timer', srv: 'gp.srv', ver: 'gp.ver', full: 'gp.full', qw: 'gp.qw.token', qwc: 'gp.qw.cache.v1', qwu: 'gp.qw.url' };
const API = trim(window.GP_API_URL);
let QW_URL = trim(window.GP_QW_URL || window.QW_API_URL || LS.get(K.qwu));
/* ที่อยู่ API ของ Quest Wallet อ่านจากไฟล์ config ของ Quest Wallet เอง แบบไม่บล็อกการเปิดแอป แล้วจำไว้ในเครื่อง (ตรวจซ้ำวันละครั้ง) */
async function qwFind() {
  const seen = LS.get(K.qwu + '.at') || 0;
  if (QW_URL && Date.now() - seen < 864e5) return;
  try {
    const t = await fetch('../config.js?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : ''), m = /QW_API_URL\s*=\s*['"]([^'"]+)['"]/.exec(t);
    if (m && /^https:\/\/script\.google\.com\/macros\/|^http:\/\/localhost:/.test(m[1])) { QW_URL = m[1]; LS.set(K.qwu, QW_URL); LS.set(K.qwu + '.at', Date.now()); }
  } catch (e) { /* ออฟไลน์: ใช้ค่าที่จำไว้ */ }
}
const TABLES = ['goals', 'actions', 'logs', 'wins', 'progress', 'reviews', 'learn', 'milestones', 'bucket', 'tries', 'marks'];
const TABS = ['today', 'goals', 'review', 'learn', 'try'];
const NEED = 2;   // รุ่นโครงสร้างข้อมูลที่ฝั่ง Google Sheet ต้องรองรับ ถ้าฝั่งนั้นเก่ากว่า แอปจะพักการส่งไว้ในเครื่อง ไม่ส่งไปให้หาย
const blank = () => { const o = { settings: {} }; TABLES.forEach(t => { o[t] = []; }); return o; };
let S = blank(), OUT = [], IDX = null, TOKEN = '', READY = false, D = {}, SRV = 0, VER = '', TM = null, LG = null, MF = null, TRY = null, QW = null;
const setVer = v => { VER = v || ''; LS.set(K.ver, VER); };   // เลขรุ่นข้อมูลบน Sheet ที่ตรงกับข้อมูลในเครื่อง: ถ้ายังตรง เปิดแอปครั้งหน้าไม่ต้องโหลดใหม่
let TAB = 'today', lastTab = '', sheetOpen = false, renderPending = false;
let SHOW_RECS = false, RV_WS = null, RV_EDIT = null, RV_SEG = 'dash', W = null, PIN = null;

async function api(a, p) {
  const body = JSON.stringify({ a: a, p: Object.assign({ token: TOKEN }, p || {}) });
  let lastErr;
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch(API, { method: 'POST', body: body, redirect: 'follow', cache: 'no-store' });
      if (!r.ok) throw new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ (HTTP ' + r.status + ')');
      const j = await r.json();
      if (!j || !j.ok) { const e = new Error((j && j.e) || 'เซิร์ฟเวอร์ตอบกลับผิดรูปแบบ'); e.server = true; throw e; }
      return j.r;
    } catch (e) { lastErr = e; if (e.server || e.name !== 'TypeError') break; await new Promise(res => setTimeout(res, 800)); }
  }
  throw lastErr;
}

const Store = {
  sync: API ? 'ok' : 'local', busy: false, held: false, fresh: false, lastLoad: 0, timer: null,
  put(t, row) { const a = S[t], i = a.findIndex(r => r.id === row.id); if (i < 0) a.push(row); else a[i] = row; this._op({ t: t, id: row.id, row: row }); },
  del(t, id) { S[t] = S[t].filter(r => r.id !== id); this._op({ t: t, id: id, del: 1 }); },
  settings(patch) { Object.assign(S.settings, patch); Object.keys(patch).forEach(k => this._op({ t: 'settings', id: k, row: patch[k] })); },
  _op(op) {
    IDX = null;
    LS.set(K.cache, S);
    if (!API) { renderSync(); return; }
    OUT = OUT.filter(o => !(o.t === op.t && o.id === op.id)); OUT.push(op);
    LS.set(K.out, OUT); renderSync(); this.kick(700);
  },
  kick(ms) { clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), ms); },
  async flush() {
    if (!API || !TOKEN || this.busy || !OUT.length) return !OUT.length;
    this.busy = true; renderSync();
    const batch = OUT.slice(0, 200);
    try {
      if (SRV < NEED) { const st = await api('status', {}); SRV = num(st.schema) || 1; LS.set(K.srv, SRV); }
      if (SRV < NEED) { this.busy = false; this.held = true; softRender(); return false; }
      this.held = false;
      const r = await api('save', { ops: batch });
      OUT = OUT.filter(o => batch.indexOf(o) < 0); LS.set(K.out, OUT);
      if (r && r.ver && r.prev === VER) setVer(r.ver);      // ไม่มีเครื่องอื่นเขียนคั่น: ข้อมูลในเครื่องตรงกับ Sheet รุ่นใหม่
      this.sync = 'ok'; this.busy = false; renderSync();
      if (OUT.length) this.kick(100);
      return !OUT.length;
    } catch (e) {
      this.busy = false;
      if (e.message === 'auth') { needPin(); return false; }
      this.sync = 'offline'; renderSync(); this.kick(15000);
      return false;
    }
  },
  async load() {
    if (!API || !TOKEN || this.busy) return;
    if (OUT.length && !(await this.flush()) && !this.held) { READY = true; softRender(); return; }
    this.busy = true; renderSync();
    const lastFull = num(LS.get(K.full)), fresh = this.fresh || (lastFull > 0 && Date.now() - lastFull > 24 * 36e5); this.fresh = false;
    try {
      // ส่งเลขรุ่นที่มีไป ถ้า Sheet ไม่เปลี่ยน เซิร์ฟเวอร์ตอบ same ทันที / fresh = อ่านชีตจริงทุกแท็บ (กดซิงก์เอง หรือครบ 24 ชั่วโมง)
      const d = await api('load', fresh ? { fresh: 1 } : VER && LS.get(K.mode) === 'api' ? { ver: VER } : {});
      this.busy = false; this.sync = 'ok'; this.lastLoad = Date.now();
      SRV = num(d.schema) || 1; LS.set(K.srv, SRV); if (SRV >= NEED) this.held = false;
      if (d.same) { READY = true; softRender(); if (OUT.length) this.kick(100); qwKick(); return; }
      if (fresh || !lastFull) LS.set(K.full, Date.now());
      const firstApi = LS.get(K.mode) !== 'api'; LS.set(K.mode, 'api');
      if (firstApi && S.goals.length && !S.settings.demo) {
        // เครื่องนี้เคยใส่ข้อมูลไว้ก่อนเชื่อม Sheet: ยกเฉพาะแถวที่ Sheet ยังไม่มีขึ้นไป แล้วรวมกับของบน Sheet (ไม่ทับกัน)
        const merged = blank(), ss = d.settings || {};
        TABLES.forEach(t => {
          const srv = Array.isArray(d[t]) ? d[t] : [], have = {};
          srv.forEach(r => { have[r.id] = 1; });
          const mine = S[t].filter(r => !have[r.id]);
          mine.forEach(r => OUT.push({ t: t, id: r.id, row: r }));
          merged[t] = srv.concat(mine);
        });
        Object.keys(S.settings).forEach(k => { if (!(k in ss)) OUT.push({ t: 'settings', id: k, row: S.settings[k] }); });
        merged.settings = Object.assign({}, S.settings, ss);
        S = merged; IDX = null; LS.set(K.cache, S); LS.set(K.out, OUT); READY = true; softRender(); this.kick(100); qwKick(); return;
      }
      if (!OUT.length) {
        const n = blank(); TABLES.forEach(t => { n[t] = Array.isArray(d[t]) ? d[t] : []; }); n.settings = d.settings || {};
        S = n; IDX = null; LS.set(K.cache, S); setVer(d.ver);
      } else this.kick(100);
      READY = true; softRender(); qwKick();
    } catch (e) {
      this.busy = false;
      if (e.message === 'auth') return needPin();
      this.sync = 'offline'; READY = true; softRender();
    }
  }
};

/* ---------- PIN ---------- */
function needPin() { TOKEN = ''; LS.del(K.token); showPin(); }
async function showPin() {
  PIN = { mode: 'login', buf: '', first: '', msg: '', busy: true, err: false }; drawPin();
  try { const st = await api('status', {}); PIN.mode = st.hasPin ? 'login' : 'setup'; PIN.busy = false; }
  catch (e) { PIN.busy = false; PIN.err = true; PIN.msg = 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่'; }
  drawPin();
}
function drawPin() {
  const el = $('#pin'); if (!PIN) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  const title = { login: 'ใส่ PIN 6 หลัก', setup: 'ตั้ง PIN 6 หลักสำหรับแอปนี้', confirm: 'ใส่ PIN เดิมอีกครั้งเพื่อยืนยัน', qw: 'ใส่ PIN ของ Quest Wallet (คนละชุดกับแอปนี้ได้)' }[PIN.mode];
  el.innerHTML = `<div class="pinbox"><h2 class="num">${PIN.mode === 'qw' ? 'Quest <b>Wallet</b>' : 'เป้า <b>2027</b>'}</h2><p>${PIN.busy && !PIN.buf ? 'กำลังเชื่อมต่อ…' : title}</p>
    <div class="pindots" aria-label="ใส่แล้ว ${PIN.buf.length} จาก 6 หลัก">${[0, 1, 2, 3, 4, 5].map(i => `<i class="${i < PIN.buf.length ? 'on' : ''}"></i>`).join('')}</div>
    <p class="pinmsg" role="status">${esc(PIN.msg)}</p>
    <div class="pinpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, 'del'].map(k => k === '' ? '<span></span>' : `<button data-act="pinkey" data-k="${k}" ${PIN.busy || PIN.err ? 'disabled' : ''} aria-label="${k === 'del' ? 'ลบ' : k}">${k === 'del' ? I.back : k}</button>`).join('')}</div>
    ${PIN.err ? '<button class="btn" data-act="pinretry">ลองเชื่อมต่อใหม่</button>' : ''}${PIN.mode === 'qw' ? '<button class="btn ghost" data-act="pinx">ยกเลิก</button>' : ''}</div>`;
}
async function pinKey(k) {
  if (!PIN || PIN.busy || PIN.err) return;
  if (k === 'del') { PIN.buf = PIN.buf.slice(0, -1); return drawPin(); }
  if (PIN.buf.length >= 6) return;
  PIN.buf += k; PIN.msg = ''; drawPin();
  if (PIN.buf.length < 6) return;
  if (PIN.mode === 'qw') {
    PIN.busy = true; drawPin();
    try { await Qw.login(PIN.buf); PIN = null; drawPin(); toast('เชื่อม Quest Wallet แล้ว'); await Qw.refresh(true); if (MF) drawMoney(); }
    catch (e) { PIN.busy = false; PIN.buf = ''; PIN.msg = e.message || 'ไม่สำเร็จ ลองใหม่'; drawPin(); }
    return;
  }
  if (PIN.mode === 'setup') { PIN.first = PIN.buf; PIN.buf = ''; PIN.mode = 'confirm'; return drawPin(); }
  if (PIN.mode === 'confirm' && PIN.buf !== PIN.first) { PIN.mode = 'setup'; PIN.buf = ''; PIN.first = ''; PIN.msg = 'PIN สองครั้งไม่ตรงกัน ตั้งใหม่อีกครั้ง'; return drawPin(); }
  PIN.busy = true; drawPin();
  try {
    const r = await api(PIN.mode === 'login' ? 'login' : 'pinSetup', { pin: PIN.buf });
    TOKEN = r.token; LS.set(K.token, TOKEN); PIN = null; drawPin();
    if (LS.get(K.mode) !== 'api') { const c = LS.get(K.cache); if (c) S = Object.assign(blank(), c); IDX = null; }
    render(); Store.load();
  } catch (e) {
    PIN.busy = false; PIN.buf = '';
    if (PIN.mode === 'confirm') { PIN.mode = 'setup'; PIN.first = ''; }
    PIN.msg = e.message || 'ไม่สำเร็จ ลองใหม่'; drawPin();
  }
}

/* ---------- ตัวอ่านข้อมูล ---------- */
const cfg = () => Object.assign({ seasonStart: monday(TODAY()), maxActive: 3, identity: '', demo: '' }, S.settings);
function idx() {
  if (IDX) return IDX;
  const logs = new Map(), wins = new Map(), byAct = {};
  S.logs.forEach(l => {
    let day = logs.get(l.date); if (!day) logs.set(l.date, day = {});
    const e = day[l.actionId] || (day[l.actionId] = { mins: 0, n: 0, full: false, mini: false, at: '', rows: [] });
    e.n++; e.mins += num(l.mins); e.rows.push(l);
    if (l.level === 'full') e.full = true; else if (l.level === 'mini') e.mini = true;
    if (l.at && l.level !== 'time') e.at = l.at;
    (byAct[l.actionId] || (byAct[l.actionId] = [])).push(l);
  });
  S.wins.forEach(w => { if (!wins.has(w.date)) wins.set(w.date, []); wins.get(w.date).push(w); });
  return (IDX = { logs: logs, wins: wins, byAct: byAct, cur: {} });
}
const actOf = id => S.actions.find(a => a.id === id);
const kindOf = a => a.kind || 'check';
/* คะแนนของ action หนึ่งในวันหนึ่ง: 0–1 (จับเวลานับตามนาทีจริง แบบย่อ = ครึ่งคะแนน) */
function ptsOf(a, e) {
  if (!e) return 0;
  if (kindOf(a) === 'time') { const tg = num(a.mins), p = tg > 0 ? clamp(e.mins / tg, 0, 1) : (e.mins > 0 ? 1 : 0); return e.mini ? Math.max(p, 0.5) : p; }
  return e.full ? 1 : e.mini ? 0.5 : 0;
}
const wakeLevel = (a, at) => hm(at) <= hm(a.at || '05:50') + num(a.grace) ? 'full' : 'mini';
const doneOn = d => idx().logs.get(d) || {};
const winsOn = d => idx().wins.get(d) || [];
const goalOf = id => S.goals.find(g => g.id === id);
const goalsNow = mode => S.goals.filter(g => g.status === 'now' && (!mode || g.mode === mode)).sort((a, b) => num(a.rank) - num(b.rank));
const queue = () => S.goals.filter(g => g.status === 'queue').sort((a, b) => num(a.rank) - num(b.rank));
const actsOf = gid => S.actions.filter(a => a.goalId === gid && !a.archived);
const isScored = g => !!g && g.status === 'now' && (g.mode === 'active' || g.mode === 'routine');
const isCore = a => isScored(goalOf(a.goalId));
const scored = () => S.goals.filter(isScored).sort((a, b) => num(a.rank) - num(b.rank));
const hasNum = g => num(g.target) !== num(g.base);
/* ตัวเลขปัจจุบันของเป้า: กรอกเอง หรือให้แอปนับจากที่บันทึก (ชั่วโมง นาที จำนวนครั้ง) */
function goalCur(g) {
  if (!g.auto) return num(g.current);
  const c = idx().cur; if (g.id in c) return c[g.id];
  const from = g.startedAt || g.createdAt || ''; let m = 0, n = 0;
  S.logs.forEach(l => { if (l.goalId !== g.id || l.date < from) return; m += num(l.mins); if (l.level === 'full') n++; });
  return (c[g.id] = num(g.base) + (g.auto === 'hours' ? Math.round(m / 6) / 10 : g.auto === 'mins' ? m : n));
}
const countActs = d => S.actions.filter(a => kindOf(a) === 'count' && !a.archived && (a.createdAt || '') <= d && isCore(a));
function weekCount(a, ws) { const t = TODAY(); let n = 0; for (let i = 0; i < 7; i++) { const d = addDays(ws, i); if (d <= t && (doneOn(d)[a.id] || {}).full) n++; } return n; }
function lastNext(a) { const r = (idx().byAct[a.id] || []).filter(l => trim(l.next)).sort((x, y) => (x.date + x.id < y.date + y.id ? 1 : -1))[0]; return r ? trim(r.next) : ''; }
const hue = g => 'var(--c' + ((num(g.hue) % 5) + 1) + ')';
function dueOn(d) {
  const w = parse(d).getDay();
  return S.actions.filter(a => { if (a.archived || kindOf(a) === 'count' || (a.days || []).indexOf(w) < 0 || (a.createdAt || '') > d) return false; const g = goalOf(a.goalId); return !!g && g.status === 'now'; });
}
const movedOn = d => winsOn(d).length > 0 || Object.keys(doneOn(d)).length > 0;
function streak() { let d = TODAY(), n = 0; if (!movedOn(d)) d = addDays(d, -1); while (movedOn(d) && n < 999) { n++; d = addDays(d, -1); } return n; }
function seasonInfo() { const s = cfg().seasonStart, day = diffDays(s, TODAY()), week = Math.floor(day / 7) + 1; return { s: s, end: addDays(s, 83), day: day, week: week, over: week > 12, pre: day < 0 }; }
function weekStats(ws) {
  const memo = idx().wk || (idx().wk = {}); if (memo[ws]) return memo[ws];
  const t = TODAY(), we = addDays(ws, 6), out = { due: 0, pts: 0, full: 0, mini: 0, byGoal: {}, byAct: {}, moved: [], score: null };
  const G = id => out.byGoal[id] || (out.byGoal[id] = { due: 0, pts: 0 });
  const A = a => out.byAct[a.id] || (out.byAct[a.id] = { a: a, due: 0, pts: 0, mins: 0, n: 0, rates: [] });
  const add = (a, due, p) => { const g = G(a.goalId), x = A(a); out.due += due; g.due += due; x.due += due; out.pts += p; g.pts += p; x.pts += p; };
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    if (d > t) { out.moved.push(null); continue; }
    const done = doneOn(d);
    Object.keys(done).forEach(id => { const a = actOf(id); if (!a) return; const x = A(a); done[id].rows.forEach(l => { x.n++; x.mins += num(l.mins); if (num(l.rate)) x.rates.push(num(l.rate)); }); });
    dueOn(d).filter(isCore).forEach(a => {
      const p = ptsOf(a, done[a.id]);
      if (d === t && (kindOf(a) === 'time' ? p < 1 : p === 0)) return;     // ของวันนี้ที่ยังไม่จบ ยังไม่นับเป็นพลาด
      add(a, 1, p);
      if (p >= 1) out.full++; else if (p > 0) out.mini++;
    });
    out.moved.push(movedOn(d));
  }
  // แบบนับครั้งต่อสัปดาห์ (วันไหนก็ได้): สัปดาห์ที่ยังไม่จบ นับเป็นพลาดเฉพาะครั้งที่ทำไม่ทันแล้วจริง ๆ
  S.actions.forEach(a => {
    if (kindOf(a) !== 'count' || a.archived || !isCore(a)) return;
    const from = (a.createdAt || '') > ws ? a.createdAt : ws; if (from > we || from > t) return;
    const target = Math.min(Math.max(1, num(a.perWeek) || 1), diffDays(from, we) + 1), n = weekCount(a, ws);
    let due = target;
    if (we >= t) { const left = diffDays(t, we) + ((doneOn(t)[a.id] || {}).full ? 0 : 1); due = Math.min(target, n + Math.max(0, target - n - left)); }
    if (due > 0) add(a, due, Math.min(n, due));
    A(a).target = target; A(a).count = n;
  });
  if (out.due) out.score = out.pts / out.due;
  return (memo[ws] = out);
}
function goalPace(g) {
  const si = seasonInfo(), end = g.deadline && g.deadline < si.end && g.deadline >= si.s ? g.deadline : si.end;
  const total = Math.max(1, diffDays(si.s, end) + 1), el = clamp(diffDays(si.s, TODAY()) + 1, 0, total), expected = el / total;
  const span = num(g.target) - num(g.base), pct = span ? clamp((goalCur(g) - num(g.base)) / span, 0, 1.5) : 0;
  let status;
  const gap = expected - pct;
  if (g.type === 'stretch') { const proj = expected > 0 ? pct / expected : 1; status = proj < 0.4 && gap > 0.2 ? 'risk' : proj < 0.7 && gap > 0.08 ? 'warn' : 'good'; }   // ต้นซีซันยังไม่ตัดสินแรง
  else status = gap <= 0.1 ? 'good' : gap <= 0.25 ? 'warn' : 'risk';
  return { expected: expected, pct: pct, status: status };
}
const stretchOf = (b, p) => { const t = b + (p - b) * 1.4; return Number.isInteger(b) && Number.isInteger(p) ? Math.round(t) : Math.round(t * 10) / 10; };
const nextRank = () => S.goals.reduce((m, g) => Math.max(m, num(g.rank)), 0) + 1;
function freeHue(selfId) { const used = goalsNow().filter(g => g.id !== selfId).map(g => num(g.hue)); for (let i = 0; i < 5; i++) if (used.indexOf(i) < 0) return i; return used.length % 5; }

/* ---------- Quest Wallet: อ่านอย่างเดียว เพื่อคิดกติกาเงิน ----------
   แอปนี้ไม่เขียนอะไรลง Quest Wallet และไม่เก็บรายการเงินดิบไว้ เก็บเฉพาะยอดรวมรายวันของกติกาที่ตั้งไว้ */
const money = () => cfg().money || {};
const payDay = () => num(money().payDay);          // 0 = เงินเดือนออกวันสิ้นเดือน, 1–28 = วันที่
const lastDom = (y, m) => new Date(y, m + 1, 0).getDate();
function cycleStart(d, pd) {
  const x = parse(d), y = x.getFullYear(), m = x.getMonth(), day = x.getDate();
  if (!pd) return day === lastDom(y, m) ? d : ymd(new Date(y, m, 0));
  return day >= pd ? ymd(new Date(y, m, pd)) : ymd(new Date(y, m - 1, pd));
}
const cycleNext = (s, pd) => { const x = parse(s); return pd ? ymd(new Date(x.getFullYear(), x.getMonth() + 1, pd)) : ymd(new Date(x.getFullYear(), x.getMonth() + 2, 0)); };
const cyclePrev = (s, pd) => { const x = parse(s); return pd ? ymd(new Date(x.getFullYear(), x.getMonth() - 1, pd)) : ymd(new Date(x.getFullYear(), x.getMonth(), 0)); };
const yes = v => v === true || /^(true|1)$/i.test(String(v)), bySort = (a, b) => num(a.sort) - num(b.sort);
const sumIn = (mp, s, e) => Object.keys(mp).reduce((t, d) => d >= s && d <= e ? t + mp[d] : t, 0);
const RULE_V = 2, moneySig = () => 'r' + RULE_V + '|' + JSON.stringify(money());
const Qw = {
  busy: false, err: '', raw: null, at: 0, ver: '',
  token() { return LS.get(K.qw) || rawLS('qw_token'); },
  on() { return !!QW_URL && !!this.token(); },
  ready() { return this.on() && this.err !== 'auth'; },
  async call(a, p) {
    const r = await fetch(QW_URL, { method: 'POST', body: JSON.stringify({ a: a, p: JSON.stringify(p || {}) }), redirect: 'follow', cache: 'no-store' });
    if (!r.ok) throw new Error('เชื่อมต่อ Quest Wallet ไม่สำเร็จ (HTTP ' + r.status + ')');
    const j = await r.json();
    if (!j || !j.ok) throw new Error(String((j && j.e) || 'Quest Wallet ตอบกลับผิดรูปแบบ').replace(/^.*Error:\s*/, ''));
    let o = j.r; if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { /* ข้อความธรรมดา */ } }
    return o && o.__env === 1 ? o.out : o;
  },
  async login(pin) { const r = await this.call('login', { pin: pin }); if (!r || !r.token) throw new Error('เข้า Quest Wallet ไม่สำเร็จ'); LS.set(K.qw, r.token); this.err = ''; },
  unlink() { LS.del(K.qw); LS.del(K.qwc); QW = null; this.raw = null; this.err = ''; this.at = 0; this.ver = ''; },
  async refresh(force) {
    if (!this.on() || this.busy) return;
    if (!force && this.at && Date.now() - this.at < 5 * 60e3) return;
    this.busy = true; softRender();
    try {
      // ถ้ามียอดที่คิดไว้แล้วและกติกาไม่เปลี่ยน ถามแค่ว่า Quest Wallet มีรายการใหม่ไหม (ตอบ same = ไม่ต้องดึงทั้งก้อน)
      const inc = !!(QW && QW.ver && QW.sig === moneySig());
      let d = await this.call('bootstrap', inc ? { ver: QW.ver, __t: this.token() } : { full: true, __t: this.token() });
      if (inc && d && d.same) { this.at = QW.at = Date.now(); LS.set(K.qwc, QW); this.err = ''; this.busy = false; softRender(); if (MF && sheetOpen) { collectMoney(); drawMoney(); } return; }
      if (inc && (!d || !Array.isArray(d.Transactions))) d = await this.call('bootstrap', { full: true, __t: this.token() });
      if (!d || !Array.isArray(d.Transactions)) throw new Error('อ่านข้อมูล Quest Wallet ไม่ได้');
      this.ver = d.ver == null ? '' : d.ver;
      this.raw = {
        tx: d.Transactions.map(x => [String(x.date || '').slice(0, 10), String(x.type || ''), num(x.amount), String(x.walletId || ''), String(x.toWalletId || ''), String(x.categoryId || '')]).filter(x => /^\d{4}-\d\d-\d\d$/.test(x[0])),
        cats: (d.Categories || []).filter(c => c && c.id && String(c.kind || c.type || 'expense') !== 'income' && !yes(c.archived)).sort(bySort).map(c => ({ id: String(c.id), name: String(c.name || c.id), group: String(c.group || '') })),
        wallets: (d.Wallets || []).filter(w => w && w.id && !yes(w.archived)).sort(bySort).map(w => ({ id: String(w.id), name: String(w.name || w.id) }))
      };
      this.at = Date.now(); this.err = ''; this.derive();
    } catch (e) {
      if (/AUTH_REQUIRED/.test(e.message)) { LS.del(K.qw); this.err = 'auth'; } else this.err = e.message || 'เชื่อมต่อไม่ได้';
    }
    this.busy = false; softRender(); if (MF && sheetOpen) { collectMoney(); drawMoney(); }
  },
  derive() {
    const R = this.raw; if (!R) return;
    const m = money(), out = { at: this.at, ver: this.ver, sig: moneySig(), cats: R.cats, wallets: R.wallets, food: {}, save: {}, bill: {} };
    const fc = m.food && m.food.on ? (m.food.cats || []) : [], pots = (m.save || []).filter(p => p.walletId && !p.manual), bl = m.bill && m.bill.on ? m.bill : null, ba = bl ? num(bl.amount) : 0;
    R.tx.forEach(x => {
      const d = x[0], ty = x[1], amt = x[2];
      if (ty === 'expense') {
        if (fc.indexOf(x[5]) >= 0) out.food[d] = (out.food[d] || 0) + amt;
        if (ba > 0 && Math.abs(amt - ba) < 1 && (!(bl.cats || []).length || bl.cats.indexOf(x[5]) >= 0)) out.bill[d] = (out.bill[d] || 0) + 1;
      }
      pots.forEach(p => { if (ty === 'transfer' && x[4] === p.walletId && x[3] !== p.walletId) { const o = out.save[p.id] || (out.save[p.id] = {}); o[d] = (o[d] || 0) + amt; } });
    });
    QW = out; LS.set(K.qwc, QW);
  }
};
/* ค่ากินรายวัน: วันที่ไม่มีรายการใน Quest Wallet ไม่นับว่าผ่านและไม่นับเป็นเงินที่ประหยัดได้ */
function foodStat() {
  const f = money().food; if (!f || !f.on || !(num(f.limit) > 0)) return null;
  const lim = num(f.limit), t = TODAY(), mp = (QW && QW.food) || {}, st = money().start || '', cs = cycleStart(t, payDay()), from = st > cs ? st : cs;
  const spent = mp[t] || 0, y = addDays(t, -1), o = { lim: lim, spent: spent, left: lim - spent, pct: spent / lim, state: spent > lim ? 'risk' : spent >= lim * 0.8 ? 'warn' : 'good', saved: 0, over: 0, pass: 0, fail: 0, none: 0, streak: 0, from: from, yNone: y >= from && !mp[y], days: [] };
  for (let d = from; d < t; d = addDays(d, 1)) { const a = mp[d]; if (!a) { o.none++; continue; } if (a <= lim) { o.pass++; o.saved += lim - a; } else { o.fail++; o.over += a - lim; } }
  for (let d = y, i = 0, gap = 0; i < 400 && d >= st; d = addDays(d, -1), i++) { const a = mp[d]; if (!a) { if (++gap > 3) break; continue; } if (a > lim) break; o.streak++; gap = 0; }
  for (let i = 6; i >= 0; i--) { const d = addDays(t, -i), a = mp[d]; o.days.push({ d: d, a: a || 0, s: !a ? 'none' : a > lim ? 'fail' : 'pass' }); }
  return o;
}
/* เงินเก็บแต่ละก้อน: ครบ/ไม่ครบต่อรอบเงินเดือน ยอดสะสม และจำนวนรอบติดที่เก็บครบ */
function potStats() {
  const pd = payDay(), t = TODAY(), st = money().start || '';
  return (money().save || []).filter(p => trim(p.name) && num(p.amount) > 0).map(p => {
    const mp = (QW && QW.save && QW.save[p.id]) || {}, amt = num(p.amount), man = !!p.manual, mk = 'pot.' + p.id;
    const cyc = s => { const e = addDays(cycleNext(s, pd), -1), got = man ? (markOf(mk, s) === 'yes' ? amt : 0) : sumIn(mp, s, e); return { s: s, e: e, got: got, done: got >= amt }; };
    const s0 = cycleStart(t, pd), cur = cyc(s0), hist = []; let x = s0, streak = 0;
    for (let i = 0; i < 6; i++) { if (x < cycleStart(st || x, pd)) break; hist.unshift(cyc(x)); x = cyclePrev(x, pd); }
    for (let y = cur.done ? s0 : cyclePrev(s0, pd), i = 0; i < 240 && cyc(y).done; y = cyclePrev(y, pd), i++) streak++;
    const total = man ? amt * S.marks.filter(r => r.key === mk && r.value === 'yes' && (!st || r.period >= cycleStart(st, pd))).length : Object.keys(mp).reduce((a, d) => d >= st ? a + mp[d] : a, 0);
    return { p: p, amt: amt, cur: cur, hist: hist, streak: streak, total: total, linked: man || !!p.walletId, manual: man };
  });
}
/* ค่างวด: รายการจ่ายครั้งที่ k (ยอดตรงกับค่างวด) นับเป็นของงวดที่ k เรียงตามวันครบกำหนด */
function billStat() {
  const b = money().bill; if (!b || !b.on || !(num(b.amount) > 0)) return null;
  const t = TODAY(), st = money().start || t, day = clamp(num(b.day) || 1, 1, 31), mp = (QW && QW.bill) || {}, pays = [], dues = [];
  const dueOf = (y, m) => ymd(new Date(y, m, Math.min(day, lastDom(y, m))));
  Object.keys(mp).sort().forEach(d => { if (d >= st) for (let i = 0; i < mp[d]; i++) pays.push(d); });
  const x = parse(st); let y = x.getFullYear(), m = x.getMonth(); if (dueOf(y, m) < st) m++;
  for (let i = 0; i < 240; i++) { const due = dueOf(y, m + i); if (due > addDays(t, 45) && i >= pays.length) break; dues.push({ due: due, key: due.slice(0, 7), paidOn: pays[i] || '', onTime: !!pays[i] && pays[i] <= due }); }
  const next = dues.find(d => !d.paidOn) || null, paid = dues.filter(d => d.paidOn), last = paid[paid.length - 1] || null;
  let streak = 0; for (let i = paid.length - 1; i >= 0 && paid[i].onTime; i--) streak++;
  const o = { b: b, amt: num(b.amount), dues: dues, next: next, last: last, streak: streak, left: next ? diffDays(t, next.due) : null };
  o.show = !!next && o.left <= (num(b.remind) || 0);                       // เข้าช่วงเตือน หรือเลยกำหนดแล้ว
  o.setAside = !!next && cycleStart(next.due, payDay()) <= t && !markOf('bill.set', next.key);
  o.askSelf = !!last && diffDays(last.paidOn, t) <= 21 && !markOf('bill.self', last.key) ? last : null;
  return o;
}
const markOf = (key, period) => { const r = S.marks.find(x => x.id === key + '_' + period); return r ? r.value : ''; };
const setMark = (key, period, value) => Store.put('marks', { id: key + '_' + period, key: key, period: period, value: value, at: TODAY() });
const qwKick = () => { if (hasMoney() && Qw.on()) Qw.refresh(!QW || QW.sig !== moneySig()); };
const hasMoney = () => { const m = money(); return !!((m.food && m.food.on) || (m.bill && m.bill.on) || (m.save || []).some(p => trim(p.name) && num(p.amount) > 0)); };
const cycleLabel = s => fmt(s) + ' – ' + fmt(addDays(cycleNext(s, payDay()), -1));
function moneyToday() {
  if (!hasMoney()) return '';
  let h = `<div class="sec-h"><h2>เงินวันนี้</h2>${Qw.ready() ? `<button class="btn ghost sm" data-act="qwsync" ${Qw.busy ? 'disabled' : ''}>${Qw.busy ? 'กำลังอ่าน…' : 'อัปเดต'}</button>` : ''}</div><div class="card col money">`;
  if (!Qw.ready()) return h + `<p class="hint">${Qw.err === 'auth' ? 'Quest Wallet ขอ PIN ใหม่ ตัวเลขด้านล่างจึงยังไม่อัปเดต' : 'ยังไม่ได้เชื่อม Quest Wallet ตัวเลขเงินจึงยังไม่ขึ้น'}</p><button class="btn pri" data-act="qwpin">เชื่อม Quest Wallet</button></div>`;
  if (!QW) return h + `<p class="hint">${Qw.busy ? 'กำลังอ่านข้อมูลจาก Quest Wallet…' : 'ยังอ่านข้อมูลจาก Quest Wallet ไม่ได้' + (Qw.err ? ' (' + esc(Qw.err) + ')' : '')}</p></div>`;
  const f = foodStat(), b = billStat(), pots = potStats(), rows = [];
  if (f && !(money().food.cats || []).length) rows.push('<div class="m-row"><small class="t-warn">ยังไม่ได้เลือกหมวดใน Quest Wallet ที่นับเป็นค่ากิน</small><div class="row"><button class="btn sm" data-act="money">เลือกหมวด</button></div></div>');
  else if (f) rows.push(`<div class="m-row"><div class="m-top"><span>ค่ากินวันนี้</span><b class="num t-${f.state}">${f.left >= 0 ? 'เหลือ ' + baht(f.left) : 'เกิน ' + baht(-f.left)}</b></div>
    <span class="bar thin b-${f.state}" style="--p:${Math.min(100, Math.round(f.pct * 100))}"><i class="fill"></i><i class="l80"></i></span>
    <small>ใช้ไป ${baht(f.spent)} จาก ${baht(f.lim)}${f.state === 'warn' ? ' · ถึง 80% ของงบแล้ว' : f.state === 'risk' ? ' · วันนี้ไม่ผ่าน' : ''} · ไม่เกินงบติดกัน ${f.streak} วัน</small></div>`);
  if (b && b.next && (b.show || b.setAside)) {
    const late = b.left < 0, nm = esc(b.b.name || 'ค่างวด');
    rows.push(`<div class="m-row"><div class="m-top"><span>${nm} ${baht(b.amt)}</span>${b.show ? `<span class="chip ${late ? 'risk' : b.left === 0 ? 'warn' : 'info'}">${late ? 'เลยกำหนด ' + (-b.left) + ' วัน' : b.left === 0 ? 'ครบกำหนดวันนี้' : 'อีก ' + b.left + ' วัน'}</span>` : ''}</div>
      <small>ครบกำหนด ${fmt(b.next.due)} · จะหายเองเมื่อ Quest Wallet มีรายการจ่ายยอดนี้</small>${b.setAside ? `<div class="row"><small>เงินเดือนออกแล้ว กันเงินก้อนนี้ไว้หรือยัง</small><button class="btn sm" data-act="mark" data-k="bill.set" data-p="${b.next.key}" data-v="yes">กันไว้แล้ว</button></div>` : markOf('bill.set', b.next.key) ? '<small class="t-good">กันเงินไว้แล้ว</small>' : ''}</div>`);
  }
  if (b && b.askSelf) rows.push(`<div class="m-row"><div class="m-top"><span>${esc(b.b.name || 'ค่างวด')} งวด ${fmt(b.askSelf.due)}</span><span class="chip ${b.askSelf.onTime ? 'good' : 'warn'}">${b.askSelf.onTime ? 'จ่ายตรงเวลา' : 'จ่ายช้า'}</span></div><small>จ่ายเมื่อ ${fmt(b.askSelf.paidOn)} งวดนี้จ่ายด้วยเงินตัวเองทั้งก้อนไหม</small>
    <div class="row"><button class="btn sm" data-act="mark" data-k="bill.self" data-p="${b.askSelf.key}" data-v="yes">จ่ายเองทั้งก้อน</button><button class="btn sm" data-act="mark" data-k="bill.self" data-p="${b.askSelf.key}" data-v="no">มีคนช่วย</button></div></div>`);
  pots.filter(x => !x.cur.done).forEach(x => rows.push(x.manual
    ? `<div class="m-row"><div class="m-top"><span>${esc(x.p.name)}</span><b class="num">${baht(x.amt)}</b></div><div class="row"><small>รอบ ${cycleLabel(x.cur.s)} กันเงินก้อนนี้ไว้หรือยัง</small><button class="btn sm" data-act="mark" data-k="pot.${esc(x.p.id)}" data-p="${x.cur.s}" data-v="yes">กันไว้แล้ว</button></div></div>`
    : `<div class="m-row"><div class="m-top"><span>${esc(x.p.name)}</span><b class="num">${baht(x.cur.got)} / ${baht(x.amt)}</b></div><small>${x.linked ? 'รอบ ' + cycleLabel(x.cur.s) + ' ยังเก็บไม่ครบ' : 'ยังไม่ได้เลือกกระเป๋าใน Quest Wallet'}</small></div>`));
  if (!rows.length) rows.push('<p class="hint">รอบนี้เก็บครบแล้ว และยังไม่ถึงช่วงเตือนค่างวด</p>');
  return h + rows.join('') + `<small class="hint">จาก Quest Wallet ${QW.at ? 'เมื่อ ' + pad(new Date(QW.at).getHours()) + ':' + pad(new Date(QW.at).getMinutes()) + ' น.' : ''}${Qw.err && Qw.err !== 'auth' ? ' · อัปเดตล่าสุดไม่สำเร็จ' : ''}</small></div>`;
}
function moneyCards() {
  let h = `<div class="sec-h"><h2>กติกาเงิน</h2><button class="btn ghost sm" data-act="money">${hasMoney() ? 'ตั้งค่า' : 'ตั้งกติกา'}</button></div>`;
  if (!hasMoney()) return h + '<div class="card hint">ค่ากินต่อวัน เงินเก็บรายเดือน และค่างวด ดึงตัวเลขจาก Quest Wallet ให้เอง</div>';
  if (!Qw.ready() || !QW) return h + `<div class="card col"><p class="hint">${Qw.ready() ? (Qw.busy ? 'กำลังอ่านข้อมูลจาก Quest Wallet…' : 'ยังอ่านข้อมูลจาก Quest Wallet ไม่ได้') : 'ยังไม่ได้เชื่อม Quest Wallet'}</p>${Qw.ready() ? '' : '<button class="btn pri" data-act="qwpin">เชื่อม Quest Wallet</button>'}</div>`;
  const f = foodStat(), b = billStat(), dot = (c, t) => `<i class="${c}" title="${esc(t)}"></i>`;
  if (f) h += `<div class="card col"><div class="goal-h"><b>ค่ากินไม่เกิน ${baht(f.lim)} ต่อวัน</b><span class="chip ${f.state === 'risk' ? 'risk' : 'good'}">${f.state === 'risk' ? 'วันนี้เกิน' : 'วันนี้ยังอยู่ในงบ'}</span></div>
    <div class="stats"><div><b class="num">${f.streak}</b><span>วันติดที่ไม่เกินงบ</span></div><div><b class="num">${baht(f.saved)}</b><span>ประหยัดได้รอบนี้</span></div><div><b class="num">${f.pass}/${f.pass + f.fail}</b><span>วันที่ผ่าน</span></div></div>
    <div class="mdots">${f.days.map(x => `<span>${dot(x.s, fmt(x.d) + ' ' + baht(x.a))}${DOW[parse(x.d).getDay()]}</span>`).join('')}</div>
    <small class="hint">รอบ ${cycleLabel(cycleStart(TODAY(), payDay()))}${f.over ? ' · เกินงบรวม ' + baht(f.over) : ''}${f.none ? ' · ไม่มีรายการ ' + f.none + ' วัน (ไม่นับว่าผ่าน)' : ''}</small></div>`;
  potStats().forEach(x => { h += `<div class="card col"><div class="goal-h"><b>${esc(x.p.name)} ${baht(x.amt)} ต่อรอบ</b><span class="chip ${x.cur.done ? 'good' : 'plain'}">${x.cur.done ? 'รอบนี้ครบ' : 'รอบนี้ยังไม่ครบ'}</span></div>
    <div class="stats"><div><b class="num">${baht(x.total)}</b><span>สะสมตั้งแต่เริ่ม</span></div><div><b class="num">${x.streak}</b><span>รอบติดที่เก็บครบ</span></div><div><b class="num">${baht(x.cur.got)}</b><span>รอบนี้</span></div></div>
    <div class="mdots">${x.hist.map(c => `<span>${dot(c.done ? 'pass' : c.s === x.cur.s || c.s < (money().start || '') ? 'none' : 'fail', cycleLabel(c.s) + ' ' + baht(c.got))}${MON[parse(addDays(c.s, 1)).getMonth()]}</span>`).join('')}</div>
    ${x.manual ? `<div class="row"><small class="hint">ไม่มีกระเป๋าแยกใน Quest Wallet ยืนยันเองทุกรอบ</small><button class="btn sm" data-act="mark" data-k="pot.${esc(x.p.id)}" data-p="${x.cur.s}" data-v="${x.cur.done ? '' : 'yes'}">${x.cur.done ? 'ยกเลิกของรอบนี้' : 'กันไว้แล้ว'}</button></div>`
      : x.linked ? `<small class="hint">นับเฉพาะเงินที่โอนจากกระเป๋าอื่นเข้า “${esc(((QW.wallets || []).find(w => w.id === x.p.walletId) || {}).name || x.p.walletId)}”</small>` : '<small class="t-warn">ยังไม่ได้เลือกกระเป๋าใน Quest Wallet</small>'}</div>`; });
  if (b) { const nm = esc(b.b.name || 'ค่างวด'), recent = b.dues.filter(d => d.paidOn || d.due <= TODAY()).slice(-6), self = b.dues.filter(d => markOf('bill.self', d.key) === 'yes').length, answered = b.dues.filter(d => markOf('bill.self', d.key)).length;
    h += `<div class="card col"><div class="goal-h"><b>${nm} ${baht(b.amt)} ทุกวันที่ ${num(b.b.day)}</b>${b.next ? `<span class="chip ${b.left < 0 ? 'risk' : b.left <= (num(b.b.remind) || 0) ? 'warn' : 'plain'}">${b.left < 0 ? 'เลยกำหนด' : 'งวดถัดไป ' + fmt(b.next.due)}</span>` : ''}</div>
    <div class="stats"><div><b class="num">${b.streak}</b><span>งวดติดที่จ่ายตรงเวลา</span></div><div><b class="num">${answered ? self + '/' + answered : '–'}</b><span>งวดที่จ่ายเองทั้งก้อน</span></div><div><b class="num">${b.dues.filter(d => d.paidOn).length}</b><span>งวดที่จ่ายแล้ว</span></div></div>
    ${recent.length ? `<div class="mdots">${recent.map(d => `<span>${dot(d.paidOn ? (d.onTime ? 'pass' : 'late') : 'fail', fmt(d.due) + (d.paidOn ? ' จ่าย ' + fmt(d.paidOn) : ' ยังไม่จ่าย'))}${MON[parse(d.due).getMonth()]}</span>`).join('')}</div>` : ''}</div>`; }
  return h;
}
function openMoney() {
  const m = clone(money()), pd = num(m.payDay);
  MF = { payDay: pd, start: m.start || cycleStart(TODAY(), pd), food: Object.assign({ on: false, limit: '', cats: [] }, m.food || {}), save: m.save && m.save.length ? m.save : [{ id: uid('p'), name: '', amount: '', walletId: '' }], bill: Object.assign({ on: false, name: '', amount: '', day: 20, remind: 3, cats: [] }, m.bill || {}) };
  openSheet(''); drawMoney(); Qw.refresh();
}
function drawMoney() {
  if (!MF) return;
  const c = $('#sheet-card'), keep = c.scrollTop, cats = QW ? QW.cats : [], wallets = QW ? QW.wallets : [], groups = [];
  cats.forEach(x => { if (groups.indexOf(x.group) < 0) groups.push(x.group); });
  const conn = !QW_URL ? '<p class="hint">ยังไม่พบที่อยู่ของ Quest Wallet</p>' : Qw.ready()
    ? `<div class="row"><span class="chip good">เชื่อม Quest Wallet แล้ว</span>${Qw.busy ? '<span class="hint">กำลังอ่าน…</span>' : ''}<button type="button" class="btn sm" data-act="qwsync">อัปเดต</button><button type="button" class="btn sm" data-act="qwunlink">เลิกเชื่อมเครื่องนี้</button></div>${Qw.err ? `<p class="hint">อ่านล่าสุดไม่สำเร็จ: ${esc(Qw.err)}</p>` : ''}`
    : `<p class="hint">แอปจะอ่านรายการจาก Quest Wallet มาคิดให้ ไม่เขียนอะไรกลับไป ใส่ PIN ของ Quest Wallet หนึ่งครั้งต่อเครื่อง</p><button type="button" class="btn pri" data-act="qwpin">เชื่อม Quest Wallet</button>`;
  const catBox = (name, sel) => cats.length ? groups.map(g => `<fieldset class="cats"><legend>${esc(g || 'อื่น ๆ')}</legend>${cats.filter(x => x.group === g).map(x => `<label class="check"><input type="checkbox" name="${name}" value="${esc(x.id)}" ${sel.indexOf(x.id) >= 0 ? 'checked' : ''}>${esc(x.name)}</label>`).join('')}</fieldset>`).join('') : '<p class="hint">เชื่อม Quest Wallet ก่อน แล้วรายชื่อหมวดจะขึ้นให้เลือก</p>';
  $('#sheet-body').innerHTML = `<div class="sheet-h"><h2>กติกาเงิน</h2><button class="icon-btn" data-act="close" aria-label="ปิด">${I.x}</button></div>${conn}
    <form class="col" data-form="money">
    <div class="grid2"><label class="f">เงินเดือนออก<select id="m-pay"><option value="0"${!MF.payDay ? ' selected' : ''}>วันสิ้นเดือน</option>${Array.from({ length: 28 }, (_, i) => `<option value="${i + 1}"${MF.payDay === i + 1 ? ' selected' : ''}>วันที่ ${i + 1}</option>`).join('')}</select></label>
      <label class="f">เริ่มนับตั้งแต่<input type="date" id="m-start" value="${esc(MF.start)}"></label></div>
    <div class="act-edit"><label class="check"><input type="checkbox" id="m-food-on" ${MF.food.on ? 'checked' : ''}>ค่ากินไม่เกินต่อวัน</label>
      <label class="f">งบต่อวัน (บาท)<input type="number" id="m-food-limit" inputmode="decimal" min="0" step="any" value="${esc(MF.food.limit)}"></label>
      <div class="f"><span>หมวดใน Quest Wallet ที่นับเป็นค่ากิน</span>${catBox('m-food-cat', MF.food.cats || [])}</div></div>
    ${MF.save.map((p, i) => `<div class="act-edit" data-pot="${i}"><label class="f">เงินเก็บก้อนที่ ${i + 1}<input type="text" class="mp-name" maxlength="40" value="${esc(p.name)}" placeholder="เช่น เงินฉุกเฉิน" autocomplete="off"></label>
      <div class="grid2"><label class="f">ต่อรอบเงินเดือน (บาท)<input type="number" class="mp-amt" inputmode="decimal" min="0" step="any" value="${esc(p.amount)}"></label>
      <label class="f">กระเป๋าที่โอนเข้า<select class="mp-wallet"><option value="">${wallets.length ? 'เลือกกระเป๋า' : 'เชื่อม Quest Wallet ก่อน'}</option><option value="-"${p.manual ? ' selected' : ''}>ไม่มีกระเป๋าแยก ติ๊กเองทุกรอบ</option>${wallets.map(w => `<option value="${esc(w.id)}"${!p.manual && w.id === p.walletId ? ' selected' : ''}>${esc(w.name)}</option>`).join('')}</select></label></div>
      ${MF.save.length > 1 ? `<button type="button" class="btn sm ghost danger" data-act="mpdel" data-i="${i}">ลบก้อนนี้</button>` : ''}</div>`).join('')}
    <p class="hint">เงินเก็บนับเฉพาะเงินที่โอนจากกระเป๋าอื่นเข้ากระเป๋าที่เลือก รายรับและการโอนภายในกระเป๋าเดียวกันไม่นับ ถ้าเงินก้อนนั้นอยู่ในบัญชีเดียวกับเงินเดือน ให้เลือก “ไม่มีกระเป๋าแยก ติ๊กเองทุกรอบ”</p>
    <button type="button" class="btn sm" data-act="mpadd">เพิ่มเงินเก็บอีกก้อน</button>
    <div class="act-edit"><label class="check"><input type="checkbox" id="m-bill-on" ${MF.bill.on ? 'checked' : ''}>ค่างวดที่ต้องจ่ายทุกเดือน</label>
      <label class="f">ชื่อ<input type="text" id="m-bill-name" maxlength="40" value="${esc(MF.bill.name)}" placeholder="เช่น ค่างวดรถ" autocomplete="off"></label>
      <div class="grid2"><label class="f">ยอดต่องวด (บาท)<input type="number" id="m-bill-amt" inputmode="decimal" min="0" step="any" value="${esc(MF.bill.amount)}"></label>
      <label class="f">ครบกำหนดวันที่<input type="number" id="m-bill-day" inputmode="numeric" min="1" max="31" step="1" value="${esc(MF.bill.day)}"></label></div>
      <label class="f">เตือนล่วงหน้ากี่วัน<input type="number" id="m-bill-remind" inputmode="numeric" min="0" max="15" step="1" value="${esc(MF.bill.remind)}"></label>
      <p class="hint">แอปนับว่าจ่ายแล้วเมื่อ Quest Wallet มีรายจ่ายยอดเท่ากับค่างวดพอดี</p>
      <details class="reread"><summary>นับเฉพาะบางหมวด (ไม่บังคับ)</summary>${catBox('m-bill-cat', MF.bill.cats || [])}</details></div>
    <button class="btn pri">บันทึกกติกาเงิน</button></form>`;
  c.scrollTop = keep;
}
function collectMoney() {
  if (!MF || !$('#m-pay')) return;
  const vals = n => Array.from(document.querySelectorAll('input[name="' + n + '"]:checked')).map(e => e.value), has = n => !!document.querySelector('input[name="' + n + '"]');
  MF.payDay = num($('#m-pay').value); MF.start = $('#m-start').value || MF.start;
  MF.food.on = $('#m-food-on').checked; MF.food.limit = $('#m-food-limit').value; if (has('m-food-cat')) MF.food.cats = vals('m-food-cat');
  document.querySelectorAll('[data-pot]').forEach(el => { const p = MF.save[+el.dataset.pot]; if (!p) return; p.name = $('.mp-name', el).value; p.amount = $('.mp-amt', el).value; const w = $('.mp-wallet', el); p.manual = w.value === '-'; if (p.manual) p.walletId = ''; else if (w.options.length > 2 || !p.walletId) p.walletId = w.value; });
  MF.bill.on = $('#m-bill-on').checked; MF.bill.name = $('#m-bill-name').value; MF.bill.amount = $('#m-bill-amt').value; MF.bill.day = $('#m-bill-day').value; MF.bill.remind = $('#m-bill-remind').value; if (has('m-bill-cat')) MF.bill.cats = vals('m-bill-cat');
}

/* ---------- คำแนะนำอัตโนมัติ ---------- */
function dismissed() { const d = LS.get(K.dismiss); return d && d.date === TODAY() ? d.ids : []; }
function buildRecs() {
  const R = [], t = TODAY(), si = seasonInfo(), c = cfg(), act = goalsNow('active'), cur = monday(t), last = addDays(cur, -7);
  const add = (id, tone, title, body, src, cta) => R.push({ id: id, tone: tone, title: title, body: body, src: src, cta: cta });
  if (si.over) add('season-over', 'info', 'ซีซัน 12 สัปดาห์นี้จบแล้ว', 'สรุปว่าอะไรได้ผล แล้วเลือกเรื่องจากคิวรอสำหรับ 12 สัปดาห์ถัดไป', '12 Week Year', { label: 'เริ่มซีซันใหม่', act: 'newseason' });
  if (act.length > c.maxActive) add('focus', 'warn', `กำลังทำ Active ${act.length} เรื่อง เกินที่ตั้งไว้ ${c.maxActive}`, 'เรื่องที่ใช้แรงเยอะทำพร้อมกันได้ไม่กี่เรื่อง ย้าย 1 เรื่องไปคิวรอ แล้วหยิบกลับมาซีซันหน้า', 'โฟกัส 1–3 เรื่องต่อซีซัน', { label: 'ไปหน้าเป้าหมาย', act: 'go', to: 'goals' });
  const y1 = addDays(t, -1), y2 = addDays(t, -2), hadDue = d => dueOn(d).filter(isCore).length > 0;
  // เตือนเมื่อขาด: รวมเป็นการ์ดเดียว (รายละเอียดรายเรื่องอยู่ที่แถวของแต่ละอย่างและในแดชบอร์ด)
  const hal = habitAlerts().filter(x => x.unit === 'w' || x.n >= 2 || x.today);
  if (hal.length) {
    const rs = hal.some(x => x.restart), rp = hal.some(x => x.unit === 'd' && x.n >= 2), only1 = hal.filter(x => x.unit === 'd').length > 0 && !rp;
    const items = hal.slice(0, 5).map(x => `${x.a.name} (${x.unit === 'w' ? 'ไม่ครบ ' + x.n + ' สัปดาห์' : x.restart ? x.gap + ' วัน' : x.n + ' ' + x.u})`).join(' · ') + (hal.length > 5 ? ' และอีก ' + (hal.length - 5) + ' เรื่อง' : '');
    const tip = rs ? `เรื่องที่ขาดต่อเนื่องครบ ${RESTART_DAYS} วันให้เริ่มใหม่ด้วยขนาดที่เล็กลง ที่เหลือทำให้ได้วันนี้ก่อน`
      : rp ? 'ขาด 1 ครั้งไม่กระทบการสร้างนิสัย แต่ขาดซ้ำติดกันอยู่นอกขอบเขตที่มีหลักฐาน วันนี้ทำให้ได้ก่อน ทำบางส่วนก็ยังดีกว่าขาด'
      : only1 ? 'ขาด 1 ครั้งยังไม่กระทบการสร้างนิสัย สิ่งที่ต้องกันคือขาดซ้ำ กลับมาทำวันนี้'
      : 'เป้ารายสัปดาห์ที่ไม่ครบมักมาจากไม่ได้กำหนดวันไว้ก่อน เลือกวันของสัปดาห์นี้ตั้งแต่ต้นสัปดาห์';
    add('miss', hal.some(x => x.lvl === 'risk') ? 'risk' : 'warn', `ขาดอยู่ ${hal.length} เรื่อง`, items + ' — ' + tip, 'Lally et al., 2010 · Milkman et al., 2021', { label: 'ดูแดชบอร์ด', act: 'go', to: 'review', seg: 'dash' });
  }
  if (!hal.length && !movedOn(t) && !movedOn(y1) && !movedOn(y2) && (hadDue(y1) || hadDue(y2))) add('nomove', 'risk', 'ไม่ได้ขยับมา 2 วันแล้ว', 'ไม่ต้องรอให้มีแรง เลือกเวอร์ชันย่อ 1 อย่างแล้วทำเลยตอนนี้', 'Raw action · ย่อแต่ไม่เลิก', { label: 'เลือกแบบย่อ', act: 'raw' });
  const dow = parse(t).getDay(), hasRv = ws => S.reviews.some(r => r.id === ws), wkHas = ws => { const s = weekStats(ws); return s.due > 0 || s.moved.some(Boolean); };
  if ((dow === 6 || dow === 0) && !hasRv(cur) && wkHas(cur)) add('review', 'info', 'ถึงเวลาทบทวนสัปดาห์ ใช้ 10 นาที', 'สามคำถาม: ทำอะไรได้ตามแผน อะไรดีกว่าที่คิด อะไรจะทำต่างไปสัปดาห์หน้า', 'Weekly reflection', { label: 'เริ่มทบทวน', act: 'go', to: 'review', seg: 'week' });
  else if (dow >= 1 && dow <= 3 && !hasRv(last) && wkHas(last)) add('review-last', 'info', 'สัปดาห์ก่อนยังไม่ได้ทบทวน', 'ใช้ 10 นาทีตอบสามคำถาม ก่อนสัปดาห์นี้จะเดินไปไกล', 'Weekly reflection', { label: 'ทบทวนสัปดาห์ก่อน', act: 'wk', ws: last });
  act.forEach(g => {
    const p = goalPace(g);
    if (hasNum(g) && p.status === 'risk') { const left = Math.max(1, 13 - clamp(si.week, 1, 12)), need = (num(g.target) - goalCur(g)) / left; add('pace-' + g.id, 'risk', `${g.name}: ช้ากว่าแผนมาก`, `ทำได้ ${pc(p.pct)} ขณะที่เวลาผ่านไป ${pc(p.expected)} ต้องได้ราว ${fmtN(need)} ${g.unit || ''} ต่อสัปดาห์จากนี้`, 'ติดตามผลเทียบเวลา', { label: 'เปิดเป้านี้', act: 'goal', id: g.id }); }
  });
  const ls = weekStats(last);
  if (ls.due >= 3 && ls.score < 0.6) add('low', 'warn', `สัปดาห์ก่อนทำตามแผนได้ ${pc(ls.score)}`, 'ต่ำกว่าเส้น 85% มาก แผนใหญ่เกินเวลาที่มีจริง ลดจำนวน action หรือเขียนเวอร์ชันย่อให้ครบทุกข้อ', '12 Week Year · ไม่ง่ายไป ไม่ยากไป', { label: 'ดูสรุป', act: 'wk', ws: last });
  act.forEach(g => {
    if (!actsOf(g.id).length) return add('noact-' + g.id, 'warn', `${g.name}: ยังไม่มีสิ่งที่ต้องทำ`, 'เป้าที่ไม่มี action เป็นวัน ๆ จะไม่ขยับ ใส่อย่างน้อย 1 อย่างพร้อมวันในสัปดาห์', 'วางแผนเป็น action', { label: 'เพิ่ม action', act: 'gedit', id: g.id });
    const gs = ls.byGoal[g.id];
    if (gs && gs.due >= 2 && gs.pts / gs.due < 0.4) add('stall-' + g.id, 'warn', `${g.name}: สัปดาห์ก่อนทำได้ ${pc(gs.pts / gs.due)}`, 'ถ้ายังอยากทำ ย่อ action ลงจนทำได้จริง ถ้ายังไม่ใช่ตอนนี้ พักไว้ในคิวรอได้เลย', 'ย่อแต่ไม่เลิก · ทำทีละซีซัน', { label: 'เปิดเป้านี้', act: 'goal', id: g.id });
  });
  act.filter(g => g.type === 'stretch' && hasNum(g)).forEach(g => { const p = goalPace(g); if (si.week >= 3 && p.pct > 0.3 && p.pct >= Math.min(1, p.expected * 1.4)) add('easy-' + g.id, 'good', `${g.name}: นำแผนอยู่มาก`, `ทำได้ ${pc(p.pct)} ขณะที่เวลาผ่านไป ${pc(p.expected)} เป้ายืดที่พอดีควรจบแถว 70% ลองขยับเป้าขึ้น`, 'เป้ายืด · โซน 70%', { label: 'ปรับเป้า', act: 'gedit', id: g.id }); });
  const miss = g => [['why', 'ภาพชีวิตที่อยากได้'], ['fear', 'ภาพถ้าไม่ทำ'], ['ifThen', 'แผน “ถ้า…จะ…”'], ['price', 'ราคาที่ยอมจ่าย']].filter(x => !trim(g[x[0]])).map(x => x[1]);
  const g0 = act.map(g => [g, miss(g)]).filter(x => x[1].length).sort((a, b) => b[1].length - a[1].length)[0];
  if (g0) add('found-' + g0[0].id, 'info', `${g0[0].name}: ยังไม่ได้เขียน${g0[1][0]}`, g0[1].length > 1 ? `ยังขาดอีก ${g0[1].length - 1} ช่อง: ${g0[1].slice(1).join(' · ')} เป้าที่มีแต่ตัวเลขมักหลุดกลางทาง` : 'ช่องนี้เป็นตัวยึดในวันที่ไม่อยากทำ', 'อย่าเพิ่งตั้งเป้า', { label: 'เติมให้ครบ', act: 'gedit', id: g0[0].id });
  const un = S.learn.filter(x => !trim(x.pick));
  if (un.length) add('learn-pick', 'info', `เสพแล้ว ${un.length} เรื่อง ยังไม่ได้หยิบไปใช้`, 'เลือกแค่ 1 ข้อจาก 1 เรื่อง แล้วทำวันนี้ ความรู้ที่ไม่เปลี่ยนการกระทำยังไม่นับว่าเรียนรู้', 'หยิบแค่ 1', { label: 'ไปเลือก', act: 'go', to: 'learn' });
  const ver = S.learn.filter(x => x.doneDate && !x.changed && diffDays(x.doneDate, t) >= 7);
  if (ver.length) add('learn-ver', 'info', `ครบ 7 วันแล้ว: “${ver[0].pick}”`, 'เจอสถานการณ์เดิมอีกครั้งแล้ว ทำต่างจากเดิมหรือยัง', 'สถานการณ์เดิม การกระทำใหม่', { label: 'ไปตอบ', act: 'go', to: 'learn' });
  const rec5 = S.learn.slice().sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 5);
  if (rec5.length >= 3 && rec5.filter(x => !x.goalId).length >= 3) add('learn-aim', 'warn', 'เรื่องที่เสพช่วงนี้ส่วนใหญ่ไม่ผูกกับเป้าไหน', 'ก่อนกดดูเรื่องถัดไป ถามก่อนว่าเรื่องนี้ช่วยเป้าไหน ถ้าไม่มี ให้นับเป็นความบันเทิง ไม่ใช่การพัฒนาตัวเอง', 'เสพอย่างมีเป้า', { label: 'ดูรายการ', act: 'go', to: 'learn' });
  if (!si.over && si.week >= 11) add('season-end', 'info', `เหลืออีก ${13 - si.week} สัปดาห์ของซีซันนี้`, 'เริ่มคิดว่า 12 สัปดาห์ถัดไปจะหยิบเรื่องไหนจากคิวรอ', '12 Week Year', { label: 'ดูคิวรอ', act: 'go', to: 'goals' });
  const cs = weekStats(cur);
  if (cs.due >= 3 && cs.score >= 0.85) add('good', 'good', `สัปดาห์นี้ทำตามแผน ${pc(cs.score)}`, 'อยู่เหนือเส้น 85% รักษาจังหวะนี้ไว้ ยังไม่ต้องเพิ่ม action', '12 Week Year');
  // ขั้นงานที่มีวันครบกำหนด
  scored().forEach(g => {
    const m = nextMs(g.id); if (!m || !m.due) return; const n = diffDays(t, m.due);
    if (n < 0) add('ms-late-' + m.id, 'risk', `${g.name}: ขั้น “${m.name}” เลยกำหนด ${-n} วัน`, 'ถ้ายังทำอยู่ ตั้งวันใหม่ที่ทำได้จริง ถ้าขั้นนี้ใหญ่เกิน แตกเป็นขั้นย่อยที่จบได้ใน 2–3 วัน', 'ขั้นงานมีวันครบกำหนด', { label: 'เปิดเป้านี้', act: 'goal', id: g.id });
    else if (n <= 3) add('ms-soon-' + m.id, 'warn', `${g.name}: ขั้น “${m.name}” ${n === 0 ? 'ครบกำหนดวันนี้' : 'ครบกำหนดอีก ' + n + ' วัน'}`, 'เปิดดูสิ่งที่จดไว้ว่าจะทำต่อ แล้วเริ่มจากตรงนั้น', 'ขั้นงานมีวันครบกำหนด', { label: 'เปิดเป้านี้', act: 'goal', id: g.id });
  });
  // กติกาเงิน (ตัวเลขจาก Quest Wallet)
  if (hasMoney() && !Qw.ready()) add('qw', 'warn', Qw.err === 'auth' ? 'Quest Wallet ขอ PIN ใหม่' : 'กติกาเงินยังไม่ได้เชื่อม Quest Wallet', 'ยังไม่มีตัวเลขค่ากิน เงินเก็บ และค่างวด จนกว่าจะเชื่อม', 'กติกาเงิน', { label: 'เชื่อม', act: 'qwpin' });
  if (hasMoney() && Qw.ready() && QW) {
    const f = foodStat(), b = billStat();
    if (f && f.state === 'risk') add('food-over', 'risk', `ค่ากินวันนี้เกินงบ ${baht(-f.left)}`, 'วันนี้ไม่ผ่านแล้ว ตัวเลขนี้ไม่ยกไปหักพรุ่งนี้ พรุ่งนี้เริ่มที่งบเต็ม', 'กติกาเงิน');
    else if (f && f.state === 'warn') add('food-80', 'warn', `ค่ากินวันนี้ใช้ไป ${pc(f.pct)} ของงบ`, `เหลือ ${baht(f.left)} สำหรับมื้อที่เหลือของวัน`, 'กติกาเงิน');
    if (f && f.yNone) add('food-none', 'info', 'เมื่อวานไม่มีรายการค่ากินใน Quest Wallet', 'วันที่ไม่มีรายการไม่นับว่าผ่านและไม่นับเป็นเงินที่ประหยัดได้ ถ้าลืมจด บันทึกย้อนหลังใน Quest Wallet แล้วกดอัปเดต', 'กติกาเงิน');
    if (b && b.next && b.left < 0) add('bill-late', 'risk', `${b.b.name || 'ค่างวด'} เลยกำหนดมา ${-b.left} วัน`, `ครบกำหนด ${fmt(b.next.due)} ถ้าจ่ายแล้ว บันทึกรายจ่าย ${baht(b.amt)} ใน Quest Wallet แล้วกดอัปเดต`, 'กติกาเงิน');
  }
  // ลองสิ่งใหม่
  const openB = S.bucket.filter(isOpenB), ts = tryStats();
  if (openB.length) {
    const lastTry = S.tries.reduce((m, r) => r.date > m ? r.date : m, ''), wkTry = S.tries.some(r => r.date >= cur);
    if (lastTry && diffDays(lastTry, t) > 14) add('try-gap', 'warn', `ไม่ได้ลองอะไรใหม่มา ${diffDays(lastTry, t)} วัน`, 'เลือก 1 อย่างจากรายการ ลงเวลาในสัปดาห์นี้ 1–2 ชั่วโมง', 'ลองสัปดาห์ละครั้ง', { label: 'ไปหน้าลอง', act: 'go', to: 'try' });
    else if (!wkTry && (dow === 6 || dow === 0)) add('try-week', 'info', 'สัปดาห์นี้ยังไม่ได้ลองอะไรใหม่', 'เลือก 1 อย่างจากรายการ ใช้ 1–2 ชั่วโมง แล้วจดว่าเพลินแค่ไหน', 'ลองสัปดาห์ละครั้ง', { label: 'ไปหน้าลอง', act: 'go', to: 'try' });
  }
  openB.forEach(b => { const x = ts[b.id]; if (x && x.days >= 3) add('try-rep-' + b.id, 'good', `“${b.name}” กลับไปทำซ้ำ ${x.days} วันแล้ว`, 'สิ่งที่กลับไปทำเองโดยไม่มีใครสั่งเป็นสัญญาณที่ชัดกว่าคะแนนที่ให้ ยกเป็นเป้าหมายเข้าคิวรอได้', 'ลองสิ่งใหม่', { label: 'ไปหน้าลอง', act: 'go', to: 'try' }); });
  if (S.tries.length) { const since = c.tryReviewed || S.tries.reduce((m, r) => r.date < m ? r.date : m, t); if (diffDays(since, t) >= 28) add('try-4w', 'info', 'ครบ 4 สัปดาห์ สรุปการลอง', 'ดูว่าลองอะไรไปแล้ว อันไหนตัดออก อันไหนทำต่อ', 'ลองสิ่งใหม่', { label: 'ดูสรุป', act: 'go', to: 'try' }); }
  const dis = dismissed(), order = { risk: 0, warn: 1, info: 2, good: 3 };
  return R.filter(r => dis.indexOf(r.id) < 0).map((r, i) => [r, i]).sort((a, b) => (order[a[0].tone] - order[b[0].tone]) || (a[1] - b[1])).map(x => x[0]);   // เรื่องเสี่ยงขึ้นก่อน
}
function recsHTML() {
  const R = buildRecs(); if (!R.length) return '';
  const show = SHOW_RECS ? R : R.slice(0, 3);
  let h = `<div class="sec-h"><h2>คำแนะนำ</h2>${R.length > 3 ? `<button class="btn ghost sm" data-act="recmore">${SHOW_RECS ? 'ย่อ' : 'ดูอีก ' + (R.length - 3) + ' ข้อ'}</button>` : ''}</div>`;
  h += show.map(r => `<article class="card rec ${r.tone}"><b>${esc(r.title)}</b><p>${esc(r.body)}</p><div class="row">${r.cta ? `<button class="btn sm pri" data-act="${r.cta.act}"${r.cta.id ? ` data-id="${r.cta.id}"` : ''}${r.cta.to ? ` data-to="${r.cta.to}"` : ''}${r.cta.ws ? ` data-ws="${r.cta.ws}"` : ''}${r.cta.seg ? ` data-seg="${r.cta.seg}"` : ''}>${esc(r.cta.label)}</button>` : ''}<button class="btn sm ghost" data-act="recx" data-id="${r.id}">ซ่อนวันนี้</button><span class="src">${esc(r.src)}</span></div></article>`).join('');
  return h;
}

/* ---------- หน้า: วันนี้ ---------- */
function viewEmpty() {
  return `<section class="card hero"><p class="eyebrow">เริ่มตรงนี้</p><h2>อย่าเพิ่งตั้งเป้า</h2>
    <p>เริ่มจากภาพชีวิตที่อยากได้และภาพถ้าไม่ทำ แล้วค่อยแตกเป็นสิ่งที่ทำได้ใน 12 สัปดาห์</p>
    <div class="row"><button class="btn pri" data-act="newgoal">เขียนเรื่องแรก</button><button class="btn" data-act="tpl">เริ่มจากแม่แบบ</button><button class="btn" data-act="sample">ดูข้อมูลตัวอย่างก่อน</button></div></section>`;
}
const RATES = ['ความคล่อง', 'ความเหนื่อย', 'สมาธิ', 'ความเพลิน'];
const ASKS = { note: ['ทำอะไรไป', 'จดสั้น ๆ'], detail: ['ท่าที่ทำและจำนวนครั้ง', 'เช่น สควอต 15×3 แพลงก์ 40 วินาที×3'], next: ['จุดที่ติด และสิ่งที่จะทำต่อรอบหน้า', 'เปิดแอปรอบหน้าจะเห็นข้อความนี้'] };
const askOf = a => String(a.ask || '').split(',').filter(k => ASKS[k]);
const hasExtra = a => !!trim(a.rate) || askOf(a).length > 0;
const rateTxt = (a, e) => { const r = e ? e.rows.map(l => num(l.rate)).filter(Boolean) : []; return r.length && trim(a.rate) ? ' · ' + esc(a.rate) + ' ' + fmtN(avg(r)) + '/5' : ''; };
function actRow(a, done) {
  const e = done[a.id], k = kindOf(a), p = ptsOf(a, e), cls = p >= 1 ? 'is-full' : p > 0 ? 'is-mini' : '', nm = esc(a.name), miss = p > 0 || !isCore(a) ? '' : missChip(a);
  if (k === 'time') {
    const run = !!TM && TM.aid === a.id, tg = num(a.mins), m = e ? e.mins : 0, nx = lastNext(a), ses = e ? e.rows.filter(l => l.level === 'time').length : 0;
    return `<li class="act k-time ${p >= 1 ? 'is-full' : ''}">
      <button class="chk tmb${run ? ' run' : ''}" data-act="tm" data-id="${a.id}" aria-label="${run ? 'หยุดจับเวลา' : 'เริ่มจับเวลา'}: ${nm}">${run ? I.stop : I.play}</button>
      <button class="act-txt" data-act="alog" data-id="${a.id}" aria-label="ดูประวัติ: ${nm}"><b>${nm}</b><small>${run ? `กำลังจับเวลา <span class="num" data-tm>${clock(Date.now() - TM.t0)}</span> · ` : ''}${fmtN(m)}${tg ? ' / ' + fmtN(tg) : ''} นาที${ses > 1 ? ' · ' + ses + ' รอบ' : ''}${e && e.mini && p < 1 ? ' · ทำแบบย่อแล้ว' : ''}${rateTxt(a, e)}</small>${nx ? `<small class="nx">ต่อจากครั้งก่อน: ${esc(nx)}</small>` : ''}${miss}<span class="bar thin" style="--p:${Math.round(p * 100)}"><i class="fill"></i></span></button>
      <button class="mini-btn" data-act="addmins" data-id="${a.id}">+ นาที</button></li>`;
  }
  if (k === 'wake') {
    const tg = a.at || '05:50', st = e ? (e.full ? (hm(e.at) <= hm(tg) ? 'ตรงเป้า' : 'ทันช่วงผ่อน') : 'ช้ากว่าเป้า นับครึ่งคะแนน') : '';
    return `<li class="act ${cls}"><button class="chk" data-act="tog" data-id="${a.id}" aria-pressed="${!!e}" aria-label="${e ? 'แก้เวลาตื่น' : 'ตื่นแล้ว'}: ${nm}">${I.check}</button>
      <div class="act-txt"><b>${nm}</b><small>${e ? 'ตื่น ' + esc(e.at) + ' น. · ' + st : 'เป้า ' + esc(tg) + ' น.' + (num(a.grace) ? ' ไม่เกิน ' + hmAdd(tg, a.grace) + ' น. ยังนับว่าผ่าน' : '')}</small>${miss}</div>
      ${e ? '' : `<button class="btn sm pri" data-act="tog" data-id="${a.id}">ตื่นแล้ว</button>`}</li>`;
  }
  if (k === 'journal') {
    const tx = e && e.rows[0] ? trim(e.rows[0].note) : '';
    return `<li class="act ${cls}"><button class="chk" data-act="tog" data-id="${a.id}" aria-pressed="${!!e}" aria-label="เขียน: ${nm}">${I.check}</button>
      <button class="act-txt" data-act="${e ? 'alog' : 'tog'}" data-id="${a.id}"><b>${nm}</b>${tx ? `<small>${esc(tx.slice(0, 70))}${tx.length > 70 ? '…' : ''}</small>` : '<small>เขียนในแอป ย้อนอ่านได้</small>'}${miss}</button>
      ${e ? '' : `<button class="btn sm" data-act="tog" data-id="${a.id}">เขียน</button>`}</li>`;
  }
  if (k === 'count') {
    const ws = monday(TODAY()), n = weekCount(a, ws), per = Math.max(1, num(a.perWeek) || 1), today = !!(e && e.full), left = diffDays(TODAY(), addDays(ws, 6)) + (today ? 0 : 1);
    return `<li class="act ${today ? 'is-full' : ''}"><button class="chk" data-act="tog" data-id="${a.id}" aria-pressed="${today}" aria-label="ทำแล้ววันนี้: ${nm}">${I.check}</button>
      <div class="act-txt"><b>${nm}</b><small>สัปดาห์นี้ ${n}/${per} ครั้ง${n >= per ? ' · ครบแล้ว' : per - n > left ? ' · เหลือวันไม่พอแล้ว ' + (per - n - left) + ' ครั้ง' : ' · เหลืออีก ' + left + ' วัน'}${rateTxt(a, e)}</small><span class="pips">${Array.from({ length: per }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span></div></li>`;
  }
  const lv = e ? (e.full ? 'full' : e.mini ? 'mini' : '') : '';
  return `<li class="act ${lv ? 'is-' + lv : ''}">
    <button class="chk" data-act="tog" data-id="${a.id}" aria-pressed="${lv === 'full'}" aria-label="ทำครบ: ${nm}">${I.check}</button>
    <div class="act-txt"><b>${nm}</b>${a.mini ? `<small>ย่อ: ${esc(a.mini)}</small>` : ''}${lv === 'full' && rateTxt(a, e) ? `<small>${rateTxt(a, e).slice(3)}</small>` : ''}${miss}</div>
    ${a.mini ? `<button class="mini-btn" data-act="mini" data-id="${a.id}" aria-pressed="${lv === 'mini'}">${lv === 'mini' ? 'ทำแบบย่อแล้ว' : 'ทำแบบย่อ'}</button>` : ''}</li>`;
}
function nextMs(gid) { return S.milestones.filter(m => m.goalId === gid && !m.doneAt).sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : num(a.rank) - num(b.rank))[0] || null; }
function msDue(m) { if (!m.due) return ''; const n = diffDays(TODAY(), m.due); return n < 0 ? 'เลยกำหนด ' + (-n) + ' วัน' : n === 0 ? 'ครบกำหนดวันนี้' : 'อีก ' + n + ' วัน'; }
function viewToday() {
  if (!S.goals.length && !hasMoney()) return viewEmpty();
  const t = TODAY(), done = doneOn(t), due = dueOn(t), c = cfg(), core = due.filter(isCore), soft = due.filter(a => !isCore(a)), cnt = countActs(t), wins = winsOn(t);
  const doneN = core.filter(a => ptsOf(a, done[a.id]) >= 1).length;
  let h = `<div class="day-h"><div><h2>วัน${DOW_FULL[parse(t).getDay()]} ${fmt(t)}</h2><p>${core.length ? 'ทำครบแล้ว ' + doneN + ' จาก ' + core.length + ' อย่าง' : 'วันนี้ไม่มีนัดกับตัวเอง'}</p></div><div class="streak"><b class="num">${streak()}</b><span>วันติดที่ขยับ</span></div></div>`;
  if (c.demo) h += `<div class="banner"><span>ข้อมูลตัวอย่าง ลองกดเล่นได้เต็มที่</span><button class="btn sm" data-act="clearall">ล้างแล้วเริ่มของจริง</button></div>`;
  h += recsHTML();
  if (S.goals.length) {
    h += `<div class="sec-h"><h2>วันนี้ต้องทำ</h2><button class="btn ghost sm" data-act="raw">ไม่มีแรง?</button></div>`;
    if (core.length || cnt.length) {
      h += '<div class="card">';
      scored().forEach(g => {
        const list = core.filter(a => a.goalId === g.id).concat(cnt.filter(a => a.goalId === g.id)); if (!list.length) return;
        const ms = nextMs(g.id);
        h += `<div class="g-block"><div class="g-label"><i class="dot" style="--c:${hue(g)}"></i>${esc(g.name)}${g.mode === 'routine' ? '<span class="tag">กิจวัตร</span>' : ''}</div>${ms ? `<button class="ms-next" data-act="goal" data-id="${g.id}">ขั้นถัดไป: ${esc(ms.name)}${ms.due ? ` <span class="${ms.due < t ? 't-risk' : ''}">· ${fmt(ms.due)} (${msDue(ms)})</span>` : ''}</button>` : ''}<ul class="acts">${list.map(a => actRow(a, done)).join('')}</ul></div>`;
      });
      h += '</div>';
    } else h += '<div class="card hint">ไม่มี action ที่นัดไว้วันนี้ จะพัก หรือหยิบเวอร์ชันย่อของวันอื่นมาทำก็ได้</div>';
  }
  h += moneyToday();
  h += `<div class="sec-h"><h2>Small win วันนี้</h2><small>อย่างน้อย 1 อย่าง เล็กแค่ไหนก็นับ</small></div>
    <div class="card"><form class="inline" data-form="win"><input type="text" id="win-text" data-draft="win" maxlength="140" placeholder="วันนี้ขยับอะไรไปบ้าง" aria-label="Small win" autocomplete="off"><button class="btn pri">จด</button></form>
    ${wins.length ? `<ul class="wins">${wins.map(w => `<li><span>${esc(w.text)}</span><button class="x" data-act="windel" data-id="${w.id}" aria-label="ลบ">${I.x}</button></li>`).join('')}</ul>` : ''}</div>`;
  if (soft.length) h += `<div class="sec-h"><h2>วันเหนื่อย ทำเบา ๆ</h2><small>ไม่นับคะแนน</small></div><div class="card"><ul class="acts">${soft.map(a => actRow(a, done)).join('')}</ul></div>`;
  return h;
}
function rawHTML() {
  const t = TODAY(), done = doneOn(t), dueIds = dueOn(t).map(a => a.id), c = cfg();
  const list = S.actions.filter(a => !a.archived && a.mini && goalOf(a.goalId) && goalOf(a.goalId).status === 'now' && !done[a.id]).sort((a, b) => (dueIds.indexOf(b.id) >= 0) - (dueIds.indexOf(a.id) >= 0));
  return `<div class="sheet-h"><h2>ไม่ต้องคิด เลือก 1 อย่าง</h2><button class="icon-btn" data-act="close" aria-label="ปิด">${I.x}</button></div>
    <p class="hint">${c.identity ? 'ถ้าเป็น “' + esc(c.identity) + '” ตอนนี้จะลงมือทำอะไร' : 'ถามตัวเองว่า ตัวฉันในเวอร์ชันที่อยากเป็น ตอนนี้จะทำอะไร แล้วทำอันที่เล็กที่สุดก่อน'}</p>
    <div class="menu">${list.length ? list.map(a => `<button class="btn" data-act="rawdo" data-id="${a.id}">${esc(a.mini)}<small>${esc(goalOf(a.goalId).name)}${dueIds.indexOf(a.id) >= 0 ? ' · นัดไว้วันนี้' : ''}</small></button>`).join('') : '<p class="hint">ยังไม่มีเวอร์ชันย่อ เพิ่มได้ในหน้าแก้ไขเป้า</p>'}</div>`;
}
/* ---------- แผ่นบันทึก: นาที เวลาตื่น ข้อความ คะแนน 1–5 และช่องจดตามที่ตั้งไว้ของแต่ละ action ---------- */
function openLog(o) {
  const a = actOf(o.aid); if (!a) return;
  const row = o.id ? S.logs.find(l => l.id === o.id) : null, k = kindOf(a), v = (f, d) => esc(row && row[f] != null && row[f] !== '' ? row[f] : (d == null ? '' : d));
  LG = { aid: a.id, id: row ? row.id : '', timer: !!o.timer, rate: row ? num(row.rate) : 0, date: row ? row.date : TODAY() };
  let h = `<div class="sheet-h"><h2>${esc(a.name)}</h2><button class="icon-btn" data-act="close" aria-label="ปิด">${I.x}</button></div>${row && row.date !== TODAY() ? `<p class="hint">บันทึกของวันที่ ${fmt(row.date)}</p>` : ''}<form class="col" data-form="log">`;
  if (k === 'time') h += `<label class="f">ใช้เวลากี่นาที${o.timer ? `<small>${num(o.mins) > 360 ? 'จับเวลาค้างไว้นาน แก้ตัวเลขให้ตรงจริงก่อนบันทึก' : 'จากที่จับเวลา แก้ได้ถ้าไม่ตรง'}</small>` : ''}<input type="number" id="lg-mins" inputmode="numeric" min="1" max="1440" step="1" value="${v('mins', o.mins)}"></label>`;
  if (k === 'wake') h += `<label class="f">เวลาที่ตื่น<input type="time" id="lg-at" value="${v('at', nowHM())}"></label>`;
  if (k === 'journal') h += `<label class="f">เขียนสิ่งที่อยู่ในหัว<small>ไม่ต้องเรียบเรียง เขียนออกมาให้หมด</small><textarea id="lg-note" rows="9" data-draft="jr.${a.id}">${v('note')}</textarea></label>`;
  if (trim(a.rate) && k !== 'wake' && k !== 'journal') h += `<div class="f"><span>${esc(a.rate)} 1–5</span><div class="rate" role="group" aria-label="${esc(a.rate)}">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-act="lgrate" data-n="${n}" aria-pressed="${LG.rate === n}">${n}</button>`).join('')}</div></div>`;
  if (k !== 'wake' && k !== 'journal') askOf(a).forEach(q => { h += `<label class="f">${ASKS[q][0]}<small>${ASKS[q][1]}</small>${q === 'note' ? `<input type="text" id="lg-note" maxlength="200" value="${v('note')}" autocomplete="off">` : `<textarea id="lg-${q}" rows="3" maxlength="600">${v(q)}</textarea>`}</label>`; });
  h += `<div class="row end">${o.timer ? '<button type="button" class="btn danger" data-act="tmdrop">ทิ้งรอบนี้</button>' : ''}${row ? `<button type="button" class="btn danger" data-act="lgdel" data-id="${row.id}">ลบ</button>` : ''}<button class="btn pri">บันทึก</button></div></form>`;
  openSheet(h);
  const ta = $('#lg-note'); if (k === 'journal' && ta && !ta.value && D['jr.' + a.id]) ta.value = D['jr.' + a.id];
  const first = $('#lg-mins') || (k === 'journal' ? ta : null); if (first && !o.timer) first.focus();
}
function logLine(a, l) {
  const k = kindOf(a), head = l.level === 'time' ? fmtDur(l.mins) : k === 'wake' ? 'ตื่น ' + esc(l.at) + ' น.' : l.level === 'mini' ? 'ทำแบบย่อ' : 'ทำแล้ว';
  const bits = [trim(l.note) && k !== 'journal' ? esc(l.note) : '', trim(l.detail) ? esc(l.detail) : '', trim(l.next) ? 'ต่อไป: ' + esc(l.next) : ''].filter(Boolean);
  return `<li><button class="hist" data-act="lgedit" data-aid="${a.id}" data-id="${l.id}"><span class="hint">${fmt(l.date)}${l.level === 'time' && l.at ? ' ' + esc(l.at) : ''}</span><b>${head}${num(l.rate) && trim(a.rate) ? ' · ' + esc(a.rate) + ' ' + num(l.rate) + '/5' : ''}</b>${k === 'journal' ? `<p>${esc(l.note)}</p>` : bits.length ? `<p>${bits.join('\n')}</p>` : ''}</button></li>`;
}
function alogHTML(aid) {
  const a = actOf(aid); if (!a) return '';
  const rows = (idx().byAct[aid] || []).slice().sort((x, y) => (x.date + x.id < y.date + y.id ? 1 : -1)), k = kindOf(a);
  const tm = rows.filter(l => l.level === 'time'), rt = rows.map(l => num(l.rate)).filter(Boolean);
  return `<div class="sheet-h"><h2>${esc(a.name)}</h2><button class="icon-btn" data-act="close" aria-label="ปิด">${I.x}</button></div>
    ${k === 'time' ? `<div class="stats"><div><b class="num">${fmtDur(tm.reduce((s, l) => s + num(l.mins), 0))}</b><span>รวมทั้งหมด</span></div><div><b class="num">${tm.length}</b><span>รอบ</span></div><div><b class="num">${rt.length ? fmtN(avg(rt)) : '–'}</b><span>${esc(a.rate || 'คะแนน')}เฉลี่ย</span></div></div>` : ''}
    ${rows.length ? `<ul class="hists">${rows.slice(0, 40).map(l => logLine(a, l)).join('')}</ul>${rows.length > 40 ? '<p class="hint">แสดง 40 รายการล่าสุด ที่เหลืออยู่ในแท็บ Logs ของ Google Sheet</p>' : ''}<p class="hint">แตะรายการเพื่อแก้หรือลบ</p>` : '<p class="hint">ยังไม่มีบันทึก</p>'}`;
}

/* ---------- หน้า: เป้าหมาย ---------- */
function goalBar(g, p) {
  const span = num(g.target) - num(g.base), op = g.orig != null && g.orig !== '' && span ? Math.round((num(g.orig) - num(g.base)) / span * 100) : null;
  return `<span class="bar" style="--c:${hue(g)};--p:${Math.round(clamp(p.pct, 0, 1) * 100)};--e:${Math.round(p.expected * 100)}"><i class="fill"></i>${op != null ? `<i class="orig" style="left:${op}%"></i>` : ''}<i class="pace"></i></span>`;
}
const PACE_LABEL = { good: 'ตามแผน', warn: 'ช้ากว่าแผน', risk: 'เสี่ยงหลุด' };
const MODE_LABEL = { active: 'Active', routine: 'กิจวัตร', passive: 'Passive' };
const AUTO_LABEL = { hours: 'ชั่วโมงที่จับเวลา', mins: 'นาทีที่จับเวลา', count: 'จำนวนครั้งที่ทำ' };
const kindLabel = a => { const k = kindOf(a); return k === 'time' ? 'จับเวลา ' + fmtN(a.mins) + ' นาทีต่อวัน' : k === 'count' ? fmtN(a.perWeek || 1) + ' ครั้งต่อสัปดาห์ วันไหนก็ได้' : k === 'wake' ? 'ตื่น ' + (a.at || '05:50') + ' น.' + (num(a.grace) ? ' ผ่อนได้ ' + num(a.grace) + ' นาที' : '') : k === 'journal' ? 'เขียนในแอป' : 'ติ๊กว่าทำแล้ว'; };
function goalCard(g) {
  const p = goalPace(g), gs = weekStats(monday(TODAY())).byGoal[g.id], nr = hasNum(g), ms = S.milestones.filter(m => m.goalId === g.id), wk = gs && gs.due ? gs.pts / gs.due : null;
  const msTxt = ms.length ? 'ขั้นงาน ' + ms.filter(m => m.doneAt).length + '/' + ms.length : '';
  return `<button class="card goal" data-act="goal" data-id="${g.id}">
    <span class="goal-h"><i class="dot" style="--c:${hue(g)}"></i><b>${esc(g.name)}</b>${g.mode === 'active' && nr ? `<span class="chip ${p.status}">${PACE_LABEL[p.status]}</span>` : ''}</span>
    ${nr ? goalBar(g, p) : `<span class="bar" style="--c:${hue(g)};--p:${wk == null ? 0 : Math.round(wk * 100)}"><i class="fill"></i><i class="l85"></i></span>`}
    <span class="goal-m">${nr ? `<span><b class="num">${fmtN(goalCur(g))}</b> / ${fmtN(g.target)} ${esc(g.unit || '')}</span><span>${[g.type === 'stretch' ? 'เป้ายืด' : 'ต้องถึง 100%', wk != null ? 'สัปดาห์นี้ ' + pc(wk) : '', msTxt].filter(Boolean).join(' · ')}</span>` : `<span>สัปดาห์นี้ <b class="num">${pc(wk)}</b></span><span>${msTxt}</span>`}</span></button>`;
}
function viewGoals() {
  if (!S.goals.length) return viewEmpty() + moneyCards();
  const c = cfg(), act = goalsNow('active'), rou = goalsNow('routine'), pas = goalsNow('passive'), q = queue(), done = S.goals.filter(g => g.status === 'done');
  let h = `<div class="sec-h"><h2>โฟกัสซีซันนี้</h2><span class="slots" aria-label="ใช้ ${act.length} จาก ${c.maxActive} ช่อง">${Array.from({ length: Math.max(c.maxActive, act.length) }, (_, i) => `<i class="${i < act.length ? (i < c.maxActive ? 'on' : 'over') : ''}"></i>`).join('')}<small class="hint">${act.length}/${c.maxActive}</small></span></div>`;
  h += act.length ? act.map(goalCard).join('') : '<div class="card hint">ยังไม่มีเรื่องที่ทำจริงจังในซีซันนี้ หยิบจากคิวรอด้านล่าง หรือกด + เพื่อเขียนเรื่องใหม่</div>';
  if (act.some(hasNum)) h += '<p class="hint">ขีดสีขมิ้นคือจุดที่ควรอยู่ตามเวลา ขีดประคือเป้าเดิมก่อนยืด</p>';
  if (rou.length) h += '<div class="sec-h"><h2>กิจวัตร</h2><small>นับคะแนน ไม่กินช่องโฟกัส</small></div>' + rou.map(goalCard).join('');
  if (pas.length) h += '<div class="sec-h"><h2>Passive</h2><small>ทำเบา ๆ ไม่นับคะแนน</small></div>' + pas.map(goalCard).join('');
  h += moneyCards();
  h += `<div class="sec-h"><h2>คิวรอ</h2><small>ทำทุกเรื่อง แค่ทีละเรื่อง</small></div><div class="card">
    <form class="inline" data-form="qadd"><input type="text" id="q-text" maxlength="60" placeholder="อยากทำอะไรอีก จดทิ้งไว้ก่อน" aria-label="เพิ่มเรื่องเข้าคิวรอ" autocomplete="off"><button class="btn">เข้าคิว</button></form>
    ${q.length ? `<ol class="queue">${q.map((g, i) => `<li><span class="rank num">${i + 1}</span><button class="q-name" data-act="goal" data-id="${g.id}">${esc(g.name)}</button>${i > 0 ? `<button class="icon-btn sm" data-act="qup" data-id="${g.id}" aria-label="เลื่อนขึ้น">${I.up}</button>` : ''}<button class="btn sm" data-act="qstart" data-id="${g.id}">เริ่ม</button></li>`).join('')}</ol>` : '<p class="hint" style="margin-top:8px">คิวว่าง</p>'}</div>`;
  if (done.length) h += `<div class="sec-h"><h2>ปิดแล้ว</h2></div><div class="card"><ul class="plain">${done.map(g => `<li>${I.check}<button class="q-name" data-act="goal" data-id="${g.id}">${esc(g.name)}</button></li>`).join('')}</ul></div>`;
  return h;
}
function msHTML(g) {
  const t = TODAY(), key = m => (m.doneAt ? '1' : '0') + (m.due || '9999') + String(1e6 + num(m.rank)), list = S.milestones.filter(m => m.goalId === g.id).sort((a, b) => key(a) < key(b) ? -1 : 1);
  return `<div class="kv"><h3>ขั้นงาน${list.length ? ' ' + list.filter(m => m.doneAt).length + '/' + list.length : ''}</h3>
    ${list.length ? `<ul class="acts">${list.map(m => `<li class="act ${m.doneAt ? 'is-full' : ''}"><button class="chk" data-act="mstog" data-id="${m.id}" aria-pressed="${!!m.doneAt}" aria-label="เสร็จแล้ว: ${esc(m.name)}">${I.check}</button><div class="act-txt"><b>${esc(m.name)}</b><small class="${!m.doneAt && m.due && m.due < t ? 't-risk' : ''}">${m.doneAt ? 'เสร็จ ' + fmt(m.doneAt) : m.due ? 'ครบกำหนด ' + fmt(m.due) + ' · ' + msDue(m) : 'ไม่ได้กำหนดวัน'}</small></div><button class="x" data-act="msdel" data-id="${m.id}" aria-label="ลบขั้นงาน">${I.x}</button></li>`).join('')}</ul>` : '<p class="hint">แตกงานเป็นขั้น ใส่วันครบกำหนดของแต่ละขั้น จะเห็นว่างานเดินถึงไหน ไม่ใช่แค่ใช้เวลาไปเท่าไร</p>'}
    <form class="ms-add" data-form="msadd" data-id="${g.id}"><input type="text" id="ms-name" maxlength="80" placeholder="ขั้นงานถัดไป" aria-label="ชื่อขั้นงาน" autocomplete="off"><input type="date" id="ms-due" aria-label="วันครบกำหนด"><button class="btn">เพิ่ม</button></form></div>`;
}
function goalHTML(id) {
  const g = goalOf(id); if (!g) return '';
  const p = goalPace(g), acts = actsOf(id), isQ = g.status === 'queue', isDone = g.status === 'done', nr = hasNum(g), gs = weekStats(monday(TODAY())).byGoal[id];
  const kv = (t, v) => `<div class="kv"><h3>${t}</h3><p${v ? '' : ' class="hint"'}>${v ? esc(v) : 'ยังไม่ได้เขียน'}</p></div>`;
  const span = num(g.target) - num(g.base);
  let h = `<div class="sheet-h"><h2>${esc(g.name)}</h2><button class="icon-btn" data-act="close" aria-label="ปิด">${I.x}</button></div>
    <div class="row">${nr ? `<span class="chip plain">${g.type === 'stretch' ? 'เป้ายืด' : 'ต้องถึง 100%'}</span>` : ''}<span class="chip plain">${MODE_LABEL[g.mode] || 'Active'}</span>${isQ ? '<span class="chip info">อยู่ในคิวรอ</span>' : isDone ? '<span class="chip good">ปิดแล้ว</span>' : g.mode === 'active' && nr ? `<span class="chip ${p.status}">${PACE_LABEL[p.status]}</span>` : ''}</div>`;
  if (!isQ && nr) {
    h += `<div class="big"><b class="num">${fmtN(goalCur(g))}</b><span>/ ${fmtN(g.target)} ${esc(g.unit || '')}</span></div>${goalBar(g, p)}`;
    if (g.orig != null && g.orig !== '' && span) h += `<p class="hint">เป้าเดิม ${fmtN(g.orig)} อยู่ที่ขีดประ (${Math.round((num(g.orig) - num(g.base)) / span * 100)}% ของเป้ายืด) ถึงขีดนั้นถือว่าทำได้ตามที่ตั้งใจ</p>`;
    if (g.auto) h += `<p class="hint">ตัวเลขนี้แอปนับให้จาก${AUTO_LABEL[g.auto] || 'ที่บันทึก'} ตั้งแต่ ${fmt(g.startedAt || g.createdAt || TODAY())}</p>`;
    else if (!isDone) h += `<div class="stepper"><button class="btn" data-act="gstep" data-d="-1" aria-label="ลด">−</button><input type="number" id="g-val" inputmode="decimal" step="any" value="${num(g.current)}" aria-label="ค่าปัจจุบัน"><button class="btn" data-act="gstep" data-d="1" aria-label="เพิ่ม">+</button></div><button class="btn pri" data-act="gval" data-id="${g.id}">บันทึกตัวเลขล่าสุด</button>`;
  } else if (!isQ && gs && gs.due) h += `<div class="big"><b class="num">${pc(gs.pts / gs.due)}</b><span>ทำตามแผนสัปดาห์นี้</span></div>`;
  if (!isQ) h += msHTML(g);
  h += `<div class="kv"><h3>สิ่งที่ทำประจำสัปดาห์</h3>${acts.length ? `<ul class="acts">${acts.map(a => `<li class="act"><button class="act-txt" data-act="alog" data-id="${a.id}"><b>${esc(a.name)}</b><small>${esc(kindLabel(a))}${kindOf(a) === 'count' ? '' : ' · ' + (a.days || []).slice().sort((x, y) => ((x + 6) % 7) - ((y + 6) % 7)).map(d => DOW[d]).join(' ')}${a.mini ? ' · ย่อ: ' + esc(a.mini) : ''}${trim(a.rate) ? ' · ให้คะแนน' + esc(a.rate) : ''}</small></button><span class="hint">ประวัติ</span></li>`).join('')}</ul>` : '<p class="hint">ยังไม่มี</p>'}</div>`;
  h += kv('ภาพชีวิตที่อยากได้', g.why) + (g.year ? kv('ภาพ 1 ปี', g.year) : '') + kv('ถ้าไม่ทำ', g.fear) + kv('ถ้าเจออุปสรรค', [g.obstacle, g.ifThen].filter(x => trim(x)).join(' → ')) + kv('ราคาที่ยอมจ่าย', g.price) + (g.partner ? kv('คู่หู', g.partner) : '');
  h += `<div class="row"><button class="btn pri" data-act="${isQ ? 'qstart' : 'gedit'}" data-id="${g.id}">${isQ ? 'เริ่มซีซันนี้' : 'แก้ไข'}</button>${g.status === 'now' ? `<button class="btn" data-act="gup" data-id="${g.id}">เลื่อนขึ้น</button><button class="btn" data-act="gpark" data-id="${g.id}">พักไว้ในคิว</button><button class="btn" data-act="gdone" data-id="${g.id}">ปิดเป้า</button>` : ''}${isDone ? `<button class="btn" data-act="gpark" data-id="${g.id}">ย้ายกลับคิวรอ</button>` : ''}<button class="btn danger" data-act="gdel" data-id="${g.id}">ลบ</button></div>`;
  return h;
}
function reGoal(id) { const c = $('#sheet-card'), k = c.scrollTop; $('#sheet-body').innerHTML = goalHTML(id); c.scrollTop = k; }

/* ---------- แม่แบบ: วิธีบันทึกที่ใช้บ่อย ตั้งค่าไว้ให้แล้ว แก้ได้ทุกช่องในตัวช่วย ---------- */
const ALLD = [0, 1, 2, 3, 4, 5, 6];
const TPL = [
  { t: 'ฝึกทักษะแบบจับเวลา', s: 'ภาษา ดนตรี การพูด · นับตามนาทีจริง จดว่าฝึกอะไร ให้คะแนนความคล่อง', g: { mode: 'active', unit: 'ชั่วโมง', auto: 'hours' }, acts: [{ name: 'ฝึก 60 นาที', kind: 'time', mins: 60, days: ALLD, rate: 'ความคล่อง', ask: 'note', mini: '' }] },
  { t: 'งานใหญ่ที่มีขั้นงาน', s: 'งานวิจัย โปรเจกต์ · จับเวลา จดจุดที่ติดและสิ่งที่จะทำต่อ มีขั้นงานพร้อมวันครบกำหนด', g: { mode: 'active', type: 'committed', unit: 'ชั่วโมง', auto: 'hours' }, acts: [{ name: 'ทำงานชิ้นนี้ 180 นาที', kind: 'time', mins: 180, days: ALLD, rate: 'สมาธิ', ask: 'note,next', mini: '' }] },
  { t: 'ออกกำลังกายแบบจับเวลา', s: 'จับเวลา จดท่าและจำนวนครั้ง ให้คะแนนความเหนื่อย', g: { mode: 'routine' }, acts: [{ name: 'ออกกำลังกาย 20 นาที', kind: 'time', mins: 20, days: ALLD, rate: 'ความเหนื่อย', ask: 'detail', mini: '' }] },
  { t: 'นับครั้งต่อสัปดาห์', s: 'เช่น วิ่ง 3 วัน วันไหนก็ได้ ติ๊กวันที่ทำ ให้คะแนนความเหนื่อย', g: { mode: 'routine' }, acts: [{ name: 'วิ่ง', kind: 'count', perWeek: 3, days: [], rate: 'ความเหนื่อย', ask: '', mini: '' }] },
  { t: 'กิจวัตรเช้า', s: 'ปุ่ม “ตื่นแล้ว” จดเวลาให้เอง · ทำสมาธิ · เขียนสิ่งที่อยู่ในหัว', g: { mode: 'routine', name: 'กิจวัตรเช้า' }, acts: [{ name: 'ตื่นนอน', kind: 'wake', at: '05:50', grace: 25, days: ALLD, mini: '' }, { name: 'ทำสมาธิ', kind: 'check', days: ALLD, mini: '' }, { name: 'เขียนสิ่งที่อยู่ในหัว', kind: 'journal', days: ALLD, mini: '' }] }
];
function tplHTML() {
  return `<div class="sheet-h"><h2>เริ่มจากแม่แบบ</h2><button class="icon-btn" data-act="close" aria-label="ปิด">${I.x}</button></div><p class="hint">เลือกวิธีบันทึกที่ใกล้ที่สุด แล้วแก้ชื่อ จำนวนนาที และวันได้ในขั้นถัดไป</p><div class="menu">${TPL.map((x, i) => `<button class="btn" data-act="tpluse" data-i="${i}">${x.t}<small>${x.s}</small></button>`).join('')}</div>`;
}

/* ---------- ตัวช่วยตั้งเป้า 5 ขั้น ---------- */
const WSTEPS = ['ภาพชีวิต', 'ถ้าไม่ทำ', 'ตัวเลข', 'ราคา', 'ลงมือ'];
const newAct = () => ({ id: '', name: '', mini: '', days: [1, 2, 3, 4, 5], kind: 'check', mins: 30, perWeek: 3, rate: '', ask: '', at: '05:50', grace: 25 });
function openWizard(seed, acts) {
  const g = Object.assign({ name: '', type: 'stretch', mode: 'active', why: '', fear: '', obstacle: '', ifThen: '', price: '', partner: '', unit: '', base: 0, deadline: '', year: '', auto: '' }, seed ? clone(seed) : {});
  const hasTarget = !!seed && num(seed.target) !== num(seed.base), hasOrig = !!seed && seed.orig != null && seed.orig !== '';
  g.plan = hasTarget ? (hasOrig ? seed.orig : seed.target) : '';
  W = { step: 0, g: g, stretch: hasTarget ? hasOrig : true, acts: (acts ? clone(acts) : seed && seed.id ? actsOf(seed.id).map(clone) : []).map(a => Object.assign(newAct(), a, { kind: a.kind || 'check' })) };
  if (!W.acts.length) W.acts = [newAct()];
  openSheet(''); drawWizard();
}
function actEdit(a, i) {
  const k = a.kind || 'check', ask = String(a.ask || '').split(','), opt = (v, t, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${t}</option>`;
  return `<div class="act-edit" data-i="${i}"><label class="f">สิ่งที่จะทำ<input type="text" class="wa-name" id="wa-name-${i}" value="${esc(a.name)}" maxlength="80" placeholder="เช่น ฝึกพูดออกเสียง 20 นาที" autocomplete="off"></label>
    <div class="grid2"><label class="f">วิธีบันทึก<select class="wa-kind" id="wa-kind-${i}" data-live="wkind">${opt('check', 'ติ๊กว่าทำแล้ว', k)}${opt('time', 'จับเวลาเป็นนาที', k)}${opt('count', 'นับครั้งต่อสัปดาห์', k)}${opt('wake', 'เวลาตื่นนอน', k)}${opt('journal', 'เขียนในแอป', k)}</select></label>
    ${k === 'time' ? `<label class="f">นาทีต่อวัน<input type="number" class="wa-mins" id="wa-mins-${i}" inputmode="numeric" min="1" max="1440" step="1" value="${esc(a.mins)}"></label>` : k === 'count' ? `<label class="f">ครั้งต่อสัปดาห์<input type="number" class="wa-per" id="wa-per-${i}" inputmode="numeric" min="1" max="7" step="1" value="${esc(a.perWeek)}"></label>` : k === 'wake' ? `<label class="f">เวลาเป้า<input type="time" class="wa-at" id="wa-at-${i}" value="${esc(a.at || '05:50')}"></label>` : '<span></span>'}</div>
    ${k === 'time' ? '<p class="hint">นับตามนาทีจริง ทำได้ครึ่งหนึ่งของเป้า ได้ครึ่งคะแนน</p>' : ''}
    ${k === 'count' ? '<p class="hint">ทำวันไหนก็ได้ในสัปดาห์ ขอให้ครบจำนวนครั้ง</p>' : ''}
    ${k === 'wake' ? `<label class="f">ผ่อนได้กี่นาที<small>ตื่นไม่เกินช่วงนี้ยังนับว่าผ่าน ช้ากว่านี้ได้ครึ่งคะแนน</small><input type="number" class="wa-grace" inputmode="numeric" min="0" max="180" step="1" value="${esc(a.grace == null ? 0 : a.grace)}"></label>` : ''}
    ${k === 'check' || k === 'time' ? `<label class="f">เวอร์ชันย่อ สำหรับวันยุ่งหรือไม่มีแรง<input type="text" class="wa-mini" id="wa-mini-${i}" value="${esc(a.mini)}" maxlength="80" placeholder="เช่น พูด 2 นาที" autocomplete="off"></label>` : ''}
    ${k === 'count' ? '' : `<div class="days" role="group" aria-label="วันที่ทำ">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button type="button" data-act="wday" data-i="${i}" data-d="${d}" aria-pressed="${(a.days || []).indexOf(d) >= 0}">${DOW[d]}</button>`).join('')}</div>`}
    ${k === 'wake' || k === 'journal' ? '' : `<label class="f">ให้คะแนน 1–5 หลังทำ<select class="wa-rate">${opt('', 'ไม่ให้คะแนน', a.rate || '')}${RATES.map(r => opt(r, r, a.rate || '')).join('')}</select></label>
    <div class="f"><span>จดอะไรหลังทำ</span>${Object.keys(ASKS).map(q => `<label class="check"><input type="checkbox" class="wa-ask" value="${q}" ${ask.indexOf(q) >= 0 ? 'checked' : ''}>${ASKS[q][0]}</label>`).join('')}</div>`}
    ${W.acts.length > 1 ? `<button class="btn sm ghost danger" data-act="wdel" data-i="${i}">ลบข้อนี้</button>` : ''}</div>`;
}
function drawWizard(keep) {
  const g = W.g, s = W.step, sc0 = $('#sheet-card').scrollTop; let b = '';
  if (s === 0) b = `<label class="f">ชื่อเรื่องนี้<input type="text" id="w-name" maxlength="60" value="${esc(g.name)}" placeholder="เช่น ภาษาอังกฤษสำหรับประชุม" autocomplete="off"></label>
    <label class="f">ชีวิตแบบไหนที่อยากได้จากเรื่องนี้<small>ยังไม่ต้องมีตัวเลข เขียนภาพวันธรรมดาหนึ่งวันหลังทำสำเร็จ</small><textarea id="w-why">${esc(g.why)}</textarea></label>
    <label class="f">ภาพ 1 ปี (ถ้ามี)<input type="text" id="w-year" value="${esc(g.year)}" autocomplete="off"></label>`;
  if (s === 1) b = `<label class="f">ถ้าไม่ทำ ชีวิตจะเป็นอย่างไร<small>เขียนให้ชัดและละเอียด ภาพนี้ช่วยให้เริ่มลงมือ</small><textarea id="w-fear">${esc(g.fear)}</textarea></label>
    <label class="f">อุปสรรคที่น่าจะเจอบ่อยที่สุด<input type="text" id="w-obstacle" value="${esc(g.obstacle)}" placeholder="เช่น หลังเลิกงานเหนื่อย" autocomplete="off"></label>
    <label class="f">ถ้าเจอแบบนั้น ฉันจะ…<small>แผน “ถ้า…จะ…” ช่วยให้ไม่หลุดกลางทาง</small><input type="text" id="w-ifthen" value="${esc(g.ifThen)}" placeholder="เช่น ทำเวอร์ชันย่อ 5 นาทีก่อนอาบน้ำ" autocomplete="off"></label>`;
  if (s === 2) b = `<fieldset class="seg"><legend>เป้าแบบไหน</legend>
      <label><input type="radio" name="w-type" value="stretch" data-live="stretch" ${g.type === 'stretch' ? 'checked' : ''}>เป้ายืด<small>ได้ราว 70% ถือว่าดี</small></label>
      <label><input type="radio" name="w-type" value="committed" data-live="stretch" ${g.type === 'committed' ? 'checked' : ''}>ต้องถึง 100%<small>มีเส้นตาย พลาดไม่ได้</small></label></fieldset>
    <div class="grid2"><label class="f">หน่วยวัด<input type="text" id="w-unit" value="${esc(g.unit)}" placeholder="ชั่วโมง ครั้ง บาท %" autocomplete="off"></label><label class="f">ตอนนี้อยู่ที่<input type="number" id="w-base" inputmode="decimal" step="any" data-live="stretch" value="${esc(g.base)}"></label></div>
    <label class="f">เป้าใน 12 สัปดาห์<input type="number" id="w-plan" inputmode="decimal" step="any" data-live="stretch" value="${esc(g.plan)}"></label>
    <div id="w-stretch-box" class="col" style="gap:4px"><label class="check"><input type="checkbox" id="w-stretch" data-live="stretch" ${W.stretch ? 'checked' : ''}>ยืดเป้าขึ้นอีก 40%</label><p class="hint" id="w-stretch-out"></p></div>
    <label class="f">ตัวเลขปัจจุบันมาจากไหน<select id="w-auto">${[['', 'กรอกเอง'], ['hours', 'ชั่วโมงที่จับเวลา (แอปนับให้)'], ['mins', 'นาทีที่จับเวลา (แอปนับให้)'], ['count', 'จำนวนครั้งที่ทำ (แอปนับให้)']].map(o => `<option value="${o[0]}"${(g.auto || '') === o[0] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select></label>
    <label class="f">เส้นตาย (ถ้ามี)<input type="date" id="w-deadline" value="${esc(g.deadline)}"></label>
    <p class="hint">เรื่องที่ไม่มีตัวเลขปลายทาง เช่น กิจวัตร เว้นช่องเป้าไว้ได้ แอปจะวัดจากการทำตามแผนรายสัปดาห์</p>
    <fieldset class="seg three"><legend>เรื่องนี้เป็นแบบไหน</legend>
      <label><input type="radio" name="w-mode" value="active" ${g.mode === 'active' ? 'checked' : ''}>Active<small>ใช้สมาธิ กินช่องโฟกัส</small></label>
      <label><input type="radio" name="w-mode" value="routine" ${g.mode === 'routine' ? 'checked' : ''}>กิจวัตร<small>นับคะแนน ไม่กินช่อง</small></label>
      <label><input type="radio" name="w-mode" value="passive" ${g.mode === 'passive' ? 'checked' : ''}>Passive<small>ทำเบา ๆ ไม่นับ</small></label></fieldset>`;
  if (s === 3) b = `<label class="f">ราคาที่ยอมจ่าย<small>เวลา นิสัย หรือสิ่งที่ต้องลด เพื่อแลกกับเรื่องนี้</small><textarea id="w-price" placeholder="เช่น ซีรีส์วันละ 1 ชั่วโมงหลังเลิกงาน">${esc(g.price)}</textarea></label>
    <label class="f">คู่หูที่จะส่งสรุปรายสัปดาห์ให้ (ถ้ามี)<input type="text" id="w-partner" value="${esc(g.partner)}" autocomplete="off"></label>`;
  if (s === 4) b = `<p class="hint">เขียนเป็นสิ่งที่ทำ ไม่ใช่ผลที่อยากได้ ให้ยากกว่าสบาย ๆ นิดหนึ่ง และผูกกับสิ่งที่ทำอยู่แล้ว เช่น หลังกาแฟเช้า</p>
    ${W.acts.map(actEdit).join('')}
    <button class="btn sm" data-act="wadd">เพิ่มอีกอย่าง</button>`;
  $('#sheet-body').innerHTML = `<div class="sheet-h"><h2>${g.id && g.status === 'now' ? 'แก้ไขเป้า' : 'เรื่องใหม่'}</h2><button class="icon-btn" data-act="close" aria-label="ปิด">${I.x}</button></div>
    <ol class="steps">${WSTEPS.map((t, i) => `<li class="${i === s ? 'on' : i < s ? 'past' : ''}"><button data-act="wgo" data-i="${i}"${i === s ? ' aria-current="step"' : ''}>${t}</button></li>`).join('')}</ol>
    ${b}
    <div class="row end">${s > 0 ? '<button class="btn" data-act="wback">ย้อน</button>' : ''}${s < 4 ? '<button class="btn pri" data-act="wnext">ถัดไป</button>' : ''}<button class="btn ${s === 4 ? 'pri' : ''}" data-act="wsave">บันทึก</button></div>`;
  if (s === 2) LIVE.stretch();
  $('#sheet-card').scrollTop = keep ? sc0 : 0;
}
function collect() {
  if (!W) return;
  const g = W.g, set = (k, id) => { const el = $('#' + id); if (el) g[k] = el.value; };
  set('name', 'w-name'); set('why', 'w-why'); set('year', 'w-year'); set('fear', 'w-fear'); set('obstacle', 'w-obstacle'); set('ifThen', 'w-ifthen');
  set('unit', 'w-unit'); set('base', 'w-base'); set('plan', 'w-plan'); set('deadline', 'w-deadline'); set('price', 'w-price'); set('partner', 'w-partner'); set('auto', 'w-auto');
  const ty = $('input[name="w-type"]:checked'); if (ty) g.type = ty.value;
  const mo = $('input[name="w-mode"]:checked'); if (mo) g.mode = mo.value;
  const sc = $('#w-stretch'); if (sc) W.stretch = sc.checked;
  document.querySelectorAll('#sheet-body .act-edit[data-i]').forEach(el => {
    const a = W.acts[+el.dataset.i]; if (!a) return;
    const val = (c, k) => { const x = $(c, el); if (x) a[k] = x.value; };
    val('.wa-name', 'name'); val('.wa-mini', 'mini'); val('.wa-kind', 'kind'); val('.wa-mins', 'mins'); val('.wa-per', 'perWeek'); val('.wa-at', 'at'); val('.wa-grace', 'grace'); val('.wa-rate', 'rate');
    if ($('.wa-ask', el)) a.ask = Array.from(el.querySelectorAll('.wa-ask:checked')).map(x => x.value).join(',');
  });
}
const LIVE = {
  wkind() { collect(); drawWizard(true); },
  stretch() {
    const ty = $('input[name="w-type"]:checked'), box = $('#w-stretch-box'); if (!box) return;
    const isS = !!ty && ty.value === 'stretch'; box.hidden = !isS; if (!isS) return;
    const b = num($('#w-base').value), p = num($('#w-plan').value), on = $('#w-stretch').checked, out = $('#w-stretch-out');
    if ($('#w-plan').value === '' || p === b) { out.textContent = 'ใส่เป้าที่ต่างจากค่าปัจจุบันก่อน'; return; }
    const t = stretchOf(b, p);
    out.textContent = on ? `เป้ายืดคือ ${fmtN(t)} ถ้าทำได้ ${fmtN(p)} ตามที่ตั้งใจเดิม จะเท่ากับ ${Math.round((p - b) / (t - b) * 100)}% ของเป้ายืด` : `ใช้เป้า ${fmtN(p)} ตามเดิม`;
  }
};
function saveWizard() {
  collect();
  const g = W.g, name = trim(g.name), c = cfg();
  if (!name) { W.step = 0; drawWizard(); return toast('ใส่ชื่อเรื่องก่อน'); }
  const base = num(g.base), plan = g.plan === '' || g.plan == null ? base : num(g.plan), st = g.type === 'stretch' && W.stretch && plan !== base;
  const prev = g.id ? goalOf(g.id) : null, wasNow = !!prev && prev.status === 'now';
  const row = Object.assign({ createdAt: TODAY(), startedAt: '', doneAt: '' }, prev || {}, {
    id: g.id || uid('g'), name: name, type: g.type, mode: g.mode, why: trim(g.why), fear: trim(g.fear), obstacle: trim(g.obstacle), ifThen: trim(g.ifThen),
    price: trim(g.price), partner: trim(g.partner), unit: trim(g.unit), year: trim(g.year), deadline: g.deadline || '', base: base, orig: st ? plan : null, target: st ? stretchOf(base, plan) : plan, auto: g.auto || ''
  });
  let queued = false;
  if (!wasNow) {
    row.current = base;
    if (row.mode === 'active' && goalsNow('active').filter(x => x.id !== row.id).length >= c.maxActive) { row.status = 'queue'; queued = true; if (!prev) row.rank = nextRank(); }
    else { row.status = 'now'; row.rank = nextRank(); row.startedAt = TODAY(); row.doneAt = ''; }
  }
  if (row.hue == null || row.hue === '' || !wasNow) row.hue = freeHue(row.id);
  if (row.current == null || row.current === '') row.current = base;
  Store.put('goals', row);
  const keep = {};
  W.acts.forEach(a => {
    const nm = trim(a.name); if (!nm) return;
    const k = a.kind || 'check', plain = k === 'wake' || k === 'journal';
    const ar = { id: a.id || uid('a'), goalId: row.id, name: nm, mini: k === 'check' || k === 'time' ? trim(a.mini) : '', days: k === 'count' ? [] : (a.days || []).slice().sort((x, y) => x - y), createdAt: a.createdAt || TODAY(), archived: false,
      kind: k, mins: k === 'time' ? clamp(Math.round(num(a.mins)) || 30, 1, 1440) : null, perWeek: k === 'count' ? clamp(Math.round(num(a.perWeek)) || 1, 1, 7) : null, rate: plain ? '' : trim(a.rate), ask: plain ? '' : String(a.ask || ''), at: k === 'wake' ? (/^\d\d:\d\d$/.test(a.at || '') ? a.at : '05:50') : '', grace: k === 'wake' ? clamp(Math.round(num(a.grace)), 0, 180) : null };
    keep[ar.id] = 1; Store.put('actions', ar);
  });
  actsOf(row.id).forEach(a => { if (!keep[a.id]) Store.put('actions', Object.assign({}, a, { archived: true })); });
  if (!S.settings.seasonStart) Store.settings({ seasonStart: monday(TODAY()), maxActive: c.maxActive });
  W = null; closeSheet();
  toast(queued ? `Active ครบ ${c.maxActive} เรื่องแล้ว เก็บ “${name}” ไว้ในคิวรอ` : 'บันทึกแล้ว');
  if (!wasNow && TAB !== 'goals') go('goals');
}

/* ---------- แดชบอร์ด: ติดตามนิสัยรายวัน และเตือนเมื่อขาด ----------
   เกณฑ์เตือนอิงงานวิจัยเรื่องการสร้างนิสัย (รายการอยู่ท้ายแดชบอร์ด)
   ขาด 1 ครั้ง  = ยังไม่กระทบการสร้างนิสัย แต่ครั้งถัดไปคือจุดที่ต้องกลับมา -> เตือนให้ทำวันนี้
   ขาด 2 ครั้งติด = เกินจากที่มีหลักฐานว่าไม่กระทบ -> เตือนแรง   ขาด 7 วัน = ให้เริ่มใหม่ด้วยขนาดที่เล็กลง
   (งานวิจัยไม่ได้ให้ตัวเลขวันสำหรับสองเกณฑ์หลัง เป็นเกณฑ์ที่แอปตั้งเอง) */
const HABIT_MARK = 66;       // เวลาเฉลี่ยจนพฤติกรรมเป็นอัตโนมัติ (Lally et al., 2010; ช่วง 18–254 วัน) ใช้เป็นหมุด ไม่ใช่เส้นชัย
/* สถานะของ action ในวันหนึ่ง: full ทำครบ / part ทำบางส่วน / miss ขาด / today วันนี้ยังไม่ทำ / off ไม่ใช่วันนัด / pre ก่อนเริ่มหรืออนาคต */
const startOf = a => { const g = goalOf(a.goalId), s = a.createdAt || '', gs = (g && g.startedAt) || ''; return gs > s ? gs : s; };
function dayState(a, d) {
  const t = TODAY(); if (d > t || startOf(a) > d) return 'pre';
  const e = doneOn(d)[a.id];
  if (kindOf(a) === 'count') return e && e.full ? 'full' : 'off';
  if ((a.days || []).indexOf(parse(d).getDay()) < 0) return 'off';
  const p = ptsOf(a, e);
  return p >= 1 ? 'full' : p > 0 ? 'part' : d === t ? 'today' : 'miss';
}
function habitStat(a) {
  const t = TODAY(), mk = a.id + t, memo = idx().hs || (idx().hs = {}); if (memo[mk]) return memo[mk];
  const k = kindOf(a), st = startOf(a), o = { cells: [], missRun: 0, missSince: '', dueToday: false, streak: 0, done: 0, due28: 0, hit28: 0, rate28: null, mins7: 0, goal7: 0, weeks: [], missWeeks: 0 };
  for (let i = 27; i >= 0; i--) { const d = addDays(t, -i), s = dayState(a, d); o.cells.push({ d: d, s: s }); if (s === 'full' || s === 'part' || s === 'miss') { o.due28++; if (s !== 'miss') o.hit28++; } }
  o.rate28 = o.due28 ? o.hit28 / o.due28 : null;
  const days = {}; (idx().byAct[a.id] || []).forEach(l => { days[l.date] = 1; });
  o.done = Object.keys(days).filter(d => ptsOf(a, doneOn(d)[a.id]) > 0).length;
  if (k === 'count') {
    const per = Math.max(1, num(a.perWeek) || 1), cur = monday(t);
    for (let i = 7; i >= 0; i--) { const ws = addDays(cur, -7 * i); if (addDays(ws, 6) < (st || t)) continue; o.weeks.push({ ws: ws, n: weekCount(a, ws), per: per, cur: i === 0, partial: ws < st }); }
    for (let i = o.weeks.length - 2; i >= 0 && !o.weeks[i].partial && o.weeks[i].n < per; i--) o.missWeeks++;
    return (memo[mk] = o);
  }
  const s0 = dayState(a, t); o.dueToday = s0 !== 'off' && s0 !== 'pre';
  // ขาดติดกัน: ไล่ย้อนจากเมื่อวาน นับเฉพาะวันที่นัดไว้ จนเจอวันที่ทำ (ถ้าวันนี้ทำแล้ว = 0)
  if (s0 !== 'full' && s0 !== 'part') for (let d = addDays(t, -1), i = 0; i < 400; d = addDays(d, -1), i++) { const s = dayState(a, d); if (s === 'pre') break; if (s === 'off') continue; if (s === 'miss') { o.missRun++; o.missSince = d; } else break; }
  // ทำติดกัน: วันที่ไม่ได้นัดและวันนี้ที่ยังไม่ทำ ไม่ตัดสาย
  for (let d = t, i = 0; i < 400; d = addDays(d, -1), i++) { const s = dayState(a, d); if (s === 'pre') break; if (s === 'off' || s === 'today') continue; if (s === 'miss') break; o.streak++; }
  if (k === 'time') for (let i = 0; i < 7; i++) { const d = addDays(t, -i), s = dayState(a, d), e = doneOn(d)[a.id]; if (e) o.mins7 += e.mins; if (s !== 'off' && s !== 'pre') o.goal7 += num(a.mins); }
  return (memo[mk] = o);
}
const habits = () => { const out = []; scored().forEach(g => actsOf(g.id).forEach(a => out.push(a))); return out; };
const RESTART_DAYS = 7;      // ขาดต่อเนื่องครบกี่วันปฏิทินจึงแนะนำให้เริ่มใหม่ด้วยขนาดที่เล็กลง (เกณฑ์ของแอป ไม่ใช่ตัวเลขจากงานวิจัย)
function habitAlerts() {
  const out = [], t = TODAY();
  habits().forEach(a => {
    const h = habitStat(a), k = kindOf(a);
    if (k === 'count') { if (h.missWeeks) out.push({ a: a, lvl: h.missWeeks >= 2 ? 'risk' : 'warn', n: h.missWeeks, unit: 'w' }); return; }
    if (!h.missRun) return;
    const gap = diffDays(h.missSince, t);
    out.push({ a: a, lvl: h.missRun >= 2 ? 'risk' : 'warn', n: h.missRun, unit: 'd', u: (a.days || []).length >= 7 ? 'วัน' : 'ครั้ง', gap: gap, restart: h.missRun >= 2 && gap >= RESTART_DAYS, today: h.dueToday, part: k === 'time' ? ' ทำบางส่วนก็นับ' : k === 'wake' ? ' ตื่นช้ากว่าเป้าก็ยังนับครึ่ง' : k === 'check' && trim(a.mini) ? ' ทำแบบย่อก็นับ' : '' });
  });
  return out.sort((x, y) => ((y.lvl === 'risk') - (x.lvl === 'risk')) || (y.n - x.n));
}
const alertText = x => x.unit === 'w' ? `ไม่ครบเป้ามา ${x.n} สัปดาห์${x.n >= 2 ? 'ติด ลดจำนวนครั้งลงให้ทำได้จริงก่อน แล้วค่อยเพิ่ม' : ' สัปดาห์นี้ลงวันไว้ล่วงหน้า'}`
  : x.n === 1 ? `ขาดครั้งล่าสุด 1 ครั้ง ยังไม่กระทบการสร้างนิสัย ${x.today ? 'กลับมาทำวันนี้' : 'รอบถัดไปอย่าขาดซ้ำ'}`
  : x.restart ? `ขาดต่อเนื่องมา ${x.gap} วัน เริ่มใหม่ด้วยขนาดที่เล็กลงจนทำได้ทุกครั้ง`
  : `ขาด ${x.n} ${x.u}ติด ${x.today ? 'วันนี้' : 'รอบถัดไป'}ทำให้ได้ก่อน${x.part}`;
const missChip = a => { if (kindOf(a) === 'count') return ''; const h = habitStat(a), n = h.missRun; return n ? `<small class="${n >= 2 ? 't-risk' : 't-warn'}">${n === 1 ? 'ขาดครั้งล่าสุด กลับมาทำวันนี้' : 'ขาด ' + n + ((a.days || []).length >= 7 ? ' วัน' : ' ครั้ง') + 'ติด'}</small>` : ''; };
const segHTML = () => `<div class="segc" role="tablist"><button role="tab" data-act="seg" data-s="dash" aria-selected="${RV_SEG !== 'week'}">แดชบอร์ด</button><button role="tab" data-act="seg" data-s="week" aria-selected="${RV_SEG === 'week'}">ทบทวนสัปดาห์</button></div>`;
function habitRow(a) {
  const h = habitStat(a), k = kindOf(a), t = TODAY(), u = (a.days || []).length >= 7 ? 'วัน' : 'ครั้ง';
  const chip = k === 'count' ? (h.missWeeks ? `<span class="chip ${h.missWeeks >= 2 ? 'risk' : 'warn'}">ไม่ครบ ${h.missWeeks} สัปดาห์</span>` : '')
    : h.missRun ? `<span class="chip ${h.missRun >= 2 ? 'risk' : 'warn'}">ขาด ${h.missRun} ${u}${h.missRun >= 2 ? 'ติด' : ''}</span>` : h.streak >= 2 ? `<span class="chip good">ติด ${h.streak} ${u}</span>` : '';
  const meta = [];
  if (k !== 'count' && h.rate28 != null) meta.push(`28 วัน ${pc(h.rate28)} (${h.hit28}/${h.due28})`);
  if (k === 'time') meta.push(`7 วัน ${fmtDur(h.mins7)}${h.goal7 ? ' จาก ' + fmtDur(h.goal7) : ''}`);
  if (k === 'count') meta.push(`ทำมาแล้ว ${h.done} ครั้ง`);
  return `<button class="hb" data-act="alog" data-id="${a.id}" aria-label="ดูประวัติ: ${esc(a.name)}"><span class="hb-h"><b>${esc(a.name)}</b>${chip}</span>
    <span class="cells">${h.cells.map((c, i) => `<i class="c-${c.s}${c.d === t ? ' now' : ''}${i && parse(c.d).getDay() === 1 ? ' wk' : ''}" title="${fmt(c.d)}"></i>`).join('')}</span>
    ${k === 'count' ? `<span class="wks">${h.weeks.map(w => `<i class="${w.n >= w.per ? 'ok' : w.cur || w.partial ? 'cur' : 'no'}" title="สัปดาห์ ${fmt(w.ws)}">${w.n}/${w.per}</i>`).join('')}</span>` : ''}
    ${meta.length ? `<small>${meta.join(' · ')}</small>` : ''}
    ${k === 'count' ? '' : `<span class="mark"><span class="bar thin" style="--p:${Math.min(100, Math.round(h.done / HABIT_MARK * 100))}"><i class="fill"></i></span><em>ทำมาแล้ว ${h.done} วัน · หมุด ${HABIT_MARK} วัน (ช่วงจริง 18–254)</em></span>`}</button>`;
}
function viewDash() {
  const t = TODAY(), done = doneOn(t), core = dueOn(t).filter(isCore), doneN = core.filter(a => ptsOf(a, done[a.id]) >= 1).length, wk = weekStats(monday(t)), al = habitAlerts(), hs = habits();
  let h = `<div class="tiles"><div class="tile"><b class="num">${doneN}/${core.length}</b><span>วันนี้ทำครบ</span></div><div class="tile"><b class="num">${pc(wk.score)}</b><span>สัปดาห์นี้ตามแผน</span></div>
    <div class="tile ${al.some(x => x.lvl === 'risk') ? 'risk' : al.length ? 'warn' : 'good'}"><b class="num">${al.length}</b><span>${al.length ? 'เรื่องที่ขาดอยู่' : 'ไม่มีเรื่องที่ขาด'}</span></div></div>`;
  if (!hs.length) return h + '<div class="card hint">ยังไม่มีสิ่งที่ทำประจำ เพิ่มเป้าหมายพร้อมสิ่งที่จะทำรายวันก่อน แดชบอร์ดจะเริ่มนับให้</div>' + moneyCards();
  if (al.length) h += `<div class="sec-h"><h2>ต้องดู</h2><small>ขาด 1 = เตือน · ขาด 2 ติด = เตือนแรง</small></div><div class="card"><ul class="als">${al.map(x => `<li class="${x.lvl}"><i></i><div><b>${esc(x.a.name)}</b><small>${alertText(x)}</small></div></li>`).join('')}</ul></div>`;
  h += `<div class="sec-h"><h2>ติดตามรายวัน</h2><small>28 วันล่าสุด แตะเพื่อดูประวัติ</small></div>`;
  scored().forEach(g => { const list = actsOf(g.id); if (!list.length) return; h += `<div class="card hbs" style="--c:${hue(g)}"><div class="g-label"><i class="dot"></i>${esc(g.name)}${g.mode === 'routine' ? '<span class="tag">กิจวัตร</span>' : ''}</div>${list.map(habitRow).join('')}</div>`; });
  h += `<div class="legend"><span><span class="cells"><i class="c-full"></i></span>ทำครบ</span><span><span class="cells"><i class="c-part"></i></span>ทำบางส่วน</span><span><span class="cells"><i class="c-miss"></i></span>ขาด</span><span><span class="cells"><i class="c-off"></i></span>ไม่ใช่วันนัด</span><span><span class="cells"><i class="c-today now"></i></span>วันนี้</span></div>`;
  const ms = S.milestones.filter(m => !m.doneAt && goalOf(m.goalId) && goalOf(m.goalId).status === 'now').sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : 1).slice(0, 5);
  if (ms.length) h += `<div class="sec-h"><h2>ขั้นงานถัดไป</h2></div><div class="card"><ul class="acts">${ms.map(m => `<li class="act"><button class="act-txt" data-act="goal" data-id="${m.goalId}"><b>${esc(m.name)}</b><small class="${m.due && m.due < t ? 't-risk' : ''}">${esc(goalOf(m.goalId).name)}${m.due ? ' · ครบกำหนด ' + fmt(m.due) + ' · ' + msDue(m) : ' · ไม่ได้กำหนดวัน'}</small></button></li>`).join('')}</ul></div>`;
  h += moneyCards();
  h += `<details class="card reread"><summary>เกณฑ์เตือนมาจากงานวิจัยอะไร</summary><ul class="src-list" style="margin-top:8px">
    <li><b>ขาด 1 ครั้งไม่กระทบการสร้างนิสัย</b> แต่คนที่ทำไม่สม่ำเสมอมากสร้างนิสัยไม่สำเร็จ — Lally, van Jaarsveld, Potts &amp; Wardle (2010), European Journal of Social Psychology</li>
    <li><b>กลับมาหลังขาด</b> ในการทดลองกับสมาชิกยิมกว่า 60,000 คน วิธีที่ได้ผลดีที่สุดคือรางวัลเล็กน้อยเมื่อกลับมาหลังขาด 1 ครั้ง — Milkman et al. (2021), Nature</li>
    <li><b>หมุด 66 วัน</b> คือเวลาเฉลี่ยจนพฤติกรรมเป็นอัตโนมัติ ช่วงจริงกว้าง 18–254 วัน (Lally et al., 2010) งานทบทวน 20 การศึกษาได้ค่ากลาง 59–66 วัน ค่าเฉลี่ย 106–154 วัน ช่วง 4–335 วัน — Singh et al. (2024), Healthcare จึงเป็นหมุดบอกระยะ ไม่ใช่เส้นชัย</li>
    <li><b>ออกกำลังกาย</b> อย่างน้อย 4 ครั้งต่อสัปดาห์ต่อเนื่อง 6 สัปดาห์ คือขั้นต่ำที่พบว่าเกิดเป็นนิสัย — Kaushal &amp; Rhodes (2015), Journal of Behavioral Medicine</li>
    <li><b>เกณฑ์ขาด 2 ครั้งติด และขาดต่อเนื่อง ${RESTART_DAYS} วัน</b> เป็นเกณฑ์ที่แอปตั้งเอง งานวิจัยข้างต้นไม่ได้ระบุจำนวนวันที่ถือว่าหลุด</li>
    <li><b>ข้อจำกัด</b> งานที่อ้างข้างต้นศึกษาพฤติกรรมสุขภาพและการออกกำลังกาย ไม่ได้ทดลองกับการเรียนภาษาหรือการทำวิจัย วันที่ทำบางส่วนแอปนับว่าไม่ขาด</li></ul></details>`;
  return h;
}

/* ---------- หน้า: ทบทวน ---------- */
const QS = [['good', 'สัปดาห์นี้ทำอะไรได้ตามที่ตั้งใจ ผลเป็นอย่างไร'], ['better', 'อะไรทำได้ดีกว่าที่คิด จะทำซ้ำอย่างไร'], ['change', 'อะไรยังไม่ดี สัปดาห์หน้าจะทำต่างจากเดิมอย่างไร']];
function weekSummary(ws) {
  const st = weekStats(ws), days = st.moved.filter(m => m !== null).length, mv = st.moved.filter(Boolean).length;
  if (!st.due && !mv) return 'ยังไม่มีข้อมูลของสัปดาห์นี้';
  const parts = [];
  if (st.due) parts.push(`ทำตามแผน ${pc(st.score)} (${fmtN(st.pts)} จาก ${st.due} ครั้ง${st.mini ? ' รวมแบบย่อ ' + st.mini + ' ครั้ง' : ''})`);
  parts.push(`ขยับ ${mv} จาก ${days} วัน`);
  const gl = scored().map(g => [g, st.byGoal[g.id]]).filter(x => x[1] && x[1].due).map(x => [x[0].name, x[1].pts / x[1].due]).sort((a, b) => b[1] - a[1]);
  if (gl.length >= 2) { parts.push(`ไปได้ดีสุด: ${gl[0][0]} ${pc(gl[0][1])}`); if (gl[gl.length - 1][1] < 0.85) parts.push(`ต้องดู: ${gl[gl.length - 1][0]} ${pc(gl[gl.length - 1][1])}`); }
  const fw = foodWeek(ws); if (fw) parts.push(`ค่ากินไม่เกินงบ ${fw.pass} จาก ${fw.rec} วันที่มีรายการ`);
  return parts.join(' · ');
}
function foodWeek(ws) {
  const f = money().food; if (!f || !f.on || !QW || !QW.food) return null;
  const lim = num(f.limit), t = TODAY(); let pass = 0, rec = 0;
  for (let i = 0; i < 7; i++) { const d = addDays(ws, i); if (d > t) break; const a = QW.food[d]; if (!a) continue; rec++; if (a <= lim) pass++; }
  return rec ? { pass: pass, rec: rec } : null;
}
/* รายละเอียดของแต่ละ action ในสัปดาห์: เวลารวม จำนวนครั้ง และคะแนน 1–5 เฉลี่ย */
function actDetails(st) {
  return Object.keys(st.byAct).map(id => st.byAct[id]).filter(x => !x.a.archived && (x.mins > 0 || x.rates.length || kindOf(x.a) === 'count')).map(x => {
    const a = x.a, k = kindOf(a);
    return { name: a.name, val: k === 'time' ? fmtDur(x.mins) + (num(a.mins) && x.due ? ' จาก ' + fmtDur(num(a.mins) * x.due) : '') : k === 'count' ? (x.count || 0) + ' จาก ' + (x.target || num(a.perWeek) || 1) + ' ครั้ง' : fmtN(x.pts) + ' จาก ' + x.due + ' ครั้ง', rate: x.rates.length && trim(a.rate) ? a.rate + 'เฉลี่ย ' + fmtN(avg(x.rates)) + '/5' : '' };
  });
}
function sumText(ws) {
  const si = seasonInfo(), wk = Math.floor(diffDays(si.s, ws) / 7) + 1, st = weekStats(ws), L = [`สรุปสัปดาห์ ${wk}/12 (${fmt(ws)} – ${fmt(addDays(ws, 6))})`, weekSummary(ws)];
  scored().forEach(g => { const gs = st.byGoal[g.id]; L.push(`• ${g.name}` + (hasNum(g) ? `: ${fmtN(goalCur(g))}/${fmtN(g.target)} ${g.unit || ''}` : '') + (gs && gs.due ? ` · ทำตามแผน ${pc(gs.pts / gs.due)}` : '')); });
  actDetails(st).forEach(x => L.push(`  – ${x.name}: ${x.val}${x.rate ? ' · ' + x.rate : ''}`));
  const rv = S.reviews.find(r => r.id === ws); if (rv && rv.change) L.push('สัปดาห์หน้าจะทำต่างจากเดิม: ' + rv.change);
  return L.join('\n');
}
function chart12(sel) {
  const si = seasonInfo(), t = TODAY(), bw = 18, step = bw + 5.45, base = 100, hh = 86, y85 = base - hh * 0.85;
  let s = `<svg class="chart" viewBox="0 0 320 120" role="img" aria-label="คะแนนทำตามแผนของ 12 สัปดาห์"><line x1="8" x2="288" y1="${y85}" y2="${y85}" class="l85"/><text x="292" y="${y85 + 3.5}">85%</text><line x1="8" x2="288" y1="${base}" y2="${base}" class="axl"/>`;
  for (let w = 1; w <= 12; w++) {
    const ws = addDays(si.s, (w - 1) * 7), x = 10 + (w - 1) * step, sc = ws > t ? null : weekStats(ws).score;
    if (sc == null) s += `<rect x="${x}" y="${base - 5}" width="${bw}" height="5" rx="2" class="b-empty"/>`;
    else { const h = Math.max(3, sc * hh); s += `<rect x="${x}" y="${base - h}" width="${bw}" height="${h}" rx="2" class="b${sc >= 0.85 ? ' ok' : ''}${ws === sel ? ' sel' : ''}"/><text x="${x + bw / 2}" y="${base - h - 4}" text-anchor="middle" class="val">${Math.round(sc * 100)}</text>`; }
    s += `<text x="${x + bw / 2}" y="${base + 14}" text-anchor="middle"${w === si.week ? ' class="cur"' : ''}>${w}</text>`;
  }
  return s + '</svg>';
}
function viewReview() { return S.goals.length ? segHTML() + (RV_SEG === 'week' ? viewWeek() : viewDash()) : viewEmpty(); }
function viewWeek() {
  const t = TODAY(), cur = monday(t), si = seasonInfo(), ws = RV_WS || cur, st = weekStats(ws), wk = Math.floor(diffDays(si.s, ws) / 7) + 1;
  const rv = S.reviews.find(r => r.id === ws), editing = !rv || RV_EDIT === ws;
  const firstLog = S.logs.concat(S.wins).reduce((m, r) => r.date && r.date < m ? r.date : m, si.s), minWs = monday(firstLog);
  const sc = st.score, tone = sc == null ? '' : sc >= 0.85 ? 'good' : sc >= 0.6 ? 'warn' : 'risk', C = 2 * Math.PI * 34;
  let h = `<div class="wk-nav"><button class="icon-btn" data-act="wk" data-ws="${addDays(ws, -7)}" ${ws <= minWs ? 'disabled' : ''} aria-label="สัปดาห์ก่อนหน้า">${I.left}</button><div><b class="num">${wk >= 1 && wk <= 12 ? 'สัปดาห์ ' + wk + '/12' : 'นอกซีซัน'}</b><small>${fmt(ws)} – ${fmt(addDays(ws, 6))}</small></div><button class="icon-btn" data-act="wk" data-ws="${addDays(ws, 7)}" ${ws >= cur ? 'disabled' : ''} aria-label="สัปดาห์ถัดไป">${I.right}</button></div>`;
  h += `<section class="card score"><svg class="ring ${tone}" viewBox="0 0 80 80" role="img" aria-label="ทำตามแผน ${pc(sc)}"><circle cx="40" cy="40" r="34" class="ring-bg"/><circle cx="40" cy="40" r="34" class="ring-fg" stroke-dasharray="${(sc || 0) * C} ${C}" transform="rotate(-90 40 40)"/><text x="40" y="46" text-anchor="middle">${pc(sc)}</text></svg>
    <div><h2>ทำตามแผน</h2><p>${esc(weekSummary(ws))}</p><div class="dots" aria-label="วันที่ขยับ">${st.moved.map((m, i) => `<span class="${m === null ? 'fut' : m ? 'on' : 'off'}"><i></i>${DOW[(i + 1) % 7]}</span>`).join('')}</div></div></section>`;
  const rows = scored().map(g => { const gs = st.byGoal[g.id]; return gs && gs.due ? `<li><span>${esc(g.name)}</span><span class="bar thin" style="--c:${hue(g)};--p:${Math.round(gs.pts / gs.due * 100)}"><i class="fill"></i><i class="l85"></i></span><b class="num">${pc(gs.pts / gs.due)}</b></li>` : ''; }).join('');
  if (rows) h += `<div class="sec-h"><h2>รายเป้า</h2><small>ขีดประคือ 85%</small></div><div class="card"><ul class="gbars">${rows}</ul></div>`;
  const det = actDetails(st);
  if (det.length) h += `<div class="sec-h"><h2>เวลาและคะแนนที่บันทึก</h2><small>เทียบกับวันที่นับแล้ว</small></div><div class="card"><ul class="detl">${det.map(x => `<li><span>${esc(x.name)}</span><b class="num">${esc(x.val)}</b>${x.rate ? `<small>${esc(x.rate)}</small>` : ''}</li>`).join('')}</ul></div>`;
  h += `<div class="sec-h"><h2>12 สัปดาห์</h2><small>คะแนนทำตามแผนรายสัปดาห์</small></div><div class="card">${chart12(ws)}</div>`;
  h += `<div class="sec-h"><h2>ทบทวนสัปดาห์</h2><small>ใช้ราว 10 นาที</small></div>`;
  if (editing) {
    h += `<form class="card col" data-form="review" data-ws="${ws}">${QS.map(q => `<label class="f">${q[1]}<textarea id="rv-${q[0]}" data-draft="rv.${q[0]}.${ws}" rows="3">${esc(rv ? rv[q[0]] : '')}</textarea></label>`).join('')}
      <details class="reread"><summary>อ่านทวนภาพชีวิตและสิ่งที่กลัว</summary>${goalsNow('active').map(g => `<div class="kv"><h3>${esc(g.name)}</h3><p${g.why ? '' : ' class="hint"'}>${g.why ? esc(g.why) : 'ยังไม่ได้เขียนภาพชีวิต'}</p>${g.fear ? `<p class="fear">${esc(g.fear)}</p>` : ''}</div>`).join('')}</details>
      <button class="btn pri">บันทึกการทบทวน</button></form>`;
  } else {
    h += `<div class="card col">${QS.map(q => `<div class="kv"><h3>${q[1]}</h3><p${rv[q[0]] ? '' : ' class="hint"'}>${rv[q[0]] ? esc(rv[q[0]]) : 'ไม่ได้ตอบ'}</p></div>`).join('')}<div class="row"><button class="btn sm" data-act="rvedit" data-ws="${ws}">แก้ไข</button></div></div>`;
  }
  h += `<button class="btn" data-act="copysum" data-ws="${ws}">คัดลอกสรุปสัปดาห์ ส่งให้คู่หู</button>`;
  const past = S.reviews.filter(r => r.id !== ws).sort((a, b) => a.id < b.id ? 1 : -1);
  if (past.length) h += `<div class="sec-h"><h2>ทบทวนที่ผ่านมา</h2></div><div class="card menu">${past.map(r => `<button class="btn" data-act="wk" data-ws="${r.id}">${fmt(r.id)} – ${fmt(addDays(r.id, 6))}<small>${esc(String(r.change || r.good || '').slice(0, 70))}</small></button>`).join('')}</div>`;
  return h;
}

/* ---------- หน้า: เรียนรู้ (หยิบแค่ 1) ---------- */
const KINDS = ['คลิป', 'หนังสือ', 'พอดแคสต์', 'บทความ', 'คอร์ส'];
function viewLearn() {
  const t = TODAY(), L = S.learn.slice().sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (a.id < b.id ? 1 : -1));
  const n = L.length, picked = L.filter(x => trim(x.pick)).length, doneN = L.filter(x => x.doneDate).length, ch = L.filter(x => x.changed === 'yes').length;
  const bar = v => `<span class="bar thin" style="--p:${n ? Math.round(v / n * 100) : 0}"><i class="fill"></i></span>`;
  const goals = S.goals.filter(g => g.status !== 'done');
  let h = `<div class="sec-h"><h2>เสพแล้วได้ใช้ไหม</h2><small>นับเมื่อการกระทำเปลี่ยน</small></div>
    <div class="card funnel"><span>เสพ</span>${bar(n)}<b class="num">${n}</b><span>หยิบ 1 ข้อ</span>${bar(picked)}<b class="num">${picked}</b><span>ลงมือทำ</span>${bar(doneN)}<b class="num">${doneN}</b><span>พฤติกรรมเปลี่ยน</span>${bar(ch)}<b class="num">${ch}</b></div>
    <div class="sec-h"><h2>เพิ่งเสพอะไรมา</h2><small>ถามก่อน: เรื่องนี้ช่วยเป้าไหน</small></div>
    <form class="card col" data-form="ladd"><input type="text" id="l-title" maxlength="120" placeholder="ชื่อคลิป หนังสือ หรือพอดแคสต์" aria-label="ชื่อเรื่องที่เสพ" autocomplete="off">
      <div class="grid2"><select id="l-kind" aria-label="ประเภท">${KINDS.map(k => `<option>${k}</option>`).join('')}</select><select id="l-goal" aria-label="ช่วยเป้าไหน"><option value="">ไม่ผูกกับเป้าไหน</option>${goals.map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select></div>
      <button class="btn pri">เพิ่ม</button></form>`;
  if (!n) return h + '<div class="card hint">ยังไม่มีรายการ เพิ่มเรื่องแรก แล้วหยิบแค่ 1 ข้อไปทำวันนี้</div>';
  h += L.map(x => {
    const g = x.goalId ? goalOf(x.goalId) : null;
    let body;
    if (!trim(x.pick)) body = `<form class="inline" data-form="pick" data-id="${x.id}"><input type="text" id="pick-${x.id}" maxlength="140" placeholder="หยิบแค่ 1 ข้อที่จะลงมือทำ" aria-label="ข้อที่จะลงมือทำ" autocomplete="off"><button class="btn">หยิบ</button></form>`;
    else if (!x.doneDate) body = `<div class="kv"><h3>ข้อที่หยิบ</h3><p>${esc(x.pick)}</p></div><div class="row" style="margin-top:8px"><button class="btn sm pri" data-act="ldone" data-id="${x.id}">ทำแล้ววันนี้</button></div>`;
    else if (!x.changed) body = `<div class="kv"><h3>ข้อที่หยิบ · ลงมือเมื่อ ${fmt(x.doneDate)}</h3><p>${esc(x.pick)}</p></div>` + (diffDays(x.doneDate, t) >= 7 ? `<p class="hint" style="margin-top:6px">เจอสถานการณ์เดิมอีกครั้งแล้ว ทำต่างจากเดิมไหม</p><div class="row" style="margin-top:6px"><button class="btn sm pri" data-act="lyes" data-id="${x.id}">ต่างจากเดิม</button><button class="btn sm" data-act="lno" data-id="${x.id}">ยังเหมือนเดิม</button></div>` : `<p class="hint" style="margin-top:6px">อีก ${7 - diffDays(x.doneDate, t)} วันจะถามว่าพฤติกรรมเปลี่ยนไหม</p>`);
    else body = `<div class="kv"><h3>ข้อที่หยิบ</h3><p>${esc(x.pick)}</p></div>`;
    return `<article class="card l-item"><div class="sheet-h"><h3>${esc(x.title)}</h3><button class="x" data-act="ldel" data-id="${x.id}" aria-label="ลบรายการ">${I.x}</button></div>
      <div class="row"><span class="chip plain">${esc(x.kind || 'คลิป')}</span>${g ? `<span class="chip info">${esc(g.name)}</span>` : '<span class="chip warn">ไม่ผูกกับเป้า</span>'}${x.changed === 'yes' ? '<span class="chip good">พฤติกรรมเปลี่ยน</span>' : x.changed === 'no' ? '<span class="chip plain">ยังเหมือนเดิม</span>' : ''}<span class="hint">${fmt(x.date)}</span></div>${body}</article>`;
  }).join('');
  return h;
}

/* ---------- หน้า: ลอง (หาสิ่งที่อยากทำและอยู่กับมันได้นาน) ---------- */
const AGAIN = { yes: 'อยากทำต่อ', meh: 'เฉย ๆ', no: 'ไม่อยากทำต่อ' };
const isOpenB = b => !b.status || b.status === 'open';
function tryStats() {
  const by = {};
  S.tries.forEach(r => { const x = by[r.itemId] || (by[r.itemId] = { n: 0, mins: 0, fun: [], dates: {}, last: r }); x.n++; x.mins += num(r.mins); if (num(r.fun)) x.fun.push(num(r.fun)); x.dates[r.date] = 1; if (r.date + r.id >= x.last.date + x.last.id) x.last = r; });
  Object.keys(by).forEach(k => { by[k].days = Object.keys(by[k].dates).length; by[k].f = avg(by[k].fun); });
  return by;
}
function trySummary() {
  const t = TODAY(), from = addDays(t, -27), rows = S.tries.filter(r => r.date >= from && r.date <= t); if (!rows.length) return null;
  const by = {}; rows.forEach(r => { const x = by[r.itemId] || (by[r.itemId] = { id: r.itemId, name: r.name, n: 0, mins: 0, fun: [], last: r }); x.n++; x.mins += num(r.mins); if (num(r.fun)) x.fun.push(num(r.fun)); if (r.date + r.id >= x.last.date + x.last.id) x.last = r; });
  const list = Object.keys(by).map(k => Object.assign(by[k], { f: avg(by[k].fun) })).sort((a, b) => (b.f || 0) - (a.f || 0) || b.mins - a.mins);
  return { from: from, n: rows.length, mins: rows.reduce((s, r) => s + num(r.mins), 0), list: list, cut: list.filter(x => x.last.again === 'no'), keep: list.filter(x => x.last.again === 'yes') };
}
function tryText() {
  const s = trySummary(); if (!s) return 'ยังไม่มีการลองใน 4 สัปดาห์ล่าสุด';
  const L = [`สรุปการลอง 4 สัปดาห์ (${fmt(s.from)} – ${fmt(TODAY())})`, `ลอง ${s.list.length} อย่าง ${s.n} ครั้ง รวม ${fmtDur(s.mins)}`];
  s.list.forEach((x, i) => L.push(`${i + 1}. ${x.name}: ${x.f ? 'เพลิน ' + fmtN(x.f) + '/5 · ' : ''}${fmtDur(x.mins)} · ${x.n} ครั้ง${x.last.again ? ' · ' + AGAIN[x.last.again] : ''}`));
  if (s.cut.length) L.push('ควรตัดออก: ' + s.cut.map(x => x.name).join(', '));
  return L.join('\n');
}
function viewTry() {
  const t = TODAY(), ws = monday(t), by = tryStats(), items = S.bucket.slice().sort((a, b) => num(a.rank) - num(b.rank)), open = items.filter(isOpenB);
  const tried = open.filter(b => by[b.id]).map(b => ({ b: b, s: by[b.id] })).sort((x, y) => (y.s.f || 0) - (x.s.f || 0) || y.s.mins - x.s.mins), fresh = open.filter(b => !by[b.id]);
  const wk = S.tries.filter(r => r.date >= ws && r.date <= addDays(ws, 6)).length, sum = trySummary(), gone = items.filter(b => !isOpenB(b));
  let h = `<div class="day-h"><div><h2>ลองสิ่งใหม่</h2><p>สัปดาห์ละ 1 ครั้ง ครั้งละ 1–2 ชั่วโมง</p></div><div class="streak"><b class="num">${wk}/1</b><span>สัปดาห์นี้</span></div></div>
    <div class="card"><form class="inline" data-form="badd"><input type="text" id="b-text" maxlength="60" placeholder="อยากลองอะไร ใส่ไว้ก่อน" aria-label="เพิ่มสิ่งที่อยากลอง" autocomplete="off"><button class="btn pri">เพิ่ม</button></form></div>`;
  if (!items.length) return h + '<div class="card hint">ใส่ทุกอย่างที่อยากลองลงในรายการก่อน แล้วหยิบมาลองสัปดาห์ละอย่าง จดว่าเพลินแค่ไหนและอยากทำต่อไหม อันที่กลับไปทำซ้ำเองคือคำตอบ</div>';
  if (fresh.length) h += `<div class="sec-h"><h2>ยังไม่ได้ลอง</h2><small>${fresh.length} อย่าง</small></div><div class="card"><ul class="acts">${fresh.map(b => `<li class="act"><div class="act-txt"><b>${esc(b.name)}</b></div><button class="btn sm pri" data-act="tryopen" data-id="${b.id}">ลองแล้ว</button><button class="x" data-act="bcut" data-id="${b.id}" aria-label="ตัดออก">${I.x}</button></li>`).join('')}</ul></div>`;
  if (tried.length) h += `<div class="sec-h"><h2>อันดับสิ่งที่ลองแล้ว</h2><small>เรียงตามความเพลิน แล้วตามเวลา</small></div>` + tried.map((x, i) => {
    const s = x.s, rep = s.days >= 3, nt = trim(s.last.note);
    return `<article class="card col t-item"><div class="goal-h"><span class="rank num">${i + 1}</span><b>${esc(x.b.name)}</b>${rep ? '<span class="chip good">กลับมาทำซ้ำเอง</span>' : ''}</div>
      <div class="row"><span class="chip info">เพลิน ${s.f ? fmtN(s.f) : '–'}/5</span><span class="chip plain">${fmtDur(s.mins)}</span><span class="chip plain">${s.n} ครั้ง</span>${s.last.again ? `<span class="chip ${s.last.again === 'yes' ? 'good' : s.last.again === 'no' ? 'risk' : 'plain'}">${AGAIN[s.last.again]}</span>` : ''}</div>
      ${nt ? `<p class="hint">ล่าสุด ${fmt(s.last.date)}: ${esc(nt)}</p>` : ''}
      <div class="row"><button class="btn sm pri" data-act="tryopen" data-id="${x.b.id}">ลองอีกครั้ง</button>${rep ? `<button class="btn sm" data-act="bpromote" data-id="${x.b.id}">ยกเป็นเป้าหมาย</button>` : ''}<button class="btn sm ghost" data-act="bcut" data-id="${x.b.id}">ตัดออก</button></div></article>`;
  }).join('');
  if (sum) h += `<div class="sec-h"><h2>สรุป 4 สัปดาห์ล่าสุด</h2><small>${fmt(sum.from)} – ${fmt(t)}</small></div><div class="card col">
    <div class="stats"><div><b class="num">${sum.list.length}</b><span>อย่างที่ลอง</span></div><div><b class="num">${sum.n}</b><span>ครั้ง</span></div><div><b class="num">${fmtDur(sum.mins)}</b><span>เวลารวม</span></div></div>
    ${sum.keep.length ? `<p><b>อยากทำต่อ:</b> ${sum.keep.map(x => esc(x.name)).join(', ')}</p>` : ''}${sum.cut.length ? `<p><b>ควรตัดออก:</b> ${sum.cut.map(x => esc(x.name)).join(', ')}</p>` : ''}
    <div class="row"><button class="btn sm" data-act="trycopy">คัดลอกสรุป</button><button class="btn sm" data-act="tryrev">ทบทวนรอบนี้แล้ว</button>${cfg().tryReviewed ? `<span class="hint">ทบทวนล่าสุด ${fmt(cfg().tryReviewed)}</span>` : ''}</div></div>`;
  if (gone.length) h += `<details class="card reread flat"><summary>ตัดออกหรือยกเป็นเป้าแล้ว ${gone.length} อย่าง</summary><ul class="acts">${gone.map(b => `<li class="act"><div class="act-txt"><b>${esc(b.name)}</b><small>${b.status === 'promoted' ? 'ยกเป็นเป้าหมายแล้ว' : 'ตัดออก'}${by[b.id] ? ' · ลอง ' + by[b.id].n + ' ครั้ง' : ''}</small></div><button class="btn sm" data-act="bback" data-id="${b.id}">นำกลับมา</button></li>`).join('')}</ul></details>`;
  return h;
}
function openTry(id) {
  const b = S.bucket.find(x => x.id === id); if (!b) return;
  TRY = { id: id, fun: 0, again: '' };
  openSheet(`<div class="sheet-h"><h2>ลอง: ${esc(b.name)}</h2><button class="icon-btn" data-act="close" aria-label="ปิด">${I.x}</button></div><form class="col" data-form="try">
    <label class="f">ใช้เวลากี่นาที<input type="number" id="t-mins" inputmode="numeric" min="1" max="1440" step="1"></label>
    <div class="f"><span>ความเพลิน 1–5</span><small>5 คือเวลาหายไปโดยไม่รู้ตัว</small><div class="rate" role="group" aria-label="ความเพลิน">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-act="tryfun" data-n="${n}" aria-pressed="false">${n}</button>`).join('')}</div></div>
    <div class="f"><span>อยากทำต่อไหม</span><div class="rate three" role="group" aria-label="อยากทำต่อไหม">${Object.keys(AGAIN).map(k => `<button type="button" data-act="tryagain" data-v="${k}" aria-pressed="false">${AGAIN[k]}</button>`).join('')}</div></div>
    <label class="f">ชอบหรือไม่ชอบตรงไหน<input type="text" id="t-note" maxlength="200" autocomplete="off"></label>
    <button class="btn pri">บันทึกการลอง</button></form>`);
  $('#t-mins').focus();
}

/* ---------- แผ่นล่าง: เพิ่ม / ตั้งค่า ---------- */
function addHTML() {
  return `<div class="sheet-h"><h2>เพิ่ม</h2><button class="icon-btn" data-act="close" aria-label="ปิด">${I.x}</button></div><div class="menu">
    <button class="btn" data-act="newgoal">เรื่องใหม่ที่จะทำจริงจัง<small>ตัวช่วย 5 ขั้น: ภาพชีวิต ถ้าไม่ทำ ตัวเลข ราคา ลงมือ</small></button>
    <button class="btn" data-act="tpl">เริ่มจากแม่แบบ<small>จับเวลา · นับครั้งต่อสัปดาห์ · กิจวัตรเช้า · งานที่มีขั้นงาน</small></button>
    <button class="btn" data-act="money">กติกาเงิน<small>ค่ากินต่อวัน เงินเก็บรายเดือน ค่างวด ดึงจาก Quest Wallet</small></button>
    <button class="btn" data-act="focus" data-to="try" data-el="b-text">สิ่งที่อยากลอง<small>ใส่ไว้ก่อน แล้วหยิบมาลองสัปดาห์ละอย่าง</small></button>
    <button class="btn" data-act="focus" data-to="goals" data-el="q-text">จดสิ่งที่อยากทำเข้าคิวรอ<small>ยังไม่ต้องเริ่ม แค่เอาออกจากหัว</small></button>
    <button class="btn" data-act="focus" data-to="learn" data-el="l-title">เรื่องที่เพิ่งเสพ<small>คลิป หนังสือ พอดแคสต์ แล้วหยิบแค่ 1 ข้อ</small></button>
    <button class="btn" data-act="focus" data-to="today" data-el="win-text">Small win ของวันนี้</button></div>`;
}
function settingsHTML() {
  const c = cfg();
  return `<div class="sheet-h"><h2>ตั้งค่า</h2><button class="icon-btn" data-act="close" aria-label="ปิด">${I.x}</button></div>
    <p class="hint">${API ? 'ข้อมูลเก็บใน Google Sheet ของคุณ ผ่าน Apps Script' : 'โหมดในเครื่อง: ยังไม่ได้เชื่อม Google Sheet ข้อมูลอยู่ในเบราว์เซอร์นี้เท่านั้น'}</p>
    <label class="f">ตัวฉันในเวอร์ชันที่อยากเป็น<small>ใช้เป็นคำถามเตือนตัวเองในวันที่ไม่มีแรง</small><input type="text" id="s-identity" maxlength="120" value="${esc(c.identity)}" placeholder="เช่น คนที่ลงมือก่อนแล้วค่อยปรับ" autocomplete="off"></label>
    <div class="grid2"><label class="f">ซีซันเริ่มวันที่<input type="date" id="s-start" value="${esc(c.seasonStart)}"></label><label class="f">Active พร้อมกันได้สูงสุด<select id="s-max">${[1, 2, 3].map(n => `<option${n === num(c.maxActive) ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <div class="row"><button class="btn pri" data-act="savecfg">บันทึกตั้งค่า</button><button class="btn" data-act="newseason">เริ่มซีซันใหม่สัปดาห์นี้</button><button class="btn" data-act="money">กติกาเงินและ Quest Wallet</button></div>
    <div class="kv"><h3>ที่มาของแต่ละส่วน</h3><ul class="src-list">
      <li><b>ภาพชีวิต · ถ้าไม่ทำ · ราคาที่ยอมจ่าย</b> คลิป 7 เทคนิคตั้งเป้าหมาย</li>
      <li><b>แผน “ถ้า…จะ…”</b> implementation intentions (Gollwitzer &amp; Sheeran, 2006)</li>
      <li><b>เป้ายืด +40% และโซน 70%</b> แนวทาง OKR ของ Google ใช้กับเป้ายืดเท่านั้น</li>
      <li><b>รอบ 12 สัปดาห์ และเส้น 85%</b> The 12 Week Year (Moran &amp; Lennington)</li>
      <li><b>คู่หูและสรุปรายสัปดาห์</b> Matthews (2015), Dominican University of California</li>
      <li><b>Small win</b> The Progress Principle (Amabile &amp; Kramer, 2011)</li>
      <li><b>Raw action · ตัวฉันปลายทาง</b> คลิปช่วงคั่นกลางระหว่างตัวเองสองเวอร์ชัน</li>
      <li><b>คิวรอ · Active/Passive · ไม่เกิน 3 เรื่อง · ย่อแต่ไม่เลิก</b> คลิปสนใจหลายอย่างแต่ไม่ได้เริ่ม</li>
      <li><b>หยิบแค่ 1 · เสพอย่างมีเป้า</b> คลิปกับดักพัฒนาตัวเองแบบปลอม</li>
      <li><b>จับเวลา · นับครั้ง · กิจวัตร · ขั้นงาน · กติกาเงิน · ลองสิ่งใหม่</b> วิธีบันทึกที่เจ้าของแอปเลือกเองรายข้อ</li>
      <li><b>เกณฑ์เตือนเมื่อขาด · หมุด 66 วัน</b> Lally et al. (2010) · Milkman et al. (2021) · Singh et al. (2024) รายละเอียดอยู่ท้ายแดชบอร์ด</li></ul></div>
    <div class="row"><button class="btn sm" data-act="exportjson">คัดลอกข้อมูลทั้งหมด (JSON)</button>${API ? '<button class="btn sm" data-act="logout">ออกจากระบบเครื่องนี้</button>' : ''}<button class="btn sm danger" data-act="clearall">ล้างข้อมูลทั้งหมด</button></div>
    <p class="hint"><a href="../" style="color:var(--accent)">เปิด Quest Wallet</a></p>`;
}

/* ---------- ข้อมูลตัวอย่าง (กดจากหน้าว่างเท่านั้น) ---------- */
const SAMPLE = {
  goals: [
    { name: 'พูดอังกฤษในที่ประชุมได้', type: 'stretch', unit: 'ชั่วโมงฝึกพูด', base: 0, orig: 20, target: 28, current: 4, why: 'เข้าประชุมกับทีมต่างชาติแล้วตอบได้เอง ไม่ต้องรอคนแปล', fear: 'อีกหนึ่งปียังต้องเลี่ยงงานที่ใช้ภาษาอังกฤษ และเห็นคนอื่นได้โอกาสนั้นไป', obstacle: 'หลังเลิกงานเหนื่อย', ifThen: 'ทำเวอร์ชันย่อ 2 นาทีก่อนอาบน้ำ', price: 'ซีรีส์ 30 นาทีช่วงเช้า', actions: [{ name: 'ฝึกตอบคำถามออกเสียง 20 นาที', mini: 'ตอบ 1 คำถาม 2 นาที', days: [1, 2, 3, 4, 5], p: 'ffmf-ff' }, { name: 'คุยกับคู่ฝึก 30 นาที', mini: 'ส่งข้อความเสียง 1 นาที', days: [6], p: 'f' }] },
    { name: 'ออกกำลังกายให้เป็นกิจวัตร', type: 'committed', unit: 'ครั้ง', base: 0, target: 36, current: 3, why: 'ขึ้นบันไดสามชั้นแล้วไม่หอบ', obstacle: 'ฝนตก', ifThen: 'ทำตามคลิป 10 นาทีในห้อง', actions: [{ name: 'ออกกำลังกาย 30 นาที', mini: 'เดินเร็ว 10 นาที', days: [1, 3, 5], p: 'f-m' }] },
    { name: 'เปิดร้านออนไลน์เล็ก ๆ', type: 'stretch', unit: 'ออร์เดอร์', base: 0, orig: 10, target: 14, current: 0, actions: [{ name: 'ทำร้าน 45 นาที', mini: 'ถ่ายรูปสินค้า 1 ชิ้น', days: [2, 4, 0], p: '-f-' }] },
    { name: 'อ่านหนังสือก่อนนอน', mode: 'passive', type: 'stretch', unit: 'เล่ม', base: 0, target: 3, current: 0, actions: [{ name: 'อ่าน 10 หน้า', mini: 'อ่าน 1 หน้า', days: [0, 1, 2, 3, 4, 5, 6], p: 'f-' }] },
    { name: 'หัดวาดรูป', status: 'queue' }, { name: 'ทำพอดแคสต์', status: 'queue' }
  ],
  wins: [['ตอบคำถามได้ 3 ข้อโดยไม่หยุดคิดคำ', 1], ['เดินเร็วครบ 30 นาที', 2], null, ['ถ่ายรูปสินค้าได้ 4 ชิ้น', 3], ['ฝึกพูดก่อนเข้างาน', 1], null, ['คุยกับคู่ฝึกครบ 30 นาที', 1], ['ฝึกพูดทั้งที่ง่วง', 1], null, null, null, null, null],
  review: { good: 'ฝึกพูดตอนเช้าได้เกือบทุกวัน', better: 'วันที่เหนื่อยยังทำเวอร์ชันย่อได้', change: 'ร้านออนไลน์ไม่ขยับ จะย้ายไปทำเช้าวันเสาร์' },
  learn: [{ title: 'ฝึก shadowing 10 นาทีต่อวัน', kind: 'คลิป', goal: 1, pick: 'ลอง shadowing 1 คลิปสั้น', done: -8, ago: -9 }, { title: 'The 12 Week Year', kind: 'หนังสือ', ago: -3 }, { title: 'เริ่มขายของออนไลน์', kind: 'พอดแคสต์', goal: 3, pick: 'ตั้งราคาสินค้า 3 ชิ้นแรก', ago: -1 }]
};
function loadSample() {
  const today = TODAY(), start = addDays(monday(today), -7), acts = [];
  let qr = 100;
  SAMPLE.goals.forEach((g, i) => {
    const id = 's' + (i + 1), status = g.status || 'now', base = g.base || 0, current = g.current != null ? g.current : base;
    Store.put('goals', { id: id, name: g.name, type: g.type || 'stretch', mode: g.mode || 'active', status: status, rank: status === 'queue' ? qr++ : i + 1, hue: i % 5, why: g.why || '', fear: g.fear || '', obstacle: g.obstacle || '', ifThen: g.ifThen || '', price: g.price || '', partner: '', unit: g.unit || '', base: base, orig: g.orig != null ? g.orig : null, target: g.target != null ? g.target : 0, current: current, deadline: '', year: '', createdAt: start, startedAt: status === 'now' ? start : '', doneAt: '' });
    (g.actions || []).forEach((a, j) => { const ar = { id: id + 'a' + (j + 1), goalId: id, name: a.name, mini: a.mini || '', days: a.days.slice(), createdAt: start, archived: false }; acts.push([ar, a.p || 'ff-fmf']); Store.put('actions', ar); });
  });
  let n = 0;
  for (let d = start; d < today; d = addDays(d, 1), n++) {
    const dow = parse(d).getDay();
    acts.forEach((x, k) => { if (x[0].days.indexOf(dow) < 0) return; const ch = x[1][(n + k) % x[1].length]; if (ch === 'f' || ch === 'm') Store.put('logs', { id: d + '_' + x[0].id, date: d, actionId: x[0].id, goalId: x[0].goalId, level: ch === 'f' ? 'full' : 'mini' }); });
    const w = SAMPLE.wins[n]; if (w) Store.put('wins', { id: 'sw' + n, date: d, text: w[0], goalId: 's' + w[1] });
  }
  Store.put('reviews', Object.assign({ id: start, score: null, savedAt: addDays(start, 6) }, SAMPLE.review));
  SAMPLE.learn.forEach((l, i) => Store.put('learn', { id: 'sl' + (i + 1), date: addDays(today, l.ago || 0), title: l.title, kind: l.kind, goalId: l.goal ? 's' + l.goal : '', pick: l.pick || '', pickDate: l.pick ? addDays(today, l.ago || 0) : '', doneDate: l.done != null ? addDays(today, l.done) : '', changed: '' }));
  Store.settings({ seasonStart: start, maxActive: 3, demo: 'sample' });
  render(); toast('ใส่ข้อมูลตัวอย่างแล้ว');
}
function clearAll() {
  TABLES.forEach(t => S[t].slice().forEach(r => Store.del(t, r.id)));
  Store.settings({ demo: '', seasonStart: monday(TODAY()), money: null, tryReviewed: '' });
  LS.del(K.drafts); D = {}; TM = null; LS.del(K.timer);
}

/* ---------- แสดงผล ---------- */
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2600); }
function renderSync() {
  const el = $('#sync'); if (!el) return;
  const st = !API ? ['local', 'เก็บในเครื่องนี้'] : Store.held ? ['offline', 'รอส่ง ' + OUT.length] : Store.busy ? ['pending', 'กำลังซิงก์…'] : Store.sync === 'offline' ? ['offline', OUT.length ? 'ออฟไลน์ · รอส่ง ' + OUT.length : 'ออฟไลน์'] : OUT.length ? ['pending', 'รอส่ง ' + OUT.length] : ['ok', 'ซิงก์แล้ว'];
  el.className = 'sync ' + st[0]; el.innerHTML = '<i></i>' + st[1];
}
function renderTop() {
  const si = seasonInfo(); let h = '';
  for (let w = 1; w <= 12; w++) h += `<i class="${w < si.week ? 'past' : w === si.week ? 'now' : ''}"${w === si.week ? ` style="--d:${Math.round((((si.day % 7) + 7) % 7 + 0.5) / 7 * 100)}%"` : ''}></i>`;
  $('#ruler').innerHTML = h;
  $('#ruler-cap').innerHTML = si.over ? '<span>ซีซันนี้ครบ 12 สัปดาห์แล้ว</span><span></span>' : si.pre ? `<span>ซีซันเริ่ม ${fmt(si.s)}</span><span></span>` : `<span>สัปดาห์ <b class="num">${si.week}</b>/12</span><span>${fmt(si.s)} – ${fmt(si.end)}</span>`;
  document.querySelectorAll('.tabs [data-tab]').forEach(b => { if (b.dataset.tab === TAB) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  renderSync();
}
function render() {
  renderPending = false; renderTop();
  const v = $('#view'), st = v.scrollTop;
  if (!READY) { v.innerHTML = '<div class="loading">กำลังโหลดข้อมูล…</div>'; return; }
  const tmA = TM ? actOf(TM.aid) : null;
  v.innerHTML = (API ? '' : '<div class="banner local"><span>ยังไม่ได้เชื่อม Google Sheet ข้อมูลอยู่เฉพาะเบราว์เซอร์นี้ เปิดจากเครื่องอื่นจะไม่เห็น</span></div>')
    + (Store.held ? `<div class="banner local"><span>ฝั่ง Google Sheet ยังเป็นรุ่นเก่า รายการใหม่ ${OUT.length} รายการเก็บอยู่ในเครื่องนี้ก่อน ยังไม่หาย จะส่งเองเมื่อฝั่งนั้นอัปเดต</span></div>` : '')
    + (tmA ? `<div class="banner tm"><span>กำลังจับเวลา: ${esc(tmA.name)}</span><b class="num" data-tm>${clock(Date.now() - TM.t0)}</b><button class="btn sm" data-act="tmstop">หยุดและบันทึก</button></div>` : '')
    + ({ today: viewToday, goals: viewGoals, review: viewReview, learn: viewLearn, try: viewTry }[TAB])();
  v.querySelectorAll('[data-draft]').forEach(el => { const val = D[el.dataset.draft]; if (val != null && !el.value) el.value = val; });
  v.scrollTop = lastTab === TAB ? st : 0; lastTab = TAB;
}
const typing = () => { const ae = document.activeElement; return !!ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName); };
function softRender() { if (sheetOpen || typing()) { renderPending = true; renderSync(); return; } render(); }
function go(tab) { if (TABS.indexOf(tab) < 0) return; TAB = tab; if (location.hash.slice(1) !== tab) location.hash = tab; render(); }
function openSheet(html) { $('#sheet-body').innerHTML = html; $('#sheet').hidden = false; sheetOpen = true; const c = $('#sheet-card'); c.scrollTop = 0; c.focus(); }
function closeSheet() { $('#sheet').hidden = true; $('#sheet-body').innerHTML = ''; sheetOpen = false; W = null; LG = null; MF = null; TRY = null; render(); }
function hideSheet() { $('#sheet').hidden = true; sheetOpen = false; W = null; LG = null; MF = null; TRY = null; }
setInterval(() => { if (!TM) return; const x = clock(Date.now() - TM.t0); document.querySelectorAll('[data-tm]').forEach(el => { el.textContent = x; }); }, 1000);
function copy(text) {
  const fallback = () => { openSheet(`<div class="sheet-h"><h2>คัดลอกข้อความนี้</h2><button class="icon-btn" data-act="close" aria-label="ปิด">${I.x}</button></div><textarea id="copy-area" rows="10" readonly>${esc(text)}</textarea>`); const ta = $('#copy-area'); ta.focus(); ta.select(); };
  try { navigator.clipboard.writeText(text).then(() => toast('คัดลอกแล้ว'), fallback); } catch (e) { fallback(); }
}
function setDone(aid, level) {
  const a = S.actions.find(x => x.id === aid); if (!a) return;
  const t = TODAY(), id = t + '_' + aid, cur = S.logs.find(l => l.id === id);
  if (cur && cur.level === level) Store.del('logs', id); else Store.put('logs', { id: id, date: t, actionId: aid, goalId: a.goalId, level: level, mins: null, rate: null, note: '', detail: '', next: '', at: '' });
  render();
}
const addWin = (text, goalId) => Store.put('wins', { id: uid('w'), date: TODAY(), text: text, goalId: goalId || '' });

/* ---------- การกดและฟอร์ม ---------- */
const ACT = {
  close() { closeSheet(); },
  sync() { if (hasMoney()) Qw.refresh(true); if (!API) return toast('โหมดในเครื่อง ยังไม่ได้เชื่อม Google Sheet'); toast('กำลังซิงก์…'); Store.fresh = true; Store.load(); },
  settings() { openSheet(settingsHTML()); },
  add() { openSheet(addHTML()); },
  go(d) { if (sheetOpen) hideSheet(); if (d.seg) RV_SEG = d.seg; go(d.to); },
  seg(d) { RV_SEG = d.s === 'week' ? 'week' : 'dash'; render(); $('#view').scrollTop = 0; },
  focus(d) { hideSheet(); go(d.to); const el = $('#' + d.el); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } },
  tog(d) {
    const a = actOf(d.id); if (!a) return;
    const t = TODAY(), k = kindOf(a), e = doneOn(t)[a.id], own = e ? e.rows.find(l => l.id === t + '_' + a.id) : null;
    if (k === 'wake') {
      if (own) return openLog({ aid: a.id, id: own.id });
      const at = nowHM(), lv = wakeLevel(a, at);
      Store.put('logs', { id: t + '_' + a.id, date: t, actionId: a.id, goalId: a.goalId, level: lv, mins: null, rate: null, note: '', detail: '', next: '', at: at });
      render(); return toast('ตื่น ' + at + ' น. ' + (lv === 'full' ? 'ทันเวลา' : 'ช้ากว่าช่วงผ่อน นับครึ่งคะแนน'));
    }
    if (k === 'journal' || ((k === 'check' || k === 'count') && hasExtra(a))) return openLog({ aid: a.id, id: own && own.level !== 'mini' ? own.id : '' });
    setDone(a.id, 'full');
  },
  tm(d) {
    if (TM && TM.aid === d.id) return ACT.tmstop();
    if (TM) return toast('กำลังจับเวลาเรื่องอื่นอยู่ หยุดเรื่องนั้นก่อน');
    TM = { aid: d.id, t0: Date.now() }; LS.set(K.timer, TM); render();
  },
  tmstop() { if (!TM) return; if (!actOf(TM.aid)) { TM = null; LS.del(K.timer); return render(); } openLog({ aid: TM.aid, mins: Math.max(1, Math.round((Date.now() - TM.t0) / 60000)), timer: true }); },
  tmdrop() { TM = null; LS.del(K.timer); closeSheet(); toast('ทิ้งรอบนี้แล้ว'); },
  addmins(d) { openLog({ aid: d.id }); },
  alog(d) { openSheet(alogHTML(d.id)); },
  lgedit(d) { openLog({ aid: d.aid, id: d.id }); },
  lgrate(d, b) { if (!LG) return; const n = +d.n; LG.rate = LG.rate === n ? 0 : n; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.n === LG.rate))); },
  lgdel(d) { Store.del('logs', d.id); closeSheet(); toast('ลบแล้ว'); },
  mstog(d) { const m = S.milestones.find(x => x.id === d.id); if (!m) return; const on = !m.doneAt; Store.put('milestones', Object.assign({}, m, { doneAt: on ? TODAY() : '' })); if (on) { addWin('จบขั้นงาน: ' + m.name, m.goalId); toast('นับเป็น small win ของวันนี้แล้ว'); } reGoal(m.goalId); },
  msdel(d) { const m = S.milestones.find(x => x.id === d.id); if (!m) return; Store.del('milestones', m.id); reGoal(m.goalId); },
  gup(d) { const L = S.goals.filter(g => g.status === 'now').sort((a, b) => num(a.rank) - num(b.rank)), i = L.findIndex(g => g.id === d.id); if (i < 1) return toast('อยู่บนสุดแล้ว'); const a = L[i], b = L[i - 1], ra = num(a.rank), rb = num(b.rank); Store.put('goals', Object.assign({}, a, { rank: rb })); Store.put('goals', Object.assign({}, b, { rank: ra === rb ? rb + 1 : ra })); reGoal(d.id); toast('เลื่อนขึ้นแล้ว ลำดับนี้ใช้กับหน้าวันนี้'); },
  tpl() { openSheet(tplHTML()); },
  tpluse(d) { const x = TPL[+d.i]; if (x) openWizard(Object.assign({}, x.g), x.acts); },
  money() { openMoney(); },
  qwpin() { if (!QW_URL) return toast('ยังไม่พบที่อยู่ของ Quest Wallet'); collectMoney(); PIN = { mode: 'qw', buf: '', first: '', msg: '', busy: false, err: false }; drawPin(); },
  pinx() { PIN = null; drawPin(); },
  qwsync() { toast('กำลังอ่านจาก Quest Wallet…'); Qw.refresh(true); },
  qwunlink() { collectMoney(); Qw.unlink(); if (MF) drawMoney(); toast('เลิกเชื่อม Quest Wallet ในเครื่องนี้แล้ว'); },
  mpadd() { collectMoney(); MF.save.push({ id: uid('p'), name: '', amount: '', walletId: '' }); drawMoney(); },
  mpdel(d) { collectMoney(); MF.save.splice(+d.i, 1); drawMoney(); },
  mark(d) { setMark(d.k, d.p, d.v); render(); toast('บันทึกแล้ว'); },
  tryopen(d) { openTry(d.id); },
  tryfun(d, b) { if (!TRY) return; const n = +d.n; TRY.fun = TRY.fun === n ? 0 : n; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.n === TRY.fun))); },
  tryagain(d, b) { if (!TRY) return; TRY.again = TRY.again === d.v ? '' : d.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === TRY.again))); },
  bcut(d) { const b = S.bucket.find(x => x.id === d.id); if (!b) return; if (S.tries.some(r => r.itemId === b.id)) Store.put('bucket', Object.assign({}, b, { status: 'cut' })); else Store.del('bucket', b.id); render(); toast('ตัดออกแล้ว'); },
  bback(d) { const b = S.bucket.find(x => x.id === d.id); if (b) { Store.put('bucket', Object.assign({}, b, { status: 'open' })); render(); } },
  bpromote(d) { const b = S.bucket.find(x => x.id === d.id); if (!b) return; FORM.qput(b.name); Store.put('bucket', Object.assign({}, b, { status: 'promoted' })); render(); toast('ยก “' + b.name + '” เข้าคิวรอในหน้าเป้าหมายแล้ว'); },
  tryrev() { Store.settings({ tryReviewed: TODAY() }); render(); toast('บันทึกว่าทบทวนแล้ว'); },
  trycopy() { copy(tryText()); },
  mini(d) { setDone(d.id, 'mini'); },
  raw() { openSheet(rawHTML()); },
  rawdo(d) { const a = S.actions.find(x => x.id === d.id); if (!a) return; if (dueOn(TODAY()).some(x => x.id === a.id)) { hideSheet(); setDone(a.id, 'mini'); } else { addWin('ทำแบบย่อ: ' + a.mini, a.goalId); closeSheet(); } toast('นับแล้ว ขยับได้ก็คือได้'); },
  windel(d) { Store.del('wins', d.id); render(); },
  recx(d) { const ids = dismissed().concat([d.id]); LS.set(K.dismiss, { date: TODAY(), ids: ids }); render(); },
  recmore() { SHOW_RECS = !SHOW_RECS; render(); },
  goal(d) { openSheet(goalHTML(d.id)); },
  gedit(d) { openWizard(goalOf(d.id)); },
  gstep(d) { const el = $('#g-val'); el.value = Math.round((num(el.value) + num(d.d)) * 10) / 10; },
  gval(d) { const g = goalOf(d.id); if (!g) return; const v = num($('#g-val').value), t = TODAY(); Store.put('goals', Object.assign({}, g, { current: v })); Store.put('progress', { id: g.id + '_' + t, goalId: g.id, date: t, value: v }); closeSheet(); toast('บันทึกตัวเลขแล้ว'); },
  gpark(d) { const g = goalOf(d.id); if (!g) return; Store.put('goals', Object.assign({}, g, { status: 'queue', rank: nextRank(), doneAt: '' })); closeSheet(); toast('พักไว้ในคิวรอแล้ว'); },
  gdone(d) { const g = goalOf(d.id); if (!g) return; Store.put('goals', Object.assign({}, g, { status: 'done', doneAt: TODAY() })); closeSheet(); toast('ปิดเป้าแล้ว'); },
  gdel(d, b) { b.textContent = 'แตะอีกครั้งเพื่อยืนยันลบ'; b.dataset.act = 'gdel2'; },
  gdel2(d) { actsOf(d.id).concat(S.actions.filter(a => a.goalId === d.id && a.archived)).forEach(a => Store.del('actions', a.id)); S.milestones.filter(m => m.goalId === d.id).forEach(m => Store.del('milestones', m.id)); Store.del('goals', d.id); closeSheet(); toast('ลบแล้ว'); },
  qup(d) { const q = queue(), i = q.findIndex(g => g.id === d.id); if (i < 1) return; const a = q[i], b = q[i - 1], ra = num(a.rank), rb = num(b.rank); Store.put('goals', Object.assign({}, a, { rank: rb })); Store.put('goals', Object.assign({}, b, { rank: ra === rb ? rb + 1 : ra })); render(); },
  qstart(d) {
    const g = goalOf(d.id), c = cfg(); if (!g) return;
    const act = goalsNow('active');
    if (g.mode === 'active' && act.length >= c.maxActive) return openSheet(`<div class="sheet-h"><h2>ซีซันนี้ครบ ${c.maxActive} เรื่องแล้ว</h2><button class="icon-btn" data-act="close" aria-label="ปิด">${I.x}</button></div><p class="hint">จะเริ่ม “${esc(g.name)}” ต้องพักเรื่องหนึ่งไว้ในคิวรอก่อน เรื่องที่พักไม่ได้หายไป หยิบกลับมาได้ทุกเมื่อ</p><div class="menu">${act.map(x => `<button class="btn" data-act="swap" data-out="${x.id}" data-in="${g.id}">พัก “${esc(x.name)}” แล้วเริ่มเรื่องนี้</button>`).join('')}<button class="btn" data-act="close">ยังไม่เริ่ม รอซีซันหน้า</button></div>`);
    openWizard(g);
  },
  swap(d) { const o = goalOf(d.out); if (o) Store.put('goals', Object.assign({}, o, { status: 'queue', rank: nextRank() })); openWizard(goalOf(d.in)); },
  newgoal() { openWizard(null); },
  wgo(d) { collect(); W.step = +d.i; drawWizard(); },
  wnext() { collect(); W.step = Math.min(4, W.step + 1); drawWizard(); },
  wback() { collect(); W.step = Math.max(0, W.step - 1); drawWizard(); },
  wsave() { saveWizard(); },
  wadd() { collect(); W.acts.push(newAct()); drawWizard(true); },
  wdel(d) { collect(); W.acts.splice(+d.i, 1); drawWizard(true); },
  wday(d, b) { const a = W.acts[+d.i], n = +d.d, i = a.days.indexOf(n); if (i < 0) a.days.push(n); else a.days.splice(i, 1); b.setAttribute('aria-pressed', String(i < 0)); },
  wk(d) { RV_WS = d.ws; RV_EDIT = null; RV_SEG = 'week'; if (sheetOpen) hideSheet(); if (TAB !== 'review') go('review'); else render(); },
  rvedit(d) { RV_EDIT = d.ws; render(); },
  copysum(d) { copy(sumText(d.ws)); },
  ldone(d) { const x = S.learn.find(r => r.id === d.id); if (!x) return; Store.put('learn', Object.assign({}, x, { doneDate: TODAY() })); addWin('ลงมือจากที่เสพ: ' + x.pick, x.goalId); render(); toast('นับเป็น small win ของวันนี้แล้ว'); },
  lyes(d) { const x = S.learn.find(r => r.id === d.id); if (x) { Store.put('learn', Object.assign({}, x, { changed: 'yes' })); render(); } },
  lno(d) { const x = S.learn.find(r => r.id === d.id); if (x) { Store.put('learn', Object.assign({}, x, { changed: 'no' })); render(); } },
  ldel(d) { Store.del('learn', d.id); render(); },
  sample() { loadSample(); },
  clearall(d, b) { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'แตะอีกครั้งเพื่อล้างทุกอย่าง'; return; } clearAll(); if (sheetOpen) closeSheet(); else render(); toast('ล้างข้อมูลแล้ว'); },
  savecfg() { Store.settings({ identity: trim($('#s-identity').value), seasonStart: $('#s-start').value ? monday($('#s-start').value) : cfg().seasonStart, maxActive: num($('#s-max').value) || 3 }); closeSheet(); toast('บันทึกตั้งค่าแล้ว'); },
  newseason() { Store.settings({ seasonStart: monday(TODAY()) }); if (sheetOpen) closeSheet(); else render(); toast('เริ่มซีซันใหม่แล้ว เลือกเรื่องที่จะโฟกัส 12 สัปดาห์นี้'); },
  exportjson() { copy(JSON.stringify(S)); },
  logout() { api('logout', {}).catch(() => {}); TOKEN = ''; LS.del(K.token); LS.del(K.cache); LS.del(K.out); LS.del(K.timer); LS.del(K.full); setVer(''); TM = null; Qw.unlink(); S = blank(); OUT = []; IDX = null; READY = false; hideSheet(); render(); showPin(); },
  pinkey(d) { pinKey(d.k); },
  pinretry() { showPin(); }
};
const FORM = {
  win(f) { const el = $('#win-text', f), v = trim(el.value); if (!v) return; addWin(v, ''); delete D.win; LS.set(K.drafts, D); el.value = ''; render(); const n = $('#win-text'); if (n) n.focus(); },
  qput(v) { Store.put('goals', { id: uid('g'), name: v, type: 'stretch', mode: 'active', status: 'queue', rank: nextRank(), hue: 0, why: '', fear: '', obstacle: '', ifThen: '', price: '', partner: '', unit: '', base: 0, orig: null, target: 0, current: 0, deadline: '', year: '', createdAt: TODAY(), startedAt: '', doneAt: '', auto: '' }); },
  qadd(f) { const el = $('#q-text', f), v = trim(el.value); if (!v) return; FORM.qput(v); el.value = ''; render(); },
  log(f) {
    if (!LG) return; const a = actOf(LG.aid); if (!a) return;
    const k = kindOf(a), t = LG.date, prev = LG.id ? S.logs.find(l => l.id === LG.id) : null, g = id => { const el = $('#' + id, f); return el ? trim(el.value) : ''; };
    const row = Object.assign({ mins: null, rate: null, note: '', detail: '', next: '', at: '' }, prev || {}, { date: t, actionId: a.id, goalId: a.goalId, level: 'full' });
    row.id = LG.id || t + '_' + a.id;
    if (k === 'time') { const m = Math.round(num(g('lg-mins'))); if (m < 1) return toast('ใส่จำนวนนาทีก่อน'); row.mins = Math.min(m, 1440); row.level = 'time'; if (!LG.id) { row.id = t + '_' + a.id + '_' + Date.now().toString(36); row.at = nowHM(); } }
    if (k === 'wake') { const at = g('lg-at'); if (!/^\d\d:\d\d/.test(at)) return toast('ใส่เวลาที่ตื่นก่อน'); row.at = at.slice(0, 5); row.level = wakeLevel(a, row.at); }
    if (k === 'journal') { row.note = g('lg-note'); if (!row.note) return toast('ยังไม่ได้เขียนอะไร'); delete D['jr.' + a.id]; LS.set(K.drafts, D); }
    else if (k !== 'wake') { askOf(a).forEach(q => { row[q] = g('lg-' + q); }); row.rate = trim(a.rate) ? (LG.rate || null) : null; }
    const wasTimer = LG.timer;
    Store.put('logs', row);
    if (wasTimer) { TM = null; LS.del(K.timer); }
    closeSheet(); toast(k === 'time' ? 'บันทึก ' + fmtDur(row.mins) + ' แล้ว' : 'บันทึกแล้ว');
  },
  msadd(f) { const gid = f.dataset.id, nm = trim($('#ms-name', f).value); if (!nm) return toast('ใส่ชื่อขั้นงานก่อน'); Store.put('milestones', { id: uid('m'), goalId: gid, name: nm, due: $('#ms-due', f).value || '', doneAt: '', rank: S.milestones.filter(m => m.goalId === gid).length + 1 }); reGoal(gid); const el = $('#ms-name'); if (el) el.focus(); },
  money(f) {
    collectMoney();
    const m = { payDay: clamp(num(MF.payDay), 0, 28), start: MF.start || TODAY(),
      food: { on: !!MF.food.on, limit: num(MF.food.limit), cats: MF.food.cats || [] },
      save: MF.save.filter(p => trim(p.name) && num(p.amount) > 0).map(p => Object.assign({ id: p.id || uid('p'), name: trim(p.name), amount: num(p.amount), walletId: p.manual ? '' : p.walletId || '' }, p.manual ? { manual: true } : {})),
      bill: { on: !!MF.bill.on, name: trim(MF.bill.name), amount: num(MF.bill.amount), day: clamp(Math.round(num(MF.bill.day)) || 1, 1, 31), remind: clamp(Math.round(num(MF.bill.remind)), 0, 15), cats: MF.bill.cats || [] } };
    if (m.food.on && !(m.food.limit > 0)) return toast('ใส่งบค่ากินต่อวันก่อน');
    if (m.bill.on && !(m.bill.amount > 0)) return toast('ใส่ยอดค่างวดก่อน');
    Store.settings({ money: m }); if (Qw.raw) Qw.derive(); else Qw.refresh(true);
    closeSheet(); toast(hasMoney() && !Qw.ready() ? 'บันทึกแล้ว เชื่อม Quest Wallet เพื่อให้ตัวเลขขึ้น' : 'บันทึกกติกาเงินแล้ว');
  },
  badd(f) { const el = $('#b-text', f), v = trim(el.value); if (!v) return; Store.put('bucket', { id: uid('b'), name: v, status: 'open', createdAt: TODAY(), rank: S.bucket.reduce((m, b) => Math.max(m, num(b.rank)), 0) + 1 }); el.value = ''; render(); const n = $('#b-text'); if (n) n.focus(); },
  try(f) {
    if (!TRY) return; const b = S.bucket.find(x => x.id === TRY.id), m = Math.round(num($('#t-mins', f).value)); if (!b) return;
    if (m < 1) return toast('ใส่จำนวนนาทีก่อน');
    Store.put('tries', { id: uid('t'), date: TODAY(), itemId: b.id, name: b.name, mins: Math.min(m, 1440), fun: TRY.fun || null, again: TRY.again || '', note: trim($('#t-note', f).value) });
    closeSheet(); toast('บันทึกการลองแล้ว');
  },
  ladd(f) { const v = trim($('#l-title', f).value); if (!v) return; Store.put('learn', { id: uid('l'), date: TODAY(), title: v, kind: $('#l-kind', f).value, goalId: $('#l-goal', f).value, pick: '', pickDate: '', doneDate: '', changed: '' }); render(); },
  pick(f) { const x = S.learn.find(r => r.id === f.dataset.id), v = trim($('input', f).value); if (!x || !v) return; Store.put('learn', Object.assign({}, x, { pick: v, pickDate: TODAY() })); render(); },
  review(f) { const ws = f.dataset.ws, row = { id: ws, score: weekStats(ws).score, savedAt: TODAY() }; QS.forEach(q => { row[q[0]] = trim($('#rv-' + q[0], f).value); delete D['rv.' + q[0] + '.' + ws]; }); LS.set(K.drafts, D); Store.put('reviews', row); RV_EDIT = null; render(); toast('บันทึกการทบทวนแล้ว'); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act],[data-tab]'); if (!b || b.disabled) return;
  if (b.dataset.tab) return go(b.dataset.tab);
  const fn = ACT[b.dataset.act]; if (fn) fn(b.dataset, b, e);
});
document.addEventListener('submit', e => { e.preventDefault(); const fn = FORM[e.target.dataset.form]; if (fn) fn(e.target); });
document.addEventListener('input', e => {
  const ds = e.target.dataset || {};
  if (ds.draft) { D[ds.draft] = e.target.value; LS.set(K.drafts, D); }
  if (ds.live && LIVE[ds.live]) LIVE[ds.live]();
});
document.addEventListener('focusout', () => setTimeout(() => { if (renderPending && !sheetOpen && !typing()) render(); }, 80));
document.addEventListener('keydown', e => {
  if (PIN) { if (/^\d$/.test(e.key)) pinKey(e.key); else if (e.key === 'Backspace') pinKey('del'); else if (e.key === 'Escape' && PIN.mode === 'qw') { PIN = null; drawPin(); } return; }
  if (e.key === 'Escape' && sheetOpen) closeSheet();
});
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (TABS.indexOf(h) >= 0 && h !== TAB) { TAB = h; render(); } });
window.addEventListener('online', () => Store.flush());
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible' || PIN) return; if (API && TOKEN && Date.now() - Store.lastLoad > 60000) Store.load(); else qwKick(); });

/* ---------- เริ่มทำงาน ---------- */
(function boot() {
  D = LS.get(K.drafts) || {}; TOKEN = LS.get(K.token) || ''; OUT = API ? (LS.get(K.out) || []) : [];
  TM = LS.get(K.timer) || null; SRV = num(LS.get(K.srv)); QW = LS.get(K.qwc) || null; VER = LS.get(K.ver) || '';
  qwFind().then(() => { if (READY) qwKick(); });
  const h = location.hash.slice(1); if (TABS.indexOf(h) >= 0) TAB = h;
  const c = LS.get(K.cache);
  if (!API) { if (c) S = Object.assign(blank(), c); LS.set(K.mode, 'local'); READY = true; render(); return qwKick(); }
  if (!TOKEN) { render(); return showPin(); }
  if (c) { S = Object.assign(blank(), c); READY = true; } else VER = '';
  render(); Store.load();
})();
})();
