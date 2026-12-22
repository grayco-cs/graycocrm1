/* patch LSATEXT tests: node tools/tests/test_LSATEXT.js — Google LSA lead → Wesley's and Nick's cells; they text back GOOD / BAD (mocked; nothing sent) */
'use strict';
const assert = require('assert');
const path = require('path');
process.env.TWILIO_FROM = '+19015550999'; process.env.CRM_URL = 'https://crm.test';
const SA = require(path.join(__dirname, '../../netlify/functions/_lib/smsalert.js'));
{ const AUTO = require(path.join(__dirname, '../../netlify/functions/_lib/automations.js')); const _on = AUTO.isOn; AUTO.isOn = async function(k, o){ return /^lead_(qualify|good)_text(_pm)?$/.test(k) ? true : _on.call(AUTO, k, o); }; }   /* CUSTTEXT2: the named GOOD text (lead_good_text_pm on) is covered here · NOCUSTTEXT: these tests cover the customer texts, so the switch is ON here */
const USERS = [{ name: 'Nick Thomas', email: 'nthomas@grayco-cs.com', role: 'admin', phone: '901-555-0001', active: true },
  { name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'admin', cell: '(901) 555-0002', active: true },
  { name: 'Pat PM', email: 'pat@grayco-cs.com', role: 'PM', cell: '9015550003', active: true }];
const NIGHT = Date.parse('2026-10-29T15:00:00Z');   /* OVERNIGHT (owner 11/10): lead texts wait for business hours — these run at 10 AM Central (a Thursday) */
const kv = {}, sent = [], decided = [];
let t = NIGHT;
Object.assign(SA._D, { now: () => t, kvGet: async k => kv[k], kvCas: async (k, f) => { const nv = f(kv[k] == null ? null : JSON.parse(JSON.stringify(kv[k]))); if (nv !== undefined) kv[k] = nv; return { ok: true, value: kv[k] }; },
  send: async (to, body) => { sent.push({ to, body }); return { ok: true }; }, paused: async () => false, optouts: async () => ({}), consentNo: async () => false,
  people: async () => ({ users: USERS, staff: [] }), vetTodo: async () => true, postReply: async m => ({ id: m.id }), hours: async () => null, lsaDecide: async d => { decided.push(d); return { inbox: true, list: true, todo: !d.good }; },
  inboxLead: async () => null, officeTask: async o => { if (!/^LSARATE_/.test(o.id)) tasks.push(o); return { ok: true, added: true }; }   /* LSAMM: the ⭐ rate-in-Google To-Do is tested in test_LSAMM.mjs */, tasksDone: async (ids, why) => { closedT.push({ ids, why }); return { ok: true, closed: 1 }; },   /* LSAFLOW2 */
  lsaDisputed: async d => { disputes.push(d); return { already: disputes.length > 1, inbox: true, item: { id: d.leadId, contact: { name: d.name } } }; } });
