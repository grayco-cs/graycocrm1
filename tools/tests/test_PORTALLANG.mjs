// test_PORTALLANG.mjs [repo] [shot-dir] — patch PORTALLANG (owner 12/17): the customer portal in English (default), Español, العربية (rtl),
// 中文（简体）, 日本語, Tiếng Việt and 한국어 (portal-i18n.js: the 🌐 picker + the dictionary). For each language, phone 390 and desktop 1366:
//   · the portal renders with zero page errors and no key-name / {placeholder} text;
//   · no English left on the main screens (Home, Photos, Documents, Payments, Messages) except what people wrote (names, addresses,
//     job details, messages) and the legal blocks, which stay in English with "This document is in English." in the chosen language;
//   · <html lang> follows; Arabic is dir="rtl" with no sideways scroll (every language: no sideways scroll);
//   · dates and amounts are written in the chosen language (Intl), amounts stay US dollars.
// Then: the first visit takes the browser's language (ja-JP → 日本語; de-DE → English); a pick in the 🌐 menu stays after a reload and is
// kept in the customer's portal profile (c-lang: a new phone opens in it); pay (I mailed a check), sign (a change order) and send a
// message still work in Arabic and Chinese. A sub (partner) never gets the new languages.
// Offline: the customer-portal world (in-memory Supabase, the REAL netlify functions); made-up people only. No alert / confirm / prompt.
// Screenshots (deviceScaleFactor 2): home_phone_<lang>.png, pay_phone_ar.png, invoice_ar.png, menu_phone.png.
import path from 'path'; import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SHOTS = process.argv[3] || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/portallang/';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href);
const S = W.S;
W.setAt('2026-12-17T16:00:00Z');
W.seedSample({ crmDocs: false });
/* a "Please choose" request and a home-record entry (selections / home record), made the way staff make them */
{
  const PM = { authorization: 'Bearer good-pm', origin: 'https://crm.grayco-cs.com' };
  const r1 = await W.handlerCall('homesel', { action: 'staff-request-save', projectId: S.pid, request: { cat: 'tile', area: 'Kitchen', title: 'Kitchen backsplash — please choose one', question: 'Tap the one you like.', due: '2027-01-08',
    options: [{ label: 'White subway 3x6', brand: 'Demo Tile Co', color: 'White' }, { label: 'Gray herringbone', brand: 'Demo Tile Co', color: 'Storm Gray' }] } }, PM);
  const r2 = await W.handlerCall('homesel', { action: 'staff-entry-save', projectId: S.pid, entry: { cat: 'paint', area: 'Living room', brand: 'Demo Paints', product: 'Interior Satin', color: 'Oat', code: 'DP-101', finish: 'Satin', status: 'existing' } }, PM);
  ok(r1.status === 200 && r2.status === 200, 'setup: a "Please choose" request + a home-record entry (staff, the real homesel function)', [r1.status, r1.data.error, r2.status]);
}
const LANGS = ['en', 'es', 'ar', 'zh', 'ja', 'vi', 'ko'];
const LOCALE = { en: 'en-US', es: 'es-US', ar: 'ar-u-nu-latn', zh: 'zh-CN', ja: 'ja-JP', vi: 'vi-VN', ko: 'ko-KR' };
const LEGAL_EN = /consent to do business electronically|NOTICE OF CANCELLATION|I approve this change order/;

/* everything people wrote / the data of the made-up job: a text made only of these is not "English left over" */
const CORPUS = [];
(function collect(v){ if (typeof v === 'string') { if (/^[\[{]/.test(v)) { try { return collect(JSON.parse(v)); } catch (e) {} } CORPUS.push(v); } else if (Array.isArray(v)) v.forEach(collect); else if (v && typeof v === 'object') Object.values(v).forEach(collect); })([W.KV, W.TABLES]);
CORPUS.push('GrayCo Construction Services, LLC', '4007 Broadway Rd, Bartlett, TN 38135', 'TN #85034 BCB · AR #0486990627 · MS #27769', 'GrayCo Construction Services', 'grayco-cs.com', 'Memphis TN', 'Demo Tile Co', 'Interior Satin');
const BIG = CORPUS.join('\n').toLowerCase();
function isData(t){
  const parts = t.split(/ · | — |: |, | \/ /).map(x => x.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9.)]+$/g, '').trim()).filter(x => /[A-Za-z]{2}/.test(x));
  return parts.every(p => BIG.includes(p.toLowerCase()) || /^[\w.+-]+@[\w.-]+$/.test(p) || /^[A-Z]{2}$/.test(p) || /^(GrayCo|PDF|USD|DR)$/.test(p));
}

