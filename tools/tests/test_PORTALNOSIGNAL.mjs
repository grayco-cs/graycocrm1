/* test_PORTALNOSIGNAL.mjs <repo> — a customer on a phone with no signal (made-up customer; the real portal page and functions).
   He writes a message and taps Send while the phone has no signal. Before: nothing was said, and the Send button stayed grey for good.
     1 no signal: the page says it did not go through, the words stay in the box, Send works again
     2 he looks at another tab and comes back: his words are still there
     3 signal back: Send sends it once, the box is empty, and it is in the thread after a reload
     4 opening Messages with no signal says so (not "…" for ever)
     5 a general contractor approves a pay app with no signal: told so, his typed name stays, the button works again; then it is approved
     6 a sub (in Spanish) sends GrayCo a message with no signal: told so in his language (not "Failed to fetch"), his words stay
   Exit 1 on any failure. */
import path from 'path'; import crypto from 'crypto'; import { pathToFileURL } from 'url';
const REPO = path.resolve(process.argv[2] || '.');
const W = await import(pathToFileURL(REPO + '/tools/tests/custportal_world.mjs').href), S = W.S;
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ FAIL ' + n + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 400))); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
W.fullClock(); W.setDay(); W.seedSample({ crmDocs: false }); W.newOnly(false);
const kvt = W.TABLES.gc_lead_inbox_kv = W.TABLES.gc_lead_inbox_kv || [];
kvt.push({ key: 'gc_gcp_jobs', updated_at: '2026-10-30T00:00:00Z', value: JSON.stringify({ [S.pid]: { payapps: [{ id: 'PA1', number: 1, period: 'Oct 2026', amount: 21600, retainage: 2400, retainagePct: 10, status: 'sent', sentAt: '2026-10-30T15:00:00Z', source: 'aia' }], cos: [], rfis: [], seq: { pa: 1, co: 0, rfi: 0 }, log: [] } }) });
const PA = () => { const v = W.TABLES.gc_lead_inbox_kv.find(r => r.key === 'gc_gcp_jobs').value; return (typeof v === 'string' ? JSON.parse(v) : v)[S.pid].payapps[0]; };
W.put('projects', W.get('projects').map(p => p.id === S.pid ? Object.assign({}, p, { type: 'Commercial', portalStyle: 'gc' }) : p)); W.resetCaches();
const srv = await W.startServer(), b = await W.launch();
const ctx = await W.context(b, 'phone', { clock: true }), p = await ctx.newPage(); p.setDefaultTimeout(12000);
const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
let dead = false; await ctx.route('**/.netlify/functions/**', r => dead ? r.abort('internetdisconnected') : r.fallback());
try {
  await p.goto(srv.ORIGIN + '/'); await p.waitForSelector('#siEmail'); await p.fill('#siEmail', S.customer.email); await p.fill('#siPw', 'Sample'); await p.click('#siLogin');
  await p.waitForSelector('#siCode'); await p.fill('#siCode', W.lastCode()); await p.click('#siVerify'); await p.waitForSelector('#spNew'); await sleep(250); await p.fill('#spNew', 'Birch-Lane-9'); await p.fill('#spNew2', 'Birch-Lane-9'); await p.click('#spSave');
  await p.waitForSelector('#tabs button[data-tab="msgs"]', { state: 'visible' }); await sleep(1500);
  const tab = async k => { await p.click('#tabs button[data-tab="' + k + '"]'); await sleep(900); };
  await tab('msgs'); const T = 'Please leave the ladder by the garage';
  await p.fill('#cMsgText', T); dead = true; await p.click('#cMsgSend'); await sleep(1500);
  let st = await p.evaluate(() => ({ v: (document.getElementById('cMsgText') || {}).value, d: (document.getElementById('cMsgSend') || {}).disabled, t: document.getElementById('main').innerText }));
  ok(/did not go|not sent|signal/i.test(st.t), '1 no signal: the page says the message did not go through', st.t.slice(-200));
  ok(st.v === T && st.d === false, '1 …the words are still in the box and Send works again', st);
  await tab('photos'); await tab('msgs'); await sleep(400);
  st = await p.evaluate(() => ({ v: (document.getElementById('cMsgText') || {}).value, t: (document.getElementById('cMsgList') || {}).innerText }));
  ok(st.v === T, '2 another tab and back: his words are still there', st);
  dead = false; await p.click('#cMsgSend'); await sleep(2500);
  const mine = () => p.$$eval('#cMsgList .msg.me p', x => x.map(e => e.innerText));
  st = { v: await p.inputValue('#cMsgText'), m: await mine() };
  ok(st.v === '' && st.m.filter(x => x === T).length === 1, '3 signal back: Send sends it once and empties the box', st);
  await p.reload(); await p.waitForSelector('#tabs button[data-tab="msgs"]', { state: 'visible' }); await sleep(1500); await tab('msgs'); await sleep(900);
  ok((await mine()).filter(x => x === T).length === 1, '3 …and it is there after a reload', await mine());
  await p.reload(); await p.waitForSelector('#tabs button[data-tab="msgs"]', { state: 'visible' }); await sleep(1500); dead = true; await tab('msgs'); await sleep(1200);
  const l = await p.$eval('#cMsgList', e => e.innerText); ok(/signal/i.test(l), '4 Messages opened with no signal says so', l); dead = false;
  await tab('pay'); const B = await p.$('[data-pa-approve="PA1"]'); ok(!!B, '5 the pay app waits for his approval', (await p.$eval('#main', e => e.innerText)).slice(0, 200));
  if (B) {
    const nm = '[data-pa-id="PA1"] input[aria-label="Your name"]';
    await p.fill(nm, 'Jordan Sample'); dead = true; await p.click('[data-pa-approve="PA1"]'); await sleep(1500);
    st = await p.evaluate(() => { const r = document.querySelector('[data-pa-id="PA1"]'); return { t: r.innerText, d: r.querySelector('[data-pa-approve]').disabled, n: r.querySelector('input').value }; });
    ok(/signal/i.test(st.t) && !st.d && st.n === 'Jordan Sample', '5 no signal: told so, his name stays, the button works again', st);
    dead = false; await p.fill(nm, 'Jordan Sample'); await p.click('[data-pa-approve="PA1"]'); await sleep(2500);
    ok(PA().status === 'approved', '5 signal back: approved', PA());
  }
  /* the sub: a made-up drywall company on the same job */
  const sha = x => crypto.createHash('sha256').update(x).digest('hex'), SUB = { id: 'NS1', name: 'Sample Drywall LLC', company: 'Sample Drywall LLC', isSub: true, trade: 'Drywall', email: 'sam@sampledrywall.test', phone: '901-555-0141' }, SES = W.tok(), LK = W.tok();
  W.put('subs', (W.get('subs') || []).concat([SUB])); W.put('projects', W.get('projects').map(x => x.id === S.pid ? Object.assign({}, x, { subs: (x.subs || []).concat([{ id: 'PSN', subId: SUB.id, name: SUB.name, trade: 'Drywall', status: 'Awarded' }]) }) : x));
  const TB = n => (W.TABLES[n] = W.TABLES[n] || []), soon = new Date(Date.now() + 864e5 * 90).toISOString(), past = '2026-10-01T12:00:00Z';
  TB('gc_portal_session').push({ id: sha(SES), kind: 'partner', sub_id: SUB.id, links: [LK], expires_at: soon, last_seen_at: past, created_at: past }); TB('gc_sub_link').push({ token: LK, sub_id: SUB.id, revoked: false, created_at: past }); W.resetCaches();
  const c2 = await W.context(b, 'phone', { clock: true }), q = await c2.newPage(); q.setDefaultTimeout(12000); q.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  await c2.route('**/.netlify/functions/**', r => dead ? r.abort('internetdisconnected') : r.fallback());
  await c2.addInitScript(x => { localStorage.setItem('gc_portal_s', x); localStorage.setItem('gc_lang', 'es'); localStorage.setItem('gc_sub_a2hs_dismiss', String(Date.now())); }, SES);
  await q.goto(srv.ORIGIN + '/'); await q.click('#tabs [data-tab="home"]'); await q.click('[data-myjob-open="' + S.pid + '"]'); await q.waitForSelector('#jobBack'); await q.click('[data-jtab="messages"]'); await q.waitForSelector('#msgText');
  await q.fill('#msgText', 'Llego a las 8'); dead = true; await q.click('#msgSend'); await sleep(1200);
  st = await q.evaluate(() => ({ v: document.getElementById('msgText').value, d: document.getElementById('msgSend').disabled, t: document.body.innerText }));
  ok(/Sin señal/.test(st.t) && !/Failed to fetch/i.test(st.t), '6 the sub is told in Spanish that there is no signal', st.t.slice(-250));
  ok(st.v === 'Llego a las 8' && !st.d, '6 …his words stay and Enviar works again', { v: st.v, d: st.d }); dead = false;
  ok(!errs.length, '7 no page errors', errs);
} catch (e) { fail++; console.log('  ✗ FAIL stopped: ' + String(e.stack || e).slice(0, 500)); }
await b.close(); srv.close(); console.log('PORTALNOSIGNAL ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
