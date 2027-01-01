// test_LSASENDNOPH_fn.mjs [worktree] — patch LSASENDNOPH (owner 12/28, 2:17 PM, on a five-day-old Google lead with no number): "Need to send
// these directly to the PM easier, should be able to send these still without phone, Google should be giving us these phones" and "I do need a
// phone number from Google, but if there isn't one it auto sends to marketing to mark as bad lead no phone number, recording needs to be
// available to hear too, all jobs that do not get assigned in 24 hours from Google LSA get sent back to admin to qualify or send to PM".
// Server only, everything mocked (lib/lsaworld.mjs). Made-up people, numbers and links.
import * as X from './lib/lsaworld.mjs';
const { require, path, SRC, W, cnt, ok, EM, SMS, PUSH, MAIL, setKv, getKv, SA, setT, clock, O1, PMC, world, iso, H, CALL, lsaLead, stampBy, inbox, item, toPh, tasks, bells, api, alerts, tick, ticks, pmTexts, cards, waiting, REC, IB } = X;
const PL = require(path.join(SRC, '_lib/pmlsa.js')), CR = require(path.join(SRC, 'call-recording.js')), RA = require(path.join(SRC, '_lib/roleassign.js')), RC = require(path.join(SRC, '_lib/lsarec.js'));
RC._D.kvGet = async k => getKv(k); RC.twilioAudio = async () => ({ ok: true, mime: 'audio/mpeg', buf: Buffer.from('made-up sound') });
const NUM = '(901) 555-7044', N10 = '9015557044', MIN = 60e3, clone = v => JSON.parse(JSON.stringify(v));
const crmOf = (id, o) => Object.assign({}, lsaLead(id, o), { id: 'LEADIN-' + id.slice(3), inboxId: id, name: 'Google LSA caller', stage: 'New Lead' });
/* leads that came in at their own time */
const at = (ms, o) => { const l = lsaLead('LI-zz'); return Object.assign({}, { receivedAt: iso(ms), leadExtra: Object.assign({}, l.leadExtra, { lsaCallAt: iso(ms), receivedAt: iso(ms) }, (o || {}).ex || {}) }, Object.assign({}, o, { ex: undefined })); };
async function start(list, now){ world(); setT(now == null ? CALL : now); setKv('gc_lead_inbox', list.map(([id, o]) => lsaLead(id, o))); setKv('leads', list.map(([id, o]) => crmOf(id, o))); setKv('gc_lsa_open', { since: iso(CALL - 60 * 24 * H) }); await alerts(); }
const send = (b, tok) => api(tok || 'tok-o1', 'POST', { sendpm: '1' }, b);
const noph = () => tasks().filter(t => /^LSANOPH_/.test(t.id || '')), openNoph = () => noph().filter(t => !t.done);
const ownText = b => SA.staffInbound(O1, b, 'SMx' + Math.random().toString(36).slice(2));
async function texted(id, o){ await SA._D.kvCas(SA.SKEY, v => { const st = v && typeof v === 'object' ? v : {}; st.lsa = st.lsa || {}; st.lsa[O1] = [Object.assign({ leadId: id, code: SA._lsaCode(id), name: 'Google caller', phone: '', isLsa: true, at: iso(clock()), menu: [] }, o || {})]; return st; }); return SA._lsaCode(id); }
const NOPHTXT = /^GrayCo: Ann assigned you a Google lead: 12\/16, 1:47.PM · Roofing — roof repair · no number yet, tap to hear the call: https:\/\/ads\.google\.com\/localservices\/leads\S* · CRM: https:\/\/crm\.grayco-cs\.com\/#leads&lead=LEADIN-\S+$/;
const rec = (tok, qs) => CR.handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + tok, origin: 'https://crm.grayco-cs.com' }, queryStringParameters: qs }).then(r => Object.assign(JSON.parse(r.body), { __code: r.statusCode }));

