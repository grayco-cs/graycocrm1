// test_PMSTRICT_fn.mjs [repo] — patch PMTEXTSTRICT / PMOWNWORK, the server (owner 12/22: the PM "is still getting way too many texts";
// "PMs get leads only from admin or office. We text them the lead or assign on CRM and it texts them"). Made-up people and numbers; nothing
// is sent. It does what the PM really did — takes the lead AND CALLS IT, which the 12/18 test never did:
//   1. an admin assigns an LSA lead; the PM taps 📞 Call; no appointment; 48 h of 10-minute runs → ONE text, the assignment
//   2. the same, and he sets the appointment → ONE text
//   3. his customer texts / a sub texts / a missed call / urgent approval / his lead becomes a job / a portal message / a staff notice → no text, a 🔔
//   4. an emergency that does not name him → no text; one that names him → a text. An admin's 📌 follow up → a text
//   5. an insurance lead nobody has for 2 h is not given to a PM; an unclaimed lead: the PM neither sees nor takes it, no 🔔; the office does
//   6. guard: every file that texts a staff phone directly asks the one rule (a new sender that skips it fails here)
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url); const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
/* the mocked cloud / Twilio of test_PMTEXTONLY.mjs, word for word (everything before its first section) */
const head = fs.readFileSync(path.join(HERE, 'test_PMTEXTONLY.mjs'), 'utf8');
const mock = head.slice(head.indexOf('Object.assign(process.env'), head.indexOf('\n(async () => {'));
const body = async (E) => { const { ok, world, setKv, getKv, SMS, lsaLead, stampBy, alerts, tick, ticks, api, item, pmTexts, bells, tasks, EM, CALL, H, iso, SA, BI, SRC, webLead, setT, sum, STAFFX } = E;
  const LC = require(path.join(SRC, '_lib/lsacall.js')); LC._D.now = () => SA._D.now();   /* its own clock: without this the 48 hours never pass for the rating texts */
  const one = (n, l) => ok(l.length === 1 && /assigned you a lead/.test(l[0]), n + ' (' + l.length + ')', l.map(x => x.slice(0, 90)));
  for (const appt of [false, true]) {
    console.log(appt ? '2. he calls the lead and sets the appointment' : '1. he calls the lead, no appointment, 48 h');
    world(); setT(CALL - 20 * 60e3); setKv('gc_lead_inbox', [lsaLead('LI-c1', { contact: { name: 'Zelda Quixote', phone: '(901) 555-7001' } })]); await alerts(); await tick();
    setT(CALL); await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-c1', pmEmail: EM.pm });
    setT(CALL + 15 * 60e3); const tp = await LC.tap('LI-c1', { name: 'Sam Pmtest', email: EM.pm }); ok(tp.ok, 'the 📞 Call tap is recorded', tp);
    if (appt) { const l = getKv('gc_lead_inbox'); l[0].apptAt = iso(CALL + 30 * H); l[0].trail = [{ k: 'appt', at: iso(CALL + 20 * 60e3), by: 'Sam Pmtest', byEmail: EM.pm }]; setKv('gc_lead_inbox', l); try { await LC.onTrail('LI-c1', { k: 'appt', type: 'appointment', kind: 'appointment', at: iso(CALL + 20 * 60e3), by: 'Sam Pmtest', byEmail: EM.pm }, { name: 'Sam Pmtest', email: EM.pm }); } catch (e) {} }
    await ticks(CALL + 20 * 60e3, CALL + 48 * H + 600e3); try { for (let t = CALL + 20 * 60e3; t < CALL + 49 * H; t += 600e3) { setT(t); await LC.tick(); } } catch (e) {}
    one('exactly one text in 48 h: the assignment', pmTexts());
    if (!appt) ok(bells(EM.pm).some(b => /Zelda/.test(b.title)) || tasks().some(t => (t.assignees || []).indexOf(EM.pm) >= 0), 'the reminder is a 🔔 / To-Do in the CRM');
  }
  console.log('3. everything else that used to text him');
  const send = async (n, o) => { world(); setT(CALL); await alerts(); setKv(SA.KEY, { at: iso(CALL), people: { [EM.pm]: { phone: '9015552003', name: 'Sam Pmtest', on: true, cust: true, subs: true, missed: true, approvals: true, lead: true, system: true, v: 2, set: ['t:on'] } } });
    const r = await SA.notify(Object.assign({ body: () => o.text, link: 'https://crm.grayco-cs.com/' }, o)); ok(pmTexts().length === 0, n + ' → no text', { r, t: pmTexts() }); return r; };
  const P = [EM.pm];
  await send('a customer text on his job', { type: 'cust', text: 'GrayCo: a customer texted about the Demo job', only: P, mine: P, thread: 'c1' });
  ok(bells(EM.pm).length === 1, 'and it is a 🔔 in the CRM', bells(EM.pm));
  await send('a sub text', { type: 'subs', text: 'GrayCo: a sub texted', only: P, mine: P, thread: 's1' });
  await send('a missed call', { type: 'missed', text: 'GrayCo: missed call', only: P, mine: P, thread: 'm1' });
  await send('an urgent approval', { type: 'approvals', text: 'GrayCo: urgent approval waiting', urgent: true, only: P, mine: P, thread: 'a1' });
  await send('"is a job now"', { type: 'lead', nonLead: true, text: 'GrayCo: Quinn Zed is a job now', only: P, mine: P, thread: 'j1' });
  world(); setT(CALL); await alerts(); await SA.staffDirect('9015552003', 'GrayCo: the plan scope is ready', { email: EM.pm, ctx: { type: 'planscope' } });
  ok(pmTexts().length === 0 && bells(EM.pm).length === 1, 'a direct staff notice → no text, a 🔔', { t: pmTexts(), b: bells(EM.pm) });
  { const PTX = require(path.join(SRC, '_lib/portaltext.js')); ok(typeof PTX._D.team === 'function' && await PTX._D.team(EM.pm) === true && await PTX._D.team(EM.o1) === false, 'a portal message on somebody else\'s job: a PM is on the 🔔 side, an owner is not (the PM who runs the job: a text, owner 12/23, test_PORTALREPLY_fn.mjs)'); }
  console.log('4. emergencies and an admin\'s 📌 follow up');
  await send('an emergency that does not name him', { type: 'lead', emergency: true, text: 'GrayCo: 🚨 emergency', thread: 'e1' });
  world(); setT(CALL); await alerts(); await SA.notify({ type: 'cust', emergency: true, text: 'GrayCo: 🚨 water leak on your job', body: () => 'GrayCo: 🚨 water leak on your job', only: P, mine: P, thread: 'e2' });
  ok(pmTexts().length === 1, 'an emergency on his job → a text', pmTexts());
  world(); setT(CALL); await alerts(); await SA.staffDirect('9015552003', 'GrayCo: Ann: please call the customer', { email: EM.pm, nudge: true, stKind: 'nudge' });
  ok(pmTexts().length === 1, 'an admin\'s 📌 follow up → a text', pmTexts());
  console.log('5. leads come from an admin or the office only');
  const RA = require(path.join(SRC, '_lib/roleassign.js')), LQ = require(path.join(SRC, '_lib/leadqueue.js'));
  const ins = { id: 'LI-i1', type: 'Insurance', source: 'Website', status: 'new', contact: { name: 'Ivy Claimant', phone: '9015557099' }, leadExtra: { leadKind: 'Insurance claim', type: 'Insurance claim', service: 'insurance claim roof' }, receivedAt: iso(CALL) };
  ok(RA.kindOf(ins) === 'ins' && RA.rulesFor(ins, null, CALL + 3 * H).indexOf('ins') < 0, 'an insurance lead nobody has at 3 h is not given to a PM by itself', [RA.kindOf(ins), RA.rulesFor(ins, null, CALL + 3 * H)]);
  const un = Object.assign(webLead('LI-u1', {}), { status: 'new', lq: { officeAt: iso(CALL + 2 * H), queuedAt: iso(CALL + 48 * H) } });
  const deps = { kvGet: async k => k === LQ.INBOX ? [un] : null, kvCas: async () => true, now: () => CALL + 50 * H, crmLeads: [], people: async () => ({ users: getKv('users'), staff: [] }) };
  const v = await LQ.view(deps, EM.pm), vo = await LQ.view(deps, EM.off), tk = await LQ.take(deps, 'LI-u1', EM.pm).catch(e => ({ err: String(e) }));
  ok(v.items.length === 0 && v.canTake === false, 'unclaimed leads: none for the PM', v.items.length); ok(vo.items.length === 1, 'the office sees it', vo.items.length); ok(tk.ok === false, 'he cannot take it', tk);
  ok(v.takers.some(t => t.email === EM.pm), 'the office can still pick him when it assigns one'); ok(LQ.audienceOf({ users: getKv('users') }).indexOf(EM.pm) < 0, 'no "unclaimed" 🔔 to a PM');
  const LRS = require(path.join(SRC, '_lib/lead-roles.js')), seat = { leadRoles: { roofing: { email: EM.pm, name: 'Sam Pmtest' }, insurance: { email: EM.pm, name: 'Sam Pmtest' } } };
  ok(['Project Manager', 'Senior Roofing PM', 'Senior Insurance PM'].every(r => LRS.scopeFor({ role: r, email: EM.pm, name: 'Sam Pmtest' }, seat, getKv('users')) === 'mine'), 'a Senior seat shows his own leads only (server)');
  console.log('6. the guard');
  /* files that send to a staff phone past smsalert.notify, and why each is allowed */
  const OK = { 'lsarate.js': 'isTeam', 'lsacall.js': '_D.team', 'portaltext.js': '_D.team', 'jobassign.js': 'isTeam', 'pmtextonly.js': '', 'smsalert.js': 'mayText', 'mmmsg.js': '', 'welcome.js': 'staffDirect', 'emergladder.js': '', 'compnotice.js': '', 'textin.js': '', 'stafflead.js': '', 'esttext.js': '' };
  const bad = []; fs.readdirSync(path.join(SRC, '_lib')).filter(f => /\.js$/.test(f)).forEach(f => { const t = fs.readFileSync(path.join(SRC, '_lib', f), 'utf8'); if (/smsalert\.js'\)\._D\.send\(|SA\(\)\._D\.send\(/.test(t) || (f in OK && OK[f])) { if (!(f in OK)) bad.push(f + ': a new direct staff text'); else if (OK[f] && t.indexOf(OK[f]) < 0) bad.push(f + ': lost the rule'); } });
  ok(!bad.length, 'every direct staff text goes by the one rule', bad);
  sum(); };
const AF = Object.getPrototypeOf(async function(){}).constructor;
await new AF('require', 'path', 'fs', 'WT', 'body', mock.replace(/^const SRC = .*$/m, '').replace(/^import .*$/gm, '') .replace(/^/, "const SRC = path.join(WT, 'netlify/functions');\n") + `
await body({ ok, world, setKv, getKv, SMS, lsaLead, stampBy, alerts, tick, ticks, api, item, pmTexts, bells, tasks, EM, CALL, H, iso, SA, BI, SRC, webLead, setT: t => { T = t; }, sum: () => { console.log('PMSTRICT_fn: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); } });`)(require, path, fs, WT, body);
