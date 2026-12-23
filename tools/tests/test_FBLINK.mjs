/* patch FBLINK in the browser (made-up data, a made-up answer from the server): an admin pastes one key in Marketing → Platform connections,
   on a computer (the phone has the list of accounts only); two Pages → picks one; a wrong key says why and the box stays; then both show "Posts by itself". */
import { pathToFileURL } from 'url'; import fs from 'fs';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href);
const build = process.argv[2] || '.', SH = process.env.GC_SHOTS || ''; let bad = 0, n = 0;
const ok = (c, m, i) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-wesley'), KEY = 'EAA' + 'madeup'.repeat(12);
H.resetCloud(); H.cset('users', [{ id: 'U1', name: 'Owner Demo', email: ADMIN, role: 'Admin', active: true, payType: 'owner' }]); H.cset('projects', []); H.cset('leads', []);
let linked = false, sent = [];
H.onFn('soc', a => { const b = a.body || {}; if (b.op === 'status') return { ok: true, role: 'admin', platforms: { facebook: linked, instagram: linked, gbp: false, tiktokInfo: {}, linkedinInfo: {} }, stage: 1, flags: {}, known: 0 };
  if (b.op === 'meta_link') { sent.push(b); if (b.token !== KEY) return { ok: false, error: 'Facebook says this key is not valid. Make a new one and paste the whole thing.' }; if (!b.pageId) return { ok: false, pick: [{ id: '11', name: 'Made Up Builders' }, { id: '12', name: 'Another Page' }] }; linked = true; return { ok: true, page: 'Made Up Builders', instagram: 'madeupgram', warn: [] }; }
  return { ok: true }; });
const see = c => c.ev(() => { const m = document.querySelector('[data-fbl-msg]'), k = document.getElementById('fbl-key'); return { msg: m && m.textContent, box: k ? { type: k.type, w: Math.round(k.getBoundingClientRect().width) } : null, chips: (document.body.innerText.match(/Posts by itself/g) || []).length, wide: document.documentElement.scrollWidth - innerWidth }; });
const shot = async (c, x) => { if (SH) { fs.mkdirSync(SH, { recursive: true }); await c.page().screenshot({ path: SH + '/fbl_' + x + '.png' }); } };
const open = async c => { await H.waitFor(c, () => window._gcMktExt && window._gcMktExt.VIEWS && (window._gcSwitchTab || window.setTab || window._navTo) ? 1 : 0, null, 60000);
  await c.ev(() => { const X = window._gcMktExt; const b = [...document.querySelectorAll('aside button,nav button,[data-tab],a,button')].find(e => /^\W*Marketing$/.test(e.textContent.trim())); if (b) b.click(); }); 
  await H.waitFor(c, () => window._gcMktExt.UI.root && window._gcMktExt.UI.root.isConnected ? 1 : 0, null, 15000); await c.ev(() => window._gcMktExt.go('connect')); await H.waitFor(c, () => document.getElementById('fbl-key') || /Posts by itself/.test(document.body.innerText) ? 1 : 0, null, 15000); await H.sleep(500); };
