// test_APPTINFO.mjs <build-dir> [screenshot dir] — patch APPTINFO: "✅ Before you book" (owner 12/10: "when qualifying the lead because each
// portal gets different papers designs etc make sure when making appointment the pm makes sure all info we need is in there, other info not
// needed can be filled out later or by customer"). Offline harness, made-up people / numbers / leads; the server answers are fakes.
//   A. node — the block is in index.html once, a re-run of the patch says "already patched"; no dialogs, no navy, no names, no timers
//   B. the rules on the page's own code: the check (kind, name, mobile OR e-mail with the format, street + city + ZIP, type of work),
//      the pre-fills (the lead says insurance / property manager / commercial), the address parts, what is written (never a blank)
//   C. the PM, phone — the lead window (📤 SENDPM's lead page) → 📅 Set appointment: the panel inline in the form, the missing boxes
//      marked, Save off with a one-line reason (screenshot), a bad phone is refused; filled → Save → the schedule + the lead (kind,
//      name, ZIP, type of work, stamped in _fe; its e-mail kept) + its customer (type; its own e-mail kept); no Book anyway for a PM
//   D. the PM, phone — GrayCo Field 📅 New appointment: with a lead (pre-filled property manager, only the ZIP missing) → saved;
//      with a job → no panel; ＋ A new customer → the panel takes the name / phone / e-mail / address → the new lead carries it all
//   E. the owner, desk — ＋ Make it a project: the panel in the lead drawer (no pop-up), the button off; Book anyway… + a reason → logged
//      on the lead, then the ➕ New project form; a lead with everything converts with no panel; desktop screenshot of the lead window's form
//   F. no dialogs, no page errors
// Usage: node tools/tests/test_APPTINFO.mjs <dir with index.html> [screenshot dir]   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/apptinfo';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const d10 = v => String(v == null ? '' : v).replace(/\D/g, '').replace(/^1(\d{10})$/, '$1');

