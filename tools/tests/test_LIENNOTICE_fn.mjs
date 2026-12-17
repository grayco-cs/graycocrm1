// test_LIENNOTICE_fn.mjs <repo> — patch LIENNOTICE (owner 12/17): "Ranking of dates — anyone over 30 days [past due] does draft a lien
// notice for the PM to possibly use … We want it to be approved though and not automatic … If not, we have to do the notice at the least in
// the portal and texted." The real liennotice-core.js + netlify/functions/_lib/liennotice.js + lien-notice.js over in-memory stores.
// Made-up data only; nothing leaves this computer. Run with NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago.
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
const LC = require(path.join(ROOT, 'liennotice-core.js'));
const LN = require(path.join(ROOT, 'netlify/functions/_lib/liennotice.js'));
const FN = require(path.join(ROOT, 'netlify/functions/lien-notice.js'));
const AUTO = require(path.join(ROOT, 'netlify/functions/_lib/automations.js'));

const DAY = 864e5;
let NOW = Date.parse('2026-12-17T15:00:00Z');   /* 9 AM Central */
const today = () => LC.ymd(new Date(NOW - 6 * 3600e3).toISOString());
const dueAgo = n => LC.addDays(today(), -n);
const USERS = [{ id: 'u1', name: 'Demo Owner', email: 'owner@example.test', role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Pat Sample', email: 'pat@example.test', role: 'Project Manager', active: true },
  { id: 'u3', name: 'Quinn Sample', email: 'quinn@example.test', role: 'Project Manager', active: true },
  { id: 'u4', name: 'Office Demo', email: 'office@example.test', role: 'Office', active: true }];
const PROJECTS = [
  { id: 'P-TN', name: 'Sample Roof TN', client: 'Alma Sample', address: '10 Sample St, Bartlett, TN 38135', pm: 'Pat Sample', phone: '(901) 555-0101', startDate: '2026-09-01', completionDate: '2026-10-20', autoPO: 'PO-1001', contractAmount: 12000 },
  { id: 'P-MS', name: 'Sample Deck MS', client: 'Bea Sample', address: '20 Sample Rd, Southaven, MS 38671', pm: 'Quinn Sample', phone: '(662) 555-0102', completionDate: '2026-10-01' },
  { id: 'P-AR', name: 'Sample Siding AR', client: 'Cy Sample', address: '30 Sample Ave, West Memphis, AR 72301', pm: 'Pat Sample', phone: '(870) 555-0103' },
  { id: 'P-GA', name: 'Sample Fence GA', client: 'Dee Sample', address: '40 Sample Ln, Atlanta, GA 30301', pm: 'Pat Sample', phone: '(404) 555-0104' },
  { id: 'P-COM', name: 'Sample Warehouse', client: 'Sample Builders LLC', address: '50 Sample Pkwy, Memphis, TN 38118', pm: 'Pat Sample', type: 'Commercial', phone: '(901) 555-0105' },
  { id: 'P-BID', name: 'Sample Clinic', client: 'Eve Sample', address: '60 Sample Ct, Memphis, TN 38117', pm: 'Pat Sample', phone: '(901) 555-0106' },
  { id: 'P-STOP', name: 'Sample Porch', client: 'Flo Sample', address: '70 Sample Way, Memphis, TN 38116', pm: 'Pat Sample', phone: '(901) 555-0107' }];
const inv = (id, pid, days, amt, x) => Object.assign({ id, pid, type: 'client', status: 'sent', invNum: id.replace('I-', '10'), amount: amt, date: dueAgo(days + 30), dueDate: dueAgo(days) }, x || {});
let INVS;
function freshInvs(){ INVS = [inv('I-TN', 'P-TN', 30, 1500), inv('I-MS', 'P-MS', 45, 2200), inv('I-AR', 'P-AR', 75, 800), inv('I-GA', 'P-GA', 120, 950), inv('I-COM', 'P-COM', 61, 5000),
  inv('I-BID', 'P-BID', 40, 600), inv('I-STOP', 'P-STOP', 35, 400), inv('I-SOON', 'P-TN', -3, 700), inv('I-NOW', 'P-TN', 5, 300), inv('I-PAID', 'P-MS', 90, 999, { status: 'paid' }),
  { id: 'I-SUB', pid: 'P-TN', type: 'sub', sub: 'Sample Sub Co', amount: 4000, dueDate: dueAgo(100), status: 'received' }]; }
freshInvs();
const data = () => ({ projects: PROJECTS, invs: INVS, invoices: [], customers: [], users: USERS });

/* the in-memory stores and what went out */
let LIST = [], TPL = [], TODOS = [], BELLS = [], TEXTS = [], PDFS = [], OFFICE = [], DONE = [], LOG = [];
const clone = v => JSON.parse(JSON.stringify(v));
const deps = () => ({
  now: () => NOW, data: async () => data(), listRead: async () => clone(LIST), listCas: async mut => { const n = mut(clone(LIST)); if (n !== undefined) LIST = n; return { ok: true }; },
  tplRead: async () => clone(TPL), tplCas: async mut => { const n = mut(clone(TPL)); if (n !== undefined) TPL = n; return { ok: true }; },
  company: async () => ({ legalName: 'GrayCo Construction Services, LLC', address: '1 Sample Way, Bartlett, TN 38135', phone: '(901) 555-0100', licenses: 'TN #00000 (sample) · AR #00000 (sample) · MS #00000 (sample)', billingEmail: 'billing@example.test' }),
  pmOf: (d, p) => { const u = USERS.find(x => x.name === p.pm); return u ? { name: u.name, email: u.email } : null; },
  isOn: async () => true,
  todo: async it => { if (TODOS.some(t => t.id === it.id)) return false; TODOS.push(it); return true; },
  officeTodo: async (id, label, note, extra) => { if (OFFICE.some(t => t.id === id)) return false; OFFICE.push({ id, label, note, extra }); return true; },
  tasksDone: async (ids, why) => { DONE.push({ ids, why }); return true; },
  bell: async (to, o) => { BELLS.push({ to, o }); return { added: to }; },
  storePdf: async (buf, name) => { PDFS.push({ head: buf.slice(0, 5).toString('latin1'), size: buf.length, name }); return 'sb:crm-files/' + 'a'.repeat(64) + '.pdf'; },
  portalLink: async pid => 'https://portal.example.test/#t=tok_' + pid,
  contactOf: (d, p) => ({ phone: String(p.phone || '').replace(/\D/g, '') }),
  bidPhones: async () => ({ '9015550106': 1 }),
  optouts: async () => ({ '9015550107': 1 }), consentNo: async () => false, contactOff: async () => false,
  sendText: async (ph, body, tag, ctx) => { TEXTS.push({ ph, body, tag, ctx }); return { ok: true }; },
  jobLog: async (pid, e) => { LOG.push(Object.assign({ pid }, e)); }
});
const ADMIN = { email: 'owner@example.test', name: 'Demo Owner', admin: true }, PAT = { email: 'pat@example.test', name: 'Pat Sample' }, QUINN = { email: 'quinn@example.test', name: 'Quinn Sample' },
  OFFICEW = { email: 'office@example.test', name: 'Office Demo', office: true };

/* ════ 1. the ranking ════ */
const rk = LC.rank(data(), today(), { kind: 'admin' });
const by = id => rk.rows.find(r => r.invId === id);
ok('1a buckets: 5 days → 0–30, 30 → 0–30, 45 → 31–60, 61 → 61–90, 75 → 61–90, 120 → 90+', by('I-NOW').bucket === 'b0' && by('I-TN').bucket === 'b0' && by('I-MS').bucket === 'b31' && by('I-COM').bucket === 'b61' && by('I-AR').bucket === 'b61' && by('I-GA').bucket === 'b91', rk.rows.map(r => [r.invId, r.days, r.bucket]));
ok('1b ranked by days past due, oldest first', rk.rows[0].invId === 'I-GA' && rk.rows.every((r, i, l) => !i || l[i - 1].days >= r.days));
ok('1c not yet due, paid and sub bills are not on it', !by('I-SOON') && !by('I-PAID') && !by('I-SUB'));
ok('1d each row: job, PM, state from the address, amount', by('I-MS').job === 'Sample Deck MS' && by('I-MS').pm === 'Quinn Sample' && by('I-MS').state === 'MS' && by('I-AR').state === 'AR' && by('I-TN').state === 'TN' && by('I-MS').amount === 2200, by('I-MS'));
ok('1e bucket totals add up', rk.buckets.find(b => b.k === 'b61').n === 2 && rk.buckets.find(b => b.k === 'b61').amount === 5800 && Math.abs(rk.total - rk.rows.reduce((t, r) => t + r.amount, 0)) < 0.01, rk.buckets);
const rkPat = LC.rank(data(), today(), { kind: 'pm', name: 'Pat Sample', email: 'pat@example.test' }), rkOff = LC.rank(data(), today(), { kind: 'office' });
ok('1f staff only: a PM sees only their own jobs, the office sees all, nobody else sees any', rkPat.rows.length && rkPat.rows.every(r => r.pm === 'Pat Sample') && !rkPat.rows.some(r => r.invId === 'I-MS') && rkOff.rows.length === rk.rows.length && LC.rank(data(), today(), null).rows.length === 0 && LC.rank(data(), today(), { kind: '', name: 'Somebody Else' }).rows.length === 0);

/* ════ 2. the sweep: day 31, not day 30, once per invoice ════ */
const s1 = await LN.sweep(deps());
const ids = () => LIST.map(x => x.invId).sort();
ok('2a day 30 → no draft (I-TN is exactly 30 days past due); 31+ → a draft', !LIST.some(x => x.invId === 'I-TN') && ['I-AR', 'I-BID', 'I-COM', 'I-GA', 'I-MS', 'I-STOP'].every(i => ids().includes(i)) && !ids().includes('I-NOW') && !ids().includes('I-PAID') && !ids().includes('I-SUB'), { s1, ids: ids() });
ok('2b the job\'s PM gets a To-Do and a 🔔 "📜 Lien notice draft ready — <customer> · $X · N days"', TODOS.some(t => t.id === 'liennotice_I-MS' && t.assignees[0] === 'quinn@example.test' && t.label === '📜 Lien notice draft ready — Bea Sample · $2,200.00 · 45 days' && /#liennotice=ln_I-MS/.test(t.link)) && BELLS.some(b => b.to[0] === 'quinn@example.test' && /Bea Sample · \$2,200\.00 · 45 days/.test(b.o.title)), TODOS.map(t => t.label));
const t0 = TODOS.length, b0 = BELLS.length, n0 = LIST.length;
await LN.sweep(deps());
ok('2c a second sweep the same day: still one draft per invoice, no second To-Do or 🔔', LIST.length === n0 && TODOS.length === t0 && BELLS.length === b0);
NOW += DAY; await LN.sweep(deps());
ok('2d the next day the 30-day invoice is 31 days past due → its draft (once)', LIST.filter(x => x.invId === 'I-TN').length === 1 && TODOS.some(t => t.id === 'liennotice_I-TN'));
await LN.sweep(deps());
ok('2e and only once', LIST.filter(x => x.invId === 'I-TN').length === 1 && TODOS.filter(t => t.id === 'liennotice_I-TN').length === 1);
ok('2f the sweep never sends anything to a customer', TEXTS.length === 0 && PDFS.length === 0 && OFFICE.length === 0);

/* ════ 3. the state template from the address ════ */
const rec = id => LIST.find(x => x.invId === id);
const L3 = fs.readFileSync(path.join(ROOT, 'tools/legal3_docs.py'), 'utf8');
ok('3a TN job → the Tennessee template; MS → Mississippi; AR → Arkansas', rec('I-TN').state === 'TN' && /Tenn\. Code Ann\. § 66-11-101 et seq\./.test(rec('I-TN').text) && rec('I-MS').state === 'MS' && /Miss\. Code Ann\. § 85-7-401 et seq\./.test(rec('I-MS').text) && rec('I-AR').state === 'AR' && /Ark\. Code Ann\. § 18-44-101 et seq\./.test(rec('I-AR').text));
const verb = ['The lien would be recorded in the Register of Deeds office for the county where the property is located', 'The lien would be filed with the Chancery Clerk of the county where the property is located', 'Arkansas law requires a written notice before a lien is filed on some projects', 'This notice is not a threat to harm anyone'];
ok('3b the built-in wording is copied word for word from 📚 Company Documents (tools/legal3_docs.py) — nothing invented', verb.every(v => L3.includes(v)) && LC.BUILTIN.TN.body.includes(verb[0]) && LC.BUILTIN.MS.body.includes(verb[1]) && LC.BUILTIN.AR.body.includes(verb[2]) && ['TN', 'MS', 'AR'].every(s => LC.BUILTIN[s].body.includes(verb[3])));
ok('3c filled from the job: owner name, property address, GrayCo legal name + address (company settings), amount, last day of work', rec('I-TN').text.includes('Alma Sample') && rec('I-TN').text.includes('10 Sample St, Bartlett, TN 38135') && rec('I-TN').text.includes('GrayCo Construction Services, LLC\n1 Sample Way, Bartlett, TN 38135') && rec('I-TN').text.includes('Amount unpaid: $1,500.00') && rec('I-TN').text.includes('Last day work was done / project completed: October 20, 2026'), rec('I-TN').text.slice(0, 600));
ok('3d the built-in drafts keep the attorney\'s [[blanks]] (it cannot be approved until they are filled)', LC.blanks(rec('I-TN').text).some(b => /__/.test(b)));

/* ════ 4. a missing template → the attorney placeholder ════ */
ok('4a a GA job (no template) → "ATTORNEY REVIEW REQUIRED — template text needed for GA" with the fields only', /^ATTORNEY REVIEW REQUIRED — template text needed for GA/.test(rec('I-GA').text) && rec('I-GA').tplSource === 'placeholder' && rec('I-GA').text.includes('Owner (as recorded): Dee Sample') && !/Code Ann/.test(rec('I-GA').text), rec('I-GA').text.slice(0, 300));
const cl = await LN.saveTemplate(deps(), ADMIN, { state: 'MS', cleared: true, body: '' });
ok('4b an admin clears Mississippi → its notice uses the placeholder for Mississippi', cl.ok && LC.templateFor('MS', TPL).source === 'placeholder' && /template text needed for Mississippi/.test(LC.templateFor('MS', TPL).body));
ok('4c only an admin changes a template', (await LN.saveTemplate(deps(), PAT, { state: 'TN', body: 'x' })).code === 403 && (await LN.saveTemplate(deps(), OFFICEW, { state: 'TN', body: 'x' })).code === 403);
TPL = [];

/* ════ 5. ✋ Not now → back on the recheck date ════ */
const nnBad = await LN.notNow(deps(), 'ln_I-MS', PAT, { note: 'x' });
ok('5a another PM cannot decide it', nnBad.code === 403);
const nn = await LN.notNow(deps(), 'ln_I-MS', QUINN, { note: 'Called — paying Friday' });
ok('5b ✋ Not now: a note and the recheck date, default +7 days; logged on the job; its To-Do ticked', nn.ok && rec('I-MS').status === 'notnow' && rec('I-MS').recheck === LC.addDays(today(), 7) && rec('I-MS').note === 'Called — paying Friday' && LOG.some(l => l.pid === 'P-MS' && /Not now/.test(l.text)) && DONE.some(d => d.ids.includes('liennotice_I-MS')), nn);
const tb = TODOS.length; NOW += 3 * DAY; await LN.sweep(deps());
ok('5c 3 days later it is still waiting (no card, no To-Do)', rec('I-MS').status === 'notnow' && TODOS.length === tb);
NOW += 4 * DAY; await LN.sweep(deps());
ok('5d on the recheck date the card comes back: a draft again with a new To-Do and 🔔', rec('I-MS').status === 'draft' && rec('I-MS').round === 2 && TODOS.some(t => t.id === 'liennotice_I-MS_' + today()) && BELLS.some(b => b.o.key === 'ln:ln_I-MS:2'));

/* ════ 6. ✅ Approve and send ════ */
const bl = await LN.approve(deps(), 'ln_I-TN', PAT, {});
ok('6a refused while the [[blanks]] are still there — nothing sent, no PDF', !bl.ok && bl.blanks && bl.blanks.length && TEXTS.length === 0 && PDFS.length === 0 && rec('I-TN').status === 'draft', bl.error);
ok('6b another PM and the office cannot approve it', (await LN.approve(deps(), 'ln_I-TN', QUINN, {})).code === 403 && (await LN.approve(deps(), 'ln_I-TN', OFFICEW, {})).code === 403);
const filled = rec('I-TN').text.replace(/\[\[[^\]]*\]\]/g, '30');
const sv = await LN.saveText(deps(), 'ln_I-TN', PAT, filled);
ok('6c the PM edits the text (saved, no blanks left)', sv.ok && sv.blanks.length === 0 && rec('I-TN').edited === true);
const ap = await LN.approve(deps(), 'ln_I-TN', PAT, {});
const amt = LC.balanceOf(INVS.find(i => i.id === 'I-TN'));
ok('6d approve → the portal document "Notice" (portalShare, a CRM-made paper on the job)', ap.ok && ap.doc && ap.doc.pid === 'P-TN' && ap.doc.portalShare === true && ap.doc.cat === 'Notice' && ap.doc.source === 'generated' && /\.pdf$/.test(ap.doc.name) && ap.doc.ref === ap.pdfRef, ap.doc);
ok('6e exactly ONE text: "GrayCo: a notice about your past-due balance of $X is in your portal: <link>"', TEXTS.length === 1 && TEXTS[0].ph === '9015550101' && TEXTS[0].body === 'GrayCo: a notice about your past-due balance of ' + LC.usd(amt) + ' is in your portal: https://portal.example.test/#t=tok_P-TN' && TEXTS[0].tag === 'customer', TEXTS);
ok('6f the print-ready PDF was made and stored', PDFS.length === 1 && PDFS[0].head === '%PDF-' && PDFS[0].size > 2000);
ok('6g the office gets a To-Do to mail it by certified mail (the template says so)', OFFICE.length === 1 && /certified mail/.test(OFFICE[0].label) && OFFICE[0].extra.go.pid === 'P-TN');
ok('6h everything logged on the job; the draft is "sent"', rec('I-TN').status === 'sent' && rec('I-TN').sentBy === 'Pat Sample' && LOG.some(l => l.pid === 'P-TN' && /approved and sent by Pat Sample/.test(l.text) && /texted/.test(l.text)));
const again = await LN.approve(deps(), 'ln_I-TN', PAT, {});
ok('6i a second approve sends nothing more', !again.ok && again.already && TEXTS.length === 1 && PDFS.length === 1);
/* two taps at once: only one goes */
const both = await Promise.all([LN.approve(deps(), 'ln_I-AR', ADMIN, { text: 'A plain notice for {{owner}}'.replace('{{owner}}', 'Cy Sample') }), LN.approve(deps(), 'ln_I-AR', PAT, { text: 'A plain notice for Cy Sample' })]);
ok('6j two taps at the same moment → one text, one PDF', both.filter(r => r.ok).length === 1 && TEXTS.length === 2 && PDFS.length === 2, both.map(r => r.error));

/* ════ 7. nothing is sent without approve ════ */
const tx = TEXTS.length; NOW += DAY; await LN.sweep(deps()); await LN.notNow(deps(), 'ln_I-GA', ADMIN, {}); await LN.saveText(deps(), 'ln_I-MS', QUINN, 'edited');
const v = await LN.view(deps(), PAT);
ok('7a sweeps, Not now, edits and the list never text, mail or file anything', TEXTS.length === tx && PDFS.length === 2);

/* ════ 8. commercial / bid numbers / STOP ════ */
const plain = 'A notice with no blanks.';
const c1 = await LN.approve(deps(), 'ln_I-COM', PAT, { text: plain });
ok('8a a commercial job: the notice and PDF are made, but it is never texted', c1.ok && /not texted: commercial/.test(c1.text.say) && TEXTS.length === tx, c1.text);
const c2 = await LN.approve(deps(), 'ln_I-BID', PAT, { text: plain });
ok('8b a commercial-bid number is never texted', c2.ok && /commercial-bid number/.test(c2.text.say) && TEXTS.length === tx, c2.text);
const c3 = await LN.approve(deps(), 'ln_I-STOP', PAT, { text: plain });
ok('8c a customer who texted STOP is not texted', c3.ok && /STOP/.test(c3.text.say) && TEXTS.length === tx, c3.text);

/* ════ 9. paid invoices drop off ════ */
INVS.find(i => i.id === 'I-MS').status = 'paid';
const d0 = DONE.length; NOW += DAY; const s9 = await LN.sweep(deps());
ok('9a a paid invoice: its draft closes as "paid" (archived, kept), its To-Do ticked', rec('I-MS').status === 'paid' && rec('I-MS').archived === true && DONE.length > d0 && DONE.slice(d0).some(d => d.ids.some(i => /liennotice_I-MS/.test(i))), s9);
ok('9b and it is off the ranking and the card list', !LC.rank(data(), today(), { kind: 'admin' }).rows.some(r => r.invId === 'I-MS') && !(await LN.view(deps(), ADMIN)).items.some(x => x.invId === 'I-MS' && x.status === 'draft'));
ok('9c approving a paid one is refused', (await LN.approve(deps(), 'ln_I-MS', QUINN, { text: plain })).ok === false);

/* ════ 10. the deadline watch ════ */
freshInvs(); INVS.find(i => i.id === 'I-MS').dueDate = dueAgo(50); LIST = LIST.filter(x => x.invId !== 'I-MS');
const pv = LC.deadline(LC.templateFor('TN', []), PROJECTS[0], today());
ok('10a no deadline entered → "deadline not set — confirm with attorney"', pv.set === false && pv.say === 'deadline not set — confirm with attorney');
await LN.saveTemplate(deps(), ADMIN, { state: 'MS', deadlineDays: 90, deadlineWhat: 'notice within 90 days of last work (sample)' });
const lastMs = '2026-10-01', dl = LC.deadline(LC.templateFor('MS', TPL), PROJECTS[1], today());
ok('10b an admin entered "90 days after the last day of work" → the date and the days left on the card', dl.set && dl.at === LC.addDays(lastMs, 90) && dl.left === LC.daysBetween(today(), dl.at) && /left — by/.test(dl.say), dl);
const bb = BELLS.length; NOW = Date.parse(LC.addDays(lastMs, 90 - 8) + 'T15:00:00Z'); await LN.sweep(deps());
ok('10c 8 days before: no deadline bell yet', !BELLS.slice(bb).some(b => /deadline/.test(b.o.title)));
NOW += DAY; await LN.sweep(deps());
const dlb = BELLS.slice(bb).filter(b => /deadline/.test(b.o.title));
ok('10d 7 days before: ONE 🔔 to the PM and the admins', dlb.length === 1 && dlb[0].to.includes('quinn@example.test') && dlb[0].to.includes('owner@example.test') && /in 7 days/.test(dlb[0].o.title), dlb);
NOW += DAY; await LN.sweep(deps());
ok('10e not again the next day', BELLS.slice(bb).filter(b => /deadline/.test(b.o.title)).length === 1);

/* ════ 11. the function, the switch, the morning part ════ */
FN._deps = deps(); FN._auth = async ev => JSON.parse(ev.headers.who);
const call = async (w, body) => { const r = await FN.handler({ httpMethod: 'POST', headers: { who: JSON.stringify(Object.assign({ ok: true }, w)) }, body: JSON.stringify(body) }); return { code: r.statusCode, b: JSON.parse(r.body) }; };
const l1 = await call({ email: 'pat@example.test', name: 'Pat Sample', role: 'Project Manager' }, { op: 'list' });
ok('11a lien-notice list: a PM gets only their jobs\' drafts', l1.code === 200 && l1.b.items.length && l1.b.items.every(x => x.pm === 'Pat Sample') && l1.b.templates.length === 3, l1.b.items && l1.b.items.map(x => x.pm));
const l2 = await call({ email: 'crew@example.test', name: 'Crew Demo', role: 'Crew' }, { op: 'list' });
ok('11b crew / field roles are refused', l2.code === 403);
const l3 = await call({ email: 'owner@example.test', name: 'Demo Owner', admin: true }, { op: 'list' });
ok('11c an admin sees every open draft', l3.code === 200 && l3.b.items.some(x => x.pm === 'Quinn Sample') && l3.b.admin === true);
ok('11d ⚡ "lien_notice": a staff-only switch, ON by default (it only drafts)', AUTO.BY.lien_notice && AUTO.BY.lien_notice.group === 'staff' && AUTO.BY.lien_notice.effect === 'B' && AUTO.BY.lien_notice.defaultOn === true);
const aw = fs.readFileSync(path.join(ROOT, 'netlify/functions/auto-wins.js'), 'utf8');
ok('11e the morning server sweep runs it (auto-wins part, after 7 AM, once a day) — no browser timer', /key: 'liennotice', lib: '\.\/_lib\/liennotice\.js'/.test(aw) && /liennotice: 'lien_notice'/.test(aw));
const off = await LN.sweep(Object.assign(deps(), { isOn: async () => false }));
ok('11f switched off → no drafts', off.off === true);
const src = fs.readFileSync(path.join(ROOT, 'netlify/functions/_lib/liennotice.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'liennotice-core.js'), 'utf8');
ok('11g no QuickBooks wording shown, no model names, no names in the rules', !/quickbooks/i.test(src.replace(/\/quickbooks\|\^qb\/i/g, '')) && !/claude|gpt|sonnet|opus/i.test(src) && !/wesley|nick\b/i.test(src));



/* ════ 13. owner 12/17: "a person sending a document never needs a second approval" ════ */
NOW = Date.parse('2026-12-17T15:00:00Z'); freshInvs(); LIST = []; TPL = []; TODOS = []; BELLS = []; TEXTS = []; PDFS = []; OFFICE = []; DONE = []; LOG = [];
const PP = require(path.join(ROOT, 'netlify/functions/_lib/portalpapers.js'));
const snap = () => ({ t: TODOS.length, b: BELLS.length, o: OFFICE.length, x: TEXTS.length, p: PDFS.length });
let k0 = snap();
const mk = await LN.make(deps(), 'I-NOW', PAT);
ok('13a 📜 by hand from the ranking: the PM makes a notice for a 5-day invoice (not only 31+) — no ✅ Approvals card, no To-Do, no 🔔', mk.ok && mk.item.manual === true && !mk.item.todoId && mk.item.status === 'draft' && snap().t === k0.t && snap().b === k0.b && /Made by hand/.test(mk.item.history[0].what), mk);
ok('13b the page never draws a card for it (cards = the system\'s drafts only)', /x\.status === 'draft' && x\.canAct && !x\.manual/.test(fs.readFileSync(path.join(ROOT, 'tools/liennotice_ui.js'), 'utf8')));
ok('13c only the job\'s PM or an admin makes one; not past due → refused', (await LN.make(deps(), 'I-NOW', QUINN)).code === 403 && (await LN.make(deps(), 'I-NOW', OFFICEW)).code === 403 && (await LN.make(deps(), 'I-SOON', PAT)).code === 400 && (await LN.make(deps(), 'I-PAID', ADMIN)).code === 404);
ok('13d making it twice gives the same notice (one per invoice)', (await LN.make(deps(), 'I-NOW', ADMIN)).item.id === mk.item.id && LIST.filter(x => x.invId === 'I-NOW').length === 1);
k0 = snap();
const hs = await LN.approve(deps(), mk.item.id, PAT, { text: 'A plain notice for Alma Sample, no blanks.' });
const k1 = snap();
ok('13e its one tap sends at once: portal document + ONE text + the PDF', hs.ok && k1.x === k0.x + 1 && k1.p === k0.p + 1 && hs.doc.portalShare === true, hs.text);
ok('13f …and nothing waits on anyone after it: no To-Do, no 🔔, no card (the only office item is the paper-copy To-Do the template asks for — not an approval)', k1.t === k0.t && k1.b === k0.b && k1.o - k0.o <= 1 && OFFICE.slice(k0.o).every(t => /^lienmail_/.test(t.id) && /Lien notice sent — mail it/.test(t.label) && !/approve/i.test(t.label)) && !(await LN.view(deps(), PAT)).items.some(x => x.status === 'draft'), OFFICE.slice(k0.o));
ok('13g logged on the job with who sent it', LOG.some(l => l.pid === 'P-TN' && /sent by hand by Pat Sample/.test(l.text)) && rec('I-NOW').sentBy === 'Pat Sample' && /Sent by hand/.test(rec('I-NOW').history.slice(-1)[0].what));
ok('13h the portal shows it at once (a CRM-made paper skips the portal gate) and never sends a "new in your portal" e-mail (noNotice)', PP.crmMade('d:' + hs.doc.id, hs.doc) === true && hs.doc.noNotice === true);
/* the system's own card: its approve also leaves nothing behind */
const sw13 = await LN.sweep(deps()); k0 = snap();
const sysId = 'ln_I-MS', mustFill = rec('I-MS').text.replace(/\[\[[^\]]*\]\]/g, 'x');
const ap13 = await LN.approve(deps(), sysId, QUINN, { text: mustFill });
const k2 = snap();
ok('13i the day-31 draft is ONE card for the PM; their ✅ Approve and send sends it and makes no further card / To-Do / 🔔 for anyone', sw13.made >= 1 && ap13.ok && k2.x === k0.x + 1 && k2.t === k0.t && k2.b === k0.b && k2.o - k0.o <= 1 && DONE.some(d => d.ids.includes('liennotice_I-MS')), { sw13, e: ap13.error });
NOW += 40 * DAY; const tb13 = TODOS.length; await LN.sweep(deps());
ok('13j weeks later the sweep never brings a card back for a notice a person sent (by hand or approved)', !TODOS.slice(tb13).some(t => /I-NOW|I-MS/.test(t.id)));
/* a notice opened by hand but NOT sent: on day 31 it becomes the system's one card */
NOW = Date.parse('2026-12-17T15:00:00Z') + 7 * DAY; LIST = LIST.filter(x => x.invId !== 'I-SOON'); TODOS = TODOS.filter(t => !/I-SOON/.test(t.id));
const mk2 = await LN.make(deps(), 'I-SOON', ADMIN);
ok('13k an admin opens one by hand (4 days past due) and closes it without sending — no card', mk2.ok && mk2.item.manual === true && !TODOS.some(t => /I-SOON/.test(t.id)));
NOW += 27 * DAY; await LN.sweep(deps());
ok('13l on day 31 it becomes the ONE card for the PM (To-Do + 🔔), not a second notice', rec('I-SOON').manual === false && LIST.filter(x => x.invId === 'I-SOON').length === 1 && TODOS.filter(t => /^liennotice_I-SOON/.test(t.id)).length === 1);
FN._deps = deps(); FN._auth = async ev => JSON.parse(ev.headers.who);
const em = await call({ email: 'pat@example.test', name: 'Pat Sample', role: 'Project Manager' }, { op: 'make', invId: 'I-TN' });
ok('13m lien-notice op "make" through the function: on an invoice that already has the system\'s draft it opens THAT one (never a second notice)', em.code === 200 && em.b.item && em.b.item.id === 'ln_I-TN' && em.b.item.manual !== true && LIST.filter(x => x.invId === 'I-TN').length === 1, em.b.error);

/* ════ 12. the page copy and the patch ════ */
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const blk = /<script id="gc-patch-liennotice">\n?([\s\S]*?)\n?<\/script><!-- \/LIENNOTICE -->/.exec(HTML);
ok('12a index.html carries tools/liennotice_ui.js exactly', blk && blk[1] === fs.readFileSync(path.join(ROOT, 'tools/liennotice_ui.js'), 'utf8'));
ok('12b index.html loads liennotice-core.js (the same rules file the server uses)', HTML.includes('<script src="liennotice-core.js"></script>'));
ok('12c the ✅ Approvals card hook, its own ✋ Not now (no plain Deny), the 🔧 owner setup item — each once', HTML.split('/*LIENNOTICE card').length === 2 && HTML.split('/*LIENNOTICE nodeny').length === 2 && HTML.split("id: 'lien_templates'").length === 2 && HTML.includes('upload them in ⚙ Admin → 📜 Lien templates'));
ok('12d the ⚡ registry row is synced into the page', HTML.includes("['lien_notice', 'staff', 'B', 0, 1, 'server', '📜 Lien notice drafts (31+ days past due)'"));
const ui = fs.readFileSync(path.join(ROOT, 'tools/liennotice_ui.js'), 'utf8');
ok('12e the page part: no alert / confirm / prompt, no setInterval, no navy', !/\b(alert|confirm|prompt)\s*\(/.test(ui.replace(/W\.confirm|window\.confirm/g, 'X')) && !/W\.(alert|confirm|prompt)\(|window\.(alert|confirm|prompt)\(/.test(ui) && !/setInterval/.test(ui) && !/#(1e3a5f|1f3a5f|0b2545|13315c|001f3f|000080|1b2a4a|0a1f44)/i.test(ui));

const pass = R.filter(Boolean).length;
console.log('\n' + pass + '/' + R.length + ' passed');
process.exit(pass === R.length ? 0 : 1);
