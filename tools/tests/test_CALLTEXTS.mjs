// test_CALLTEXTS.mjs <build-dir>: owner 12/23 — "all voicemails and texts from calls let us hear from crm so we can qualify that lead".
// Opens a missed-call lead on a computer and on a phone, plays the voicemail, reads the texts, marks one good and one not a lead; plays a
// customer's voicemail inside their job's Messages. Made-up people; no cloud, nothing is sent. WHO=admin|phone runs one.
import path from 'path'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.resolve(process.argv[2] || '.', 'tools/tests/lib/wN/harness_demo.mjs')).href);
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 600))); };
const build = path.resolve(process.argv[2] || '.'), ACC = H.ACCOUNTS, ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin'), SH = process.env.GC_SHOTS || '/tmp', now = Date.now(), ago = m => new Date(now - m * 6e4).toISOString();
const RS = 'RE' + 'a'.repeat(32), LOG = [['in', 'Hi, I just called about my porch roof'], ['out', 'Thanks for calling GrayCo. How can we help?', 'automatic answer'], ['in', 'It leaks when it rains hard'], ['in', 'The house is in Bartlett'], ['in', 'Any time after 3 works for me']].map((x, i) => ({ at: ago(50 - i * 8), dir: x[0], who: x[2] || '', text: x[1] }));
const WAV = (() => { const b = Buffer.alloc(44 + 8000); b.write('RIFF', 0); b.writeUInt32LE(36 + 8000, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(8000, 40); b.fill(128, 44); return b; })();
for (const who of ['admin', 'phone'].filter(w => !process.env.WHO || process.env.WHO === w)) {
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }]);
  H.cset('projects', [{ id: 'P1', name: 'Demo Porch', client: 'Casey Demo', clientPhone: '9015550133', status: 'Active', pm: ACC[ADM].name, createdAt: ago(9000), updatedAt: ago(90) }]);
  const L = (id, name, ph) => ({ id, name, phone: ph, source: 'Missed call', missedCall: true, stage: 'New Lead', type: 'Residential', leadExtra: { missedCall: true, callSid: 'CA1' + id, textLog: LOG }, createdAt: ago(60), updatedAt: ago(20) });
  H.cset('leads', [L('LV1', 'Pat Sample', '9015550142'), L('LV2', 'Jo Sample', '9015550143')]);
  H.cset('gc_job_messages', JSON.stringify([{ id: 'VM_1', pid: 'P1', authorId: 'call:9015550133', authorName: '📞 Casey Demo (voicemail)', text: 'Voicemail from Casey Demo, 34s.', tags: [], at: ago(5), source: 'call', channel: 'call', dir: 'in', files: [{ name: 'Voicemail 34s.mp3', ref: 'sb:crm-files/' + 'a'.repeat(64) + '.mp3', type: 'audio/mpeg' }] }]));
  const c = await H.computer('ct-' + who, { build, mobile: who === 'phone' });
  await c.ctx.route(/\/\.netlify\/functions\/call-recording/, r => { const q = new URL(r.request().url()).searchParams; const j = q.get('play') ? { ok: true, mime: 'audio/wav', b64: WAV.toString('base64') }
    : { ok: true, status: { transcribe: true, recording: true, voicemail: true, googleApi: { connected: true } }, info: { id: q.get('lead'), phone: '9015550142', callAtLabel: '12/23, 1:05 PM', outcome: 'missed', recs: [{ id: RS, kind: 'voicemail', dur: 34, durLabel: '34s' }], transcript: { summary: 'Porch roof leaks in hard rain, Bartlett, wants a call back after 3.', text: 'Hi, my porch roof leaks when it rains hard. I am in Bartlett. Please call me back after three.' }, log: LOG } };
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(j) }); });
  await H.signIn(c, ADM, 9000); await H.waitFor(c, () => !!window._gcLeadsHub && !!window._gcLeadMake && (window._crm && window._crm.leads || []).length > 1, null, 60000); await H.sleep(2500);
  await c.ev(() => { window._gcFileBlob = () => Promise.resolve(new Blob([new Uint8Array(8)])); });
  const open = async id => { await c.ev(() => window._setView('leads')); await H.sleep(1200); await c.ev(i => window._gcLeadsHub.open(i), id); await H.waitFor(c, () => { const b = document.getElementById('gc-call-rec'); return b && b.offsetHeight > 0; }, null, 15000); await H.sleep(900); };
  const press = q => c.ev(x => { const b = document.querySelector(x); if (!b) return 0; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!(e && (e === b || b.contains(e)))) return 'covered by ' + (e && (e.id || e.className)); b.click(); return r.height; }, q);
  await open('LV1');
  const t = await c.ev(() => { const b = document.getElementById('gc-call-rec'), r = b.getBoundingClientRect(); return { t: b.innerText, wide: b.scrollWidth > b.clientWidth + 1, right: r.right <= innerWidth + 1 }; });
  ok(/Play voicemail \(34s\)/.test(t.t) && /Porch roof leaks/.test(t.t), who + ': the voicemail and what they said are on the lead', t);
  ok(/It leaks when it rains hard/.test(t.t) && /Any time after 3/.test(t.t) && /Earlier texts \(1\)/.test(t.t), who + ': their texts are there too, the newest open', t);
  ok(!t.wide && t.right, who + ': it fits the screen', t);
  await c.ev(() => document.getElementById('gc-call-rec').scrollIntoView({ block: 'start' })); await H.sleep(400); await c.page().screenshot({ path: SH + '/calltexts_' + who + '.png' });
  let p = await press('#gc-call-rec [data-rec-play]'); await H.sleep(1200);
  ok(p > 30 && await c.ev(() => { const a = document.querySelector('#gc-call-rec audio'); return !!a && /^blob:/.test(a.src) && a.duration > 0; }), who + ': ▶ plays the voicemail right there', p);
  p = await press('#gc-call-rec [data-rec-good]'); await H.sleep(2500);
  ok(p >= 44 && await c.ev(() => { const l = window._crm.leads.find(x => x.id === 'LV1'); return !!(l.lwMade && l.lwMade.at) && !l.archived && /✓ Good lead/.test(document.getElementById('gc-call-rec').innerText); }), who + ': 👍 Good lead is saved', p);
  await open('LV2'); p = await press('#gc-call-rec [data-rec-not]'); await H.sleep(300); const p2 = await press('#gc-call-rec [data-rec-reason="Spam or wrong number"]'); await H.sleep(2500);
  ok(p >= 44 && p2 >= 44 && await c.ev(() => { const l = window._crm.leads.find(x => x.id === 'LV2'); return !!l && l.archived === true && /Spam/.test(l.archivedWhy); }), who + ': Not a lead asks why, then archives it (never deleted)', [p, p2, await c.ev(() => { const l = window._crm.leads.find(x => x.id === 'LV2'); return l && [l.archived, l.archivedWhy]; })]);
  await c.ev(() => window._gcMsgOne.open('job', 'P1')); await H.waitFor(c, () => !!document.querySelector('.mo-file[data-mo="play"]'), null, 15000).catch(() => {}); await H.sleep(600);
  p = await press('.mo-file[data-mo="play"]'); await H.sleep(800);
  ok(p > 20 && await c.ev(() => !!document.querySelector('.mo-in1 audio')), who + ": a customer's voicemail plays inside their job's Messages", p); await c.page().screenshot({ path: SH + '/calltexts_msg_' + who + '.png' });
  ok(!c.errs.length && !c.dialogs.length, who + ': no page errors, no pop-ups', [c.errs, c.dialogs]); await c.close();
}
console.log(`CALLTEXTS: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