let r, code, id;
console.log('1. he sends a Google lead that has no number: it goes');
await start([['LI-s1']]); r = await send({ leadId: 'LEADIN-s1', to: EM.pm });
ok(r.ok && !r.needPhone, 'lead page → Send to Sam: sent, no question', r.error);
ok(item('LI-s1').pm === 'Sam Pmtest', 'the lead is his'); ok(pmTexts().length === 1 && NOPHTXT.test(pmTexts()[0]), 'his one text: when, what, no number yet, hear the call, the CRM', pmTexts());
ok(r.sms === 'sent' && /text sent/.test(r.say), 'and it says "text sent"', r.say);
await start([['LI-s2']]); r = await api('tok-off', 'POST', { sendpm: '1' }, { leadId: 'LEADIN-s2', to: EM.apm }); ok(r.ok && item('LI-s2').pm === 'Abby Apm' && r.sms === 'nocell', 'the office gives one to an assistant PM (no cell on file: it says so)', r);
await start([['LI-s3']]); r = await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-s3', pmEmail: EM.pm }); ok(r.ok && item('LI-s3').pm === 'Sam Pmtest' && pmTexts().length === 1 && NOPHTXT.test(pmTexts()[0]), 'Google calls → Send to PM: the same', { r, t: pmTexts() });
await start([['LI-s4']]); code = await texted('LI-s4'); SMS.length = 0; await ownText('GOOD ' + code + ' Sam'); ok(item('LI-s4').pm === 'Sam Pmtest' && pmTexts().length === 1 && !toPh(O1).some(x => /not sent|no phone number, so/i.test(x.Body)), 'a text "GOOD <code> Sam"', SMS.map(x => x.Body));
await start([['LI-s5']]); code = await texted('LI-s5', { menu: [{ n: 1, name: 'Sam Pmtest', email: EM.pm, field: 'pm', t: 'PM S' }] }); SMS.length = 0; await ownText(code + ' 1'); ok(item('LI-s5').pm === 'Sam Pmtest' && pmTexts().length === 1, 'a text "<code> 1"', SMS.map(x => x.Body));
await start([['LI-s6', stampBy('Ann Owner', EM.o1, 'admin', CALL)]]); await X.BI._lib.alertsApi().notifyAssigned(Object.assign({}, item('LI-s6'), { id: 'LEADIN-s6' }), { by: EM.o1, byName: 'Ann Owner', manual: true }); ok(pmTexts().length === 1 && NOPHTXT.test(pmTexts()[0]), 'the Leads list / assign menu', pmTexts());
await start([['LI-s7']]); r = await send({ leadId: 'LEADIN-s7', to: EM.pm, phone: '901-555-7044' }); ok(r.ok && PL.phoneOf(item('LI-s7')) === N10 && pmTexts()[0].indexOf(NUM) > 0, 'a number typed with it is saved first and is in the text', pmTexts());
await start([['LI-s8']]); r = await send({ leadId: 'LEADIN-s8', to: EM.pm, phone: '555-01' }); ok(!r.ok && !item('LI-s8').pm && /10-digit/.test(r.error) && !pmTexts().length, 'half a number typed: it asks for all ten digits, nothing sent', r);
await start([['LI-s9']]); const two = await Promise.all([send({ leadId: 'LEADIN-s9', to: EM.pm, once: true }), send({ leadId: 'LEADIN-s9', to: EM.pm, once: true })]); const tr = (getKv('gc_lead_trail') || []).filter(e => e.kind === 'sent');
ok(two.every(x => x.ok) && pmTexts().length === 1 && tr.length === 1 && two[0].sid === two[1].sid, 'a double tap sends once (one text, one line in the trail)', { n: pmTexts().length, tr: tr.length });
await start([['LI-sa']]); r = await send({ leadId: 'LEADIN-sa', to: EM.est }); ok(!r.ok && !item('LI-sa').estimator && !SMS.length, 'an estimator is never given a Google lead', r);
ok(!(await SA.lsaPms()).some(p => p.email === EM.est || p.email === EM.sup) && [EM.pm, EM.apm, EM.o1].every(e => X.require(path.join(SRC, '_lib/smsalert.js')) && true), 'who is offered: no estimator, no superintendent', (await SA.lsaPms()).map(p => p.name));
{ const l = (await SA.lsaPms()).map(p => p.email); ok([EM.pm, EM.pm2, EM.apm, EM.o1, EM.o2].every(e => l.includes(e)), 'who is offered: PMs, assistant PMs, the admins', l); }
r = await api('tok-pm', 'POST', { sendpm: '1' }, { leadId: 'LEADIN-sa', to: EM.pm2 }); ok(!r.ok && r.__code === 403, 'a PM cannot give leads away'); r = await api('tok-mm', 'POST', { sendpm: '1' }, { leadId: 'LEADIN-sa', to: EM.pm }); ok(!r.ok && !item('LI-sa').pm, 'the Marketing Manager neither', r);
world(); setT(CALL); setKv('leads', [{ id: 'L-com', name: 'Demo Clubhouse', leadKind: 'Commercial', stage: 'New Lead', contact: { name: 'Cora Comm', phone: '9015557011' }, createdAt: iso(CALL) }]); await alerts(); r = await send({ leadId: 'L-com', to: EM.est }); ok(r.ok && r.role === 'estimator', 'a commercial lead still goes to the estimator', r.error);
await start([['LI-sb']], Date.parse('2026-12-17T03:30:00Z')); r = await send({ leadId: 'LEADIN-sb', to: EM.pm }); ok(r.ok && r.sms === 'held' && /7:00 AM/.test(r.say) && !pmTexts().length, 'at 9:30 PM: the text waits for 7 AM', r);