/* ═══ A ═══ */
console.log('A. node — index.html');
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(T.split('<script id="gc-patch-apptinfo">').length === 2 && T.split('__GC_PATCH_APPTINFO__').length >= 3, 'the APPTINFO block is in index.html once');
const blk = (T.split('<script id="gc-patch-apptinfo">')[1] || '').split('</script>')[0];
const code = blk.replace(/\/\*[\s\S]*?\*\//g, '');
ok(blk && !/\balert\(|\bconfirm\(|\bprompt\(|setInterval|fetch\(/.test(code), 'the block has no alert / confirm / prompt, no interval timers, no network calls');
ok(!/navy|#0f2440|#0a1524|#241968|#0f1d2f|#1e3a8a|#172554|#0f172a|#1b1640/i.test(blk), 'no navy in the panel');
ok(!/wesley|nick|gray\b|sbiffle|johnson|\bclaude\b|sonnet|opus|haiku|gpt-?\d/i.test(blk.replace(/GrayCo/g, '')), 'no people\'s names and no model names in the block (gated by role)');
ok(T.indexOf('<script id="gc-patch-apptinfo">') > T.indexOf('<script id="gc-patch-sendpm">') && T.indexOf('<script id="gc-patch-apptinfo">') > T.indexOf('<script id="gc-patch-pmfield">'), 'it comes after the paths it gates (SENDPM, PMFIELD, LEADS)');
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apptinfo-'));
  try { fs.copyFileSync(path.join(build, 'index.html'), path.join(tmp, 'index.html'));
    const out = execFileSync('python3', [path.join(build, 'tools', 'patch_APPTINFO.py'), tmp], { encoding: 'utf8' }).trim();
    ok(out === 'already patched' && fs.readFileSync(path.join(tmp, 'index.html'), 'utf8').length === T.length, 'a re-run of tools/patch_APPTINFO.py prints "already patched" and changes nothing', out);
  } catch (e) { ok(false, 'a re-run of the patch', String(e.message || e).slice(0, 300)); }
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
}
/* patch CUSTKEEP: the customer list's React state never takes an older copy of a customer, never loses one to a list that lacks it */
ok(T.split('<script id="gc-patch-custkeep">').length === 2 && T.indexOf('<script id="gc-patch-custkeep">') < T.indexOf('[Ot,_Jt0]=ce.useState([])') && /Array\.isArray\(r\)\?\(window\.__gcCustKeep\?window\.__gcCustKeep\(p,r\):r\)/.test(T), 'CUSTKEEP: the guard is in once, before the CRM draws, on the customer list\'s React reducer');
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'custkeep-'));
  try { fs.copyFileSync(path.join(build, 'index.html'), path.join(tmp, 'index.html'));
    const out = execFileSync('python3', [path.join(build, 'tools', 'patch_CUSTKEEP.py'), path.join(tmp, 'index.html')], { encoding: 'utf8' }).trim();
    ok(/already patched/.test(out), 'a re-run of tools/patch_CUSTKEEP.py prints "already patched"', out);
  } catch (e) { ok(false, 'a re-run of patch_CUSTKEEP', String(e.message || e).slice(0, 300)); }
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
}

/* ═══ the world ═══ */
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, onFn, ACCOUNTS } = H;
const mail = id => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === id);
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const ymd = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
function world(){
  resetCloud();
  cset('users', [
    { id: 'u-wesley', name: 'Owner One', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true, phone: '9015550100' },
    { id: 'u-nick', name: 'Owner Two', email: mail('u-nick'), role: 'Admin', payType: 'owner', active: true, phone: '9015550101' },
    { id: 'u-office', name: 'Office Demo', email: mail('u-office'), role: 'Office', active: true },
    { id: 'u-pm', name: 'Demo PM', email: mail('u-pm'), role: 'Project Manager', payType: 'salary_commission', cell: '9015550111', phone: '9015550111', active: true },
    { id: 'u-sbiffle', name: 'Demo Estimator', email: mail('u-sbiffle'), role: 'Estimator', cell: '9015550112', active: true }]);
  cset('projects', [{ id: 'P1', po: 'PO-1001', name: 'Demo Roof Job', client: 'Demo Client A', address: '1 Demo St, Memphis, TN 38103', type: 'Roofing', pm: 'Demo PM', status: 'Active', contract: 18000, createdAt: ago(400), updatedAt: ago(30) }]);
  cset('schedule', []);
  cset('customers', [{ id: 'C-lisa', name: 'Lisa', email: 'lisa.own@example.com', createdAt: ago(5), updatedAt: ago(5) }]);
  cset('leads', [
    /* the lead window: a first name only, no type, no ZIP, no type of work; its e-mail must stay */
    { id: 'L-win', name: 'Website lead — Lisa', contactName: 'Lisa', phone: '(901) 555-0142', email: 'lisa.caller@example.com', address: '9 Elm Cove, Bartlett', customerId: 'C-lisa',
      source: 'Website (grayco-cs.com)', stage: 'New Lead', pm: 'Demo PM', pmEmail: mail('u-pm'), createdAt: ago(3), updatedAt: ago(3) },
    /* GrayCo Field: the lead says property manager and a remodel — only the ZIP is missing */
    { id: 'L-pmco', name: 'Harbor Rentals — kitchen', client: 'Harbor Rentals LLC', customerType: 'Property manager', phone: '(901) 555-0160', address: '40 Dock St, Memphis, TN', type: 'Kitchen remodel',
      source: 'Referral', companyId: 'construction', companyIdBy: 'Office Demo', stage: 'New Lead', pm: 'Demo PM', pmEmail: mail('u-pm'), createdAt: ago(4), updatedAt: ago(4) },
    /* Convert: a phone only */
    { id: 'L-cv', name: 'Demo Porch', contactName: 'Pat', phone: '(901) 555-0177', leadKind: 'Residential', source: 'Referral', stage: 'Contacted', pm: '' /* not handed out yet: the admin desk's job sweep (GOODJOB) leaves it */, createdAt: ago(6), updatedAt: ago(6) },
    /* everything there already */
    { id: 'L-ok', name: 'Demo Full Lead', firstName: 'Fran', lastName: 'Fuller', client: 'Fran Fuller', customerType: 'Homeowner', phone: '(901) 555-0188', address: '12 Oak St, Memphis, TN 38104', type: 'Roofing',
      source: 'Referral', stage: 'Contacted', pm: 'Demo PM', createdAt: ago(7), updatedAt: ago(7) }]);
}
const POSTS = [];
onFn('texts', ({ query, body }) => {
  if (!query.sendpm) return { ok: true, items: [], pms: [] };
  if (query.people) return { ok: true, people: [] };
  if (query.trail) return { ok: true, events: [] };
  if (query.report) return { ok: true, days: 30, pms: [], rows: 0, untouched: 0 };
  if (query.open) return { ok: true, sid: body.sid, leadId: 'L-win', inboxId: '', name: 'Lisa', mine: true, first: false, sentBy: 'Office Demo', sentAt: ago(1), sentAtLabel: 'Thu 12/10, 9:05 AM', to: 'Demo PM', toEmail: mail('u-pm'), note: 'Roof leak over the porch', isLsa: false, code: '', recUrl: '', lsaLink: '' };
  if (query.log) { POSTS.push({ q: 'log', body }); return { ok: true, event: body }; }
  POSTS.push({ q: 'other', body }); return { ok: true };
});
const OPEN = [];
const lead = (A, id) => A.ev(i => { const l = (window._crm.leads || []).find(x => x.id === i); return l ? JSON.parse(JSON.stringify(l)) : null; }, id);
const until = async (fn, ms) => { const t0 = Date.now(); let v; while (Date.now() - t0 < (ms || 30000)) { try { v = await fn(); } catch (e) { v = null; } if (v) return v; await sleep(500); } try { return await fn(); } catch (e) { return null; } };
const cloudLead = id => (cget('leads') || []).find(l => l && l.id === id) || null;
const cloudSched = () => (cget('schedule') || []).filter(Boolean);
/* owner 12/11: the first appointment makes the job (one, tied to the lead) */
const jobsOfLead = id => (cget('projects') || []).filter(p => p && !p.deleted && (p.leadId === id || p.fromLeadId === id));
const oneJob = async (A, id, test) => {
  const js = await until(() => { const L = jobsOfLead(id); const j = L[0]; return j && j.fromLeadId === id && (!test || test(j)) ? L : null; }, 45000);
  const local = await A.ev(i => (window._crm.projects || []).filter(p => p && (p.leadId === i || p.fromLeadId === i)).map(p => ({ id: p.id, st: p.status, k: p.custKind, c: p.client })), id);
  return { js: js || jobsOfLead(id), local, log: js ? null : await A.ev(() => ({ j: window._gcApptInfo.jobLog().slice(-2), sync: window._gcSyncDebug ? window._gcSyncDebug() : null, unsent: window._gcUnsent ? window._gcUnsent() : null, stale: window._gcStaleGate ? window._gcStaleGate.info() : null, loss: window.__GC_RECORD_LOSS__ || null })) };
};
const panelInfo = (A, root) => A.ev(r => { const p = document.querySelector(r + ' .gcai'); if (!p) return null; const vis = e => !!e && e.getClientRects().length > 0;
  return { why: (p.querySelector('[data-gcai-why]') || {}).textContent || '', miss: [...p.querySelectorAll('.gcai-r.miss')].map(x => x.getAttribute('data-gcai-row')), red: [...p.querySelectorAll('input.e,select.e')].map(x => x.getAttribute('data-gcai-f')),
    kind: (p.querySelector('[data-gcai-kind][aria-pressed="true"]') || { getAttribute: () => '' }).getAttribute('data-gcai-kind'), any: !!p.querySelector('[data-gcai-any]'), later: /asked at the visit/.test(p.textContent),
    vals: Object.fromEntries([...p.querySelectorAll('[data-gcai-f]')].map(x => [x.getAttribute('data-gcai-f'), x.value])), visible: vis(p), wide: document.documentElement.scrollWidth <= window.innerWidth + 1 }; }, root);