/* TEXTDIET (owner 12/16): lead news that needs no call is a 🔔 in the CRM, not a text → the bell's store is this test's kv too */
const ST = require(path.join(__dirname, '../../netlify/functions/_lib/stafftext.js')); Object.assign(ST._D, { now: () => t, kvGet: SA._D.kvGet, kvCas: SA._D.kvCas });
const belled = (e, rx) => (kv[ST.BELL] || []).some(b => b.to === e && rx.test(b.title));
const tasks = [], closedT = [], disputes = [];
/* TEXTRULES 1 (owner 12/11): a lead that is not Google LSA texts an Owner only when it is assigned to him → the normal test leads are on both */
const OWN = { assigneeEmail: 'wjohnson@grayco-cs.com', coEmails: ['nthomas@grayco-cs.com'] };
(async () => {
  const lead = { id: 'LSA1', key: 'LSA1', title: 'Roof replacement', source: 'Google LSA', contact: { name: 'Pat Smith', phone: '(901) 555-0111' } };
  await SA.leads([lead], { LSA1: { id: 'LSA1', source: 'Google LSA', leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', said: { message: 'Need a new roof' } } } }, () => false);
  const code = SA._lsaCode('LSA1');
  assert.deepStrictEqual(sent.map(x => x.to).filter(x => x !== '9015550111').sort(), ['9015550001', '9015550002'], 'Nick and Wesley get it, not the PM');
  assert.ok(sent.some(x => x.to === '9015550111' && /Reply YES/.test(x.body)), 'the customer gets the qualify text (LSAFLOW; held to 7 AM by custquiet in production)');
  sent.splice(0, sent.length, ...sent.filter(x => x.to !== '9015550111'));
  /* LSACALLLINK / LEADINFO (12/10): the Google link first, then their words, the source, "Listen / read all", the reply hint; LEADSADM (12/9): "Assign: reply <code> + number" */
  const LMAX = require(path.join(__dirname, '../../netlify/functions/_lib/leadinfo.js')).MAX, ownerText = sent.find(x => x.to === '9015550001').body;
  assert.ok(new RegExp('^GrayCo: Google LSA lead ' + code + ' from \\(901\\) 555-0111 Pat Smith\\. ▶ Google LSA: https://ads\\.google\\.com/localservices/leads\\n"Need a new roof"\\nGoogle LSA\\nListen / read all: crm\\.test/#leads&lead=LSA1 Reply GOOD ' + code + ' / BAD ' + code + '\\. Assign: reply ' + code + ' \\+ number — 1 = PM P\\. GOOD ' + code + ' Pat = PM Pat\\. SEND ' + code + ' Pat = Pat calls first\\. BAD \\+ why\\. NA = no answer\\.$').test(ownerText) && ownerText.length <= LMAX, ownerText);
  sent.length = 0;
  /* Wesley texts "bad spam call" (no code: the newest LSA lead sent to his phone) */
  let r = await SA.staffInbound('9015550002', 'Bad spam call', 'SM1');
  assert.ok(r && r.lsa === 'LSA1' && r.good === false && r.reason === 'spam call', JSON.stringify(r));
  assert.ok(decided[0].good === false && decided[0].reason === 'spam call' && decided[0].byEmail === 'wjohnson@grayco-cs.com');
  assert.ok(/marked BAD \(spam call\) — closed, no PM\. Dispute it in Google: https:\/\/ads\.google\.com\/localservices\/leads/.test(sent[0].body) && sent[0].to === '9015550002', 'he gets a confirmation with the Google link: ' + sent[0].body);
  assert.ok(/^https:\/\/ads\.google\.com\/localservices\//.test(decided[0].link), 'the To-Do gets the link');
  /* Nick texts "GOOD <code>" */
  sent.length = 0; t += 60000;
  r = await SA.staffInbound('9015550001', 'good ' + code, 'SM2');
  assert.ok(r && r.lsa === 'LSA1' && r.good === true && decided[1].good === true, JSON.stringify(r));
  /* the same message twice is handled once */
  r = await SA.staffInbound('9015550001', 'good ' + code, 'SM2');
  assert.ok(r && r.skipped === 'already handled');
  /* some other text from a staff phone is not an LSA answer */
  r = await SA.staffInbound('9015550001', 'on my way', 'SM3');
  assert.ok(!r || !r.lsa, 'not an LSA answer');
  /* after 72 h the code is gone */
  t += 73 * 3600e3;
  r = await SA.staffInbound('9015550002', 'GOOD', 'SM4');
  assert.ok(!r || !r.lsa, 'expired');
  /* a normal lead still goes the normal way */
  sent.length = 0; t = Date.parse('2026-10-28T15:00:00Z');
  await SA.leads([{ ...OWN, id: 'N1', key: 'N1', title: 'Kitchen', contact: { name: 'Al', phone: '9015550122' } }], { N1: { id: 'N1' } }, () => false);
  assert.ok(sent.length && /^GrayCo: new lead [A-Z0-9]{4} from \(901\) 555-0122 Al\./.test(sent[0].body), sent[0] && sent[0].body);   /* LEADTEXT */
  sent.length = 0;
  await SA.leads([{ ...OWN, id: 'W1', key: 'W1', title: 'Website', source: 'Website', websiteLead: true, contact: { name: 'Jo Web', phone: '9015550133' } }], { W1: { id: 'W1', websiteLead: true, leadExtra: { websiteForm: 'Contact' }, said: { message: 'Need gutters' } } }, () => false);
  { const st0 = sent.find(x => x.to !== '9015550133');
  assert.ok(/^GrayCo: GrayCo website lead [A-Z0-9]{4} from \(901\) 555-0133 Jo Web/.test(st0.body) && sent.filter(x => x.to === '9015550133').length === 1 && !sent.some(x => x.to === '9015550133' && /Reply YES/.test(x.body)), 'a website lead: the shape; the customer gets the website text (WEBTEXT), not the LSA "reply YES": ' + JSON.stringify(sent)); }
  sent.length = 0;
  await SA.leads([{ id: 'B1', key: 'B1', title: 'School reroof', source: 'BuildingConnected', type: 'bid', bidDue: '2026-11-20', contact: { name: 'GC', phone: '9015550144' } }], { B1: { id: 'B1' } }, () => false);
  assert.ok(!sent.some(x => /GOOD \+ PM name/.test(x.body)), 'a bid invite keeps the old path');
  /* ── LSAFLOW: the qualify text to the customer, their YES, the PM text ── */
  sent.length = 0; t = Date.parse('2026-10-28T15:00:00Z'); let verified = [];
  SA._D.lsaVerified = async id => { verified.push(id); return true; };
  await SA.leads([{ id: 'LSA2', key: 'LSA2', title: 'Water damage', source: 'Google LSA', contact: { name: 'Ann Lee', phone: '9015550144' } }], { LSA2: { id: 'LSA2', source: 'Google LSA', leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', service: 'Water damage' } } }, () => false);
  const ask = sent.find(x => x.to === '9015550144');
  assert.ok(ask && /^Hi Ann, this is GrayCo Construction Services\. We received your request through Google about water damage\. Reply YES/.test(ask.body), ask && ask.body);
  sent.length = 0;
  let c = await SA.lsaCustomer('9015550144', 'Yes please');
  assert.ok(c && c.lsaVerified === 'LSA2' && verified[0] === 'LSA2', JSON.stringify(c));
  assert.ok(sent.some(x => x.to === '9015550144' && /you're confirmed/.test(x.body)), 'the customer is thanked');
  assert.ok(!sent.some(x => x.to === '9015550001' || x.to === '9015550002') && c.told === 0, 'LEADQUEUE (owner 12/16): their YES is a qualify answer — on the lead only, no admin text');
  assert.strictEqual(await SA.lsaCustomer('9015550144', 'yes'), null, 'a second YES does nothing more');
  assert.strictEqual(await SA.lsaCustomer('9015550199', 'yes'), null, 'a stranger\'s YES is not an LSA answer');
  sent.length = 0;
  let pmr = await SA.lsaPmText({ id: 'LSA2', source: 'Google LSA', lsaCheck: 'good', contact: { name: 'Ann Lee', phone: '9015550144' } }, { assignee: 'Pat PM', assigneeEmail: 'pat@grayco-cs.com' });
  assert.ok(pmr && pmr.sent && /^Hi Ann, your GrayCo project manager is Pat PM — \(901\) 555-0003\. They will be calling you shortly\./.test(sent[0].body), sent[0] && sent[0].body);
  pmr = await SA.lsaPmText({ id: 'LSA2', source: 'Google LSA', lsaCheck: 'good', contact: { name: 'Ann Lee', phone: '9015550144' } }, { assignee: 'Pat PM', assigneeEmail: 'pat@grayco-cs.com' });
  assert.ok(pmr && pmr.skipped === 'already sent');
  pmr = await SA.lsaPmText({ id: 'LSA3', source: 'Google LSA', lsaCheck: 'bad', contact: { name: 'X', phone: '9015550155' } }, { assignee: 'Pat PM', assigneeEmail: 'pat@grayco-cs.com' });
  assert.ok(pmr && pmr.skipped === 'marked bad');
  pmr = await SA.lsaPmText({ id: 'N9', source: 'Website', contact: { name: 'X', phone: '9015550155' } }, { assignee: 'Pat PM' });
  assert.ok(pmr && pmr.sent, 'CUSTTEXT2: a website lead gets the GOOD text too');   /* was: not an LSA lead → nothing */
  /* ── LSAPM: "GOOD, PM is Pat" assigns the PM · LSANA: "no answer" keeps it open ── */
  decided.length = 0; sent.length = 0; t = Date.parse('2026-10-28T15:00:00Z');
  await SA.leads([{ id: 'LSA5', key: 'LSA5', title: 'Fire damage', source: 'Google LSA', contact: { name: 'Bo Roe', phone: '9015550166' } }], { LSA5: { id: 'LSA5', source: 'Google LSA', leadExtra: { lsaCheck: 'pending' } } }, () => false);
  let g = await SA.staffInbound('9015550002', 'Good, PM is Pat', 'SM10');
  assert.ok(g && g.good && g.pm === 'Pat PM' && decided[0].pm && decided[0].pm.email === 'pat@grayco-cs.com', JSON.stringify(g));
  assert.ok(sent.some(x => x.to === '9015550002' && /PM Pat PM assigned/.test(x.body)), 'Wesley is told the PM is set');
  g = await SA.staffInbound('9015550002', 'good zed', 'SM11');
  /* LEADWATCH (owner 11/19): an owner's GOOD with no PM named → the suggested PM is that owner himself */
  assert.ok(g && g.good && g.pm === 'Wesley Johnson' && g.notes === 'zed' && sent.some(x => x.to === '9015550002' && /it's yours \(you answered it\)/.test(x.body)), JSON.stringify(g));
  let na = await SA.staffInbound('9015550001', 'no answer', 'SM12');
  assert.ok(na && na.noAnswer && decided.slice(-1)[0].noAnswer === true && sent.some(x => x.to === '9015550001' && /NO ANSWER — kept open/.test(x.body)), JSON.stringify(na));
  na = await SA.staffInbound('9015550001', 'NA', 'SM13');
  assert.ok(na && na.noAnswer, 'NA works too');
  /* ── LSAMSG: a text from the LSA lead → the admins' cells, answerable from the cell ── */
  sent.length = 0; t += 5 * 60000;
  const it = await SA.inboundText({ ph: '9015550166', body: 'What time can you come?', who: { kind: 'lead', name: 'Bo Roe' }, pid: '' });
  assert.ok(it && it.sent === 2 && sent.every(x => /^GrayCo: LSA lead .* Bo Roe \(901\) 555-0166 texted: "What time can you come\?"/.test(x.body) || /LSA lead/.test(x.body)), JSON.stringify(sent));
  sent.length = 0;
  const rr = await SA.staffInbound('9015550002', 'Tomorrow at 10 works', 'SM20');
  assert.ok(rr && rr.replied && rr.to === '9015550166' && sent.some(x => x.to === '9015550166' && /Tomorrow at 10 works/.test(x.body)), JSON.stringify(rr));
  sent.length = 0; t += 60000;
  const np = await SA.staffInbound('9015550002', 'No problem, see you then', 'SM21');
  assert.ok(np && np.replied && !np.lsa && sent.some(x => x.to === '9015550166'), 'a "No problem…" reply goes to the customer, it is not BAD: ' + JSON.stringify(np));
  const WI = require(path.join(__dirname, '../../netlify/functions/website-intake.js'))._lib;
  assert.strictEqual(WI.lsaLinkOf('<a href="https://ads.google.com/localservices/lead/123456?hl=en&amp;x=1">View lead</a> https://support.google.com/localservices'), 'https://ads.google.com/localservices/lead/123456?hl=en&x=1');
  assert.strictEqual(WI.lsaLinkOf('no link here'), '');
  /* LSANAME: just the PM's name = GOOD + that PM */
  decided.length = 0; sent.length = 0; t += 60000;
  await SA.leads([{ id: 'LSA7', key: 'LSA7', title: 'Storm', source: 'Google LSA', contact: { name: 'Cy Doe', phone: '9015550177' } }], { LSA7: { id: 'LSA7', source: 'Google LSA', leadExtra: { lsaCheck: 'pending' } } }, () => false);
  const pn = await SA.staffInbound('9015550001', 'Pat', 'SM30');
  assert.ok(pn && pn.good && pn.pm === 'Pat PM' && decided[0].leadId === 'LSA7', JSON.stringify(pn));
  const nn = await SA.staffInbound('9015550001', 'Pat will call you', 'SM31');
  assert.ok(!nn || !nn.lsa, 'a sentence is not a PM name');
  /* LSANOTES: the rest of the text is a note */
  decided.length = 0; t += 60000;
  await SA.leads([{ id: 'LSA8', key: 'LSA8', title: 'Roof', source: 'Google LSA', contact: { name: 'Di Ray', phone: '9015550188' } }], { LSA8: { id: 'LSA8', source: 'Google LSA', leadExtra: { lsaCheck: 'pending' } } }, () => false);
  let nt = await SA.staffInbound('9015550002', 'GOOD Pat roof is 20 years old', 'SM40');
  assert.ok(nt && nt.pm === 'Pat PM' && nt.notes === 'roof is 20 years old' && decided[0].notes === 'roof is 20 years old', JSON.stringify(nt));
  nt = await SA.staffInbound('9015550002', 'no answer left a voicemail', 'SM41');
  assert.ok(nt && nt.noAnswer && decided[1].notes === 'left a voicemail', JSON.stringify(decided[1]));
  nt = await SA.staffInbound('9015550002', 'bad wanted a free inspection only', 'SM42');
  assert.ok(nt && nt.good === false && decided[2].notes === 'wanted a free inspection only', JSON.stringify(decided[2]));
  /* ── LSASEND: "SEND Pat" → Pat's text; Pat's GOOD / BAD ── */
  const sends = [];
  SA._D.lsaSend = async d => { sends.push(d); return { inbox: true }; };
  decided.length = 0; sent.length = 0; t += 60000;
  await SA.leads([{ id: 'LSA9', key: 'LSA9', title: 'Leak', source: 'Google LSA', contact: { name: 'Ed Fox', phone: '9015550199' } }], { LSA9: { id: 'LSA9', source: 'Google LSA', leadExtra: { lsaCheck: 'pending', said: { message: 'Ceiling stain in hallway' } } } }, () => false);
  sent.length = 0;
  let sd = await SA.staffInbound('9015550002', 'send lead to Pat call after 3', 'SM50');
  assert.ok(sd && sd.sent === 'Pat PM' && sends[0].pm.email === 'pat@grayco-cs.com' && sends[0].notes === 'call after 3', JSON.stringify(sd));
  const pmMsg = sent.find(x => x.to === '9015550003');
  assert.ok(pmMsg && /sent to you by Wesley: \(901\) 555-0199 Ed Fox says "Ceiling stain in hallway" Note: call after 3\. Call them, then reply GOOD [A-Z0-9]{4}, BAD [A-Z0-9]{4} \+ why, or NA/.test(pmMsg.body), pmMsg && pmMsg.body);
  assert.ok(sent.some(x => x.to === '9015550002' && /sent to Pat PM \(texted\)/.test(x.body)), 'Wesley is told');
  /* LSAFLOW2: Pat says BAD → BAD now: Pat gets the Google dispute link, Nick and Wesley the same link, the office a To-Do (no approval step) */
  sent.length = 0;
  let pb = await SA.staffInbound('9015550003', 'bad just wanted a price for insurance', 'SM51');
  const c9 = SA._lsaCode('LSA9');
  assert.ok(pb && pb.byPm && pb.pmBad === 'just wanted a price for insurance' && decided[0].good === false && decided[0].reason === 'just wanted a price for insurance' && decided[0].byEmail === 'pat@grayco-cs.com' && decided[0].noTodo, JSON.stringify(pb));
  assert.ok(sent.some(x => x.to === '9015550003' && /marked BAD \(just wanted a price for insurance\)\. Dispute it in Google, pick the reason: https:\/\/ads\.google\.com\/localservices\/leads/.test(x.body)), 'Pat gets the dispute link');
  /* LEADWATCH (owner 11/19): the dispute ladder — the PM first (he has it), then 1 hour apart the office, marketing, the owners (nobody in office /
     marketing here → the owners at the first step after the hour); the owners are not texted at once any more */
  assert.ok(!sent.some(x => x.to === '9015550001' || x.to === '9015550002'), 'the owners are not texted at once: ' + JSON.stringify(sent));
  { const t0 = t; t += 30 * 60000; let es = await SA.lsaEscTick(); assert.ok(!es.sent.length, 'nothing before the hour: ' + JSON.stringify(es));
    t = t0 + 61 * 60000; es = await SA.lsaEscTick();
    /* OWNWEEK (owner 12/9: the dispute ladder → in-CRM only): BEFORE Nick and Wesley were texted the link; AFTER one office To-Do carries it, nobody is texted */
    const esT = tasks.find(k => k.id === 'LSAESC_bad_LSA9') || {};
    assert.ok(!sent.some(x => x.to === '9015550001' || x.to === '9015550002') && new RegExp('Dispute BAD lead ' + c9).test(esT.label || '') && /just wanted a price for insurance/.test(esT.note || '') && /https:\/\/ads\.google\.com\/localservices\/leads/.test(esT.note || ''), 'an hour later: the office To-Do with the reason and the Google link, no text to the owners: ' + JSON.stringify({ sent, tasks }));
    t = t0 + 60000; }
  assert.ok(tasks.filter(k => /^LSADISPUTE_/.test(k.id)).length === 1 && tasks[0].id === 'LSADISPUTE_LSA9' && /^⚖️ Bad lead per Pat PM — confirm and dispute by \d+\/\d+, \d+:\d\d [AP]M: Ed Fox/.test(tasks[0].label), JSON.stringify(tasks));
  assert.ok(!sent.some(x => x.to === '9015550199'), 'nothing to the customer');
  /* Wesley disputed it in Google → "DISPUTED <code>" closes it for everyone */
  sent.length = 0;
  let wb = await SA.staffInbound('9015550002', 'Disputed ' + c9, 'SM52');
  assert.ok(wb && wb.lsa === 'LSA9' && wb.disputed === true && disputes[0].leadId === 'LSA9' && closedT.some(c => c.ids.includes('LSADISPUTE_LSA9') && c.ids.includes('LSA25_LSA9')), JSON.stringify({ wb, closedT }));
  assert.ok(sent.length === 1 && sent[0].to === '9015550002' && /disputed in Google — closed for everyone/.test(sent[0].body), JSON.stringify(sent));
  /* another lead: Pat says GOOD → his, admins told */
  decided.length = 0; sent.length = 0; t += 60000;
  await SA.leads([{ id: 'LSA10', key: 'LSA10', title: 'Roof', source: 'Google LSA', contact: { name: 'Fay Gee', phone: '9015550200' } }], { LSA10: { id: 'LSA10', source: 'Google LSA', leadExtra: { lsaCheck: 'pending' } } }, () => false);
  await SA.staffInbound('9015550001', 'SEND Pat', 'SM53');
  sent.length = 0;
  let pg = await SA.staffInbound('9015550003', 'good 2 story house needs full roof', 'SM54');
  assert.ok(pg && pg.byPm && pg.good && decided[0].pm.email === 'pat@grayco-cs.com' && decided[0].keepPm && decided[0].notes === '2 story house needs full roof', JSON.stringify(pg));
  assert.ok(['nthomas@grayco-cs.com', 'wjohnson@grayco-cs.com'].every(e => belled(e, /Pat PM says GOOD/)) && !sent.some(x => /Pat PM says GOOD/.test(x.body)), 'the admins see it in the 🔔 (TEXTDIET 12/16), no text: ' + JSON.stringify(sent));
  /* a PM cannot SEND */
  const ps = await SA.staffInbound('9015550003', 'send to Mo', 'SM55');
  assert.ok(!ps || !ps.sent, 'a PM cannot send leads');
  /* PMSAID / PMCHANGE */
  decided.length = 0; sent.length = 0; t += 60000;
  await SA.leads([{ id: 'LSA11', key: 'LSA11', title: 'Roof', source: 'Google LSA', contact: { name: 'Gil Hu', phone: '9015550211' } }], { LSA11: { id: 'LSA11', source: 'Google LSA', leadExtra: { lsaCheck: 'pending' } } }, () => false);
  let ws = await SA.staffInbound('9015550001', 'Good Wesley is pm', 'SM60');
  assert.ok(ws && ws.pm === 'Wesley Johnson' && !ws.notes, 'no "is pm" note: ' + JSON.stringify(ws));
  await SA.leads([{ id: 'LSA12', key: 'LSA12', title: 'Roof', source: 'Google LSA', contact: { name: 'Hal Ive', phone: '9015550212' } }], { LSA12: { id: 'LSA12', source: 'Google LSA', leadExtra: { lsaCheck: 'pending' } } }, () => false);
  ws = await SA.staffInbound('9015550001', 'Wesley is pm', 'SM61');
  assert.ok(ws && ws.good && ws.pm === 'Wesley Johnson', '"Wesley is pm" = GOOD + Wesley: ' + JSON.stringify(ws));
  sent.length = 0;
  let ch = await SA.lsaPmText({ id: 'LSA12', source: 'Google LSA', lsaCheck: 'good', contact: { name: 'Hal Ive', phone: '9015550212' } }, { assignee: 'Wesley Johnson', assigneeEmail: 'wjohnson@grayco-cs.com' });
  assert.ok(ch && ch.sent && /project manager is Wesley Johnson/.test(sent[0].body));
  ch = await SA.lsaPmText({ id: 'LSA12', source: 'Google LSA', lsaCheck: 'good', contact: { name: 'Hal Ive', phone: '9015550212' } }, { assignee: 'Pat PM', assigneeEmail: 'pat@grayco-cs.com' });
  assert.ok(ch && ch.sent && /project manager is now Pat PM — \(901\) 555-0003/.test(sent[1].body), sent[1] && sent[1].body);
  ch = await SA.lsaPmText({ id: 'LSA12', source: 'Google LSA', lsaCheck: 'good', contact: { name: 'Hal Ive', phone: '9015550212' } }, { assignee: 'Pat PM', assigneeEmail: 'pat@grayco-cs.com' });
  assert.ok(ch && ch.skipped, 'the same PM again: nothing');
  /* LEADNUM: lead texts from the main number; other alerts from TWILIO_FROM_ALERTS */
  process.env.TWILIO_FROM_ALERTS = '+19015550888';
  const sentFrom = []; const send0 = SA._D.send; SA._D.send = async (to, body, from) => { sentFrom.push({ to, body, from }); return { ok: true }; };
  t = Date.parse('2026-10-28T15:00:00Z') + 9e6;
  await SA.leads([{ ...OWN, id: 'N55', key: 'N55', title: 'Kitchen', contact: { name: 'Lu', phone: '9015550255' } }], { N55: { id: 'N55' } }, () => false);
  await SA.notify({ type: 'missed', text: 'missed call from Mo', link: 'https://crm.test', only: ['nthomas@grayco-cs.com'], thread: 'p:9015550266' });
  assert.ok(sentFrom.filter(x => /new lead/.test(x.body)).every(x => x.from === '+19015550999') && sentFrom.some(x => /missed call/.test(x.body) && x.from === '+19015550888'), JSON.stringify(sentFrom.map(x => [x.from, x.body.slice(0, 30)])));
  SA._D.send = send0; delete process.env.TWILIO_FROM_ALERTS;
  /* JOBNOTE: "S251 note" → the job's notes */
  const notes = []; SA._D.jobs = async () => ({ projects: [{ id: 'P1', name: 'Smith Roof', autoPO: 'S251', pm: 'Pat PM' }, { id: 'P2', name: 'Jones Bath', autoPO: 'B300', pm: 'Mo Mit' }], gc_deleted_projects: [] });
  SA._D.textNote = async row => { notes.push(row); return true; };
  sent.length = 0; t += 60000;
  let jn = await SA.staffInbound('9015550002', 'S251 dumpster pulled, final walk Friday', 'SM70');
  assert.ok(jn && jn.jobNote === 'added' && notes[0].pid === 'P1' && notes[0].text === 'dumpster pulled, final walk Friday' && sent.some(x => /added to S251 Smith Roof notes/.test(x.body)), JSON.stringify(jn));
  jn = await SA.staffInbound('9015550002', '#b300: tile delivered', 'SM71');
  assert.ok(jn && jn.jobNote === 'added' && notes[1].pid === 'P2' && notes[1].text === 'tile delivered', 'an admin: any job');
  jn = await SA.staffInbound('9015550003', 'B300 not mine', 'SM72');
  assert.ok(jn && jn.jobNote === 'not yours' && notes.length === 2, 'a PM: only his own jobs');
  jn = await SA.staffInbound('9015550003', 'S251 shingles on site', 'SM73');
  assert.ok(jn && jn.jobNote === 'added', 'Pat on his own job');
  jn = await SA.staffInbound('9015550002', 'X999 not a job', 'SM74');
  assert.ok(!jn || !jn.jobNote, 'no such PO: not a job note');
  const users0 = SA._D.people; SA._D.people = async () => ({ users: USERS.concat([{ name: 'Ray Super', email: 'ray@grayco-cs.com', role: 'Superintendent', cell: '9015550222', active: true }]), staff: [] });
  const jd = await SA._D.jobs(); SA._D.jobs = async () => ({ projects: jd.projects.concat([{ id: 'P3', name: 'Lee Deck', autoPO: 'D410', superintendent: 'Ray Super' }]), gc_deleted_projects: [] });
  jn = await SA.staffInbound('9015550222', 'D410 railing installed', 'SM75');
  assert.ok(jn && jn.jobNote === 'added' && notes.slice(-1)[0].pid === 'P3', 'a staff cell not on the alert list can add a job note: ' + JSON.stringify(jn));
  jn = await SA.staffInbound('9015550222', 'hello there', 'SM76');
  assert.strictEqual(jn, null, 'anything else from him goes the normal way');
  SA._D.people = users0;
  /* HOWTO: after 30 days the how-to tail is gone */
  sent.length = 0; t += 31 * 864e5;
  await SA.leads([{ ...OWN, id: 'N77', key: 'N77', title: 'Gutters', contact: { name: 'Ty', phone: '9015550277' } }], { N77: { id: 'N77' } }, () => false);
  const old = sent.find(x => x.to === '9015550002');
  assert.ok(old && /^GrayCo: new lead [A-Z0-9]{4} from \(901\) 555-0277 Ty\.\n[^\n]*\nListen \/ read all: crm\.test\/#leads&lead=N77 Reply GOOD ([A-Z0-9]{4}) \/ BAD \1\. Assign: reply \1 \+ number — 1 = PM P\.$/.test(old.body), 'no how-to after a month: ' + (old && old.body));
  /* LSACALL: an LSA phone call to the office */
  sent.length = 0;
  await SA.leads([{ id: 'C1', key: 'C1', title: 'Phone call — (901) 555-0288', source: 'CallRail — Google Local Services', contact: { name: 'Caller', phone: '9015550288' } }], { C1: { id: 'C1', leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaCall: true } } }, () => false);
  assert.ok(sent.some(x => x.to === '9015550002' && /^GrayCo: Google LSA call to the office [A-Z0-9]{4} from \(901\) 555-0288 Caller\. Missed it\? Call them back from your cell\./.test(x.body)), 'an LSA call (office check only while open) → texted: ' + JSON.stringify(sent));
  console.log('LSATEXT tests: all passed');
})().catch(e => { console.error(e); process.exit(1); });
