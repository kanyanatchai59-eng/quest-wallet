/* ก้าว 12 — service worker
   เก็บเฉพาะไฟล์หน้าแอป (index.html, app.js, config.js) กับฟอนต์ไว้ในเครื่อง เพื่อให้เปิดแอปได้ทันทีและเปิดได้ตอนไม่มีเน็ต
   ไม่แตะคำขอไป Google Apps Script และไม่เก็บข้อมูลผู้ใช้ ถ้าขั้นไหนผิดพลาดจะถอยไปโหลดจากเน็ตตามปกติ
   หน้าใหม่: index.html ตรวจ version.txt เอง ถ้ามีรุ่นใหม่จะเปิด ?v=<รุ่น> ซึ่งที่นี่จะโหลดจากเน็ตแล้วเก็บแทนของเดิม */
const CACHE = 'gp-shell-v1';
const ROOT = new URL('./', self.location).href;
const ROOT_PATH = new URL(ROOT).pathname;
const VKEY = ROOT + '__version';

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(fetch(ROOT, { cache: 'no-store' }).then(putRoot).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  const names = await caches.keys();
  await Promise.all(names.filter(n => n.indexOf('gp-shell-') === 0 && n !== CACHE).map(n => caches.delete(n)));
  await self.clients.claim();
})()));

async function cachedVersion(c) { const r = await c.match(VKEY); return r ? r.text() : ''; }
/* เก็บหน้าแอป เฉพาะเมื่อเป็นหน้าแอปจริง (มีเลขรุ่น) และไม่เก่ากว่าที่เก็บไว้ */
async function putRoot(res) {
  if (!res || !res.ok || res.redirected) return;
  const c = await caches.open(CACHE), text = await res.clone().text(), m = /var B='([0-9a-z]{6,12})'/.exec(text);
  if (!m) return;
  const have = await cachedVersion(c);
  if (have && m[1] < have) return;
  await c.put(ROOT, res.clone());
  await c.put(VKEY, new Response(m[1]));
  const keys = await c.keys();
  await Promise.all(keys.filter(k => { const v = new URL(k.url).searchParams.get('v'); return v && v !== m[1]; }).map(k => c.delete(k)));
}
/* เปิดหน้าแอป: มีของในเครื่องและไม่ได้ขอรุ่นอื่น -> ตอบจากเครื่องทันที แล้วตรวจของใหม่เบื้องหลัง */
async function page(req, e) {
  const c = await caches.open(CACHE), hit = await c.match(ROOT), want = new URL(req.url).searchParams.get('v');
  if (hit && (!want || want === await cachedVersion(c))) {
    e.waitUntil(fetch(ROOT, { cache: 'no-store' }).then(putRoot).catch(() => {}));
    return hit;
  }
  try {
    const res = await fetch(req.url, { cache: 'no-store' });
    e.waitUntil(putRoot(res.clone()).catch(() => {}));
    return res;
  } catch (err) { if (hit) return hit; throw err; }
}
/* ไฟล์ที่มีเลขรุ่นใน URL และไฟล์ฟอนต์: ไม่เปลี่ยนเนื้อหา ใช้ของในเครื่องก่อน */
async function asset(req, e) {
  const c = await caches.open(CACHE), hit = await c.match(req.url);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok) e.waitUntil(c.put(req.url, res.clone()).catch(() => {}));
  return res;
}
/* สไตล์ชีตฟอนต์: ใช้ของในเครื่องก่อน แล้วอัปเดตเบื้องหลัง */
async function swr(req, e) {
  const c = await caches.open(CACHE), hit = await c.match(req.url);
  const net = fetch(req).then(res => { if (res && res.ok) c.put(req.url, res.clone()).catch(() => {}); return res; });
  if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
  return net;
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let u; try { u = new URL(req.url); } catch (err) { return; }
  let h = null;
  if (u.origin === self.location.origin) {
    if (u.pathname.indexOf(ROOT_PATH) !== 0) return;
    if (req.mode === 'navigate') { if (u.pathname === ROOT_PATH || u.pathname === ROOT_PATH + 'index.html') h = page; }
    else if (u.searchParams.get('v') && /\.js$/.test(u.pathname)) h = asset;
  } else if (u.hostname === 'fonts.gstatic.com') h = asset;
  else if (u.hostname === 'fonts.googleapis.com') h = swr;
  if (!h) return;
  e.respondWith(h(req, e).catch(() => fetch(req)));
});