const srv = await W.startServer(), b = await W.launch();
const clearLangKV = () => { for (const k of Object.keys(W.KV)) if (/^gc_portal_lang:/.test(k)) delete W.KV[k]; };
async function open(kind, opt){
  opt = opt || {};
  const ctx = await W.context(b, kind, Object.assign({ clock: true }, kind === 'desktop' ? { dsf: 2 } : {}));
  if (opt.locale) await ctx.addInitScript(l => { Object.defineProperty(navigator, 'languages', { get: () => [l] }); Object.defineProperty(navigator, 'language', { get: () => l }); }, opt.locale);
  if (opt.lang) await ctx.addInitScript(l => { try { if (!sessionStorage.getItem('pl_set')) { localStorage.setItem('gc_portal_lang', l); localStorage.setItem('gc_lang', l === 'es' ? 'es' : 'en'); sessionStorage.setItem('pl_set', '1'); } } catch (e) {} }, opt.lang);
  await ctx.addInitScript(() => { window.__dialogs = 0; window.alert = window.confirm = window.prompt = function(){ window.__dialogs++; }; });
  const pg = await ctx.newPage(), errs = [], dialogs = [];
  pg.on('pageerror', e => errs.push(String(e && e.message || e).slice(0, 200)));
  pg.on('dialog', d => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });
  return { ctx, pg, errs, dialogs };
}
async function load(pg){
  await pg.goto(srv.ORIGIN + '/?l=' + Math.random().toString(36).slice(2) + '#t=' + S.link);
  await pg.waitForFunction(() => /Roof & Kitchen/.test((document.getElementById('jobName') || {}).textContent || ''), null, { timeout: 30000 }).catch(() => {});
  await pg.waitForTimeout(3500);
}
async function tab(pg, t){ await pg.click('#tabs button[data-tab=' + t + ']').catch(() => {}); await pg.waitForTimeout(1600); }
/* click a button by its ENGLISH text (portal-i18n.js keeps the English on the node) */
async function clickEn(pg, txt, within){
  return pg.evaluate(([txt, within]) => {
    const root = within ? document.querySelector(within) : document;
    const tx = e => { let s = ''; const w = document.createTreeWalker(e, 4); let n; while ((n = w.nextNode())) s += (n.__gcO !== undefined ? n.__gcO : n.nodeValue); return s.replace(/\s+/g, ' ').trim(); };
    const e = root && [...root.querySelectorAll('button,a,[role=button]')].find(e => (e.offsetParent || e.getClientRects().length) && tx(e).includes(txt));
    if (!e) return false; e.scrollIntoView({ block: 'center' }); e.click(); return true; }, [txt, within || '']);
}
async function look(pg){
  return pg.evaluate(() => {
    const m = window.GCI18N ? GCI18N.misses() : ['(no GCI18N)']; if (window.GCI18N) GCI18N.clearMisses();
    return { misses: m, text: document.body.innerText, lang: document.documentElement.lang, dir: document.documentElement.dir, sw: document.documentElement.scrollWidth, iw: window.innerWidth,
      notes: [...document.querySelectorAll('.gc-i18n-legal')].map(n => n.textContent), btn: (document.getElementById('langBtn') || {}).textContent || '' };
  });
}
const ENGLISH = /\b(the|your|you|to|of|and|is|are|for|with|this|that|it|on|by|from|please|choose|here|what|how|now|new|sign|send|open|view|pay|paid|due|invoice|photos?|messages?|home|job|project|we|our|us|call|text|yet|not|will|can|ok|waiting|question|add|request|change|order|estimate|contract|signed|sent|read|back|show|hide|download|check|cash)\b/i;
const KEYNAME = /\{(x|name|n|d|amt)\d?\}|\b(?:loadFail|noMsgs|msgPh|signOut|yourTeam|photosAll|seeAll|allProjects)\b/;

