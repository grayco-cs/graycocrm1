// test_GOODBAD.mjs — owner 12/28, a picture of the Leads list with many rows at "New Lead" for days (Google callers, a missed call, a texter, website
// requests): "Have to find a way for the PM or whoever calls to follow up with good lead or bad lead so we can qualify it". Made-up data only.
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_GOODBAD.mjs <build-dir> [shots]
import * as LBT from './lib/leadbtn.mjs';   /* LEADBTN: small buttons that open a list */
import { H, sleep, waitFor, ADMIN, PM, ok, crash, iso, TEXTS, seed, L, ev, comp, toLeads, rows, lead, cloudLead, cloudJobs, until, shot, end, errsOf } from './lib/n28lead.mjs';
const mineP = { pm: 'Demo PM', pmEmail: PM, assignedBy: 'Owner One', assignedAt: iso(100), createdAt: iso(101), updatedAt: iso(100) };
seed([L('U1', { name: 'Website request', contactName: 'Casey Web' }), L('U2', { name: 'Missed call', contactName: 'Lee Missed', source: 'Phone call', origin: 'phone', websiteLead: false }), L('U3', { name: 'Texter', contactName: 'Kim Texter', source: 'Text message', origin: 'text', websiteLead: false }),
  L('G1', { name: 'Google LSA caller', contactName: 'Jo Google', source: 'Google LSA', leadSource: 'Google LSA', origin: 'lsa', websiteLead: false, lsaCheck: 'pending' }),
  L('B1', { name: 'Clinic bid', contactName: '', gc: 'Sample GC', source: 'Bid mail', origin: '', websiteLead: false, leadKind: 'Commercial', type: 'Commercial Reno', bidDue: '2027-02-01T14:00', bidRole: 'sub', stage: 'Reviewing' }),
  L('P1', Object.assign({ name: 'Porch for the PM', contactName: 'Pat First' }, mineP)), L('P2', Object.assign({ name: 'Bath for the PM', contactName: 'Sam Second' }, mineP)), L('PBIDQ', Object.assign({}, mineP, { name: 'School bid', gc: 'Other GC', contactName: '', source: 'Bid mail', websiteLead: false, origin: '', leadKind: 'Commercial', type: 'Commercial Reno', bidDue: '2027-02-01T14:00', bidRole: 'sub', stage: 'Estimating' }))], []);