console.log('2. undo');
r = await api('tok-o1', 'POST', { sendpm: '1', undo: '1' }, { sid: r.sid }); ok(r.ok && r.textGone === false && !item('LI-sb').pm && !item('LI-sb').pmEmail, 'undo before 7 AM: off the lead, the text will not go', r);
await ticks(Date.parse('2026-12-17T12:50:00Z'), Date.parse('2026-12-17T14:00:00Z')); ok(!pmTexts().length, 'and at 7 AM it does not go', pmTexts());
await start([['LI-u1']]); r = await send({ leadId: 'LEADIN-u1', to: EM.pm }); const sid = r.sid; r = await api('tok-pm', 'POST', { sendpm: '1', undo: '1' }, { sid }); ok(!r.ok && item('LI-u1').pm === 'Sam Pmtest', 'only an admin or the office undoes');
r = await api('tok-o1', 'POST', { sendpm: '1', undo: '1' }, { sid }); ok(r.ok && r.textGone === true && /already/.test(r.say) && !item('LI-u1').pm, 'undo after the text went: off the lead, and it says the text has gone', r);
r = await send({ leadId: 'LEADIN-u1', to: EM.pm }); ok(r.ok && pmTexts().length === 1, 'given to him again: no second text for the same lead', pmTexts().length);
r = await api('tok-o1', 'POST', { sendpm: '1', undo: '1' }, { sid }); ok(!r.ok && item('LI-u1').pm === 'Sam Pmtest', 'an old undo does nothing to the new send', r);

console.log('3. the number arrives later');
await start([['LI-n1']]); await send({ leadId: 'LEADIN-n1', to: EM.pm }); PUSH.length = 0; r = await api('tok-off', 'POST', { lsaphone: '1' }, { leadId: 'LI-n1', phone: N10 });
ok(r.ok && pmTexts().length === 1 && PUSH.filter(p => /Phone number added for your Google lead/.test(p.title) && p.to.includes(EM.pm)).length === 1, 'typed by the office: an app notice to Sam, no second text', { t: pmTexts().length, PUSH });
await tick(); await tick(); ok(PUSH.filter(p => /Phone number added/.test(p.title)).length === 1 && bells(EM.pm).filter(b => /Phone number added/.test(b.title)).length === 1, 'once');
await start([['LI-n2']]); await send({ leadId: 'LEADIN-n2', to: EM.pm }); PUSH.length = 0; { const l = getKv('gc_lead_inbox'); l[0].contact.phone = N10; setKv('gc_lead_inbox', l); } setT(CALL + 10 * MIN); await tick();
ok(PUSH.filter(p => /Phone number added/.test(p.title)).length === 1 && pmTexts().length === 1, 'found by the call log / Google: the same', PUSH.map(p => p.title));
await start([['LI-n3']]); await send({ leadId: 'LEADIN-n3', to: EM.pm }); PUSH.length = 0; r = await api('tok-pm', 'POST', { lsaphone: '1' }, { leadId: 'LI-n3', phone: N10 }); ok(r.ok && PL.phoneOf(item('LI-n3')) === N10 && !PUSH.some(p => /Phone number added/.test(p.title)), 'the PM who has it may add it himself (no notice to himself)', r);
await start([['LI-n4']]); r = await api('tok-pm2', 'POST', { lsaphone: '1' }, { leadId: 'LI-n4', phone: N10 }); ok(!r.ok && r.__code === 403, 'a PM who does not have the lead: no');