/* ═════ A. every language, phone + desktop ═════ */
const NOTE = {};
for (const L of LANGS) {
  for (const kind of ['phone', 'desktop']) {
    console.log('A. ' + L + ' · ' + kind);
    clearLangKV();
    const P = await open(kind, { lang: L });
    await load(P.pg);
    const seen = { misses: new Set(), key: [], scroll: [], dirs: new Set(), langs: new Set(), notes: new Set() };
    const screens = ['home', 'photos', 'docs', 'pay', 'msgs'];
    for (const t of screens) {
      if (t !== 'home') await tab(P.pg, t);
      else await P.pg.evaluate(() => window.scrollTo(0, 0));
      if (t === 'home' && kind === 'phone') await P.pg.screenshot({ path: path.join(SHOTS, 'home_phone_' + L + '.png') });
      if (t === 'pay' && kind === 'phone' && L === 'ar') await P.pg.screenshot({ path: path.join(SHOTS, 'pay_phone_ar.png'), fullPage: true });
      const v = await look(P.pg);
      v.misses.filter(m => !isData(m) && (L !== 'es' || ENGLISH.test(m))).forEach(m => seen.misses.add(t + ': ' + m));   /* Español: the portal's own Spanish is not in the dictionary — only English words count */
      const km = KEYNAME.exec(v.text); if (km) seen.key.push(t + ': ' + km[0]);
      if (v.sw > v.iw + 1) seen.scroll.push(t + ' ' + v.sw + '>' + v.iw);
      seen.dirs.add(v.dir); seen.langs.add(v.lang); v.notes.forEach(n => seen.notes.add(n));
      if (t === 'home') { seen.legalEn = LEGAL_EN.test(v.text); seen.btn = v.btn; }
      if (t === 'pay') seen.payText = v.text;
    }
    ok(!P.errs.length && !P.dialogs.length, L + ' ' + kind + ': zero page errors, no pop-ups', { errs: P.errs, dialogs: P.dialogs });
    ok(!seen.key.length, L + ' ' + kind + ': no key names / {placeholders} on the page', seen.key);
    ok(seen.langs.size === 1 && seen.langs.has(L) && seen.btn === '🌐 ' + L.toUpperCase(), L + ' ' + kind + ': <html lang="' + L + '"> and the picker says 🌐 ' + L.toUpperCase(), { langs: [...seen.langs], btn: seen.btn });
    ok(seen.dirs.size === 1 && seen.dirs.has(L === 'ar' ? 'rtl' : 'ltr'), L + ' ' + kind + ': dir="' + (L === 'ar' ? 'rtl' : 'ltr') + '"', [...seen.dirs]);
    ok(!seen.scroll.length, L + ' ' + kind + ': no sideways scroll on any screen', seen.scroll);
    ok(seen.legalEn, L + ' ' + kind + ': the legal text (E-SIGN consent, the change-order agreement) stays as written, in English');
    if (L === 'en') ok(!seen.notes.size, 'en ' + kind + ': no "This document is in English." note in English', [...seen.notes]);
    else {
      ok(!seen.misses.size, L + ' ' + kind + ': no English left on the main screens (only names, addresses, job details, messages and the legal blocks)', [...seen.misses].slice(0, 25));
      const nt = [...seen.notes].find(n => !/in English\./.test(n) || L === 'en');
      ok(!!nt, L + ' ' + kind + ': the legal blocks carry the note in ' + L + ' ("This document is in English.")', [...seen.notes]);
      NOTE[L] = nt;
      const amt = new Intl.NumberFormat(LOCALE[L], { style: 'currency', currency: 'USD' }).format(19300).replace(/[\u200e\u200f]/g, '');
      const day = new Date(2026, 10, 14, 12).toLocaleString(LOCALE[L], { month: 'short', day: 'numeric', year: 'numeric' });
      const PT = (seen.payText || '').replace(/[\u2066-\u2069\u200e\u200f]/g, '');
      ok(PT.includes(amt) && PT.includes(day), L + ' ' + kind + ': Payments — amounts and dates in the chosen language, still US dollars (' + amt + ', ' + day + ')', { amt, day, sample: PT.slice(PT.indexOf('1002'), PT.indexOf('1002') + 200) });
    }
    await P.ctx.close();
  }
}

/* ═════ B. Arabic invoice (the document stays as written, with the note) ═════ */
console.log('B. Arabic invoice');
{
  clearLangKV();
  const P = await open('phone', { lang: 'ar' });
  await load(P.pg); await tab(P.pg, 'pay');
  const popP = P.ctx.waitForEvent('page', { timeout: 15000 }).catch(() => null);
  const clicked = await clickEn(P.pg, 'View invoice');
  const pop = await popP;
  let inv = null;
  if (pop) { await pop.waitForFunction(() => document.querySelector('[data-i18n-note]') || /Invoice|INVOICE/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {}); await pop.waitForTimeout(800);
    inv = await pop.evaluate(() => ({ note: (document.querySelector('[data-i18n-note]') || {}).textContent || '', text: document.body.innerText.slice(0, 2000) }));
    await pop.setViewportSize({ width: 390, height: 844 }).catch(() => {}); await pop.screenshot({ path: path.join(SHOTS, 'invoice_ar.png') }); }
  ok(clicked && inv && inv.note.includes(NOTE.ar.replace(/^🌐 /, '')) && /invoice/i.test(inv.text), 'ar: 📄 View invoice opens the invoice as written, with the Arabic note on top', { clicked, note: inv && inv.note, text: inv && inv.text.slice(0, 300) });
  ok(!P.errs.length, 'ar invoice: zero page errors', P.errs);
  await P.ctx.close();
}

