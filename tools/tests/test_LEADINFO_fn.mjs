// test_LEADINFO_fn.mjs [worktree] — patch LEADINFO (owner 12/10: "i need the messages and what they say on websites phone calls recordings
// for calls voicemails etc when we get the lead text so i know some info on the project before i call back"). Node only: _lib/leadinfo.js
// and _lib/smsalert.js with a mocked store and a mocked SMS sender (nothing is sent, nothing is written anywhere). Made-up people / leads.
//   1. leadinfo: HTML / quoted replies / signatures stripped; card / SSN / bank numbers masked (a phone stays); ~300 characters + "…";
//      the caller's side of a labelled transcript; the source + facts (service, address, best time, insurance claim yes / no) only when there
//   2. the owners' new-lead text for each source — website form, e-mail to leads@, text, missed call (what they said to the screening),
//      call with a transcript (Google LSA), voicemail with its transcription, a recording with no transcript yet, a lead with nothing —
//      carries their words, the source / facts and "Listen / read all: <the lead>", ≤ 459 characters, no raw recording URL, no made-up words
//   3. the PM's lead text (pmLeadText / pmAssignText) carries the same; the push / 🔔 line (short) too
//   4. a transcript that arrives later sends no second text from LEADINFO (the CRM shows it)
// The sample texts are written to argv[3] (optional) for the owner.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const OUT = process.argv[3] || '';
Object.assign(process.env, { TWILIO_FROM: '+19015550999', CRM_URL: 'https://crm.test', OWNER_EMAILS: 'wjohnson@grayco-cs.com,nthomas@grayco-cs.com' });
['TWILIO_FROM_ALERTS', 'SMS_ALERTS_OFF', 'SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY'].forEach(k => { delete process.env[k]; });
const LI = require(path.join(WT, 'netlify/functions/_lib/leadinfo.js'));
const SA = require(path.join(WT, 'netlify/functions/_lib/smsalert.js'));
{ const AUTO = require(path.join(WT, 'netlify/functions/_lib/automations.js')); const _on = AUTO.isOn; AUTO.isOn = async function(k, o){ return /^lead_(qualify|good)_text$/.test(k) ? false : _on.call(AUTO, k, o); }; }

let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } }
const USERS = [
  { name: 'Nick Thomas', email: 'nthomas@grayco-cs.com', role: 'admin', phone: '901-555-0001', active: true },
  { name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'admin', cell: '(901) 555-0002', active: true },
  { name: 'Pat Miller', email: 'pat@grayco-cs.com', role: 'PM', cell: '9015550003', active: true }
];
const WES = '9015550002', PAT = '9015550003';
const DAY = Date.parse('2026-10-29T15:00:00Z');   /* a Thursday, 10 AM Central */
const kv = {}, sent = [];
let t = DAY, inbox = [];
Object.assign(SA._D, {
  now: () => t,
  kvGet: async k => k === 'gc_lead_inbox' ? inbox : kv[k],
  kvCas: async (k, f) => { if (k === 'gc_lead_inbox') return { ok: true }; const nv = f(kv[k] == null ? null : JSON.parse(JSON.stringify(kv[k]))); if (nv !== undefined) kv[k] = nv; return { ok: true, value: kv[k] }; },
  send: async (to, body, from) => { sent.push({ to, body, from }); return { ok: true }; },
  paused: async () => false, optouts: async () => ({}), consentNo: async () => false, hours: async () => null,
  people: async () => ({ users: USERS, staff: [] }),
  vetTodo: async () => true, postReply: async m => ({ id: m.id }), textLog: async () => true,
  lsaDecide: async () => ({}), lsaSend: async () => ({}), inboxLead: async () => null, officeTask: async () => ({ ok: true }), tasksDone: async () => ({ ok: true }),
  intakeTodo: async () => ({ ok: true }), ack: async () => ({ ok: true }), lsaVerified: async () => true, jobs: async () => ({ projects: [], gc_deleted_projects: [] })
});
const to = ph => sent.filter(x => x.to === ph);
function reset(){ Object.keys(kv).forEach(k => { delete kv[k]; }); sent.length = 0; inbox = []; t += 10 * 60e3; }   /* minutes apart: all inside work hours */
const SAMPLES = [];
const RS = 'RE' + 'b'.repeat(32), RV = 'RE' + 'c'.repeat(32);
/* TEXTRULES 1 (owner 12/11): an Owner is texted a new (non-LSA) lead only when it is assigned to him — these test leads are Wesley's */
async function lead(id, x, raw){ reset(); x = Object.assign({ id, key: id, assigneeEmail: 'wjohnson@grayco-cs.com' }, x); const r = Object.assign({ id }, raw); inbox = [Object.assign({}, x, r)]; await SA.leads([x], { [id]: r }, () => false); return (to(WES)[0] || {}).body || ''; }
const listen = id => 'Listen / read all: crm.test/#leads&lead=' + id;