console.log('4. no number after 30 minutes → Marketing, by itself');
await start([['LI-m1']]); setT(CALL + 20 * MIN); await tick(); ok(!noph().length, 'after 20 minutes: not yet', noph());
setT(CALL + 31 * MIN); await Promise.all([PL.sweep(inbox(), {}), PL.sweep(inbox(), {})]); await tick(); await tick();
ok(noph().length === 1 && /No phone number: mark it bad in Google/.test(noph()[0].label) && noph()[0].assignees.includes(EM.mm) && noph()[0].forRole === 'marketing', 'after 30 minutes: one to-do for the Marketing Manager', noph());
ok(!toPh(X.MMC).length, 'in the app only, no text'); ok(/^📵 No phone number/.test((item('LI-m1').noPhone || {}).label), 'the lead says so', item('LI-m1').noPhone);
{ const b = clone(inbox())[0]; ok(!b.pm && !b.pmEmail && b.status !== 'archived', 'nobody was put on the lead'); }
r = await api('tok-mm', 'POST', { lsanoph: '1' }, { leadId: 'LI-m1', op: 'bad' }); ok(r.ok && item('LI-m1').lsaCheck === 'bad' && item('LI-m1').lsaReason === 'no phone number' && !openNoph().length, 'he marks it bad: closed with the reason "no phone number"', { r, x: item('LI-m1') });
{ const l = getKv('leads')[0]; ok(l && l.stage === 'Lost' && /no phone number/.test(l.lostReason) && !l.deleted, 'the lead on the Leads list too — kept, not deleted', l); }
{ const F = require(path.join(SRC, '_lib/mktmath.js')); const l = getKv('leads')[0]; ok(F.lsaMark ? F.lsaMark(l) === 'bad' : l.lsaCheck === 'bad', 'counted as bad in the Google figures'); }
ok(!SMS.length && !MAIL.length, 'nobody is texted or mailed for it', { SMS, MAIL }); r = await api('tok-mm', 'POST', { lsanoph: '1' }, { leadId: 'LI-m1', op: 'undo' }); ok(r.ok && !/bad/.test(item('LI-m1').lsaCheck) && openNoph().length === 1 && noph().length === 1 && getKv('leads')[0].stage === 'New Lead', 'undo brings it back, still one to-do', { r, l: getKv('leads')[0].stage, n: noph().length });
r = await api('tok-mm', 'POST', { lsaphone: '1' }, { leadId: 'LI-m1', phone: N10 }); ok(r.ok && !openNoph().length && !item('LI-m1').noPhone && !item('LI-m1').pm, '"Found the number": saved, a normal lead that needs assigning', r);
for (const [tok, w] of [['tok-pm', 'a PM'], ['tok-est', 'an estimator'], ['tok-sup', 'a superintendent'], ['tok-fld', 'field']]) { r = await api(tok, 'POST', { lsanoph: '1' }, { leadId: 'LI-m1', op: 'bad' }); ok(r.__code === 403, w + ' cannot mark it'); }
{ const q = require(path.join(SRC, '_lib/mm.js')).myTasks(getKv('gc_office_tasks'), EM.mm, true).find(y => /LI-m1$/.test(y.id)); ok(q && /^https:\/\/ads\.google\.com\//.test(q.link), 'his card opens this lead in Google', q); }
r = await api('tok-mm', 'POST', { lsamark: '1' }, { leadId: 'LI-m1', verdict: 'bad' }); ok(r.__code === 400, 'his own "not a good lead" needs a reason (owner 12/28: he qualifies Google leads)', r);
{ await start([['LI-j1'], ['LI-j2', { contact: { name: 'Zelda Quixote', phone: N10 } }]]); await send({ leadId: 'LEADIN-j1', to: EM.pm }); await send({ leadId: 'LEADIN-j2', to: EM.pm }); { const l = getKv('gc_lead_inbox'); l.find(y => y.id === 'LI-j1').contact.phone = '9015557055'; setKv('gc_lead_inbox', l); } setT(CALL + 5 * MIN); await tick(); const n = pmTexts().length;
  r = await SA.jobReady('LEADIN-j1', 'P1'); ok(pmTexts().length === n, 'the number came and the lead became a job: still one text for it', { r, t: pmTexts() }); r = await SA.jobReady('LEADIN-j2', 'P2'); ok(pmTexts().length === n, 'a lead that had its number: the same', r); }
await start([['LI-m2']]); { const l = getKv('gc_lead_inbox'); l[0].contact.phone = N10; setKv('gc_lead_inbox', l); } setT(CALL + 40 * MIN); await tick(); ok(!noph().length, 'the number came in time: nothing goes to Marketing');
await start([['LI-m3']]); setT(CALL + 31 * MIN); await tick(); { const l = getKv('gc_lead_inbox'); l[0].contact.phone = N10; setKv('gc_lead_inbox', l); } setT(CALL + 41 * MIN); await tick(); ok(noph().length === 1 && !openNoph().length, 'the number came later: his to-do closes by itself', noph());
await start([['LI-m4']]); await send({ leadId: 'LEADIN-m4', to: EM.pm }); setT(CALL + 40 * MIN); await tick(); ok(!openNoph().length, 'an admin sent it first: nothing goes to Marketing', noph());
await start([['LI-m5']]); setT(CALL + 31 * MIN); await tick(); await send({ leadId: 'LEADIN-m5', to: EM.pm }); ok(noph().length === 1 && !openNoph().length, 'an admin sends it while Marketing has it: Marketing\'s to-do closes', noph());
await start([['LI-m6']]); setT(CALL + 31 * MIN); await tick(); { const l = getKv('leads'); Object.assign(l[0], stampBy('Ann Owner', EM.o1, 'admin', clock())); setKv('leads', l); } await tick(); ok(!openNoph().length, 'given on the Leads list: closes at the next check', noph());
W.mm = false; await start([['LI-m7']]); setT(CALL + 31 * MIN); await tick(); ok(openNoph().length === 1 && openNoph()[0].assignees.join() === 'office', 'nobody is Marketing Manager: the office has it', noph()); W.mm = true;

console.log('5. nobody took it in 24 hours → back to the admins');
await start([['LI-d1', { contact: { name: 'Google LSA caller (1:47 PM)', phone: N10 } }]]); setT(CALL + 24 * H - MIN); await tick(); ok(!cards().length, '23 h 59: nothing', cards()); PUSH.length = 0;
setT(CALL + 24 * H + MIN); await tick(); ok(waiting().length === 1 && /Google lead nobody took: 12\/16, 1:47.PM · Roofing — roof repair/.test(waiting()[0].title) && waiting()[0].roles.join() === 'admin', '24 h: one card for the admins', cards());
ok(PUSH.filter(p => /Google lead/.test(p.title)).length === 1 && PUSH.every(p => p.to.every(e => [EM.o1, EM.o2].includes(e))), 'and one app notification, to the admins only', PUSH);
{ const x = item('LI-d1'); ok(!x.pm && !x.pmEmail && !x.estimator, 'nobody was put on the lead'); } await tick(); setT(CALL + 30 * H); await tick(); ok(cards().length === 1 && PUSH.filter(p => /Google lead/.test(p.title)).length === 1, 'never twice', PUSH.map(p => p.title));
{ const v = await IB.extraItems({ users: getKv('users') }, clock()); const c = v.find(x => /^card:lsa24/.test(x.it.key)); const cc = c && IB.toCard(c.it, clock(), 'admin'); ok(c && c.to.includes(EM.o1) && cc.lsa24 && cc.lsa24.leadId === 'LEADIN-d1' && !c.to.includes(EM.pm) && !c.to.includes(EM.off), 'it is in the admins\' Approvals with what its buttons need', cc); }
r = await send({ leadId: 'LEADIN-d1', to: EM.pm }); ok(r.ok && !waiting().length, 'sent from it (or from anywhere): the card closes', cards()); r = await api('tok-o1', 'POST', { sendpm: '1', undo: '1' }, { sid: r.sid }); ok(r.ok && waiting().length === 1 && cards().length === 1, 'undo: the same card is back', cards().map(c => c.status));
r = await api('tok-o1', 'POST', { lsamark: '1' }, { leadId: 'LI-d1', verdict: 'good' }); ok(r.ok && !waiting().length && !item('LI-d1').pm, 'Good without a PM: the card closes, it stays in Needs assigning', { r, p: item('LI-d1').pm });
await start([['LI-d2', { contact: { name: '', phone: N10 } }]]); setT(CALL + 24 * H + MIN); await tick(); r = await api('tok-o1', 'POST', { lsamark: '1' }, { leadId: 'LI-d2', verdict: 'bad', reason: 'wrong number' }); ok(r.ok && !waiting().length && cards().length === 1, 'Bad: the card closes');
{ const nights = Date.parse('2026-12-16T05:30:00Z'); await start([['LI-e1', at(nights)], ['LI-e2', at(nights + 20 * MIN)], ['LI-e3', at(nights + 40 * MIN)]], nights); PUSH.length = 0;
  await ticks(nights + 23 * H, nights + 26 * H); ok(waiting().length === 3 && !PUSH.some(p => /Google lead/.test(p.title)), 'at night: the cards are there, no notification', { n: waiting().length, p: PUSH.map(p => p.title) });
  await ticks(Date.parse('2026-12-17T13:00:00Z'), Date.parse('2026-12-17T13:30:00Z')); const g = PUSH.filter(p => /Google lead/.test(p.title)); ok(g.length === 1 && /3 Google leads nobody took/.test(g[0].title), 'at 7 AM: one notification that says three', g); ok(!SMS.some(x => /nobody took/.test(x.Body)) && !MAIL.some(x => /nobody took/.test(JSON.stringify(x))), 'no text, no e-mail'); }
await start([['LI-f1', stampBy('Ann Owner', EM.o1, 'admin', CALL + H)], ['LI-f2', { lsaCheck: 'bad' }], ['LI-f3', { lsaDisputedAt: iso(CALL + H) }], ['LI-f4', { status: 'dismissed' }], ['LI-f5', { archived: true }]]); setT(CALL + 25 * H); await tick(); ok(!cards().length, 'given, bad, disputed, dismissed or archived meanwhile: no card', cards().map(c => c.title));
{ const now = CALL + 40 * 24 * H, D = 24 * H; await start([['LI-g1', at(now - 31 * D)], ['LI-g2', at(now - 10 * D)], ['LI-g3', at(now - 12 * D)], ['LI-g4', at(now - 5 * D)]], now); setKv('gc_lsa_open', null); await tick(); ok(waiting().length === 1 && /g4/.test(waiting()[0].key) && +waiting()[0].meta.older === 2, 'the first day: only the last 7 days come up, the older ones are a number on the card', waiting().map(c => [c.key, c.meta])); }
await start([['LI-h1', Object.assign(at(CALL), { leadKind: 'Commercial', contact: { name: 'Cora Comm', phone: N10 } })]]); ok(!RA.due(inbox(), getKv('leads'), CALL + 49 * H).some(x => x.rules.includes('est')), 'no rule gives a Google lead to the estimator at 48 h');
await ticks(CALL + 23 * H, CALL + 27 * H); { const x = item('LI-h1'), l = getKv('leads')[0]; ok(!x.pm && !x.estimator && !l.pm && !l.estimator && !pmTexts().length, 'past 24 h and 5 PM: still nobody on it by itself', x); }

console.log('6. hear the call');
await start([['LI-r1', Object.assign({ contact: { name: '', phone: '' } }, stampBy('Ann Owner', EM.o1, 'admin', CALL), { leadExtra: Object.assign({}, lsaLead('LI-r1').leadExtra, { callRecs: [{ rsid: REC, kind: 'call', dur: 42 }] }) })]]);
for (const [tok, w, want] of [['tok-o1', 'an admin', 200], ['tok-off', 'the office', 200], ['tok-mm', 'the Marketing Manager', 200], ['tok-pm', 'the PM who has the lead', 200], ['tok-pm2', 'another PM', 403], ['tok-apm', 'an assistant PM without the lead', 403], ['tok-est', 'an estimator', 403], ['tok-sup', 'a superintendent', 403], ['tok-fld', 'a field person', 403]]) {
  r = await rec(tok, { lead: 'LI-r1', play: REC }); ok(r.__code === want && !!r.b64 === (want === 200), w + (want === 200 ? ' hears it' : ' does not'), r); const i = await rec(tok, { lead: 'LI-r1' }); ok(i.__code === want, '   and ' + (want === 200 ? 'sees' : 'does not see') + ' the call', i.__code); }
r = await rec('tok-none', { lead: 'LI-r1', play: REC }); ok(r.__code === 401, 'nobody signed in, a customer or a sub: no');
{ const l = getKv('gc_lead_inbox'); Object.assign(l[0], { pm: 'Sid Super', pmEmail: EM.sup }); setKv('gc_lead_inbox', l); r = await rec('tok-sup', { lead: 'LI-r1', play: REC }); ok(r.__code === 403, 'a superintendent never, also when his name is on the lead'); }
await start([['LI-r2', { contact: { name: 'Zelda Quixote', phone: N10 }, address: '1 Demo Way' }]]); r = await api('tok-mm', 'GET', { lsaleads: '1' }); { const x = (r.items || [])[0] || {}; ok(x.phone === N10 && !/Demo Way/.test(JSON.stringify(x)) && !/"(amount|contract|price)"/.test(JSON.stringify(x)), 'the Marketing Manager sees the caller\'s number, no street address, no money', x); }
r = await rec('tok-o1', { lead: 'LI-r2' }); ok(r.ok && !r.info.recs.length && !r.info.google, 'no recording: it says there is none');

console.log('7. found by the second check (12/28 night)');
const OP = require(path.join(SRC, '_lib/lsaopen.js')), LW = require(path.join(SRC, '_lib/lead-watch.js'));
{ await start([['LI-w1']]); const add0 = OP._D.addCard; OP._D.addCard = async c => { await OP.closeFor('LI-w1', 'given to Sam'); return add0(c); };   /* he sends it in the same second */
  setT(CALL + 24 * H + MIN); await tick(); OP._D.addCard = add0; ok(!waiting().length, 'sent in the very second the card is made: no card stays behind', cards().map(c => [c.key, c.status])); await tick(); ok(!waiting().length, 'nor at the next check'); }
{ await start([['LI-w2']]); const t0 = PL._D.todo; PL._D.todo = async () => ({ ok: false }); setT(CALL + 31 * MIN); await tick(); PL._D.todo = t0; ok(!noph().length, '(Marketing\'s to-do could not be saved)');
  setT(CALL + 41 * MIN); await tick(); ok(openNoph().length === 1, 'the to-do that could not be saved is made at the next check', noph()); await tick(); ok(noph().length === 1, 'once'); }
{ await start([['LI-w3']]); const t0 = PL._D.todo; PL._D.todo = async o => { await OP.closeFor('LI-w3', 'given to Sam'); return t0(o); }; setT(CALL + 31 * MIN); await tick(); PL._D.todo = t0; ok(!openNoph().length, 'sent in the very second Marketing gets it: his to-do closes too', noph()); }
{ const clear = () => { const l = getKv('leads'); l[0].lwClear = { at: iso(clock()), by: 'Ann Owner', sig: LW.clearSig(l[0]) }; setKv('leads', l); };
  await start([['LI-w4', { contact: { name: '', phone: N10 } }]]); setT(CALL + 24 * H + MIN); await tick(); ok(waiting().length === 1, '(the card is there)'); setT(CALL + 25 * H); clear(); await tick(); ok(!waiting().length, 'an admin clears it on Leads at risk: the 24-hour card closes too', cards().map(c => c.status));
  { const l = getKv('leads'); l[0].lastInboundAt = iso(clock()); setKv('leads', l); } setT(CALL + 26 * H); await tick(); ok(waiting().length === 1 && cards().length === 1, 'something new on that lead: the same card is back, like the row on Leads at risk', cards().map(c => c.status));
  await start([['LI-w5', { contact: { name: '', phone: N10 } }]]); setT(CALL + 5 * H); clear(); setT(CALL + 25 * H); await tick(); ok(!cards().length, 'cleared before the 24 hours: no card', cards().map(c => c.title));
  await start([['LI-w6', { contact: { name: '', phone: N10 } }]]); setT(CALL + 24 * H + MIN); await tick(); setT(CALL + 25 * H); { const l = getKv('leads'); l[0].contactedAt = iso(clock()); l[0].stage = 'Contacted'; setKv('leads', l); } await tick(); ok(!waiting().length, '"Contacted" on Leads at risk: the card closes too', cards().map(c => c.status)); }

console.log((cnt.fail ? 'FAILED ' : 'ALL PASSED ') + cnt.pass + ' ok, ' + cnt.fail + ' failed'); process.exit(cnt.fail ? 1 : 0);
