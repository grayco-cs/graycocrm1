// test_HOLPOST.mjs <build-dir> — patch HOLPOST, the screen (owner 12/23: "if we press approve it'll post for us … part of the admin and office
// approvals"). Offline harness, made-up people. On a phone: an admin opens ✅ Approvals, sees the Christmas post (picture + words + when it
// posts) and presses Approve; the office sees the same card. Usage: node test_HOLPOST.mjs <dir with index.html> (GC_SHOTS = a folder for pictures)
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), build = path.resolve(process.argv[2] || '.'), SHOTS = process.env.GC_SHOTS || '';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href), HP = require(path.join(build, 'netlify/functions/_lib/holpost.js'));
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const by = re => Object.keys(H.ACCOUNTS).find(e => re.test(H.ACCOUNTS[e].role + ' ' + (H.ACCOUNTS[e].title || ''))), ADMIN = by(/^admin/i), OFFICE = by(/office/i);
const YR = Date.now() < Date.parse('2026-12-25T15:00:00Z') ? 2026 : 2027, x = HP.due(Date.parse(YR + '-12-23T16:00:00Z'), 10)[0] /* a day that is still to come */, DAY = new Date(x.at).toLocaleDateString('en-US', { timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric' }), now = new Date().toISOString(), IMG = 'https://crm.grayco-cs.com/img/holiday/christmas.jpg';
function seed(){
  H.resetCloud(); H.cset('users', [ADMIN, OFFICE].filter(Boolean).map((e, i) => ({ id: 'u' + i, name: H.ACCOUNTS[e].name, email: e, role: i ? 'Office Manager' : 'Admin', payType: i ? 'salary' : 'owner', active: true }))); H.cset('projects', [{ id: 'P1', name: 'Demo Job', client: 'Sample Customer', status: 'Active' }]);
  H.cset('gc_approval_queue', [{ id: 'appr_mkt_hol_2026_christmas_1', kind: 'social_post', title: '📣 Christmas post · Fri 12/25 9:00 AM CT', jobId: '', jobName: '', to: 'Facebook · Instagram · Google Business', subject: 'Christmas', officeOk: true, channel: 'email', attachments: [],
    html: '<img src="' + IMG + '" alt="post picture" style="max-width:100%;border-radius:8px;display:block;margin:0 0 10px"><div>' + x.caption.replace(/\n/g, '<br>') + '</div>', text: x.caption, steps: ['admin'], step: 'admin', approvals: [], status: 'waiting', createdAt: now, updatedAt: now, adminSince: now, priority: 'normal', urgency: 'normal', meta: { recId: 'hol_2026_christmas', coll: 'posts', image: IMG, postAt: new Date(x.at).toISOString(), holiday: 'christmas', neverAuto: true } }]);
  ['subs', 'expenses', 'customers', 'schedule', 'estimates', 'vendors', 'leads', 'gc_expense_approvals', 'gc_sub_approvals', 'invoices'].forEach(k => H.cset(k, []));
}
const DID = [];
H.onFn('portal', ({ body }) => { const b = body || {}, l = H.cget('gc_approval_queue') || []; if (b.action !== 'approval') return { ok: true }; if (b.op === 'list') return { ok: true, items: l }; const it = l.find(y => y.id === b.id); DID.push(b.op); if (it && b.op === 'approve') { it.status = 'sent'; it.updatedAt = new Date().toISOString(); H.cset('gc_approval_queue', l); return { ok: true, sent: true, item: it }; } return { ok: true }; });
for (const [who, em] of [['admin', ADMIN], ['office', OFFICE]]) {
  if (!em) { ok(false, 'no demo ' + who); continue; }
  seed(); DID.length = 0;
  const c = await H.computer('hol_' + who, { build, mobile: true, viewport: { width: 390, height: 844 }, dsf: 2 });
  await c.ctx.route('**/img/holiday/*.jpg', r => r.fulfill({ contentType: 'image/jpeg', body: fs.readFileSync(path.join(build, 'img/holiday/christmas.jpg')) }));
  await H.signIn(c, em, 30000);
  await H.waitFor(c, () => { const q = window._gcCustApprovals && window._gcCustApprovals(); return q && (q.mine || []).length >= 1; }, null, 40000);
  const tab = c.page().locator('#gc-fh-tabs button[data-t="appr"]').first(); if (await tab.count()) await tab.click().catch(() => {}); else await c.ev(() => window.go && window.go('approvals'));
  await H.sleep(2500);
  let t = await c.ev(() => document.body.innerText); ok(/Christmas/.test(t), who + ': the Christmas post is on ✅ Approvals', t.slice(0, 400));
  if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, 'hol_' + who + '_card.png') }).catch(() => {});
  const seen = () => c.ev(() => { const i = [...document.querySelectorAll('img')].find(e => /holiday\/christmas/.test(e.src) && e.naturalWidth > 0 && e.getBoundingClientRect().width > 60); return { pic: !!i, words: /Merry Christmas from all of us/.test(document.body.innerText) || [...document.querySelectorAll('iframe')].some(f => /Merry Christmas from all of us/.test(f.srcdoc || (f.contentDocument && f.contentDocument.body.innerText) || '')) }; });
  let v = await seen(); console.log('  on the card without opening it', JSON.stringify(v));
  ok(v.pic && v.words, who + ': the picture and the words are right on the card', v);
  t = await c.ev(() => (document.querySelector('.gcpc') || document.body).innerText); ok(t.includes('Posts ' + DAY + ' at 9 AM') && /Approve, posts Dec 25 at 9 AM/.test(t) /* patch MKTEITHER */ && !/sends it now|e-mail/i.test(t), who + ': it says when it posts, not that something is sent', t);
  await c.page().locator('.gcpc .gcpc-y').filter({ visible: true }).first().click({ timeout: 8000 }).catch(e => console.log('  click: ' + String(e.message).slice(0, 200)));
  for (let i = 0; i < 40 && !DID.includes('approve'); i++) await H.sleep(500);
  if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, 'hol_' + who + '_after.png') }).catch(() => {});
  await c.ctx.close().catch(() => {});
  ok(DID.includes('approve'), who + ': one press of Approve sends the yes', DID);
}
console.log('HOLPOST screen ' + pass + ' pass, ' + fail + ' fail'); process.exit(fail ? 1 : 0);
