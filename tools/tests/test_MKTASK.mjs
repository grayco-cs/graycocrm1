// test_MKTASK.mjs <build-dir> [pictures] — the Marketing Manager answers the questions of the Marketing pages: an outreach e-mail keeps its line breaks, Cancel on "Paste the link to
// the post" leaves the post as it was, a delete asks on the page. None of it in the browser's own pop-up box. Then Connect, Monthly plan, Jobs & LSA leads and Trends open for that position.
import { H, P, part, ok, note, open, rows, sleep, iso, DBT } from './wholepath_world.mjs';
await part('MKTASK', '', async () => {
  Object.assign(DBT('gc_staff').get(P.mkt[0]), { active: false, profile: 'marketing', mkt_active: true }); H.SS.staff[P.mkt[0]] = { mkt: true, profile: 'marketing' };
  /* a post an admin has approved already (the Marketing Manager cannot write "approved" himself) */
  { const d = H.cget('gc_mkt_v1') || {}, at = new Date(Date.now() - 36e5).toISOString(); d.posts = Object.assign({}, d.posts, { poA: { id: 'poA', title: 'A finished roof', caption: 'Made-up post', status: 'approved', platforms: ['facebook'], versions: { facebook: { caption: 'Made-up post' } }, createdAt: at, at, by: 'Demo Admin' } }); H.cset('gc_mkt_v1', d); }
  const c = await open('mkt', { settle: 3000 }); let boxes = []; c.page().on('dialog', d => { boxes.push(d.type() + ': ' + d.message().slice(0, 60)); d.dismiss().catch(() => {}); });
  await c.view('marketing'); await c.wait(() => !!(window._gcMktExt && window._gcMktExt.VIEWS.socweek && document.querySelector('.gmt') && window._gcMktExt.role() === 'marketing'), null, 40000);
  const go = async id => { await c.ev(id => window._gcMktExt.go(id), id); await sleep(700); }, txt = () => c.ev(() => document.querySelector('.gmt').innerText.replace(/\s+/g, ' ')), tap = async sel => { const r = await c.tap(sel, 6000); await sleep(600); return r; };
  const put = (col, r) => c.ev(([col, r]) => { window._gcMkt.doc.put(col, r); }, [col, r]), get = (col, id) => c.ev(([col, id]) => window._gcMkt.doc.get(col, id), [col, id]);
  await put('targets', { id: 'tgA', name: 'Sample Oaks HOA', type: 'HOA', contact: 'Hana Sample', email: 'hana@example.test', status: 'new', createdAt: iso() });
  await go('outreach'); await tap('[data-a="or-send"][data-id="tgA"]'); const big = c.page().locator('#gc-sheet textarea'); const has = await big.count(); ok('the outreach e-mail opens in a big box on the page', !!has, boxes);
  if (has) { const v = await big.inputValue(); ok('   … with its line breaks', v.split('\n').length > 3, v.slice(0, 120)); await c.shot('mktask-mail'); await big.fill(v + '\n\nOne more line from Mia'); await tap('#gc-sheet [data-gc-sheet]:not([data-gc-sheet="cancel"])'); await sleep(800); }
  const o = await c.ev(() => window._gcMkt.doc.all('outreach')); ok('the draft keeps the lines and waits for approval', o.length === 1 && o[0].body.split('\n').length > 3 && /One more line from Mia/.test(o[0].body) && o[0].status !== 'sent', o.map(x => [x.status, String(x.body).split('\n').length]));
  /* the link of a post that was put up by hand */
  await c.wait(() => !!window._gcMkt.doc.get('posts', 'poA'), null, 30000);
  await c.ev(() => { const b = document.createElement('button'); b.setAttribute('data-a', 'soc-done'); b.setAttribute('data-id', 'poA'); b.setAttribute('data-n', 'facebook'); b.id = 'tDone'; b.textContent = 'I posted it'; document.querySelector('.gmt-body, .gmt').appendChild(b); });
  await tap('#tDone'); await tap('#gc-sheet [data-gc-sheet="cancel"]'); let p = await get('posts', 'poA'); ok('Cancel: the post is not marked as posted', p.status === 'approved' && !(p.results || {}).facebook, [p.status, p.results]);
  await tap('#tDone'); if (await c.page().locator('#gc-sheet input').count()) { await c.page().locator('#gc-sheet input').fill('https://example.test/post/1'); await tap('#gc-sheet [data-gc-sheet]:not([data-gc-sheet="cancel"])'); } p = await get('posts', 'poA'); ok('Save: marked, with its link', p.status === 'posted' && /example\.test/.test(((p.results || {}).facebook || {}).url || ''), [p.status, p.results]);
  for (const [id, rx] of [['connect', /Facebook and Instagram/], ['monthplan', /plan/i], ['mmview', /Jobs|LSA/i], ['trends', /Trends|leads/i]]) { await go(id); await c.wait(() => !/Looking…|Loading/.test(document.querySelector('.gmt').innerText), null, 8000).catch(() => {}); const t = await txt(); ok(id + ' opens for the Marketing Manager', rx.test(t) && !/Not part of|Could not/.test(t), t.slice(0, 260)); await c.shot('mktask-' + id); note(id + ': ' + t.slice(60, 420)); }
  for (const [id, a] of [['storm', 'go-rs'], ['printpack', 'go-docs'], ['brand', 'go-docs']]) { await go(id); ok(id + ': no button to a screen that is not on this tab list', !await c.page().locator('.gmt [data-a="' + a + '"]').count()); }
  ok('no pop-up box of the browser was used', !boxes.length, boxes);
});
