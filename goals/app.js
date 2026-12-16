/* ก้าว 12 — แอปวางแผนเป้าหมายรอบ 12 สัปดาห์
   หน้าแอปอยู่บน GitHub Pages ข้อมูลอยู่ใน Google Sheet ผ่าน Apps Script (config.js)
   ถ้า config.js ยังไม่มีลิงก์ API แอปจะทำงานโหมดในเครื่อง (localStorage) */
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
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11v12H9l-6-6zM12.5 9.5l5 5M17.5 9.5l-5 5"/></svg>'
};

/* ---------- ข้อมูลและการซิงก์ ---------- */
const API = trim(window.GP_API_URL);
const K = { cache: 'gp.cache.v1', out: 'gp.outbox.v1', token: 'gp.token', drafts: 'gp.drafts.v1', dismiss: 'gp.dismiss.v1', mode: 'gp.mode' };
const TABLES = ['goals', 'actions', 'logs', 'wins', 'progress', 'reviews', 'learn'];
const TABS = ['today', 'goals', 'review', 'learn'];
const blank = () => ({ settings: {}, goals: [], actions: [], logs: [], wins: [], progress: [], reviews: [], learn: [] });
let S = blank(), OUT = [], IDX = null, TOKEN = '', READY = false, D = {};
let TAB = 'today', lastTab = '', sheetOpen = false, renderPending = false;
let SHOW_RECS = false, RV_WS = null, RV_EDIT = null, W = null, PIN = null;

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
  sync: API ? 'ok' : 'local', busy: false, lastLoad: 0, timer: null,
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
      await api('save', { ops: batch });
      OUT = OUT.filter(o => batch.indexOf(o) < 0); LS.set(K.out, OUT);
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
    if (OUT.length && !(await this.flush())) { READY = true; softRender(); return; }
    this.busy = true; renderSync();
    try {
      const d = await api('load', {});
      this.busy = false; this.sync = 'ok'; this.lastLoad = Date.now();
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
        S = merged; IDX = null; LS.set(K.cache, S); LS.set(K.out, OUT); READY = true; softRender(); this.kick(100); return;
      }
      if (!OUT.length) {
        const n = blank(); TABLES.forEach(t => { n[t] = Array.isArray(d[t]) ? d[t] : []; }); n.settings = d.settings || {};
        S = n; IDX = null; LS.set(K.cache, S);
      } else this.kick(100);
      READY = true; softRender();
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
  const title = { login: 'ใส่ PIN 6 หลัก', setup: 'ตั้ง PIN 6 หลักสำหรับแอปนี้', confirm: 'ใส่ PIN เดิมอีกครั้งเพื่อยืนยัน' }[PIN.mode];
  el.innerHTML = `<div class="pinbox"><h2 class="num">ก้าว <b>12</b></h2><p>${PIN.busy && !PIN.buf ? 'กำลังเชื่อมต่อ…' : title}</p>
    <div class="pindots" aria-label="ใส่แล้ว ${PIN.buf.length} จาก 6 หลัก">${[0, 1, 2, 3, 4, 5].map(i => `<i class="${i < PIN.buf.length ? 'on' : ''}"></i>`).join('')}</div>
    <p class="pinmsg" role="status">${esc(PIN.msg)}</p>
    <div class="pinpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, 'del'].map(k => k === '' ? '<span></span>' : `<button data-act="pinkey" data-k="${k}" ${PIN.busy || PIN.err ? 'disabled' : ''} aria-label="${k === 'del' ? 'ลบ' : k}">${k === 'del' ? I.back : k}</button>`).join('')}</div>
    ${PIN.err ? '<button class="btn" data-act="pinretry">ลองเชื่อมต่อใหม่</button>' : ''}</div>`;
}
async function pinKey(k) {
  if (!PIN || PIN.busy || PIN.err) return;
  if (k === 'del') { PIN.buf = PIN.buf.slice(0, -1); return drawPin(); }
  if (PIN.buf.length >= 6) return;
  PIN.buf += k; PIN.msg = ''; drawPin();
  if (PIN.buf.length < 6) return;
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
  const logs = new Map(), wins = new Map();
  S.logs.forEach(l => { if (!logs.has(l.date)) logs.set(l.date, {}); logs.get(l.date)[l.actionId] = l.level; });
  S.wins.forEach(w => { if (!wins.has(w.date)) wins.set(w.date, []); wins.get(w.date).push(w); });
  return (IDX = { logs: logs, wins: wins });
}
const doneOn = d => idx().logs.get(d) || {};
const winsOn = d => idx().wins.get(d) || [];
const goalOf = id => S.goals.find(g => g.id === id);
const goalsNow = mode => S.goals.filter(g => g.status === 'now' && (!mode || g.mode === mode)).sort((a, b) => num(a.rank) - num(b.rank));
const queue = () => S.goals.filter(g => g.status === 'queue').sort((a, b) => num(a.rank) - num(b.rank));
const actsOf = gid => S.actions.filter(a => a.goalId === gid && !a.archived);
const isCore = a => { const g = goalOf(a.goalId); return !!g && g.status === 'now' && g.mode === 'active'; };
const hue = g => 'var(--c' + ((num(g.hue) % 5) + 1) + ')';
function dueOn(d) {
  const w = parse(d).getDay();
  return S.actions.filter(a => { if (a.archived || (a.days || []).indexOf(w) < 0 || (a.createdAt || '') > d) return false; const g = goalOf(a.goalId); return !!g && g.status === 'now'; });
}
const movedOn = d => winsOn(d).length > 0 || Object.keys(doneOn(d)).length > 0;
function streak() { let d = TODAY(), n = 0; if (!movedOn(d)) d = addDays(d, -1); while (movedOn(d) && n < 999) { n++; d = addDays(d, -1); } return n; }
function seasonInfo() { const s = cfg().seasonStart, day = diffDays(s, TODAY()), week = Math.floor(day / 7) + 1; return { s: s, end: addDays(s, 83), day: day, week: week, over: week > 12, pre: day < 0 }; }
function weekStats(ws) {
  const t = TODAY(), out = { due: 0, pts: 0, full: 0, mini: 0, byGoal: {}, moved: [], score: null };
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    if (d > t) { out.moved.push(null); continue; }
    const done = doneOn(d);
    dueOn(d).filter(isCore).forEach(a => {
      const lv = done[a.id] || '';
      if (d === t && !lv) return;               // ของวันนี้ที่ยังไม่ทำ ยังไม่นับเป็นพลาด
      const g = out.byGoal[a.goalId] || (out.byGoal[a.goalId] = { due: 0, pts: 0 });
      out.due++; g.due++;
      if (lv === 'full') { out.pts += 1; g.pts += 1; out.full++; } else if (lv === 'mini') { out.pts += 0.5; g.pts += 0.5; out.mini++; }
    });
    out.moved.push(movedOn(d));
  }
  if (out.due) out.score = out.pts / out.due;
  return out;
}
function goalPace(g) {
  const si = seasonInfo(), end = g.deadline && g.deadline < si.end && g.deadline >= si.s ? g.deadline : si.end;
  const total = Math.max(1, diffDays(si.s, end) + 1), el = clamp(diffDays(si.s, TODAY()) + 1, 0, total), expected = el / total;
  const span = num(g.target) - num(g.base), pct = span ? clamp((num(g.current) - num(g.base)) / span, 0, 1.5) : 0;
  let status;
  const gap = expected - pct;
  if (g.type === 'stretch') { const proj = expected > 0 ? pct / expected : 1; status = proj < 0.4 && gap > 0.2 ? 'risk' : proj < 0.7 && gap > 0.08 ? 'warn' : 'good'; }   // ต้นซีซันยังไม่ตัดสินแรง
  else status = gap <= 0.1 ? 'good' : gap <= 0.25 ? 'warn' : 'risk';
  return { expected: expected, pct: pct, status: status };
}
const stretchOf = (b, p) => { const t = b + (p - b) * 1.4; return Number.isInteger(b) && Number.isInteger(p) ? Math.round(t) : Math.round(t * 10) / 10; };
const nextRank = () => S.goals.reduce((m, g) => Math.max(m, num(g.rank)), 0) + 1;
function freeHue(selfId) { const used = goalsNow().filter(g => g.id !== selfId).map(g => num(g.hue)); for (let i = 0; i < 5; i++) if (used.indexOf(i) < 0) return i; return used.length % 5; }