const three = (A, sel) => ev(A, sel => { const r = document.querySelector(sel); return r ? [...r.querySelectorAll('[data-lf-v],[data-lsa-b]')].filter(b => b.getClientRects().length || (b.closest('.lb-g') && b.closest('.lb-g').getClientRects().length)).map(b => b.textContent.trim()) : null; }, sel);
const press = async (A, sel) => { const ok1 = await LBT.press(A.page(), sel) ? 1 : 0; await sleep(700); return ok1; };
const list = v => { if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return Array.isArray(v) ? v : []; };
const isThree = x => !!x && x.length === 3 && /Good/.test(x[0]) && /Bad/.test(x[1]) && /No answer/.test(x[2]);
try {
  /* the PM, on his phone, a working day after he got two leads */
  const P = await comp('gb-pm', PM, { mobile: true, viewport: { width: 390, height: 844 } });
  const td = await until(() => ev(P, () => { let k = []; (window._gcTodoExt || []).forEach(f => { try { k = k.concat((f() || []).map(x => x.key + ' ' + x.title)); } catch (e) {} }); return k.filter(x => /Good or bad/.test(x)).length ? k.filter(x => /Good or bad/.test(x)) : null; }), 12000);
  ok(td && td.length === 2 && td.some(x => /Pat First/.test(x)), 'the PM\'s To-Do asks "Good or bad?" for each of his customer leads, not for a bid', td);
  await waitFor(P, () => !!document.querySelector('#_gcJobPick.gc-fh .fh-wrap'), null, 30000).catch(() => {}); await sleep(2500);
  const h = await until(() => ev(P, () => { const e = document.getElementById('gc-lf-home') || document.getElementById('gc-nl-field'); return e && e.getClientRects().length ? e.textContent.replace(/\s+/g, ' ') : ''; }), 12000); ok(/Good or bad\? Pat First|Porch for the PM/.test(h || ''), 'on top of his phone home', h);
  await shot(P, 'phone-home');
  const b1 = await three(P, '[data-lf-a="P1"]'); ok(isThree(b1), 'with 👍 Good, 👎 Bad and 📵 No answer', b1);
  await press(P, '[data-lf-a="P1"] [data-lf-v="na"]'); let c = await until(() => { const l = cloudLead('P1'); return l && l.noAnswerCount === 1 ? l : null; }, 15000); ok(!!c && !c.archived, 'No answer: noted on the lead, the lead stays', c && [c.noAnswerCount, c.noAnswerAt]);
  await toLeads(P); await ev(P, () => window._gcLeadsHub.open('P2')); await sleep(2500);
  const q = () => ev(P, () => { const e = document.querySelector('#gc-lf-ans .h'); return e ? e.textContent : ''; }); ok(/Is it a good lead/.test(await q()) && isThree(await three(P, '#gc-lf-ans')), 'on top of the lead page: the three answers', await q());
  await shot(P, 'phone-lead');
  await press(P, '#gcl-drawer a[href^="tel:"][data-d]'); const how = await until(async () => /How did it go/.test(await q()) && 1, 9000); ok(!!how && isThree(await three(P, '#gc-lf-ans')), 'after 📞 Call and back on the page: "How did it go?" with the same three', await q());
  await press(P, '.gcpt-menu [data-pt="call"]'); await sleep(800);   /* the CRM's own little phone menu: a person taps Call in it */
  await shot(P, 'phone-how-did-it-go');
  await press(P, '#gc-lf-ans [data-lf-v="good"]'); c = await until(() => { const l = cloudLead('P2'); return l && l.lwAns ? l : null; }, 15000); ok(c && c.lwAns.v === 'good' && c.lwAns.by === 'Demo PM', 'Good: on the lead with who and when', c && c.lwAns);
  const nx = await until(() => ev(P, () => { const e = document.querySelector('#gc-lf-ans,#gc-lf-next,#gc-lf-home'); return e && /What is next/.test(e.textContent) ? e.textContent : ''; }), 9000); ok(/Set appointment/.test(nx || '') && /Make the estimate/.test(nx || ''), 'then the next step: Set appointment, Make the estimate', nx); await shot(P, 'phone-next-step');
  ok(errsOf(P).length === 0, 'no page errors (PM)', errsOf(P).slice(0, 3)); await P.close();
  /* the owner at the desk */
  const A = await comp('gb-admin', ADMIN); await toLeads(A); await sleep(1200); let r = await rows(A);
  for (const id of ['U1', 'U2', 'U3', 'G1']) { const t = await three(A, 'tr[data-gcl-id="' + id + '"]'); ok(isThree(t), id + ': the three answers in its row', t); }
  ok((await three(A, 'tr[data-gcl-id="B1"]') || []).length === 0, 'a commercial bid has none');
  const wa = await ev(A, () => { const b = document.querySelector('[data-gclu-cnt="wa"]'); return b ? b.textContent : ''; }); ok(/^[4-6]Waiting for an answer/.test(wa), 'one box "Waiting for an answer" with the number', wa);
  const sn = await ev(A, () => { const e = document.querySelector('tr[data-gcl-id="U1"] [data-lf-since]'); return e ? e.textContent : ''; }); ok(/since \w+ \d+, \d+:\d+ [AP]M · nobody yet/.test(sn), 'each row says since when and with whom', sn);
  await shot(A, 'list-good-bad-1440');
  await press(A, '[data-gclu-cnt="wa"]'); r = await rows(A); ok(r.includes('U1') && !r.includes('B1'), 'the box shows only those', r); await press(A, '[data-gclu-cnt="wa"]');
  /* Bad, with a reason, and back */
  await press(A, 'tr[data-gcl-id="U2"] [data-lf-v="bad"]'); const ch = await ev(A, () => [...document.querySelectorAll('.gc-bw [data-bw-pick]')].map(b => b.textContent)); ok(ch.length >= 5 && ch.includes('Already hired someone') && ch.includes('Out of area'), 'Bad asks why: the list everybody knows, with "Already hired someone"', ch);
  await shot(A, 'bad-reason'); await press(A, '.gc-bw [data-bw-pick="3"]'); await press(A, '.gc-bw [data-bw-save]');
  c = await until(() => { const l = cloudLead('U2'); return l && l.archived ? l : null; }, 15000); ok(c && c.lwNot && c.lwNot.by === 'Owner One' && /Out of area/.test(c.archivedWhy) && !c.deleted, 'the lead is archived (not deleted) with who, when and why', c && [c.archivedWhy, c.lwNot]);
  await sleep(700); r = await rows(A); ok(!r.includes('U2'), 'and off the list', r); await shot(A, 'bad-undo');
  await press(A, '[data-lf-undo="U2"]'); c = await until(() => { const l = cloudLead('U2'); return l && !l.archived ? l : null; }, 15000); await sleep(900); r = await rows(A); ok(!!c && r.includes('U2') && !c.lostReason, 'Undo: it is back as it was', [r, c && c.lostReason]);
  /* No answer three times */
  for (let i = 0; i < 3; i++) { await press(A, 'tr[data-gcl-id="U3"] [data-lf-v="na"]'); await sleep(1500); }
  const t3 = await ev(A, () => { const e = document.querySelector('tr[data-gcl-id="U3"] .lf-ra'); return e ? e.textContent : ''; }); ok(/No answer 3 times\. A bad lead\?/.test(t3), 'after 3 tries it suggests Bad; the lead stays', t3);
  /* a Google lead: its own answer, one record */
  await press(A, 'tr[data-gcl-id="G1"] [data-lf-v="bad"]'); await press(A, '.gc-bw [data-bw-pick="2"]'); await press(A, '.gc-bw [data-bw-save]'); c = await until(() => { const l = cloudLead('G1'); return l && l.lsaCheck === 'bad' ? l : null; }, 15000); ok(!!c && /Spam/.test(c.lsaReason) && !c.lwAns && !c.lwNot, 'a Google lead: the same answer Google leads always had, one record', c ? [c.lsaCheck, c.lsaReason, c.lwAns] : [cloudLead('G1'), await lead(A, 'G1')]);
  const tk = list(H.cget('gc_office_tasks')).filter(x => x && x.leadId === 'G1' && !x.done); ok(tk.length <= 1, 'one dispute reminder at most', tk.map(x => x.id));
  /* Good → the project, the next step */
  await press(A, 'tr[data-gcl-id="U1"] [data-lf-v="good"]');
  const n2 = await until(() => ev(A, () => { const e = document.getElementById('gc-lf-next'); return e ? e.textContent : ''; }), 9000); ok(/Casey Web is a good lead/.test(n2 || '') && /Set appointment/.test(n2 || ''), 'the next step stays on the page', n2); await shot(A, 'good-next-step');
  c = await until(() => { const l = cloudLead('U1'); return l && l.lwAns && l.lwGood ? l : null; }, 30000) || cloudLead('U1'); ok(c && c.lwAns && c.lwAns.v === 'good' && c.lwGood && c.lwGood.at, 'Good: the same GOOD as a text reply', c && [c.lwAns, c.lwGood]);
  const j = await until(() => cloudJobs(p => p.leadId === 'U1').length, 45000, 1000); await sleep(4000); r = await rows(A); ok(j === 1 && !r.includes('U1'), 'a good lead is a project, and off the Leads page', [j, r]);
  ok(cloudJobs(p => p.leadId === 'U1').length === 1, 'one project only');
  ok(!TEXTS.some(x => x.b && (x.b.to || x.b.text) && !x.q.lwjob && !x.q.lsamark), 'nothing was sent to a customer', TEXTS.map(x => x.q));
  ok(errsOf(A).length === 0, 'no page errors (admin)', errsOf(A).slice(0, 3)); await A.close();
} catch (e) { crash(e); }
end('GOODBAD');