const setF = (A, root, f, v) => A.ev(([r, f, v]) => { const el = document.querySelector(r + ' .gcai [data-gcai-f="' + f + '"]'); if (!el) return false; el.focus();
  const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true; }, [root, f, v]);
const btnState = (A, sel) => A.ev(q => { const b = document.querySelector(q); return b ? { disabled: !!b.disabled, title: b.getAttribute('title') || '' } : null; }, sel);

try {
  world();
  /* ═══ B + C. the PM, phone ═══ */
  console.log('B. the rules on the page\'s own code');
  const P = await computer('PM', { build, mobile: true, viewport: { width: 390, height: 844 } }); OPEN.push(P);
  P.acceptConfirm = false;
  ok(await signIn(P, mail('u-pm'), 25000), 'PM: signed in on a phone');
  await waitFor(P, () => !!(window._crm && (window._crm.leads || []).length >= 4 && window._gcApptInfo && window._gcSendPm && window._gcPmField && (window._crm.users || []).some(u => u && u.name === 'Demo PM')), null, 90000);
  await sleep(3000);
  const CK = await P.ev(() => { const K = window.__gcCustKeep, old = '2026-01-01T00:00:00Z', nw = '2026-12-11T00:00:00Z';
    const prev = [{ id: 'A', name: 'Ann', type: 'Homeowner', zip: '38133', updatedAt: nw }, { id: 'B', name: 'Bo', updatedAt: old }, { id: 'N', name: 'New One', updatedAt: nw }];
    const r1 = K(prev, [{ id: 'A', name: 'Ann', phone: '9015550100', updatedAt: old }, { id: 'B', name: 'Bo Two', updatedAt: nw }]);
    const r2 = K(prev, [{ id: 'A', name: 'Ann B', updatedAt: nw }, prev[1], prev[2]]);
    const t0 = window._gcIsTombstoned; window._gcIsTombstoned = (k, id) => k === 'customers' && id === 'N'; const r3 = K(prev, [prev[0], prev[1]]); window._gcIsTombstoned = t0;
    const f = (L, id) => L.find(c => c.id === id) || null;
    return { a: f(r1, 'A'), b: f(r1, 'B'), n: !!f(r1, 'N'), n1: r1.length, a2: f(r2, 'A'), n3: r3.length, live: (window._crm.customers || []).length };
  });
  ok(CK.a && CK.a.type === 'Homeowner' && CK.a.zip === '38133' && CK.a.phone === '9015550100' && CK.b.name === 'Bo Two' && CK.n && CK.n1 === 3, 'CUSTKEEP: an older copy of a customer keeps the newer one (only its empty fields filled), a newer copy wins, a customer the list lacks is kept', CK);
  ok(CK.a2 && CK.a2.name === 'Ann B' && CK.n3 === 2, 'CUSTKEEP: an equal-or-newer change goes in; a real delete (its tombstone) still removes the customer', CK);
  const R = await P.ev(() => {
    const A = window._gcApptInfo, full = { kind: 'homeowner', first: 'Ann', last: 'Lee', phone: '(901) 555-0123', email: '', street: '5 Elm St', city: 'Memphis', state: 'TN', zip: '38103', trade: 'Roofing' };
    const miss = v => A.check(v).missing.map(m => m.k).sort().join(',');
    return {
      full: A.check(full).ok, emailOnly: A.check(Object.assign({}, full, { phone: '', email: 'ann@example.com' })).ok,
      none: miss(Object.assign({}, full, { phone: '', email: '' })), badPhone: miss(Object.assign({}, full, { phone: '555-12' })), badMail: miss(Object.assign({}, full, { phone: '', email: 'ann@example' })),
      noLast: miss(Object.assign({}, full, { last: '' })), biz: A.check(Object.assign({}, full, { kind: 'gc', first: '', last: '', company: 'Sample Builders' })).ok, bizNoCo: miss(Object.assign({}, full, { kind: 'pm', company: '' })),
      addr: miss(Object.assign({}, full, { street: 'Elm', city: '', zip: '381' })), empty: miss({}),
      book: { three: A.check({ first: 'Ann', phone: '9015550123', street: '5 Elm St' }, 'field').ok, empty: A.check({}, 'sendpm').missing.map(m => m.k).join(), bad: A.check({ first: 'Ann', phone: '555-12', street: '5 Elm St' }, 'field').missing.map(m => m.k).join(), conv: A.check({ first: 'Ann', phone: '9015550123', street: '5 Elm St' }, 'convert').ok },
      kinds: [{ isInsurance: true }, { customerType: 'Property manager' }, { leadKind: 'Commercial' }, { leadKind: 'Residential' }, { portalStyle: 'gc' }, { claimNumber: 'C-1' }, {}].map(l => A.kindOfLead(l, null)),
      trade: [{ type: 'Water damage' }, { type: 'Roof replacement' }, { type: 'Kitchen remodel' }, {}].map(l => A.tradeOf(l)),
      parse: [A.parseAddr('123 Main St, Memphis, TN 38103'), A.parseAddr('77 Sample Way, Memphis TN'), A.parseAddr('9 Elm Cove, Bartlett')],
      trades: A.trades(),
      ch: A.leadChanges({ contactName: 'Ann', email: 'keep@example.com', phone: '(901) 555-0123', address: '5 Elm St, Memphis' }, Object.assign({}, full, { email: '' })),
      chIns: A.leadChanges({ type: '' }, Object.assign({}, full, { kind: 'homeowner', trade: 'Restoration – Water' })),
      cust: A.custChanges({ name: 'Ann', email: 'own@example.com', phone: '9015550999' }, Object.assign({}, full, { email: 'new@example.com' }))
    };
  });
  ok(R.full && R.emailOnly, 'complete: the kind, first + last, a mobile (or only an e-mail), street + city + ZIP, the type of work', R);
  ok(R.none === 'contact' && R.badPhone === 'phone' && R.badMail === 'email', 'a mobile OR an e-mail is required, and each is format-checked when typed', [R.none, R.badPhone, R.badMail]);
  ok(R.noLast === 'name' && R.biz === true && R.bizNoCo === 'name', 'first AND last for a person; the company name for a property manager / commercial-GC', [R.noLast, R.biz, R.bizNoCo]);
  ok(R.addr === 'city,street,zip' && R.empty === 'contact,kind,name,street,trade,zip'.split(',').concat(['city']).sort().join(','), 'the job address needs a street (number + name), the city and a 5-digit ZIP; an empty form lists everything', [R.addr, R.empty]);
  ok(R.book.three && R.book.empty === 'name,contact,street' && R.book.bad === 'phone' && !R.book.conv, 'BOOKTHREE: an appointment needs a name, a phone and the street; ＋ Make it a project still needs everything', R.book);
  ok(R.kinds.join() === 'insurance,pm,gc,homeowner,gc,insurance,', 'the type is pre-filled when the lead already says (insurance / property manager / commercial / residential / GC portal / a claim #), else left to pick', R.kinds);
  ok(R.trade[0] === 'Restoration – Water' && R.trade[1] === 'Roofing' && R.trade[2] === 'Remodel' && R.trade[3] === '' && R.trades.includes('Roofing') && R.trades.includes('Remodel') && !R.trades.includes('Residential') && !R.trades.includes('Insurance claim'), 'the type of work comes from the Leads type list (trades only) and is pre-filled from the lead', R.trade.concat([R.trades]));
  ok(R.parse[0].street === '123 Main St' && R.parse[0].city === 'Memphis' && R.parse[0].state === 'TN' && R.parse[0].zip === '38103' && R.parse[1].city === 'Memphis' && R.parse[1].state === 'TN' && R.parse[1].zip === '' && R.parse[2].city === 'Bartlett', 'an address is read into street / city / state / ZIP', R.parse);
  ok(!('email' in R.ch) && !('phone' in R.ch) && R.ch.lastName === 'Lee' && R.ch.zip === '38103' && R.ch.customerType === 'Homeowner' && R.ch.portalStyle === 'home' && R.ch.trade === 'Roofing' && R.ch.address === '5 Elm St, Memphis, TN 38103', 'what goes on the lead: only typed values (an empty box never blanks its e-mail; the same phone is not rewritten)', R.ch);
  ok(R.chIns.trade === 'Restoration – Water' && !('type' in R.chIns), 'a homeowner with water work: the lead\'s type is not set to a word the server would read as insurance', R.chIns);
  ok(R.cust.type === 'Homeowner' && !('email' in R.cust) && !('phone' in R.cust) && !('name' in R.cust) && R.cust.zip === '38103' && R.cust.lastName === 'Lee', 'the customer: its type follows the pick, its own fields are only filled when empty', R.cust);
  ok(await P.ev(() => !window._gcApptInfo.canOverride()), 'a PM cannot "Book anyway" (owners / admins only, by role)');

  console.log('C. the PM, phone — the lead window → 📅 Set appointment');
  await P.ev(() => window._gcSendPm.land('SPMAI1'));
  const landed = await waitFor(P, () => { const o = document.getElementById('gc-spm-land'); return o && /Lisa/.test(o.innerText) ? 1 : 0; }, null, 60000);
  ok(!!landed, 'the lead window opens (the PM\'s lead page)');
  await P.page().locator('#gc-spm-land [data-spm-appt]').click(); await sleep(800);
  let pi = await panelInfo(P, '#gc-spm-land [data-spm-f="appt"]');
  ok(!!pi && pi.visible, '📅 Set appointment: the "✅ Before you book" panel is inside the appointment form (inline)', pi);
  ok(pi && !pi.miss.length && !pi.red.length, 'BOOKTHREE: a first name, a phone and a street are there → nothing is marked', pi);
  ok(pi && pi.vals.first === 'Lisa' && pi.vals.phone === '(901) 555-0142' && pi.vals.email === 'lisa.caller@example.com' && pi.vals.street === '9 Elm Cove' && pi.vals.city === 'Bartlett', 'pre-filled from the lead', pi && pi.vals);
  let bs = await btnState(P, '#gc-spm-land [data-spm-saveappt]');
  ok(bs && !bs.disabled && /Ready to book/.test(pi.why), '"Save the appointment" is on', { bs, why: pi && pi.why });
  ok(pi && pi.later && !pi.any && pi.wide, 'the rest "is asked at the visit"; no Book anyway for a PM; no sideways scroll on the phone', pi);
  /* the phone screenshot: the form with the panel and its missing boxes */
  await P.ev(() => { const p = document.querySelector('#gc-spm-land .gcai'), o = document.getElementById('gc-spm-land'); if (p && o) o.scrollTop = Math.max(0, p.offsetTop - 120); });
  await sleep(500);
  await P.page().screenshot({ path: SHOTS + '/apptinfo_phone.png' }).catch(e => console.log('shot:', e.message));
  ok(fs.existsSync(SHOTS + '/apptinfo_phone.png'), 'phone screenshot: ' + SHOTS + '/apptinfo_phone.png');
  /* a tap on the switched-off button does nothing */
  await P.page().locator('#gc-spm-land .gcai [data-gcai-f="phone"]').fill('901-55'); await sleep(250);
  await P.ev(() => { const b = document.querySelector('#gc-spm-land [data-spm-saveappt]'); b.click(); }); await sleep(600);
  ok(!cloudSched().length && !(await P.ev(() => (window._crm.schedule || []).some(r => r && r.leadId === 'L-win'))), 'a tap while it is off books nothing');
  /* fill it in, the way a PM does */
  await P.page().locator('#gc-spm-land .gcai [data-gcai-f="phone"]').fill('901-555-0142'); await sleep(200);
  await P.page().locator('#gc-spm-land .gcai [data-gcai-kind="homeowner"]').click(); await sleep(300);
  await P.page().locator('#gc-spm-land .gcai [data-gcai-f="last"]').fill('Caller'); await sleep(150);
  await P.page().locator('#gc-spm-land .gcai [data-gcai-f="zip"]').fill('38133'); await sleep(150);
  await P.page().locator('#gc-spm-land .gcai [data-gcai-f="trade"]').selectOption('Roofing'); await sleep(300);
  pi = await panelInfo(P, '#gc-spm-land [data-spm-f="appt"]');
  ok(pi && !pi.miss.length && /Ready to book/.test(pi.why) && !(await btnState(P, '#gc-spm-land [data-spm-saveappt]')).disabled, 'filled in → no marks, "✓ Ready to book", Save is on', pi);
  await P.page().locator('#gc-spm-land .gcai [data-gcai-f="phone"]').fill('555-12'); await sleep(250);
  pi = await panelInfo(P, '#gc-spm-land [data-spm-f="appt"]');
  ok(pi && pi.red.includes('phone') && /10-digit/.test(pi.why) && (await btnState(P, '#gc-spm-land [data-spm-saveappt]')).disabled, 'a phone that is not 10 digits turns it off again ("a 10-digit mobile number")', pi);
  await P.page().locator('#gc-spm-land .gcai [data-gcai-f="phone"]').fill('901-555-0142'); await sleep(250);
  await P.page().locator('#gc-spm-land .gcai [data-gcai-f="street"]').click(); await P.page().locator('#gc-spm-land [data-spm-ad]').click(); await sleep(250);
  const aa = await P.ev(() => (document.querySelector('#gc-spm-land [data-spm-aa]') || {}).value);
  ok(aa === '9 Elm Cove, Bartlett, 38133', 'the appointment\'s address box follows the panel (street, city, ZIP)', aa);
  await P.page().locator('#gc-spm-land [data-spm-ad]').fill(ymd(2)); await P.page().locator('#gc-spm-land [data-spm-at]').fill('14:30');
  await P.page().locator('#gc-spm-land [data-spm-saveappt]').click();
  const row = await until(() => cloudSched().find(r => r.leadId === 'L-win' && r.source === 'sendpm'), 40000);
  ok(!!row && row.date === ymd(2) && row.time === '14:30' && /38133/.test(row.address) && /Lisa Caller/.test(row.title), 'Save → the appointment is on the schedule (cloud) with the full address and the full name', row);
  const gl = await until(() => { const l = cloudLead('L-win'); return l && l.zip === '38133' && l.apptDate ? l : null; }, 40000);
  ok(!!gl && gl.custKind === 'homeowner' && gl.customerType === 'Homeowner' && gl.portalStyle === 'home' && gl.lastName === 'Caller' && gl.firstName === 'Lisa' && gl.contactName === 'Lisa Caller' && gl.trade === 'Roofing' && gl.city === 'Bartlett',
    '…the lead (cloud) has the type, the name, the ZIP and the type of work', gl && { k: gl.custKind, t: gl.customerType, n: gl.contactName, z: gl.zip, tr: gl.trade, c: gl.city });
  ok(!!gl && gl.email === 'lisa.caller@example.com' && d10(gl.phone) === '9015550142' && gl.apptDate === ymd(2) && gl._fe && gl._fe.zip && gl._fe.customerType && gl._fe.apptDate && (gl.activity || []).some(a => /Before you book/.test(a.text)) && (gl.activity || []).some(a => /Appointment set/.test(a.text)),
    '…nothing wiped (its e-mail and phone kept), each typed field stamped in _fe, "✅ Before you book" in its activity — and the appointment too', gl && { e: gl.email, fe: Object.keys(gl._fe || {}), act: (gl.activity || []).map(a => a.text) });
  const gc = await until(() => { const c = (cget('customers') || []).find(x => x && x.id === 'C-lisa'); return c && c.type ? c : null; }, 30000);
  ok(!!gc && gc.type === 'Homeowner' && gc.zip === '38133' && gc.email === 'lisa.own@example.com' && gc.name === 'Lisa' && gc.lastName === 'Caller', '…its customer: the type, the ZIP and the last name filled in; its own name and e-mail kept', gc);

  /* the job: made in the same step, by the Lead Inbox's lead → job conversion */
  let J = await oneJob(P, 'L-win', j => j.status === 'bidding' && j.client === 'Lisa Caller');
  const jw = J.js[0] || {};
  ok(J.js.length === 1 && jw.leadId === 'L-win' && jw.fromLeadId === 'L-win' && jw.status === 'bidding' && jw.client === 'Lisa Caller' && jw.custKind === 'homeowner' && jw.portalStyle === 'home' && /38133/.test(jw.address || '') && jw.trade === 'Roofing' && d10(jw.clientPhone) === '9015550142',
    'booking makes exactly ONE job (cloud): tied to the lead (leadId + fromLeadId), Bidding, the panel\'s type / name / phone / address / work', J);
  ok(jw.graycoOrigin === true && !jw.ownLeadClaim && jw.leadSource, 'the job counts as converted from a GrayCo lead (LEADSRC reads leadId / fromLeadId; graycoOrigin)', { g: jw.graycoOrigin, src: jw.leadSource, via: jw.createdVia });
  const lw2 = await until(() => { const l = cloudLead('L-win'); return l && l.pid === jw.id ? l : null; }, 30000);
  const sw = cloudSched().filter(r => r.leadId === 'L-win');
  ok(!!lw2 && sw.length >= 1 && sw.every(r => r.pid === jw.id) && lw2.jobMadeAtAppt && lw2.jobMadeAtAppt.pid === jw.id, '…the lead knows its job (pid, jobMadeAtAppt), its appointment is on the job', { pid: lw2 && lw2.pid, made: lw2 && lw2.jobMadeAtAppt, sched: sw.map(r => r.pid) });
  await P.ev(() => window._gcApptInfo.ensureJob('L-win', window._gcApptInfo.fromLead('L-win'), 'again'));
  await sleep(2500);
  ok(jobsOfLead('L-win').length === 1 && (await P.ev(() => (window._crm.projects || []).filter(p => p && (p.leadId === 'L-win' || p.fromLeadId === 'L-win')).length)) === 1, 'booking again never makes a second job');

  /* ═══ D. GrayCo Field 📅 New appointment ═══ */
  console.log('D. the PM, phone — GrayCo Field 📅 New appointment');
  await P.ev(() => { try { window._gcSendPm.closeLand(); } catch (e) {} document.querySelectorAll('.gc-ra-sheet').forEach(o => o.remove()); window._gcPmField.appt({ leadId: 'L-pmco' }); });
  await waitFor(P, () => !!document.querySelector('.gc-pmf-sheet[data-pmf-sheet="form"] .gcai [data-gcai-kind="pm"][aria-pressed="true"]'), null, 20000);
  const FS = '.gc-pmf-sheet[data-pmf-sheet="form"]';
  for (let k = 0; k < 8; k++) { pi = await panelInfo(P, FS); if (pi) break; await sleep(500); }   /* the form may draw itself again once the lists are in */
  if (!pi) {   /* the form opened before its lead list had this lead (GrayCo Field's own timing): pick it, as a person would */
    const w0 = await P.ev(fs => { const o = document.querySelector(fs); return o ? { v: o.querySelector('[data-f="with"]').value, opts: [...o.querySelectorAll('[data-f="with"] option')].map(x => x.value) } : null; }, FS);
    console.log('    (the form opened with: ' + JSON.stringify(w0) + ')');
    await P.page().selectOption(FS + ' [data-f="with"]', 'l:L-pmco').catch(() => {}); await sleep(600);
    for (let k = 0; k < 8; k++) { pi = await panelInfo(P, FS); if (pi) break; await sleep(500); }
  }
  ok(pi && pi.kind === 'pm' && pi.vals.company === 'Harbor Rentals LLC' && pi.vals.trade === 'Remodel' && pi.vals.street === '40 Dock St' && pi.vals.city === 'Memphis' && !pi.miss.length && !pi.red.length,
    'with a lead that says property manager / remodel: pre-filled (company, type of work, address); nothing is in the way', pi);
  ok((await btnState(P, FS + ' [data-pmf-a="save"]')).disabled === false, '📅 Add to my schedule is on', pi && pi.why);
  await P.page().selectOption(FS + ' [data-f="with"]', 'j:P1'); await sleep(400);
  ok(await P.ev(fs => !document.querySelector(fs + ' .gcai') && !document.querySelector(fs + ' [data-pmf-a="save"]').disabled, FS), 'with a job (not a lead): no panel, the button is on');
  await P.page().selectOption(FS + ' [data-f="with"]', 'l:L-pmco'); await sleep(400);
  await P.page().locator(FS + ' .gcai [data-gcai-f="zip"]').tap(); await P.page().fill(FS + ' .gcai [data-gcai-f="zip"]', '38103'); await sleep(300);   /* a person's taps (the screen-hold lets a tap's own saves through) */
  await P.page().fill(FS + ' [data-f="date"]', ymd(3)); await P.page().fill(FS + ' [data-f="time"]', '10:30');
  ok(!(await btnState(P, FS + ' [data-pmf-a="save"]')).disabled, 'the ZIP typed → on');
  await P.page().locator(FS + ' [data-pmf-a="save"]').tap();
  const r2 = await until(() => cloudSched().find(r => r.leadId === 'L-pmco' && r.type === 'appointment'), 40000);
  ok(!!r2 && r2.date === ymd(3) && /38103/.test(r2.address || ''), 'saved: the appointment (cloud) on the lead, with the ZIP in its address', r2 || await P.ev(fs => { const o = document.querySelector(fs), l = (window._crm.leads || []).find(x => x.id === 'L-pmco') || {}; return { st: window._gcApptInfo.stats(), log: window._gcApptInfo.log().slice(-3), form: !!o, with: o && o.querySelector('[data-f="with"]').value, err: o && (o.querySelector('[data-f="err"]') || {}).textContent, dis: o && o.querySelector('[data-pmf-a="save"]').disabled, sheets: [...document.querySelectorAll('.gc-pmf-sheet')].map(x => x.getAttribute('data-pmf-sheet')), lead: { zip: l.zip, appt: l.apptDate, k: l.custKind } }; }, FS));
  const l2 = await until(() => { const l = cloudLead('L-pmco'); return l && l.zip === '38103' ? l : null; }, 30000);
  ok(!!l2 && l2.custKind === 'pm' && l2.portalStyle === 'pm' && l2.company === 'Harbor Rentals LLC' && l2.trade === 'Remodel' && l2.type === 'Kitchen remodel' && d10(l2.phone) === '9015550160', '…and the lead: property manager, the company, the ZIP, the type of work (its own type kept)', l2 && { k: l2.custKind, ps: l2.portalStyle, z: l2.zip, ty: l2.type });
  J = await oneJob(P, 'L-pmco', j => j.status === 'bidding');
  ok(J.js.length === 1 && J.js[0].custKind === 'pm' && J.js[0].portalStyle === 'pm' && J.js[0].client === 'Harbor Rentals LLC' && /38103/.test(J.js[0].address || ''), 'GrayCo Field: the booking made one job for the lead — property manager, the company, the ZIP', J);
  /* ＋ A new customer */
  await P.ev(() => { document.querySelectorAll('.gc-ra-sheet').forEach(o => o.remove()); window._gcPmField.appt({}); });
  await waitFor(P, () => !!document.querySelector('.gc-pmf-sheet[data-pmf-sheet="form"] [data-f="with"]'), null, 15000);
  ok(await P.ev(fs => !document.querySelector(fs + ' .gcai'), FS), 'nothing picked yet: no panel');
  await P.page().selectOption(FS + ' [data-f="with"]', 'new'); await sleep(500);
  pi = await panelInfo(P, FS);
  const hidden = await P.ev(fs => ['cname', 'cphone', 'cemail', 'caddr'].every(f => { const e = document.querySelector(fs + ' [data-f="' + f + '"]'); return e && !e.getClientRects().length; }), FS);
  ok(pi && pi.miss.join() === 'name,contact,addr' && hidden && (await btnState(P, FS + ' [data-pmf-a="save"]')).disabled, '＋ A new customer: the panel asks for the name, phone and address (its name / phone / e-mail / address boxes are the panel\'s), the button off', { pi, hidden });
  await P.page().locator(FS + ' .gcai [data-gcai-kind="insurance"]').click(); await sleep(250);
  for (const [f, v] of [['first', 'Nora'], ['last', 'Newman'], ['email', 'nora.newman@example.com'], ['street', '88 Birch Rd'], ['city', 'Germantown'], ['state', 'TN'], ['zip', '38138']]) { await P.page().locator(FS + ' .gcai [data-gcai-f="' + f + '"]').fill(v); await sleep(80); }
  await P.page().locator(FS + ' .gcai [data-gcai-f="trade"]').selectOption('Restoration – Water'); await sleep(300);
  await P.page().fill(FS + ' [data-f="date"]', ymd(4)); await P.page().fill(FS + ' [data-f="time"]', '09:00');
  const mirrored = await P.ev(fs => ({ n: document.querySelector(fs + ' [data-f="cname"]').value, a: document.querySelector(fs + ' [data-f="caddr"]').value, e: document.querySelector(fs + ' [data-f="cemail"]').value }), FS);
  ok(mirrored.n === 'Nora Newman' && mirrored.a === '88 Birch Rd, Germantown, TN 38138' && mirrored.e === 'nora.newman@example.com' && !(await btnState(P, FS + ' [data-pmf-a="save"]')).disabled, 'filled (an e-mail, no phone) → the new-customer boxes carry it, the button is on', mirrored);
  await P.page().locator(FS + ' [data-pmf-a="save"]').tap();
  const nl = await until(() => { const l = (cget('leads') || []).find(x => x && x.client === 'Nora Newman'); return l && l.custKind ? l : null; }, 40000);
  ok(!!nl && nl.custKind === 'insurance' && nl.isInsurance === true && nl.firstName === 'Nora' && nl.lastName === 'Newman' && nl.zip === '38138' && nl.city === 'Germantown' && nl.email === 'nora.newman@example.com' && nl.trade === 'Restoration – Water' && nl.address === '88 Birch Rd, Germantown, TN 38138',
    'saved: the new lead (cloud) is an insurance claim with the name, e-mail, address + ZIP and the type of work', nl);
  ok(!!nl && cloudSched().some(r => r.leadId === nl.id), '…and its appointment is on the schedule');
  const nc = await until(() => { const c = (cget('customers') || []).find(x => x && x.name === 'Nora Newman'); return c && c.type ? c : null; }, 30000);
  ok(!!nc && nc.type === 'Insurance claim' && nc.zip === '38138', '…and the new customer is typed "Insurance claim"', nc || { cloud: (cget('customers') || []).map(c => c && [c.id, c.name, c.type, c.zip]), local: await P.ev(() => (window._crm.customers || []).map(c => c && [c.id, c.name, c.type, c.zip])), lead: nl && [nl.customerId] });
  J = nl ? await oneJob(P, nl.id, j => j.status === 'bidding') : { js: [] };
  ok(J.js.length === 1 && J.js[0].isInsurance === true && J.js[0].custKind === 'insurance' && J.js[0].client === 'Nora Newman' && J.js[0].clientEmail === 'nora.newman@example.com', '…and one job for the new customer\'s lead (insurance claim)', J);
  ok(!P.dialogs.length, 'PM: no dialogs', P.dialogs);
  const perrs = P.errs.filter(e => !/favicon|ERR_|net::|Failed to load resource|Failed to fetch/i.test(String(e)));
  ok(!perrs.length, 'PM: no page errors', perrs.slice(0, 5));
  await P.close(); OPEN.length = 0;

  /* ═══ E. the owner, desk ═══ */
  console.log('E. the owner, desk — ＋ Make it a project, Book anyway');
  const O0 = await computer('Owner0', { build, viewport: { width: 1280, height: 900 } }); await O0.ctx.close();
  const B0 = O0.b; if (!B0.__aiDsf) { const nc0 = B0.newContext.bind(B0); B0.newContext = o => nc0(Object.assign({ deviceScaleFactor: 2 }, o)); B0.__aiDsf = true; }   /* ×2 screenshots */
  const O = await computer('Owner', { build, viewport: { width: 1280, height: 900 } }); OPEN.push(O);
  O.acceptConfirm = false;
  ok(await signIn(O, mail('u-wesley'), 25000), 'owner: signed in on the desk');
  await waitFor(O, () => !!(window._crm && (window._crm.leads || []).length >= 4 && window._gcApptInfo && window._gcLeadsHub && window._gcSendPm), null, 90000);
  await sleep(4000);
  ok(await O.ev(() => window._gcApptInfo.canOverride()), 'an owner / admin may "Book anyway"');
  /* the desktop screenshot: the lead window's appointment form, with a lead that is missing things */
  /* (L-win is complete now — the form on the convert lead, which is missing things) */
  onFn('texts', ({ query, body }) => query.open ? { ok: true, sid: body.sid, leadId: 'L-cv', inboxId: '', name: 'Pat', mine: false, first: false, sentBy: 'Office Demo', sentAt: ago(1), sentAtLabel: 'Thu 12/10, 9:05 AM', to: 'Demo PM', toEmail: mail('u-pm'), note: '', isLsa: false, code: '', recUrl: '', lsaLink: '' } : { ok: true, events: [], people: [], items: [] });
  await O.ev(() => window._gcSendPm.land('SPMAI3'));
  await waitFor(O, () => { const o = document.getElementById('gc-spm-land'); return o && /Pat/.test(o.innerText) ? 1 : 0; }, null, 60000);
  await O.page().locator('#gc-spm-land [data-spm-appt]').click(); await sleep(800);
  pi = await panelInfo(O, '#gc-spm-land [data-spm-f="appt"]');
  ok(pi && pi.kind === 'homeowner' && pi.miss.join() === 'addr' && !pi.any && (await btnState(O, '#gc-spm-land [data-spm-saveappt]')).disabled, 'desk, the lead window: the panel marks what is missing; Save off', pi);
  await O.ev(() => { const p = document.querySelector('#gc-spm-land .gcai'), o = document.getElementById('gc-spm-land'); if (p && o) o.scrollTop = Math.max(0, p.offsetTop - 220); }); await sleep(500);
  await O.page().screenshot({ path: SHOTS + '/apptinfo_desktop.png' }).catch(e => console.log('shot:', e.message));
  ok(fs.existsSync(SHOTS + '/apptinfo_desktop.png'), 'desktop screenshot: ' + SHOTS + '/apptinfo_desktop.png');
  await O.ev(() => window._gcSendPm.closeLand());

  /* ＋ Make it a project */
  await O.ev(() => { try { window._gcRA && window._gcRA.hide && window._gcRA.hide(); } catch (e) {} window._setView('leads'); }); await sleep(3000);
  await O.ev(() => window._gcLeadsHub.open('L-cv'));
  await waitFor(O, () => !!document.querySelector('#gcl-drawer [data-d="convert"]'), null, 20000);
  ok(await O.ev(() => !document.querySelector('#gcl-drawer .gcai')), 'the lead drawer: no panel until ＋ Make it a project is tapped');
  await O.ev(() => document.querySelector('#gcl-drawer [data-d="convert"]').click()); await sleep(1200);
  pi = await panelInfo(O, '#gcl-drawer');
  const cvb = await btnState(O, '#gcl-drawer [data-d="convert"]');
  const stillLeads = await O.ev(() => !document.getElementById('gc-lc-ov') && !document.getElementById('gc-np-ov'));
  ok(pi && pi.visible && cvb && cvb.disabled && stillLeads && pi.any, '＋ Make it a project → the panel shows inline in the drawer (no pop-up), the button is off, still on Leads; the owner has "Book anyway…"', { pi, cvb, stillLeads, jobs: await O.ev(() => (window._crm.projects || []).filter(p => p && (p.leadId === 'L-cv' || p.fromLeadId === 'L-cv')).map(p => ({ id: p.id, via: p.createdVia, n: String(p.notes || '').slice(0, 80), at: p.createdAt }))), lead: await O.ev(() => { const l = (window._crm.leads || []).find(x => x.id === 'L-cv') || {}; return { pid: l.pid, lwJob: l.lwJob, st: l.stage }; }), jl: await O.ev(() => window._gcApptInfo.jobLog()) });
  await O.page().locator('#gcl-drawer .gcai [data-gcai-any]').click(); await sleep(300);
  ok(await O.ev(() => { const g = document.querySelector('#gcl-drawer .gcai [data-gcai-go]'); return !!g && g.disabled && !!document.querySelector('#gcl-drawer .gcai [data-gcai-reason]'); }), 'Book anyway… asks for a reason first (Book anyway stays off without one)');
  await O.page().locator('#gcl-drawer .gcai [data-gcai-reason]').fill('Customer is out of town — address and type by e-mail tonight'); await sleep(200);
  await O.page().locator('#gcl-drawer .gcai [data-gcai-go]').click();
  const lj = await until(() => O.ev(() => !!document.getElementById('gc-np-ov') ? 'yes' : null), 15000);
  ok(lj === 'yes', 'Book anyway → it goes on to the ➕ New project form');
  await O.ev(() => { const x = document.querySelector('#gc-np-ov [data-np="x"]'); if (x) x.click(); });
  const cl = await until(() => { const l = cloudLead('L-cv'); return l && (l.apptInfoSkip || []).length ? l : null; }, 30000);
  const sk = cl && cl.apptInfoSkip[0];
  ok(!!sk && /out of town/.test(sk.reason) && sk.by === 'Owner One' && sk.byEmail === mail('u-wesley') && sk.missing.includes('ZIP') && sk.missing.includes('type of work') && sk.path === 'convert' && (cl.activity || []).some(a => /Booked anyway without: .*ZIP.* — reason: Customer is out of town/.test(a.text)),
    'logged on the lead (cloud): who, the reason, what was missing — in apptInfoSkip and its activity', sk);
  ok(!!cl && d10(cl.phone) === '9015550177' && cl.custKind === 'homeowner', '…and what was there is kept (the phone; the type pre-filled from Residential is written)', cl && { p: cl.phone, k: cl.custKind });
  /* a lead with everything: straight through */
  await O.ev(() => window._setView('leads')); await sleep(2500);
  await O.ev(() => window._gcLeadsHub.open('L-ok'));
  await waitFor(O, () => !!document.querySelector('#gcl-drawer [data-d="convert"]'), null, 20000);
  await O.ev(() => document.querySelector('#gcl-drawer [data-d="convert"]').click());
  const lj2 = await until(() => O.ev(() => !!document.getElementById('gc-np-ov') ? 'yes' : null), 15000);
  ok(lj2 === 'yes' && await O.ev(() => !document.querySelector('#gcl-drawer .gcai')), 'a lead with everything converts at once — no panel');

  console.log('F. no dialogs, no page errors');
  ok(!O.dialogs.length, 'owner: no dialogs', O.dialogs);
  const oerrs = O.errs.filter(e => !/favicon|ERR_|net::|Failed to load resource|Failed to fetch/i.test(String(e)));
  ok(!oerrs.length, 'owner: no page errors', oerrs.slice(0, 5));
} catch (e) {
  ok(false, 'the run finished', String(e && e.stack || e).slice(0, 800));
} finally {
  for (const A of OPEN) { try { await A.close(); } catch (e) {} }
}
console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