/* ---------- คำแนะนำอัตโนมัติ ---------- */
function dismissed() { const d = LS.get(K.dismiss); return d && d.date === TODAY() ? d.ids : []; }
function buildRecs() {
  const R = [], t = TODAY(), si = seasonInfo(), c = cfg(), act = goalsNow('active'), cur = monday(t), last = addDays(cur, -7);
  const add = (id, tone, title, body, src, cta) => R.push({ id: id, tone: tone, title: title, body: body, src: src, cta: cta });
  if (si.over) add('season-over', 'info', 'ซีซัน 12 สัปดาห์นี้จบแล้ว', 'สรุปว่าอะไรได้ผล แล้วเลือกเรื่องจากคิวรอสำหรับ 12 สัปดาห์ถัดไป', '12 Week Year', { label: 'เริ่มซีซันใหม่', act: 'newseason' });
  if (act.length > c.maxActive) add('focus', 'warn', `กำลังทำ Active ${act.length} เรื่อง เกินที่ตั้งไว้ ${c.maxActive}`, 'เรื่องที่ใช้แรงเยอะทำพร้อมกันได้ไม่กี่เรื่อง ย้าย 1 เรื่องไปคิวรอ แล้วหยิบกลับมาซีซันหน้า', 'โฟกัส 1–3 เรื่องต่อซีซัน', { label: 'ไปหน้าเป้าหมาย', act: 'go', to: 'goals' });
  const y1 = addDays(t, -1), y2 = addDays(t, -2), hadDue = d => dueOn(d).filter(isCore).length > 0;
  if (!movedOn(t) && !movedOn(y1) && !movedOn(y2) && (hadDue(y1) || hadDue(y2))) add('nomove', 'risk', 'ไม่ได้ขยับมา 2 วันแล้ว', 'ไม่ต้องรอให้มีแรง เลือกเวอร์ชันย่อ 1 อย่างแล้วทำเลยตอนนี้', 'Raw action · ย่อแต่ไม่เลิก', { label: 'เลือกแบบย่อ', act: 'raw' });
  const dow = parse(t).getDay(), hasRv = ws => S.reviews.some(r => r.id === ws), wkHas = ws => { const s = weekStats(ws); return s.due > 0 || s.moved.some(Boolean); };
  if ((dow === 6 || dow === 0) && !hasRv(cur) && wkHas(cur)) add('review', 'info', 'ถึงเวลาทบทวนสัปดาห์ ใช้ 10 นาที', 'สามคำถาม: ทำอะไรได้ตามแผน อะไรดีกว่าที่คิด อะไรจะทำต่างไปสัปดาห์หน้า', 'Weekly reflection', { label: 'เริ่มทบทวน', act: 'go', to: 'review' });
  else if (dow >= 1 && dow <= 3 && !hasRv(last) && wkHas(last)) add('review-last', 'info', 'สัปดาห์ก่อนยังไม่ได้ทบทวน', 'ใช้ 10 นาทีตอบสามคำถาม ก่อนสัปดาห์นี้จะเดินไปไกล', 'Weekly reflection', { label: 'ทบทวนสัปดาห์ก่อน', act: 'wk', ws: last });
  act.forEach(g => {
    const p = goalPace(g);
    if (p.status === 'risk') { const left = Math.max(1, 13 - clamp(si.week, 1, 12)), need = (num(g.target) - num(g.current)) / left; add('pace-' + g.id, 'risk', `${g.name}: ช้ากว่าแผนมาก`, `ทำได้ ${pc(p.pct)} ขณะที่เวลาผ่านไป ${pc(p.expected)} ต้องได้ราว ${fmtN(need)} ${g.unit || ''} ต่อสัปดาห์จากนี้`, 'ติดตามผลเทียบเวลา', { label: 'เปิดเป้านี้', act: 'goal', id: g.id }); }
  });
  const ls = weekStats(last);
  if (ls.due >= 3 && ls.score < 0.6) add('low', 'warn', `สัปดาห์ก่อนทำตามแผนได้ ${pc(ls.score)}`, 'ต่ำกว่าเส้น 85% มาก แผนใหญ่เกินเวลาที่มีจริง ลดจำนวน action หรือเขียนเวอร์ชันย่อให้ครบทุกข้อ', '12 Week Year · ไม่ง่ายไป ไม่ยากไป', { label: 'ดูสรุป', act: 'wk', ws: last });
  act.forEach(g => {
    if (!actsOf(g.id).length) return add('noact-' + g.id, 'warn', `${g.name}: ยังไม่มีสิ่งที่ต้องทำ`, 'เป้าที่ไม่มี action เป็นวัน ๆ จะไม่ขยับ ใส่อย่างน้อย 1 อย่างพร้อมวันในสัปดาห์', 'วางแผนเป็น action', { label: 'เพิ่ม action', act: 'gedit', id: g.id });
    const gs = ls.byGoal[g.id];
    if (gs && gs.due >= 2 && gs.pts / gs.due < 0.4) add('stall-' + g.id, 'warn', `${g.name}: สัปดาห์ก่อนทำได้ ${pc(gs.pts / gs.due)}`, 'ถ้ายังอยากทำ ย่อ action ลงจนทำได้จริง ถ้ายังไม่ใช่ตอนนี้ พักไว้ในคิวรอได้เลย', 'ย่อแต่ไม่เลิก · ทำทีละซีซัน', { label: 'เปิดเป้านี้', act: 'goal', id: g.id });
  });
  act.filter(g => g.type === 'stretch').forEach(g => { const p = goalPace(g); if (si.week >= 3 && p.pct > 0.3 && p.pct >= Math.min(1, p.expected * 1.4)) add('easy-' + g.id, 'good', `${g.name}: นำแผนอยู่มาก`, `ทำได้ ${pc(p.pct)} ขณะที่เวลาผ่านไป ${pc(p.expected)} เป้ายืดที่พอดีควรจบแถว 70% ลองขยับเป้าขึ้น`, 'เป้ายืด · โซน 70%', { label: 'ปรับเป้า', act: 'gedit', id: g.id }); });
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
  const dis = dismissed();
  return R.filter(r => dis.indexOf(r.id) < 0);
}
function recsHTML() {
  const R = buildRecs(); if (!R.length) return '';
  const show = SHOW_RECS ? R : R.slice(0, 3);
  let h = `<div class="sec-h"><h2>คำแนะนำ</h2>${R.length > 3 ? `<button class="btn ghost sm" data-act="recmore">${SHOW_RECS ? 'ย่อ' : 'ดูอีก ' + (R.length - 3) + ' ข้อ'}</button>` : ''}</div>`;
  h += show.map(r => `<article class="card rec ${r.tone}"><b>${esc(r.title)}</b><p>${esc(r.body)}</p><div class="row">${r.cta ? `<button class="btn sm pri" data-act="${r.cta.act}"${r.cta.id ? ` data-id="${r.cta.id}"` : ''}${r.cta.to ? ` data-to="${r.cta.to}"` : ''}${r.cta.ws ? ` data-ws="${r.cta.ws}"` : ''}>${esc(r.cta.label)}</button>` : ''}<button class="btn sm ghost" data-act="recx" data-id="${r.id}">ซ่อนวันนี้</button><span class="src">${esc(r.src)}</span></div></article>`).join('');
  return h;
}

