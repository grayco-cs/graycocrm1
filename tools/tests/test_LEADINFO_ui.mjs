// test_LEADINFO_ui.mjs <build-dir> [screenshot.png] — patch LEADINFO (owner 12/10: "i need the messages and what they say on websites phone
// calls recordings for calls voicemails etc … so i know some info on the project before i call back"): the lead window shows
// "💬 What they said" at the top (source, their own words in full, facts, 📞 phone), card-like numbers masked; a lead whose Lead Inbox copy
// has a recording gets the 🎧 Call box (▶ Play through the signed-in call-recording function) with the full transcript open; "Transcript not
// ready yet" while it is on its way; a lead with nothing said shows no box. Phone size (390 px, deviceScaleFactor 2). Offline harness
// (call-recording mocked), made-up data.
import { computer, signIn, sleep, cset, resetCloud, onFn } from '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
const SHOT = process.argv[3] || '';
resetCloud();
const now = new Date().toISOString();
const RS = 'RE' + 'a'.repeat(32), RV = 'RE' + 'd'.repeat(32);
const TR = 'Agent: GrayCo Construction, this is Brittany.\nCaller: Hi, we had a tree limb come down on the roof last night and there is a hole over the garage. We are at 88 Pine Cove in Bartlett.\nAgent: OK, someone will call you back today.';
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }]);
cset('leads', [
  { id: 'LV', inboxId: 'LI-V', name: 'Dana Cole', phone: '(901) 555-0166', source: 'Missed call', missedCall: true, stage: 'New Lead', createdAt: now, address: '41 Walnut Grove Rd', city: 'Memphis', state: 'TN',
    leadExtra: { missedCall: true, callSid: 'CA9', callerSaid: 'siding quote for a rental house', callRecs: [{ rsid: RV, kind: 'voicemail', dur: 41 }], callTranscript: { text: 'Hey this is Dana Cole calling about a quote on siding for a rental house on Walnut Grove.', kind: 'voicemail' } } },
  { id: 'LW', name: 'Ann Lee', phone: '(901) 555-0111', source: 'Website (grayco-cs.com)', websiteLead: true, stage: 'New Lead', createdAt: now, address: '45 Elm Ave', city: 'Germantown', state: 'TN',
    said: { message: 'Shingles blew off the back slope in the storm Tuesday.\nNow a small leak in the upstairs bedroom ceiling. Card 4111 1111 1111 1111 if you need a deposit.', service: 'Roof repair', bestTime: 'Weekday mornings', claim: 'no' } },
  { id: 'LP', inboxId: 'LI-P', name: 'Google LSA caller', phone: '(901) 555-0177', source: 'Google LSA', leadSource: 'Google LSA', lsaCheck: 'pending', stage: 'New Lead', createdAt: now, leadExtra: { leadSource: 'Google LSA', lsaCall: true, callRecs: [{ rsid: RS, kind: 'call', dur: 90 }] } },
  { id: 'LN', name: 'Cy Doe', source: 'Referral', stage: 'New Lead', createdAt: now }]);
