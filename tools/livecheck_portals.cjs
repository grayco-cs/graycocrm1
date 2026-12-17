#!/usr/bin/env node
/* livecheck_portals.cjs — patch CRAWL (owner 12/17: the public sites must work for sure). A READ-ONLY look at the LIVE public sites'
   sign-in pages, on a 390 px phone and a desktop:
     portal.grayco-cs.com (customers and subs)  ·  bids.grayco-cs.com (the sub bid site)
   For each: the page loads and draws (not blank / white), no JS error, no console.error, no broken asset (a 4xx / 5xx or a failed load
   from the site's own host), no broken picture, no sideways scroll on the phone. Then it taps ONLY things that write nothing: the
   language picker (and back), the Log In / Request Access tabs shown before sign-in, help / info toggles; tel: / mailto: links are
   checked, never opened.
   It NEVER signs in, never fills or submits a form, never reads anyone's data: every request that is not a GET is blocked and named
   in the report, and nothing is typed anywhere.
   Usage:  NODE_PATH=/opt/node22/lib/node_modules node tools/livecheck_portals.cjs [phone|desktop|all]
   Env:    LIVECHECK_SHOTS=<dir> screenshots (default: none) · HTTPS_PROXY is used when set. Exit 1 on any problem. */
'use strict';
const fs = require('fs'), path = require('path');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.error('playwright is needed (NODE_PATH=/opt/node22/lib/node_modules)'); process.exit(2); }
const SITES = [
  { name: 'portal', url: 'https://portal.grayco-cs.com/', ready: '#siEmail, #signinBox', taps: [/^English \/ Español$|^Español$|^English$|^EN ?\/ ?ES$/] },
  { name: 'bids', url: 'https://bids.grayco-cs.com/', ready: 'input[type=email]', taps: [/^(Request Access|Solicitar acceso)$/i, /^(Log In|Iniciar sesión|Entrar)$/i, /^(Español|ES)$/, /^(English|EN)$/] }
];
const READONLY = ['trade-list'];   /* public lookups that write nothing and read no one's data */
const DEVS = { phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1' },
  desktop: { viewport: { width: 1366, height: 860 }, deviceScaleFactor: 1 } };
const arg = process.argv[2] || 'all', KINDS = arg === 'all' ? Object.keys(DEVS) : arg.split(',');
const SHOTS = process.env.LIVECHECK_SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rows = []; const row = (site, kind, what, ok, why) => { rows.push({ site, kind, what, ok, why }); console.log((ok ? '  ✓ ' : '  ✗ ') + '[' + site + '/' + kind + '] ' + what + (why ? ' — ' + why : '')); };

async function health(pg, phone){
  return pg.evaluate(isPhone => {
    const out = [], vis = e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 1 && r.height > 1 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
    const txt = (document.body && document.body.innerText) || '';
    const media = [...document.querySelectorAll('img,canvas,svg,video')].filter(vis).length;
    if (txt.replace(/\s+/g, '').length < 20 && !media) out.push('BLANK page');
    [...document.images].filter(i => vis(i) && i.complete && i.getAttribute('src') && i.naturalWidth === 0).forEach(i => out.push('BROKEN IMAGE ' + String(i.getAttribute('src')).slice(0, 80)));
    if (/(^|[\s:($])(undefined|NaN)(?=$|[\s.,;:)!?])|\[object Object\]/.test(txt)) out.push('BAD TEXT (undefined / NaN / [object Object])');
    if (isPhone && Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) > innerWidth + 1) out.push('SIDEWAYS SCROLL on the phone');
    return out;
  }, phone).catch(e => ['page could not be read: ' + e.message]);
}

