// mktconn_world.mjs — a small page with the CRM's OWN Marketing blocks cut out of index.html (word for word) and a made-up server, for
// test_MKTCONNECT.mjs / test_MYEMAIL_page. Made-up people (example.test) and data only; every request outside the page is answered here.
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright');
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const PEOPLE = { admin: { name: 'Avery Admin', email: 'avery@example.test', role: 'Admin' }, office: { name: 'Olive Office', email: 'olive@example.test', role: 'Office Manager' }, pm: { name: 'Pat Manager', email: 'pat@example.test', role: 'Project Manager' }, mm: { name: 'Max Marketer', email: 'max@example.test', role: 'marketing' } };
export function blocks(index, ids){
  const t = fs.readFileSync(index, 'utf8'), out = [];
  ids.forEach(id => { const i = t.indexOf('<script id="' + id + '"'); if (i < 0) throw new Error('no block ' + id); const j = t.indexOf('</script>', i); let e = j; /* a block may hold "<script>" in a string, never "</script>" */ out.push(t.slice(i, e + 9)); });
  return out;
}
export async function world(build, ids, FN, KV){
  const index = path.join(build, 'index.html'), PH = 'gc-patch-mktnums'; if (!ids.includes(PH) && fs.readFileSync(index, 'utf8').includes('<script id="' + PH + '"')) ids = [PH].concat(ids);   /* the phone numbers every marketing text reads */
  const B = blocks(index, ids);
  const page0 = who => { const p = PEOPLE[who]; return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font-family:Inter,Arial,sans-serif}</style></head><body><div id="root"></div><script>' +
    'localStorage.setItem("grayco_sb_url", location.origin); localStorage.setItem("grayco_sb_key", "k"); localStorage.setItem("grayco_user_email", ' + JSON.stringify(p.email) + ');' +
    'window.__GC_AUTH__ = { email: function(){ return ' + JSON.stringify(p.email) + '; }, isAdmin: function(){ return ' + (who === 'admin') + '; }, mode: function(){ return "online"; }, role: function(){ return ' + JSON.stringify(p.role.toLowerCase()) + '; } };' +
    'window._gcCompanyAddress = function(){ return "1 Sample Rd, Bartlett, TN 38135"; }; window._gcCompanyStreet = function(){ return "1 Sample Rd"; };' +
    'window._crm = ' + JSON.stringify({ users: who === 'mm' ? [] : Object.keys(PEOPLE).filter(k => k !== 'mm').map(k => PEOPLE[k]), projects: [], customers: [], leads: [] }) + ';' + (who === 'mm' ? 'window._gcMMData = { name: "Max Marketer", projects: function(){ return []; }, photosOf: function(){ return []; }, load: function(){}, loadApprovals: function(){}, fileUrl: function(){ return ""; } }; window._gcIsMM = function(){ return true; }; window._gcMeUser = function(){ return ' + JSON.stringify(p) + '; };' : '') +
    '</script>' + B.join('\n') + '</body></html>'; };
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x'); let b = ''; q.on('data', d => { b += d; }); q.on('end', async () => {
      const J = (st, o) => { r.writeHead(st, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
      if (/^\/as\//.test(u.pathname) && !PEOPLE[u.pathname.slice(4)]) u.pathname = u.pathname.slice(3);   /* a picture asked for next to the page */
      if (/^\/as\//.test(u.pathname)) { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end(page0(u.pathname.slice(4))); }
      if (u.pathname === '/rest/v1/gc_kv') { if (q.method === 'GET') { const k = (u.searchParams.get('key') || '').replace(/^eq\./, ''); return J(200, KV[k] === undefined ? [] : [{ key: k, value: KV[k], updated_at: '2026-01-01T00:00:00Z' }]); } const o = JSON.parse(b || '{}'); [].concat(o).forEach(x => { KV[x.key] = x.value; }); return J(201, []); }
      if (/^\/\.netlify\/functions\//.test(u.pathname)) { let o = {}; try { o = JSON.parse(b || '{}'); } catch (e) {} const f = FN[u.pathname.split('/')[3]]; o.__q = Object.fromEntries(u.searchParams); o.__m = q.method; const out = f ? await f(o, u, q) : { ok: true, items: [], list: [], rows: [] }; return J((out && out.__st) || 200, out); }
      const f = path.join(build, path.normalize(u.pathname)); if (/^\/(img\/|grayco-logo)/.test(u.pathname) && f.startsWith(build) && fs.existsSync(f)) { r.writeHead(200, { 'Content-Type': /mp4$/.test(f) ? 'video/mp4' : /json$/.test(f) ? 'application/json' : 'image/jpeg' }); return r.end(fs.readFileSync(f)); }
      J(404, {});
    });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const br = await chromium.launch({ args: ['--no-sandbox'] });
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkaPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  async function open(who, phone){
    const ctx = await br.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, acceptDownloads: true } : { viewport: { width: 1366, height: 860 }, deviceScaleFactor: +process.env.DSF || 1, acceptDownloads: true });
    const c = { who, phone, ctx, errs: [], dialogs: [], opened: [], outside: [], con: [] };
    await ctx.route(u => u.origin !== base, r => { const u = new URL(r.request().url()); if (u.hostname === 'i.ytimg.com') return r.fulfill({ status: 200, contentType: 'image/png', body: PNG }); c.opened.push(u.href); if (/(^|\.)(youtube|youtube-nocookie|facebook|google|tiktok|linkedin)\.com$/.test(u.hostname)) return r.fulfill({ status: 200, contentType: 'text/html', body: '<body style="background:#222;color:#fff">' + u.hostname + '</body>' }); c.outside.push(u.href); return r.abort(); });
    const p = await ctx.newPage(); c.p = p; c.page = () => p; p.on('console', m => { if (m.type() === 'error') c.con.push(m.text().slice(0, 200)); }); p.on('pageerror', e => c.errs.push(String(e && e.message || e))); p.on('dialog', d => { c.dialogs.push(d.message()); d.dismiss(); });
    c.load = async h => { await p.goto('about:blank'); await p.goto(base + '/as/' + who + (h || '')); await p.waitForFunction(() => window._gcMktExt && window._gcMktConn && window._gcMktExt.VIEWS.youtube, null, { timeout: 45000 }).catch(async e => { throw new Error('the page did not start: ' + JSON.stringify({ errs: c.errs, con: c.con.slice(0, 6), have: await p.evaluate(() => ({ x: !!window._gcMktExt, v: window._gcMktExt && Object.keys(window._gcMktExt.VIEWS).join(), sc: !!window.__gcSocContent, conn: !!window._gcMktConn })) })); }); if (!h) await p.evaluate(() => { window._gcMkt.open(); }); await sleep(500); };
    await c.load(); return c;
  }
  return { open, base, KV, close: async () => { await br.close(); srv.close(); } };
}