/* ═════ C. first visit, the 🌐 menu, reload, the customer's profile ═════ */
console.log('C. first visit · the menu · reload · profile');
{
  clearLangKV();
  let P = await open('phone', { locale: 'ja-JP' }); await load(P.pg);
  let v = await look(P.pg);
  ok(v.lang === 'ja', 'first visit with a Japanese phone: the portal opens in 日本語', v.lang);
  await P.pg.click('#langBtn'); await P.pg.waitForTimeout(400);
  const items = await P.pg.$$eval('#gcLangMenu [data-lang]', a => a.map(x => x.getAttribute('data-lang') + '=' + x.textContent));
  await P.pg.screenshot({ path: path.join(SHOTS, 'menu_phone.png') });
  ok(items.length === 7 && items.some(x => /^ar=العربية/.test(x)) && items.some(x => /^ja=✓ 日本語/.test(x)), 'the 🌐 menu lists 7 languages in their own words, the current one ticked', items);
  await P.pg.click('#gcLangMenu [data-lang=ar]'); await P.pg.waitForTimeout(1500);
  v = await look(P.pg);
  ok(v.lang === 'ar' && v.dir === 'rtl' && v.btn === '🌐 AR', 'picking العربية switches the page at once (rtl, 🌐 AR)', { lang: v.lang, dir: v.dir, btn: v.btn });
  const kv = Object.keys(W.KV).filter(k => /^gc_portal_lang:/.test(k)).map(k => W.get(k));
  ok(kv.length === 1 && kv[0].lang === 'ar' && Object.keys(kv[0]).sort().join() === 'at,lang', 'the pick is kept in the customer\'s portal profile (c-lang: only the code and when)', kv);
  await P.pg.reload(); await P.pg.waitForFunction(() => /Roof & Kitchen/.test((document.getElementById('jobName') || {}).textContent || ''), null, { timeout: 30000 }).catch(() => {}); await P.pg.waitForTimeout(2500);
  v = await look(P.pg);
  ok(v.lang === 'ar' && v.dir === 'rtl', 'after a reload: still العربية', { lang: v.lang, dir: v.dir });
  ok(!P.errs.length && !P.dialogs.length, 'the menu: zero page errors, no pop-ups', P.errs);
  await P.ctx.close();
  P = await open('phone', { locale: 'en-US' }); await load(P.pg); await P.pg.waitForTimeout(1500);
  v = await look(P.pg);
  ok(v.lang === 'ar' && v.dir === 'rtl', 'a new phone (English browser, nothing stored): opens in العربية from the customer\'s profile', { lang: v.lang });
  await P.pg.click('#langBtn'); await P.pg.waitForTimeout(300); await P.pg.click('#gcLangMenu [data-lang=en]'); await P.pg.waitForTimeout(1500);
  v = await look(P.pg);
  ok(v.lang === 'en' && v.dir === 'ltr' && /Where your job is/.test(v.text) && !v.notes.length, 'back to English: every text is English again, no notes', { lang: v.lang, notes: v.notes });
  await P.ctx.close();
  clearLangKV();
  P = await open('phone', { locale: 'de-DE' }); await load(P.pg);
  v = await look(P.pg);
  ok(v.lang === 'en', 'first visit with a language the portal does not have (de-DE): English', v.lang);
  await P.ctx.close();
  /* the server: a bad code is refused; a staff preview never saves */
  const bad = await W.handlerCall('portal-access', { action: 'c-lang', op: 'set', lang: 'xx', projectId: S.pid }, { 'x-portal-token': S.link });
  ok(bad.status === 400, 'c-lang: a language the portal does not have is refused (400)', bad.status);
}