/* ---------- หน้า: วันนี้ ---------- */
function viewEmpty() {
  return `<section class="card hero"><p class="eyebrow">เริ่มตรงนี้</p><h2>อย่าเพิ่งตั้งเป้า</h2>
    <p>เริ่มจากภาพชีวิตที่อยากได้และภาพถ้าไม่ทำ แล้วค่อยแตกเป็นสิ่งที่ทำได้ใน 12 สัปดาห์</p>
    <div class="row"><button class="btn pri" data-act="newgoal">เขียนเรื่องแรก</button><button class="btn" data-act="sample">ดูข้อมูลตัวอย่างก่อน</button></div></section>`;
}
function actRow(a, done) {
  const lv = done[a.id] || '';
  return `<li class="act ${lv ? 'is-' + lv : ''}">
    <button class="chk" data-act="tog" data-id="${a.id}" aria-pressed="${lv === 'full'}" aria-label="ทำครบ: ${esc(a.name)}">${I.check}</button>
    <div class="act-txt"><b>${esc(a.name)}</b>${a.mini ? `<small>ย่อ: ${esc(a.mini)}</small>` : ''}</div>
    ${a.mini ? `<button class="mini-btn" data-act="mini" data-id="${a.id}" aria-pressed="${lv === 'mini'}">${lv === 'mini' ? 'ทำแบบย่อแล้ว' : 'ทำแบบย่อ'}</button>` : ''}</li>`;
}
function viewToday() {
  if (!S.goals.length) return viewEmpty();
  const t = TODAY(), done = doneOn(t), due = dueOn(t), c = cfg(), core = due.filter(isCore), soft = due.filter(a => !isCore(a)), wins = winsOn(t);
  const doneN = core.filter(a => done[a.id]).length;
  let h = `<div class="day-h"><div><h2>วัน${DOW_FULL[parse(t).getDay()]} ${fmt(t)}</h2><p>${core.length ? 'ทำแล้ว ' + doneN + ' จาก ' + core.length + ' อย่าง' : 'วันนี้ไม่มีนัดกับตัวเอง'}</p></div><div class="streak"><b class="num">${streak()}</b><span>วันติดที่ขยับ</span></div></div>`;
  if (c.demo) h += `<div class="banner"><span>ข้อมูลตัวอย่าง ลองกดเล่นได้เต็มที่</span><button class="btn sm" data-act="clearall">ล้างแล้วเริ่มของจริง</button></div>`;
  h += recsHTML();
  h += `<div class="sec-h"><h2>วันนี้ต้องทำ</h2><button class="btn ghost sm" data-act="raw">ไม่มีแรง?</button></div>`;
  if (core.length) {
    h += '<div class="card">';
    goalsNow('active').forEach(g => { const list = core.filter(a => a.goalId === g.id); if (list.length) h += `<div class="g-block"><div class="g-label"><i class="dot" style="--c:${hue(g)}"></i>${esc(g.name)}</div><ul class="acts">${list.map(a => actRow(a, done)).join('')}</ul></div>`; });
    h += '</div>';
  } else h += '<div class="card hint">ไม่มี action ที่นัดไว้วันนี้ จะพัก หรือหยิบเวอร์ชันย่อของวันอื่นมาทำก็ได้</div>';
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

/* ---------- หน้า: เป้าหมาย ---------- */
function goalBar(g, p) {
  const span = num(g.target) - num(g.base), op = g.orig != null && g.orig !== '' && span ? Math.round((num(g.orig) - num(g.base)) / span * 100) : null;
  return `<span class="bar" style="--c:${hue(g)};--p:${Math.round(clamp(p.pct, 0, 1) * 100)};--e:${Math.round(p.expected * 100)}"><i class="fill"></i>${op != null ? `<i class="orig" style="left:${op}%"></i>` : ''}<i class="pace"></i></span>`;
}
const PACE_LABEL = { good: 'ตามแผน', warn: 'ช้ากว่าแผน', risk: 'เสี่ยงหลุด' };
function goalCard(g) {
  const p = goalPace(g), gs = weekStats(monday(TODAY())).byGoal[g.id];
  return `<button class="card goal" data-act="goal" data-id="${g.id}">
    <span class="goal-h"><i class="dot" style="--c:${hue(g)}"></i><b>${esc(g.name)}</b>${g.mode === 'active' ? `<span class="chip ${p.status}">${PACE_LABEL[p.status]}</span>` : ''}</span>
    ${goalBar(g, p)}
    <span class="goal-m"><span><b class="num">${fmtN(g.current)}</b> / ${fmtN(g.target)} ${esc(g.unit || '')}</span><span>${g.type === 'stretch' ? 'เป้ายืด' : 'ต้องถึง 100%'}${gs && gs.due ? ' · สัปดาห์นี้ ' + pc(gs.pts / gs.due) : ''}</span></span></button>`;
}
function viewGoals() {
  if (!S.goals.length) return viewEmpty();
  const c = cfg(), act = goalsNow('active'), pas = goalsNow('passive'), q = queue(), done = S.goals.filter(g => g.status === 'done');
  let h = `<div class="sec-h"><h2>โฟกัสซีซันนี้</h2><span class="slots" aria-label="ใช้ ${act.length} จาก ${c.maxActive} ช่อง">${Array.from({ length: Math.max(c.maxActive, act.length) }, (_, i) => `<i class="${i < act.length ? (i < c.maxActive ? 'on' : 'over') : ''}"></i>`).join('')}<small class="hint">${act.length}/${c.maxActive}</small></span></div>`;
  h += act.length ? act.map(goalCard).join('') : '<div class="card hint">ยังไม่มีเรื่องที่ทำจริงจังในซีซันนี้ หยิบจากคิวรอด้านล่าง หรือกด + เพื่อเขียนเรื่องใหม่</div>';
  if (act.length) h += '<p class="hint">ขีดสีขมิ้นคือจุดที่ควรอยู่ตามเวลา ขีดประคือเป้าเดิมก่อนยืด</p>';
  if (pas.length) h += '<div class="sec-h"><h2>Passive</h2><small>ทำเบา ๆ ไม่นับคะแนน</small></div>' + pas.map(goalCard).join('');
  h += `<div class="sec-h"><h2>คิวรอ</h2><small>ทำทุกเรื่อง แค่ทีละเรื่อง</small></div><div class="card">
    <form class="inline" data-form="qadd"><input type="text" id="q-text" maxlength="60" placeholder="อยากทำอะไรอีก จดทิ้งไว้ก่อน" aria-label="เพิ่มเรื่องเข้าคิวรอ" autocomplete="off"><button class="btn">เข้าคิว</button></form>
    ${q.length ? `<ol class="queue">${q.map((g, i) => `<li><span class="rank num">${i + 1}</span><button class="q-name" data-act="goal" data-id="${g.id}">${esc(g.name)}</button>${i > 0 ? `<button class="icon-btn sm" data-act="qup" data-id="${g.id}" aria-label="เลื่อนขึ้น">${I.up}</button>` : ''}<button class="btn sm" data-act="qstart" data-id="${g.id}">เริ่ม</button></li>`).join('')}</ol>` : '<p class="hint" style="margin-top:8px">คิวว่าง</p>'}</div>`;
  if (done.length) h += `<div class="sec-h"><h2>ปิดแล้ว</h2></div><div class="card"><ul class="plain">${done.map(g => `<li>${I.check}<button class="q-name" data-act="goal" data-id="${g.id}">${esc(g.name)}</button></li>`).join('')}</ul></div>`;
  return h;
}
function goalHTML(id) {
  const g = goalOf(id); if (!g) return '';
  const p = goalPace(g), acts = actsOf(id), isQ = g.status === 'queue', isDone = g.status === 'done';
  const kv = (t, v) => `<div class="kv"><h3>${t}</h3><p${v ? '' : ' class="hint"'}>${v ? esc(v) : 'ยังไม่ได้เขียน'}</p></div>`;
  const span = num(g.target) - num(g.base);
  let h = `<div class="sheet-h"><h2>${esc(g.name)}</h2><button class="icon-btn" data-act="close" aria-label="ปิด">${I.x}</button></div>
    <div class="row"><span class="chip plain">${g.type === 'stretch' ? 'เป้ายืด' : 'ต้องถึง 100%'}</span><span class="chip plain">${g.mode === 'active' ? 'Active' : 'Passive'}</span>${isQ ? '<span class="chip info">อยู่ในคิวรอ</span>' : isDone ? '<span class="chip good">ปิดแล้ว</span>' : g.mode === 'active' ? `<span class="chip ${p.status}">${PACE_LABEL[p.status]}</span>` : ''}</div>`;
  if (!isQ) {
    h += `<div class="big"><b class="num">${fmtN(g.current)}</b><span>/ ${fmtN(g.target)} ${esc(g.unit || '')}</span></div>${goalBar(g, p)}`;
    if (g.orig != null && g.orig !== '' && span) h += `<p class="hint">เป้าเดิม ${fmtN(g.orig)} อยู่ที่ขีดประ (${Math.round((num(g.orig) - num(g.base)) / span * 100)}% ของเป้ายืด) ถึงขีดนั้นถือว่าทำได้ตามที่ตั้งใจ</p>`;
    if (!isDone) h += `<div class="stepper"><button class="btn" data-act="gstep" data-d="-1" aria-label="ลด">−</button><input type="number" id="g-val" inputmode="decimal" step="any" value="${num(g.current)}" aria-label="ค่าปัจจุบัน"><button class="btn" data-act="gstep" data-d="1" aria-label="เพิ่ม">+</button></div><button class="btn pri" data-act="gval" data-id="${g.id}">บันทึกตัวเลขล่าสุด</button>`;
  }
  h += kv('ภาพชีวิตที่อยากได้', g.why) + (g.year ? kv('ภาพ 1 ปี', g.year) : '') + kv('ถ้าไม่ทำ', g.fear) + kv('ถ้าเจออุปสรรค', [g.obstacle, g.ifThen].filter(x => trim(x)).join(' → ')) + kv('ราคาที่ยอมจ่าย', g.price) + (g.partner ? kv('คู่หู', g.partner) : '');
  h += `<div class="kv"><h3>สิ่งที่ทำประจำสัปดาห์</h3>${acts.length ? `<ul class="acts">${acts.map(a => `<li class="act"><div class="act-txt"><b>${esc(a.name)}</b><small>${(a.days || []).slice().sort((x, y) => ((x + 6) % 7) - ((y + 6) % 7)).map(d => DOW[d]).join(' ')}${a.mini ? ' · ย่อ: ' + esc(a.mini) : ''}</small></div></li>`).join('')}</ul>` : '<p class="hint">ยังไม่มี</p>'}</div>`;
  h += `<div class="row"><button class="btn pri" data-act="${isQ ? 'qstart' : 'gedit'}" data-id="${g.id}">${isQ ? 'เริ่มซีซันนี้' : 'แก้ไข'}</button>${g.status === 'now' ? `<button class="btn" data-act="gpark" data-id="${g.id}">พักไว้ในคิว</button><button class="btn" data-act="gdone" data-id="${g.id}">ปิดเป้า</button>` : ''}${isDone ? `<button class="btn" data-act="gpark" data-id="${g.id}">ย้ายกลับคิวรอ</button>` : ''}<button class="btn danger" data-act="gdel" data-id="${g.id}">ลบ</button></div>`;
  return h;
}

/* ---------- ตัวช่วยตั้งเป้า 5 ขั้น ---------- */
const WSTEPS = ['ภาพชีวิต', 'ถ้าไม่ทำ', 'ตัวเลข', 'ราคา', 'ลงมือ'];
function openWizard(seed) {
  const g = Object.assign({ name: '', type: 'stretch', mode: 'active', why: '', fear: '', obstacle: '', ifThen: '', price: '', partner: '', unit: '', base: 0, deadline: '', year: '' }, seed ? clone(seed) : {});
  const hasTarget = !!seed && num(seed.target) !== num(seed.base), hasOrig = !!seed && seed.orig != null && seed.orig !== '';
  g.plan = hasTarget ? (hasOrig ? seed.orig : seed.target) : '';
  W = { step: 0, g: g, stretch: hasTarget ? hasOrig : true, acts: seed && seed.id ? actsOf(seed.id).map(clone) : [] };
  if (!W.acts.length) W.acts = [{ id: '', name: '', mini: '', days: [1, 2, 3, 4, 5] }];
  openSheet(''); drawWizard();
}
function drawWizard() {
  const g = W.g, s = W.step; let b = '';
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
    <label class="f">เส้นตาย (ถ้ามี)<input type="date" id="w-deadline" value="${esc(g.deadline)}"></label>
    <fieldset class="seg"><legend>ใช้แรงแค่ไหน</legend>
      <label><input type="radio" name="w-mode" value="active" ${g.mode === 'active' ? 'checked' : ''}>Active<small>ใช้สมาธิ นับคะแนน</small></label>
      <label><input type="radio" name="w-mode" value="passive" ${g.mode === 'passive' ? 'checked' : ''}>Passive<small>ทำเบา ๆ วันเหนื่อย</small></label></fieldset>`;
  if (s === 3) b = `<label class="f">ราคาที่ยอมจ่าย<small>เวลา นิสัย หรือสิ่งที่ต้องลด เพื่อแลกกับเรื่องนี้</small><textarea id="w-price" placeholder="เช่น ซีรีส์วันละ 1 ชั่วโมงหลังเลิกงาน">${esc(g.price)}</textarea></label>
    <label class="f">คู่หูที่จะส่งสรุปรายสัปดาห์ให้ (ถ้ามี)<input type="text" id="w-partner" value="${esc(g.partner)}" autocomplete="off"></label>`;
  if (s === 4) b = `<p class="hint">เขียนเป็นสิ่งที่ทำ ไม่ใช่ผลที่อยากได้ ให้ยากกว่าสบาย ๆ นิดหนึ่ง และผูกกับสิ่งที่ทำอยู่แล้ว เช่น หลังกาแฟเช้า</p>
    ${W.acts.map((a, i) => `<div class="act-edit" data-i="${i}"><label class="f">สิ่งที่จะทำ<input type="text" class="wa-name" id="wa-name-${i}" value="${esc(a.name)}" maxlength="80" placeholder="เช่น ฝึกพูดออกเสียง 20 นาที" autocomplete="off"></label>
      <label class="f">เวอร์ชันย่อ สำหรับวันยุ่งหรือไม่มีแรง<input type="text" class="wa-mini" id="wa-mini-${i}" value="${esc(a.mini)}" maxlength="80" placeholder="เช่น พูด 2 นาที" autocomplete="off"></label>
      <div class="days" role="group" aria-label="วันที่ทำ">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button type="button" data-act="wday" data-i="${i}" data-d="${d}" aria-pressed="${(a.days || []).indexOf(d) >= 0}">${DOW[d]}</button>`).join('')}</div>
      ${W.acts.length > 1 ? `<button class="btn sm ghost danger" data-act="wdel" data-i="${i}">ลบข้อนี้</button>` : ''}</div>`).join('')}
    <button class="btn sm" data-act="wadd">เพิ่มอีกอย่าง</button>`;
  $('#sheet-body').innerHTML = `<div class="sheet-h"><h2>${g.id && g.status === 'now' ? 'แก้ไขเป้า' : 'เรื่องใหม่'}</h2><button class="icon-btn" data-act="close" aria-label="ปิด">${I.x}</button></div>
    <ol class="steps">${WSTEPS.map((t, i) => `<li class="${i === s ? 'on' : i < s ? 'past' : ''}"><button data-act="wgo" data-i="${i}"${i === s ? ' aria-current="step"' : ''}>${t}</button></li>`).join('')}</ol>
    ${b}
    <div class="row end">${s > 0 ? '<button class="btn" data-act="wback">ย้อน</button>' : ''}${s < 4 ? '<button class="btn pri" data-act="wnext">ถัดไป</button>' : ''}<button class="btn ${s === 4 ? 'pri' : ''}" data-act="wsave">บันทึก</button></div>`;
  if (s === 2) LIVE.stretch();
  $('#sheet-card').scrollTop = 0;
}
function collect() {
  if (!W) return;
  const g = W.g, set = (k, id) => { const el = $('#' + id); if (el) g[k] = el.value; };
  set('name', 'w-name'); set('why', 'w-why'); set('year', 'w-year'); set('fear', 'w-fear'); set('obstacle', 'w-obstacle'); set('ifThen', 'w-ifthen');
  set('unit', 'w-unit'); set('base', 'w-base'); set('plan', 'w-plan'); set('deadline', 'w-deadline'); set('price', 'w-price'); set('partner', 'w-partner');
  const ty = $('input[name="w-type"]:checked'); if (ty) g.type = ty.value;
  const mo = $('input[name="w-mode"]:checked'); if (mo) g.mode = mo.value;
  const sc = $('#w-stretch'); if (sc) W.stretch = sc.checked;
  document.querySelectorAll('.act-edit').forEach(el => { const a = W.acts[+el.dataset.i]; if (a) { a.name = $('.wa-name', el).value; a.mini = $('.wa-mini', el).value; } });
}
const LIVE = {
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
    price: trim(g.price), partner: trim(g.partner), unit: trim(g.unit), year: trim(g.year), deadline: g.deadline || '', base: base, orig: st ? plan : null, target: st ? stretchOf(base, plan) : plan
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
  W.acts.forEach(a => { const nm = trim(a.name); if (!nm) return; const ar = { id: a.id || uid('a'), goalId: row.id, name: nm, mini: trim(a.mini), days: (a.days || []).slice().sort((x, y) => x - y), createdAt: a.createdAt || TODAY(), archived: false }; keep[ar.id] = 1; Store.put('actions', ar); });
  actsOf(row.id).forEach(a => { if (!keep[a.id]) Store.put('actions', Object.assign({}, a, { archived: true })); });
  if (!S.settings.seasonStart) Store.settings({ seasonStart: monday(TODAY()), maxActive: c.maxActive });
  W = null; closeSheet();
  toast(queued ? `Active ครบ ${c.maxActive} เรื่องแล้ว เก็บ “${name}” ไว้ในคิวรอ` : 'บันทึกแล้ว');
  if (!wasNow && TAB !== 'goals') go('goals');
}

/* ---------- หน้า: ทบทวน ---------- */
const QS = [['good', 'สัปดาห์นี้ทำอะไรได้ตามที่ตั้งใจ ผลเป็นอย่างไร'], ['better', 'อะไรทำได้ดีกว่าที่คิด จะทำซ้ำอย่างไร'], ['change', 'อะไรยังไม่ดี สัปดาห์หน้าจะทำต่างจากเดิมอย่างไร']];
function weekSummary(ws) {
  const st = weekStats(ws), days = st.moved.filter(m => m !== null).length, mv = st.moved.filter(Boolean).length;
  if (!st.due && !mv) return 'ยังไม่มีข้อมูลของสัปดาห์นี้';
  const parts = [];
  if (st.due) parts.push(`ทำตามแผน ${pc(st.score)} (${fmtN(st.pts)} จาก ${st.due} ครั้ง${st.mini ? ' รวมแบบย่อ ' + st.mini + ' ครั้ง' : ''})`);
  parts.push(`ขยับ ${mv} จาก ${days} วัน`);
  const gl = goalsNow('active').map(g => [g, st.byGoal[g.id]]).filter(x => x[1] && x[1].due).map(x => [x[0].name, x[1].pts / x[1].due]).sort((a, b) => b[1] - a[1]);
  if (gl.length >= 2) { parts.push(`ไปได้ดีสุด: ${gl[0][0]} ${pc(gl[0][1])}`); if (gl[gl.length - 1][1] < 0.85) parts.push(`ต้องดู: ${gl[gl.length - 1][0]} ${pc(gl[gl.length - 1][1])}`); }
  return parts.join(' · ');
}
function sumText(ws) {
  const si = seasonInfo(), wk = Math.floor(diffDays(si.s, ws) / 7) + 1, st = weekStats(ws), L = [`สรุปสัปดาห์ ${wk}/12 (${fmt(ws)} – ${fmt(addDays(ws, 6))})`, weekSummary(ws)];
  goalsNow('active').forEach(g => { const gs = st.byGoal[g.id]; L.push(`• ${g.name}: ${fmtN(g.current)}/${fmtN(g.target)} ${g.unit || ''}` + (gs && gs.due ? ` · ทำตามแผน ${pc(gs.pts / gs.due)}` : '')); });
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
function viewReview() {
  if (!S.goals.length) return viewEmpty();
  const t = TODAY(), cur = monday(t), si = seasonInfo(), ws = RV_WS || cur, st = weekStats(ws), wk = Math.floor(diffDays(si.s, ws) / 7) + 1;
  const rv = S.reviews.find(r => r.id === ws), editing = !rv || RV_EDIT === ws;
  const firstLog = S.logs.concat(S.wins).reduce((m, r) => r.date && r.date < m ? r.date : m, si.s), minWs = monday(firstLog);
  const sc = st.score, tone = sc == null ? '' : sc >= 0.85 ? 'good' : sc >= 0.6 ? 'warn' : 'risk', C = 2 * Math.PI * 34;
  let h = `<div class="wk-nav"><button class="icon-btn" data-act="wk" data-ws="${addDays(ws, -7)}" ${ws <= minWs ? 'disabled' : ''} aria-label="สัปดาห์ก่อนหน้า">${I.left}</button><div><b class="num">${wk >= 1 && wk <= 12 ? 'สัปดาห์ ' + wk + '/12' : 'นอกซีซัน'}</b><small>${fmt(ws)} – ${fmt(addDays(ws, 6))}</small></div><button class="icon-btn" data-act="wk" data-ws="${addDays(ws, 7)}" ${ws >= cur ? 'disabled' : ''} aria-label="สัปดาห์ถัดไป">${I.right}</button></div>`;
  h += `<section class="card score"><svg class="ring ${tone}" viewBox="0 0 80 80" role="img" aria-label="ทำตามแผน ${pc(sc)}"><circle cx="40" cy="40" r="34" class="ring-bg"/><circle cx="40" cy="40" r="34" class="ring-fg" stroke-dasharray="${(sc || 0) * C} ${C}" transform="rotate(-90 40 40)"/><text x="40" y="46" text-anchor="middle">${pc(sc)}</text></svg>
    <div><h2>ทำตามแผน</h2><p>${esc(weekSummary(ws))}</p><div class="dots" aria-label="วันที่ขยับ">${st.moved.map((m, i) => `<span class="${m === null ? 'fut' : m ? 'on' : 'off'}"><i></i>${DOW[(i + 1) % 7]}</span>`).join('')}</div></div></section>`;
  const rows = goalsNow('active').map(g => { const gs = st.byGoal[g.id]; return gs && gs.due ? `<li><span>${esc(g.name)}</span><span class="bar thin" style="--c:${hue(g)};--p:${Math.round(gs.pts / gs.due * 100)}"><i class="fill"></i><i class="l85"></i></span><b class="num">${pc(gs.pts / gs.due)}</b></li>` : ''; }).join('');
  if (rows) h += `<div class="sec-h"><h2>รายเป้า</h2><small>ขีดประคือ 85%</small></div><div class="card"><ul class="gbars">${rows}</ul></div>`;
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

/* ---------- แผ่นล่าง: เพิ่ม / ตั้งค่า ---------- */
function addHTML() {
  return `<div class="sheet-h"><h2>เพิ่ม</h2><button class="icon-btn" data-act="close" aria-label="ปิด">${I.x}</button></div><div class="menu">
    <button class="btn" data-act="newgoal">เรื่องใหม่ที่จะทำจริงจัง<small>ตัวช่วย 5 ขั้น: ภาพชีวิต ถ้าไม่ทำ ตัวเลข ราคา ลงมือ</small></button>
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
    <div class="row"><button class="btn pri" data-act="savecfg">บันทึกตั้งค่า</button><button class="btn" data-act="newseason">เริ่มซีซันใหม่สัปดาห์นี้</button></div>
    <div class="kv"><h3>ที่มาของแต่ละส่วน</h3><ul class="src-list">
      <li><b>ภาพชีวิต · ถ้าไม่ทำ · ราคาที่ยอมจ่าย</b> คลิป 7 เทคนิคตั้งเป้าหมาย</li>
      <li><b>แผน “ถ้า…จะ…”</b> implementation intentions (Gollwitzer &amp; Sheeran, 2006)</li>
      <li><b>เป้ายืด +40% และโซน 70%</b> แนวทาง OKR ของ Google ใช้กับเป้ายืดเท่านั้น</li>
      <li><b>รอบ 12 สัปดาห์ และเส้น 85%</b> The 12 Week Year (Moran &amp; Lennington)</li>
      <li><b>คู่หูและสรุปรายสัปดาห์</b> Matthews (2015), Dominican University of California</li>
      <li><b>Small win</b> The Progress Principle (Amabile &amp; Kramer, 2011)</li>
      <li><b>Raw action · ตัวฉันปลายทาง</b> คลิปช่วงคั่นกลางระหว่างตัวเองสองเวอร์ชัน</li>
      <li><b>คิวรอ · Active/Passive · ไม่เกิน 3 เรื่อง · ย่อแต่ไม่เลิก</b> คลิปสนใจหลายอย่างแต่ไม่ได้เริ่ม</li>
      <li><b>หยิบแค่ 1 · เสพอย่างมีเป้า</b> คลิปกับดักพัฒนาตัวเองแบบปลอม</li></ul></div>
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
  Store.settings({ demo: '', seasonStart: monday(TODAY()) });
  LS.del(K.drafts); D = {};
}

/* ---------- แสดงผล ---------- */
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2600); }
function renderSync() {
  const el = $('#sync'); if (!el) return;
  const st = !API ? ['local', 'เก็บในเครื่องนี้'] : Store.busy ? ['pending', 'กำลังซิงก์…'] : Store.sync === 'offline' ? ['offline', OUT.length ? 'ออฟไลน์ · รอส่ง ' + OUT.length : 'ออฟไลน์'] : OUT.length ? ['pending', 'รอส่ง ' + OUT.length] : ['ok', 'ซิงก์แล้ว'];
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
  v.innerHTML = (API ? '' : '<div class="banner local"><span>ยังไม่ได้เชื่อม Google Sheet ข้อมูลอยู่เฉพาะเบราว์เซอร์นี้ เปิดจากเครื่องอื่นจะไม่เห็น</span></div>') + ({ today: viewToday, goals: viewGoals, review: viewReview, learn: viewLearn }[TAB])();
  v.querySelectorAll('[data-draft]').forEach(el => { const val = D[el.dataset.draft]; if (val != null && !el.value) el.value = val; });
  v.scrollTop = lastTab === TAB ? st : 0; lastTab = TAB;
}
const typing = () => { const ae = document.activeElement; return !!ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName); };
function softRender() { if (sheetOpen || typing()) { renderPending = true; renderSync(); return; } render(); }
function go(tab) { if (TABS.indexOf(tab) < 0) return; TAB = tab; if (location.hash.slice(1) !== tab) location.hash = tab; render(); }
function openSheet(html) { $('#sheet-body').innerHTML = html; $('#sheet').hidden = false; sheetOpen = true; const c = $('#sheet-card'); c.scrollTop = 0; c.focus(); }
function closeSheet() { $('#sheet').hidden = true; $('#sheet-body').innerHTML = ''; sheetOpen = false; W = null; render(); }
function copy(text) {
  const fallback = () => { openSheet(`<div class="sheet-h"><h2>คัดลอกข้อความนี้</h2><button class="icon-btn" data-act="close" aria-label="ปิด">${I.x}</button></div><textarea id="copy-area" rows="10" readonly>${esc(text)}</textarea>`); const ta = $('#copy-area'); ta.focus(); ta.select(); };
  try { navigator.clipboard.writeText(text).then(() => toast('คัดลอกแล้ว'), fallback); } catch (e) { fallback(); }
}
function setDone(aid, level) {
  const a = S.actions.find(x => x.id === aid); if (!a) return;
  const t = TODAY(), id = t + '_' + aid, cur = S.logs.find(l => l.id === id);
  if (cur && cur.level === level) Store.del('logs', id); else Store.put('logs', { id: id, date: t, actionId: aid, goalId: a.goalId, level: level });
  render();
}
const addWin = (text, goalId) => Store.put('wins', { id: uid('w'), date: TODAY(), text: text, goalId: goalId || '' });

/* ---------- การกดและฟอร์ม ---------- */
const ACT = {
  close() { closeSheet(); },
  sync() { if (!API) return toast('โหมดในเครื่อง ยังไม่ได้เชื่อม Google Sheet'); toast('กำลังซิงก์…'); Store.load(); },
  settings() { openSheet(settingsHTML()); },
  add() { openSheet(addHTML()); },
  go(d) { if (sheetOpen) { $('#sheet').hidden = true; sheetOpen = false; } go(d.to); },
  focus(d) { $('#sheet').hidden = true; sheetOpen = false; go(d.to); const el = $('#' + d.el); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } },
  tog(d) { setDone(d.id, 'full'); },
  mini(d) { setDone(d.id, 'mini'); },
  raw() { openSheet(rawHTML()); },
  rawdo(d) { const a = S.actions.find(x => x.id === d.id); if (!a) return; if (dueOn(TODAY()).some(x => x.id === a.id)) { sheetOpen = false; $('#sheet').hidden = true; setDone(a.id, 'mini'); } else { addWin('ทำแบบย่อ: ' + a.mini, a.goalId); closeSheet(); } toast('นับแล้ว ขยับได้ก็คือได้'); },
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
  gdel2(d) { actsOf(d.id).concat(S.actions.filter(a => a.goalId === d.id && a.archived)).forEach(a => Store.del('actions', a.id)); Store.del('goals', d.id); closeSheet(); toast('ลบแล้ว'); },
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
  wadd() { collect(); W.acts.push({ id: '', name: '', mini: '', days: [1, 2, 3, 4, 5] }); drawWizard(); },
  wdel(d) { collect(); W.acts.splice(+d.i, 1); drawWizard(); },
  wday(d, b) { const a = W.acts[+d.i], n = +d.d, i = a.days.indexOf(n); if (i < 0) a.days.push(n); else a.days.splice(i, 1); b.setAttribute('aria-pressed', String(i < 0)); },
  wk(d) { RV_WS = d.ws; RV_EDIT = null; if (sheetOpen) { $('#sheet').hidden = true; sheetOpen = false; } if (TAB !== 'review') go('review'); else render(); },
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
  logout() { api('logout', {}).catch(() => {}); TOKEN = ''; LS.del(K.token); LS.del(K.cache); LS.del(K.out); S = blank(); OUT = []; IDX = null; READY = false; $('#sheet').hidden = true; sheetOpen = false; render(); showPin(); },
  pinkey(d) { pinKey(d.k); },
  pinretry() { showPin(); }
};
const FORM = {
  win(f) { const el = $('#win-text', f), v = trim(el.value); if (!v) return; addWin(v, ''); delete D.win; LS.set(K.drafts, D); el.value = ''; render(); const n = $('#win-text'); if (n) n.focus(); },
  qadd(f) { const el = $('#q-text', f), v = trim(el.value); if (!v) return; Store.put('goals', { id: uid('g'), name: v, type: 'stretch', mode: 'active', status: 'queue', rank: nextRank(), hue: 0, why: '', fear: '', obstacle: '', ifThen: '', price: '', partner: '', unit: '', base: 0, orig: null, target: 0, current: 0, deadline: '', year: '', createdAt: TODAY(), startedAt: '', doneAt: '' }); el.value = ''; render(); },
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
  if (PIN) { if (/^\d$/.test(e.key)) pinKey(e.key); else if (e.key === 'Backspace') pinKey('del'); return; }
  if (e.key === 'Escape' && sheetOpen) closeSheet();
});
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (TABS.indexOf(h) >= 0 && h !== TAB) { TAB = h; render(); } });
window.addEventListener('online', () => Store.flush());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && API && TOKEN && !PIN && Date.now() - Store.lastLoad > 60000) Store.load(); });

/* ---------- เริ่มทำงาน ---------- */
(function boot() {
  D = LS.get(K.drafts) || {}; TOKEN = LS.get(K.token) || ''; OUT = API ? (LS.get(K.out) || []) : [];
  const h = location.hash.slice(1); if (TABS.indexOf(h) >= 0) TAB = h;
  const c = LS.get(K.cache);
  if (!API) { if (c) S = Object.assign(blank(), c); LS.set(K.mode, 'local'); READY = true; return render(); }
  if (!TOKEN) { render(); return showPin(); }
  if (c) { S = Object.assign(blank(), c); READY = true; }
  render(); Store.load();
})();
})();