try {
  for (const [nm, o] of [['computer', {}], ['phone', { phone: true, mobile: true }]].filter(x => !process.env.ONLY || x[0] === process.env.ONLY)) {
    console.log(nm); linked = false; sent = []; const c = await H.computer('fbl-' + nm, Object.assign({ build }, o)); await H.signIn(c, ADMIN, 9000); if (o.phone) await c.page().setViewportSize({ width: 390, height: 844 });
    await open(c);
    /* owner 12/23, a recording: Marketing logins → Facebook Page opened "This content isn't available right now" */
    if (o.phone) {   /* as a person does: ☰ More → Marketing accounts */
      await c.ev(() => { const b = [...document.querySelectorAll('button,a,[role=button]')].filter(x => x.offsetParent && /^\W*More$/.test((x.innerText || '').trim())).pop(); b && b.click(); });
      ok(await H.waitFor(c, () => document.querySelector('[data-ra-a="gql"]') ? 1 : 0, null, 6000), 'More has Marketing accounts'); await c.page().click('[data-ra-a="gql"]');
      /* the phone has the quick list only: linking is done on a computer (Marketing → Platform connections) */
      await H.waitFor(c, () => document.querySelector('[data-gql-k="fbpage"]') ? 1 : 0, null, 8000); await H.sleep(600); await shot(c, nm + '_list');
      ok(await c.ev(() => { const a = [...document.querySelectorAll('[data-gql-k="fbpage"]')].find(x => x.offsetParent), r = a && a.getBoundingClientRect(), h = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!a && /facebook\.com\/p\/GrayCo-Construction-Services-LLC-\d+\/$/.test(a.href) && a.contains(h) && !document.querySelector('[data-gql-connect]'); }), 'the phone list opens the real Page and can be tapped');
      ok(!(c.errs || []).filter(e => !/ResizeObserver/.test(e)).length, 'no page errors', c.errs); await c.ctx.close().catch(() => {}); continue;
    } else await c.ev(() => window._gcMktExt.go('logins'));
    await H.waitFor(c, () => document.querySelector('[data-gql-connect]') ? 1 : 0, null, 15000);
    ok(await c.ev(() => /facebook\.com\/p\/GrayCo-Construction-Services-LLC-\d+\/$/.test(document.querySelector('[data-gql-k="fbpage"]').href) && !document.documentElement.innerHTML.includes('facebook.com/' + 'GrayCoConstructionServices"')), 'the Facebook Page button opens the real Page'); await shot(c, nm + '_logins');
    await c.page().click('[data-gql-connect]'); ok(await H.waitFor(c, () => document.getElementById('fbl-key') ? 1 : 0, null, 8000), 'Link for auto posting opens the key box');
    let x = await see(c); ok(x.box && x.box.type === 'password' && x.box.w > 180 && x.wide < 3, 'one box for the key, hidden as it is typed', x); await c.ev(() => { const e = document.querySelector('[data-fbl]'); e && e.scrollIntoView({ block: 'center' }); }); await shot(c, nm);
    await c.page().fill('#fbl-key', 'EAA-wrong-key-that-does-not-work-at-all-000'); await c.page().click('[data-a=fbl-save]'); await H.waitFor(c, () => document.querySelector('[data-fbl-msg]') ? 1 : 0, null, 8000); x = await see(c); ok(/not valid/.test(x.msg || '') && x.box, 'a wrong key: says why, the box is still there', x);
    await c.page().fill('#fbl-key', KEY); await c.page().click('[data-a=fbl-save]'); ok(await H.waitFor(c, () => document.querySelectorAll('[data-a=fbl-pick]').length === 2 ? 1 : 0, null, 8000), 'two Pages: it asks which one is ours'); await shot(c, nm + '_pick');
    await c.page().click('[data-a=fbl-pick][data-id="11"]'); await H.waitFor(c, () => (document.body.innerText.match(/Posts by itself/g) || []).length >= 2 ? 1 : 0, null, 8000); x = await see(c); ok(/Linked: Facebook Page Made Up Builders and Instagram @madeupgram/.test(x.msg || '') && x.chips === 2 && !x.box, 'linked: Facebook and Instagram both say "Posts by itself"', x); await shot(c, nm + '_done');
    ok(!(await c.ev(k => (JSON.stringify(Object.assign({}, localStorage)) + document.documentElement.outerHTML).includes(k), KEY)), 'the key is not kept on the device or the page'); ok(!(c.errs || []).filter(e => !/ResizeObserver/.test(e)).length, 'no page errors', c.errs); await c.ctx.close().catch(() => {});
  }
} catch (e) { ok(false, 'ran to the end', String(e && e.stack).slice(0, 500)); }
console.log((n - bad) + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