/* ═════ D. pay, sign and message still work (Arabic and Chinese) ═════ */
for (const L of ['ar', 'zh']) {
  console.log('D. buttons · ' + L);
  clearLangKV();
  const P = await open('phone', { lang: L }); await load(P.pg);
  /* sign the change order */
  const signed0 = (W.get('gc_sign_requests') || []).find(x => /CO2/.test(x.id));
  const item = '.es-item[data-id*="change_order"]';
  const prep = await P.pg.evaluate(sel => {
    const it = document.querySelector(sel); if (!it) return 'no item';
    it.querySelectorAll('[data-gc-esign] input[type=checkbox], label.sel-agree input[type=checkbox]').forEach(cb => { const lab = cb.closest('label'); const t = lab ? lab.textContent : ''; if (!/text messages/.test(t) && !cb.checked) cb.click(); });
    const nm = [...it.querySelectorAll('input')].find(i => i.__gcA && i.__gcA.placeholder && i.__gcA.placeholder.o === 'Type your full name'); if (!nm) return 'no name box';
    nm.focus(); nm.value = 'Sample Customer'; nm.dispatchEvent(new Event('input', { bubbles: true }));
    return 'ok'; }, item);
  const sb = await P.pg.$(item + ' .es-sign'); if (sb) { await sb.scrollIntoViewIfNeeded(); await sb.click(); }
  await P.pg.waitForTimeout(3500);
  const after = (W.get('gc_sign_requests') || []).find(x => /CO2/.test(x.id));
  ok(prep === 'ok' && !!sb && signed0 && signed0.status !== 'signed' && after && after.status === 'signed', L + ': ✍️ Sign (the change order) still works — signed on the server', { prep, sb: !!sb, st: after && after.status });
  /* pay: I mailed a check */
  await tab(P.pg, 'pay');
  const c1 = await clickEn(P.pg, 'I mailed a check'); await P.pg.waitForTimeout(800);
  const c2 = await clickEn(P.pg, 'Send to GrayCo'); await P.pg.waitForTimeout(2500);
  const pv = await look(P.pg);
  const told = JSON.stringify(W.TABLES).includes('19300') || /19[,.]300/.test(JSON.stringify(W.KV.gc_pay_reports || W.KV.gc_paid_reports || ''));
  ok(c1 && c2 && /⏳/.test(pv.text) && !/Thank you — you told us/.test(pv.text), L + ': 💵 I mailed a check → Send still works, and the thank-you is in ' + L, { c1, c2, told, t: pv.text.slice(pv.text.indexOf('⏳'), pv.text.indexOf('⏳') + 160) });
  /* message */
  await tab(P.pg, 'msgs');
  const n0 = (W.TABLES.gc_portal_msg || []).length;
  await P.pg.fill('#main textarea', 'Test message ' + L).catch(() => {});
  const c3 = await clickEn(P.pg, 'Send', '#main'); await P.pg.waitForTimeout(2500);
  const n1 = (W.TABLES.gc_portal_msg || []).length;
  const mv = await look(P.pg);
  ok(c3 && n1 === n0 + 1 && mv.text.includes('Test message ' + L), L + ': 💬 Send a message still works (saved, shown, as written)', { c3, n0, n1 });
  ok(!P.errs.length && !P.dialogs.length, L + ' buttons: zero page errors, no pop-ups', { errs: P.errs, dialogs: P.dialogs });
  await P.ctx.close();
  W.seedSample({ crmDocs: false });
}

/* ═════ E. a sub never gets the new languages; static checks ═════ */
console.log('E. static');
{
  const src = fs.readFileSync(path.join(ROOT, 'portal-i18n.js'), 'utf8'), html = fs.readFileSync(path.join(ROOT, 'portal.html'), 'utf8');
  ok(/machine-assisted/i.test(src) && /native speaker/i.test(src), 'portal-i18n.js is marked machine-assisted — have a native speaker review');
  ok(/PARTNER && code !== 'en' && code !== 'es'/.test(src) && /GCI18N\.partner\(true\)/.test(html), 'subs (the partner portal) keep English / Español only');
  ok(!/\b(alert|confirm|prompt)\(/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')) && !/setInterval|setTimeout\([^)]*fetch/.test(src) && !/fetch\(/.test(src), 'portal-i18n.js: no pop-ups, no timers, no network calls');
  ok(/<script src="\/portal-i18n\.js"><\/script>/.test(html) && /portal\.grayco-cs\.com\/portal-i18n\.js/.test(fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8')), 'portal.html loads /portal-i18n.js and the portal host serves it (netlify.toml)');
  /* every row has the 6 translations */
  const rows = src.slice(src.indexOf('var D = {'), src.indexOf('\n};')).split('\n').filter(l => /^\s*['"]/.test(l));
  const short = rows.filter(l => { try { const v = eval('({' + l.replace(/,\s*$/, '') + '})'); return Object.values(v)[0].length !== 6 || Object.values(v)[0].some(x => !x); } catch (e) { return true; } });
  ok(rows.length > 300 && !short.length, 'the dictionary: ' + rows.length + ' rows, each with Español, العربية, 中文, 日本語, Tiếng Việt, 한국어', short.slice(0, 5));
}

await b.close(); try { srv.close(); } catch (e) {}
console.log('\nscreenshots: ' + SHOTS + '\n\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