const STATUS = { googleApi: { configured: true, connected: true, customer: true }, twilio: true, transcribe: true, recording: true, voicemail: true, sync: true };
const seen = [];
onFn('call-recording', ({ query, method }) => {
  seen.push({ q: query, m: method });
  if (query.play) return { ok: true, mime: 'audio/mpeg', b64: 'SUQzAwAAAAAAAA==' };
  if (query.lead === 'LI-V') return { ok: true, status: STATUS, info: { id: 'LI-V', lsa: false, phone: '9015550166', outcome: 'voicemail', recs: [{ id: RV, kind: 'voicemail', dur: 41, durLabel: '41s' }], google: null,
    transcript: { summary: '', text: 'Hey this is Dana Cole calling about a quote on siding for a rental house on Walnut Grove. The old siding is cracked and falling off on the north side. Call me back after 3.' } } };
  if (query.lead === 'LI-P') return { ok: true, status: STATUS, info: { id: 'LI-P', lsa: true, phone: '9015550177', recs: [{ id: RS, kind: 'call', dur: 90, durLabel: '1m 30s' }], google: null, transcript: null } };
  return { status: 404, body: { ok: false, error: 'Lead not found.' } };
});
const A = await computer('wjohnson@grayco-cs.com', { build: process.argv[2], mobile: true });
const errs = []; A.page().on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
await signIn(A, 'wjohnson@grayco-cs.com', 15000); await sleep(9000);
await A.ev(() => window._setView('leads')); await sleep(4000);
const open = async (id, wait) => { await A.ev(id => window._gcLeadsHub.open(id), id); await sleep(wait || 2600);
  for (let k = 0; k < 12 && !(await A.ev(() => !!document.querySelector('#gcl-drawer #gc-lead-said'))); k++) await sleep(300);   /* the box comes back within 0.7 s of a re-render */
  return A.ev(() => {
  const d = document.getElementById('gcl-drawer'), b = d && d.querySelector('#gc-lead-said'), c = d && d.querySelector('#gc-call-rec');
  return { said: b ? b.innerText : null, words: b && b.querySelector('[data-li-words]') ? b.querySelector('[data-li-words]').innerText : '', tel: b && b.querySelector('[data-li-tel]') ? b.querySelector('[data-li-tel]').getAttribute('href') : '',
    call: c && c.style.display !== 'none' ? c.innerText : null, play: !!(c && c.querySelector('[data-rec-play]')), txOpen: !!(c && c.querySelector('details[open]')), wait: !!(c && c.querySelector('[data-rec-wait]')),
    order: b && c ? (c.compareDocumentPosition(b) & 4 ? 'call,said' : 'said,call') : '', top: b ? Math.round(b.getBoundingClientRect().top - d.getBoundingClientRect().top) : -1 }; }); };
let v = await open('LW');
ok('a website lead: 💬 What they said — the source, their words in full (line breaks kept), the facts, 📞 tap to call', v.said && /What they said/.test(v.said) && /Website form/.test(v.said) && /Shingles blew off the back slope in the storm Tuesday\.\nNow a small leak/.test(v.words) && /Roof repair/.test(v.said) && /45 Elm Ave, Germantown, TN/.test(v.said) && /Best time: Weekday mornings/.test(v.said) && /Insurance claim: no/.test(v.said) && v.tel === 'tel:9015550111', v);
ok('… the card number is masked', !/4111/.test(v.said) && /\[number hidden\]/.test(v.words), v.words);
ok('… at the top of the lead window', v.top >= 0 && v.top < 120, v.top);
v = await open('LV', 3200);
ok('a voicemail lead: 🎧 Call box with ▶ Play voicemail (signed-in function) and the full transcript open', v.call && v.play && /▶ Play voicemail/.test(v.call) && v.txOpen && /cracked and falling off on the north side/.test(v.call) && seen.some(x => x.q.lead === 'LI-V'), v);
ok('… 💬 What they said (what they told the call screening) right under it, with the phone', v.said && /Said on the call/.test(v.said) && /siding quote for a rental house/.test(v.words) && v.order === 'call,said' && v.tel === 'tel:9015550166', v);
if (SHOT) { await A.page().screenshot({ path: SHOT }); console.log('screenshot → ' + SHOT); }
await A.ev(() => document.querySelector('#gc-call-rec [data-rec-play]').click()); await sleep(1500);
const au = await A.ev(() => { const a = document.querySelector('#gc-call-rec audio'); return a ? a.getAttribute('src') : ''; });
ok('▶ Play → the audio player (a blob from the signed-in function — no raw recording URL in the page)', /^blob:/.test(au), au);
v = await open('LP', 3200);
ok('a Google call recorded but not transcribed yet: ▶ Play call + "Transcript not ready yet"', v.call && v.play && v.wait && /Transcript not ready yet/.test(v.call), v);
v = await open('LN', 1800);
ok('a lead with nothing said: no box', v.said === null && v.call === null, v);
ok('no page errors', !errs.length, errs);
const f = R.filter(x => !x).length; console.log(f ? 'FAILED ' + (R.length - f) + '/' + R.length : 'LEADINFO_ui ' + R.length + '/' + R.length); process.exit(f ? 1 : 0);