(async () => {
  const launch = { args: [] }; if (process.env.HTTPS_PROXY) launch.proxy = { server: process.env.HTTPS_PROXY };
  const browser = await chromium.launch(launch);
  for (const site of SITES) for (const kind of KINDS) {
    const host = new URL(site.url).host;
    const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block' }, DEVS[kind]));
    const errs = [], assets = [], blocked = [];
    /* read-only: anything that is not a GET (a sign-in, a form, a report) is stopped before it leaves */
    /* one exception: the public trade list the Request Access form shows (no one's data; it is the same list for everybody) */
    await ctx.route('**/*', r => { const m = r.request().method(); let act = ''; try { act = JSON.parse(r.request().postData() || '{}').action || ''; } catch (e) {}
      if (m === 'POST' && /\/\.netlify\/functions\/subportal$/.test(new URL(r.request().url()).pathname) && READONLY.includes(act)) return r.continue();
      if (m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS') { blocked.push(m + ' ' + new URL(r.request().url()).pathname.slice(0, 60)); return r.abort('blockedbyclient'); } return r.continue(); });
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push('JS ERROR: ' + String(e.message).slice(0, 160)));
    pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR_BLOCKED_BY_CLIENT|favicon/.test(m.text())) errs.push('console.error: ' + m.text().slice(0, 160)); });
    pg.on('dialog', d => { errs.push('BLOCKING DIALOG: ' + d.message().slice(0, 80)); d.dismiss().catch(() => {}); });
    pg.on('response', rs => { try { const u = new URL(rs.url()); if (u.host === host && rs.status() >= 400 && !/favicon/.test(u.pathname) && rs.request().method() === 'GET') assets.push(rs.status() + ' ' + u.pathname.slice(0, 80)); } catch (e) {} });
    pg.on('requestfailed', rq => { try { const u = new URL(rq.url()); const why = (rq.failure() || {}).errorText || ''; if (u.host === host && !/BLOCKED_BY_CLIENT|ERR_ABORTED/.test(why)) assets.push('failed ' + u.pathname.slice(0, 80) + ' ' + why); } catch (e) {} });
    const tag = site.name + '/' + kind;
    try {
      const t0 = Date.now();
      const resp = await pg.goto(site.url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      const ready = await pg.waitForSelector(site.ready, { timeout: 45000 }).then(() => true, () => false);
      await sleep(2500);
      row(site.name, kind, 'the sign-in page loads (' + (resp ? resp.status() : '?') + ', ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)', !!resp && resp.status() < 400 && ready, ready ? '' : 'the sign-in form never appeared');
      const h0 = await health(pg, kind === 'phone');
      row(site.name, kind, 'it draws (not blank), no broken picture, no stray undefined / NaN' + (kind === 'phone' ? ', no sideways scroll' : ''), !h0.length, h0.join(' · '));
      if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, 'live_' + site.name + '_' + kind + '.png') }).catch(() => {});
      /* the links that would leave the page: checked, never opened */
      const links = await pg.$$eval('a[href^="tel:"], a[href^="mailto:"], a[href^="sms:"]', l => l.map(a => a.getAttribute('href')));
      for (const h of links) { const d = h.replace(/^[a-z]+:/i, '').split(/[?&]/)[0].replace(/[^0-9]/g, ''); row(site.name, kind, 'link ' + h.slice(0, 40), /^mailto:/i.test(h) ? /@/.test(h) : d.length >= 10 && d.length <= 11, 'href checked (not opened)'); }
      /* taps that write nothing */
      for (const rx of site.taps) {
        const list = await pg.$$('button, [role=tab], [role=button], a[href="#"]');
        let el = null, label = '';
        for (const e of list) { const t = ((await e.innerText().catch(() => '')) || (await e.getAttribute('aria-label')) || '').trim(); if (rx.test(t) && await e.isVisible()) { el = e; label = t; break; } }
        if (!el) { console.log('  · [' + tag + '] nothing matching ' + rx + ' on this page (not shown on this site / device)'); continue; }
        const before = await pg.evaluate(() => document.body.innerText.length + ':' + document.body.innerHTML.length);
        const n0 = blocked.length;
        await el.click({ timeout: 10000 }); await sleep(1200);
        const after = await pg.evaluate(() => document.body.innerText.length + ':' + document.body.innerHTML.length);
        const h1 = await health(pg, kind === 'phone');
        row(site.name, kind, 'tap "' + label + '"', after !== before && !h1.length && blocked.length === n0, after === before ? 'nothing changed on the page' : (h1.join(' · ') || (blocked.length > n0 ? 'it tried to send: ' + blocked.slice(n0).join(', ') : '')));
        if (/English \/ Español|^EN ?\/ ?ES$/.test(label)) { await el.click().catch(() => {}); await sleep(600); }   /* the toggle back to English */
      }
    } catch (e) { row(site.name, kind, 'the check ran', false, String(e && e.message || e).split('\n')[0].slice(0, 200)); }
    row(site.name, kind, 'no JS error / console.error / blocking dialog', !errs.length, errs.slice(0, 3).join(' · '));
    row(site.name, kind, 'no broken asset from ' + host, !assets.length, assets.slice(0, 4).join(' · '));
    if (blocked.length) console.log('  · [' + tag + '] blocked (read-only check, never sent): ' + [...new Set(blocked)].join(', '));
    await ctx.close();
  }
  await browser.close();
  const bad = rows.filter(r => !r.ok);
  console.log('\nLIVECHECK portals: ' + (rows.length - bad.length) + ' OK · ' + bad.length + ' problem(s)');
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error('LIVECHECK could not run: ' + (e && e.message || e)); process.exit(2); });