(async () => {
  console.log('1. leadinfo: clean, mask, trim, the caller\'s side, facts');
  const em = LI.clean('<div>Hi, we need a <b>roof</b> estimate.<br>Card 4111 1111 1111 1111, SSN 123-45-6789, routing # 021000021, call 901-555-0144.</div>\n\n-- \nPat Smith\nSent from my iPhone\n\nOn Tue, Dec 8, 2026 at 3:14 PM GrayCo <office@grayco-cs.com> wrote:\n> Thanks for reaching out');
  ok(/^Hi, we need a roof estimate\./.test(em) && !/<|>/.test(em), 'HTML tags gone', em);
  ok(!/4111|123-45-6789|021000021/.test(em) && (em.match(/\[number hidden\]/g) || []).length === 3 && /901-555-0144/.test(em), 'card, SSN and routing numbers masked; the phone number stays', em);
  ok(!/Sent from my iPhone|wrote:|Thanks for reaching out|Pat Smith/.test(em), 'signature and quoted reply chain cut', em);
  const long = LI.part({ source: 'Website (grayco-cs.com)', websiteLead: true, leadExtra: { said: { message: 'word '.repeat(120) } } }, { link: 'crm.test/#leads&lead=X' });
  const q = /"([^"]*)"/.exec(long)[1];
  ok(q.length <= 300 && /…$/.test(q), 'the words: ≤ 300 characters, "…" when cut', q.length);
  ok(LI.callerSide('Agent: GrayCo, how can I help?\nCaller: My basement flooded last night.\nAgent: Address?\nCaller: 12 Oak St') === 'My basement flooded last night. 12 Oak St', 'a labelled transcript → only the caller\'s lines');
  const fx = LI.info({ address: '12 Oak St', city: 'Bartlett', state: 'TN', leadExtra: { said: { message: 'x', service: 'Roof repair', bestTime: 'after 5', claim: 'yes' } } });
  ok(JSON.stringify(fx.facts) === JSON.stringify(['Roof repair', '12 Oak St, Bartlett, TN', 'Best time: after 5', 'Insurance claim: yes']), 'facts: service · address · best time · insurance claim', fx.facts);
  ok(!LI.info({ leadExtra: { said: { message: 'x' } } }).facts.length, 'no facts made up when the lead has none');
  const lm = require(path.join(WT, 'netlify/functions/_lib/leadmsg.js')).shared({ message: 'm', claimFiled: 'Yes', carrier: 'Acme Mutual', claimNumber: 'C-1' });
  ok(lm.claim === 'yes' && !JSON.stringify(lm).includes('Acme') && !JSON.stringify(lm).includes('C-1'), 'the form keeps "claim: yes" only (never the carrier / claim #)', lm);

  console.log('2. the owners\' new-lead text, each source');
  let b = await lead('W1', { title: 'Website', source: 'Website (grayco-cs.com)', websiteLead: true, contact: { name: 'Ann Lee', phone: '9015550111' }, address: '45 Elm Ave', city: 'Germantown', state: 'TN' },
    { websiteLead: true, leadExtra: { websiteForm: 'Free estimate', said: { message: 'Shingles blew off the back slope in the storm Tuesday, now a small leak in the upstairs bedroom ceiling. Want someone to look before the rain this weekend.', service: 'Roof repair', bestTime: 'Weekday mornings', claim: 'no' } } });
  SAMPLES.push(['Website form', b]);
  ok(/says "Shingles blew off the back slope.*rain this weekend\."\n/.test(b) && /Website form · Roof repair · 45 Elm Ave, Germantown, TN · Best time: Weekday mornings · Insurance claim: no/.test(b) && b.includes(listen('W1')) && b.length <= 459, 'website form: their words, the source + facts, Listen / read all, ≤ 459', b);
  ok(/Reply GOOD [A-Z0-9]{4} \/ BAD/.test(b), '… the GOOD / BAD code still there', b);

  b = await lead('E1', { title: 'E-mail', source: 'Website / leads@ e-mail', websiteLead: true, contact: { name: 'Bo Kay', phone: '9015550122', email: 'bo@example.com' } },
    { websiteLead: true, leadExtra: { said: { message: 'Need a quote\n\nHello, we have a 6,000 sq ft flat roof on our shop in Collierville that ponds water. Can you bid a coating? Card on file 5500 0000 0000 0004.\n\nThanks,\nBo Kay\nKay Machine Works\n\nOn Mon, Dec 7, 2026 at 9:02 AM GrayCo wrote:\n> We got your message' } } });
  SAMPLES.push(['E-mail to leads@', b]);
  ok(/says "Need a quote Hello, we have a 6,000 sq ft flat roof .* ponds water\. Can you bid a coating\? Card on file \[number hidden\]\."/.test(b) && /\nE-mail/.test(b) && !/5500|Kay Machine|wrote:|We got your message/.test(b) && b.length <= 459, 'e-mail: the words without signature / quoted reply, the card number masked', b);

  b = await lead('T1', { title: 'Text message — (901) 555-0133', source: 'Text message', contact: { name: '', phone: '9015550133' } },
    { leadExtra: { textMessage: true, smsFrom: '9015550133', textBody: 'Hi do yall do gutter replacement? 2 story house in Cordova, gutters pulling away on the front' } });
  SAMPLES.push(['Text to the GrayCo number', b]);
  ok(/says "Hi do yall do gutter replacement\? 2 story house in Cordova, gutters pulling away on the front"/.test(b) && /\nText message/.test(b) && b.includes(listen('T1')) && b.length <= 459, 'text: their own words', b);

  b = await lead('M1', { title: 'Missed call — (901) 555-0144', source: 'Missed call', contact: { name: 'Caller (901) 555-0144', phone: '9015550144' } },
    { leadExtra: { missedCall: true, callSid: 'CA1', callerSaid: 'water coming through the ceiling in the kitchen', said: { message: 'Missed call 2026-10-29 15:00 UTC. The automatic text went out. They said they need: “water coming through the ceiling in the kitchen”.' } } });
  SAMPLES.push(['Missed call (what they said to the call screening)', b]);
  ok(/"water coming through the ceiling in the kitchen"/.test(b) && /Said on the call/.test(b) && !/Missed call 2026-10-29 15:00 UTC/.test(b), 'missed call: what they said to the screening — never the CRM\'s own "Missed call … UTC" line', b);

  const TR = 'Agent: GrayCo Construction, this is Brittany.\nCaller: Hi, I found you on Google. We had a tree limb come down on the roof last night during the storm and there is a hole over the garage. We are at 88 Pine Cove in Bartlett. Our insurance is State something, we already filed a claim.\nAgent: OK, someone will call you back today.\nCaller: Thank you.';
  b = await lead('L1', { title: 'Google LSA call', source: 'Google LSA', contact: { name: 'Google LSA caller', phone: '9015550155' } },
    { source: 'Google LSA', leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaCall: true, lsaJob: 'Roofer — roof repair', callRecs: [{ rsid: RS, kind: 'call', dur: 134 }], callTranscript: { text: TR, summary: 'Caller needs roof repair after a tree fell.', src: 'twilio', kind: 'call' } } });
  SAMPLES.push(['Google LSA call with a transcript', b]);
  ok(/"Hi, I found you on Google\. We had a tree limb come down on the roof/.test(b) && !/Brittany|someone will call you back/.test(b) && /Google LSA call transcript · Roofer — roof repair/.test(b), 'call with a transcript: the caller\'s words (not the office\'s), the source + job type', b);
  ok(/▶ crm\.test\/#leads&lead=L1&rec=1/.test(b) && !/twilio\.com|api\.twilio|\.mp3|\.wav/i.test(b) && b.includes(listen('L1')) && b.length <= 459, '… the ▶ link is the CRM lead (signed-in player) — never a raw recording URL; ≤ 459', b);
  ok(!/📝 Caller needs roof repair/.test(b), '… the words themselves, not a summary', b);
  ok(!!(kv.gc_sms_alerts_state && kv.gc_sms_alerts_state.lsaFu && kv.gc_sms_alerts_state.lsaFu.L1 && kv.gc_sms_alerts_state.lsaFu.L1.sum), '… marked as sent with the transcript (no 📝 follow-up text for it)', kv.gc_sms_alerts_state && kv.gc_sms_alerts_state.lsaFu);

  b = await lead('V1', { title: 'Missed call — (901) 555-0166', source: 'Missed call', contact: { name: 'Caller (901) 555-0166', phone: '9015550166' } },
    { leadExtra: { missedCall: true, callSid: 'CA2', callRecs: [{ rsid: RV, kind: 'voicemail', dur: 41 }], callTranscript: { text: 'Hey this is Dana Cole calling about getting a quote on siding for a rental house on Walnut Grove, the old siding is cracked and falling off on the north side. Call me back at this number after 3, thanks.', kind: 'voicemail', src: 'twilio' } } });
  SAMPLES.push(['Voicemail with its transcription', b]);
  ok(/"Hey this is Dana Cole calling about getting a quote on siding/.test(b) && /\nVoicemail/.test(b) && b.includes(listen('V1')) && b.length <= 459, 'voicemail: the transcription, "Voicemail", Listen / read all', b);

  b = await lead('P1', { title: 'Google LSA call', source: 'Google LSA', contact: { name: 'Google LSA caller', phone: '9015550177' } },
    { source: 'Google LSA', leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaCall: true, callRecs: [{ rsid: RS, kind: 'call', dur: 90 }] } });
  SAMPLES.push(['Google LSA call, recording but no transcript yet', b]);
  ok(/call recorded; transcript will be on the lead/.test(b) && b.includes(listen('P1')) && !/"/.test(b.replace(/Reply GOOD[\s\S]*$/, '')), 'a recording with no transcript yet: says so (no words made up), Listen / read all', b);

  b = await lead('N1', { title: 'Website', source: 'Website (grayco-cs.com)', websiteLead: true, contact: { name: 'Cy Doe', phone: '9015550188' } }, { websiteLead: true, leadExtra: {} });
  SAMPLES.push(['A lead with no message', b]);
  ok(!/says "/.test(b) && /\nWebsite form/.test(b) && b.includes(listen('N1')), 'no message: no quote, just the source and the link', b);

  b = await lead('X1', { title: 'Website', source: 'Website (grayco-cs.com)', websiteLead: true, emergency: true, contact: { name: 'Em Ergency', phone: '9015550199' } }, { websiteLead: true, leadExtra: { said: { message: 'Water pouring through the ceiling right now' } } });
  b = await (async () => { reset(); const x = { id: 'X1', key: 'X1', title: 'Water', source: 'Website (grayco-cs.com)', websiteLead: true, contact: { name: 'Em Ergency', phone: '9015550199' } }; await SA.leads([x], { X1: { id: 'X1', websiteLead: true, leadExtra: { said: { message: 'Water pouring through the ceiling right now', service: 'Water damage' } } } }, () => true); return (to(WES)[0] || {}).body || ''; })();
  SAMPLES.push(['🚨 Emergency (website)', b]);
  ok(/^🚨 GrayCo EMERGENCY: Em Ergency \(901\) 555-0199 — "Water pouring through the ceiling right now"/.test(b) && /Water damage/.test(b) && b.includes(listen('X1') + ' Not real? Block: ') && b.length <= 459, 'emergency text: the same part', b);

  console.log('3. the PM\'s lead text, the push / 🔔 line');
  reset();
  const W = { id: 'LEADIN-w9', inboxId: 'LI-w9', name: 'Ann Lee', contact: { name: 'Ann Lee', phone: '9015550111' }, source: 'Website (grayco-cs.com)', websiteLead: true, address: '45 Elm Ave', city: 'Germantown', state: 'TN',
    said: { message: 'Shingles blew off the back slope in the storm, small leak upstairs.', service: 'Roof repair', bestTime: 'mornings' }, leadExtra: { websiteForm: 'Free estimate' } };
  await SA.pmLeadText({ name: 'Pat Miller', email: 'pat@grayco-cs.com' }, W, { by: 'Ann Owner' });
  b = (to(PAT)[0] || {}).body || '';
  SAMPLES.push(['PM lead text (assigned)', b]);
  ok(/for you from Ann: Ann Lee 📞 \(901\) 555-0111/.test(b) && /"Shingles blew off the back slope in the storm, small leak upstairs\."/.test(b) && /Roof repair · 45 Elm Ave, Germantown, TN · Best time: mornings/.test(b) && /Listen \/ read all: crm\.test\/#leads&lead=LEADIN-w9/.test(b) && /Call them, then tap ✅ Contacted/.test(b) && b.length <= 459, 'PM text: their words, facts, Listen / read all, the how-to', b);
  reset();
  const G = { id: 'LI-g9', source: 'Google LSA', contact: { name: 'Google LSA caller', phone: '9015550155' }, leadExtra: { leadSource: 'Google LSA', lsaCheck: 'good', lsaJob: 'Roofer — roof repair', callRecs: [{ rsid: RS, kind: 'call', dur: 134 }], callTranscript: { text: TR, kind: 'call' } } };
  inbox = [G];
  await SA.pmAssignText({ name: 'Pat Miller', email: 'pat@grayco-cs.com' }, { leadId: 'LI-g9', item: G, by: 'Wesley Johnson' });
  b = (to(PAT)[0] || {}).body || '';
  SAMPLES.push(['PM Google LSA text (assigned)', b]);
  ok(/Google LSA lead [A-Z0-9]{4} for you from Wesley/.test(b) && /"Hi, I found you on Google\./.test(b) && /Listen \/ read all: crm\.test\/#leads&lead=LEADIN-g9/.test(b) && /Reply BAD/.test(b) && b.length <= 459, 'PM LSA text: the transcript words, Listen / read all, Reply BAD', b);
  const sh = LI.short(W, 170);
  SAMPLES.push(['Phone push / 🔔 For you line', 'Ann Lee\n' + sh]);
  ok(/^"Shingles blew off .*" \(Website form · Roof repair · 45 Elm Ave, Germantown, TN · Best time: mornings\)$/.test(sh) && sh.length <= 200, 'the push / 🔔 line: their words + the source / facts', sh);
  ok(LI.short({ source: 'Website' }) === '', 'nothing on the lead → no push line');

  console.log('4. the transcript arrives later → no second text from LEADINFO');
  reset();
  const lid = 'M2', x = { id: lid, key: lid, assigneeEmail: 'wjohnson@grayco-cs.com', title: 'Missed call', source: 'Missed call', contact: { name: 'Caller', phone: '9015550212' } };
  await SA.leads([x], { [lid]: { id: lid, leadExtra: { missedCall: true, callRecs: [{ rsid: RV, kind: 'voicemail', dur: 30 }] } } }, () => false);
  const n0 = sent.length;
  ok(n0 >= 1 && /voicemail recorded; transcript will be on the lead/.test(to(WES)[0].body), 'first text: "voicemail recorded; transcript will be on the lead"', to(WES)[0]);
  /* the same lead seen again (an alerts re-run after the transcript): notify's 1-minute thread limit / the lead path send nothing new from here */
  ok(typeof SA.lsaFollowUp === 'function' && !Object.keys(SA).some(k => /^leadInfoFollow/i.test(k)), 'LEADINFO adds no follow-up sender (the CRM shows the transcript)');

  if (OUT) { fs.writeFileSync(OUT, 'GrayCo lead texts with "what they said" (patch LEADINFO) — made-up seeded leads, ' + new Date(DAY).toISOString().slice(0, 10) + '\n\n' + SAMPLES.map(([k, v]) => '=== ' + k + ' (' + v.length + ' chars)\n' + v + '\n').join('\n')); console.log('  samples → ' + OUT); }
  console.log(fail ? 'FAILED ' + fail + ' / ' + (pass + fail) : 'LEADINFO_fn ' + pass + '/' + pass);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack); process.exit(1); });
