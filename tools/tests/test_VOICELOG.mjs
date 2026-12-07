// test_VOICELOG.mjs <build-dir> — patch VOICELOG (owner 12/7): 🎤 Talk my daily log.
//   A. node: _lib/voicelog.js (the PM's sentences sorted, nothing invented, the customer draft scrubbed) and voice-intake.js
//      "dailylog" with a fake AI helper (an invented line dropped, a price in its customer update taken out, its prompt).
//   B. the CRM (offline harness, made-up data, a fake speech recognition, a fake AI answer): a PM on an iPhone
//      · the job page's 🎤 Talk my daily log → tap and talk → the words come in live → ✨ Make my daily log
//      · the log's sections, today's photos with checkboxes (yesterday's not offered), the customer DRAFT has no prices / internal words
//      · 💾 Save → "✓ Saved" only once the cloud has it: the Site Book's daily log of today with the transcript and the photos
//      · nothing is posted without the tap; a price typed into the draft blocks the post; 📣 Post to portal → on the job's portal posts
//        (text without prices, the photos), no e-mail / text
//      · a job with its portal off: no post button
//      · no signal: the save is queued ("No signal" — not "Saved"), and goes up by itself when the signal is back
// Usage: node test_VOICELOG.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const SHOTS = process.env.GC_SHOTS || '/dev/shm/voicelog_shots/';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}

/* ── A. node ── */
console.log('A. node');
const VL = require(path.join(build, 'netlify/functions/_lib/voicelog.js'));
const SAID = 'Framed the back wall and set the two headers. Mike and Jose were here with the electrician. Drywall got delivered, 40 sheets. The inspection got pushed so we are waiting on the city. Tomorrow we start insulation. It was sunny and 60 degrees. The sub wants 2500 for the extra closet.';
const fb = VL.fallbackLog(SAID);
ok(/Framed the back wall/.test(fb.work) && /Mike and Jose/.test(fb.crew) && /Drywall got delivered/.test(fb.materials) && /waiting on the city/.test(fb.issues) && /Tomorrow we start insulation/.test(fb.next) && /sunny/.test(fb.weather), 'fallback: the PM\'s own sentences in work · crew · materials · issues · next · weather', fb);
const sc = VL.scrub('We framed the back wall. The sub wants $2500 for it. Their mistake held us up. Paid the crew 800. Internal: do not tell them about the rot. Insulation starts tomorrow.');
ok(sc.text === 'We framed the back wall. Insulation starts tomorrow.' && sc.cut.length === 4, 'scrub: prices, pay, blame and internal notes taken out', sc);
ok(VL.problems('Roof is 2,400 sq ft. We hung 120 sheets.').length === 0 && VL.problems('That will be 3,500.').length === 1, 'scrub: counts are fine, a bare amount is money');
ok(!VL.grounded('Installed the new windows.', SAID) && VL.grounded('Framed the back wall and set two headers.', SAID) && !VL.grounded('Drywall delivered, 70 sheets.', SAID), 'never invent: a line that was not said (or a number that was not said) is dropped');
const VI = require(path.join(build, 'netlify/functions/voice-intake.js'));
const AI = require(path.join(build, 'netlify/functions/_lib/ai.js'));
let asked = null;
AI.ask = async o => { asked = o; return { ok: true, out: { work: 'Framed the back wall and set the two headers. Installed new windows on the front.', crew: 'Mike and Jose with the electrician.', materials: 'Drywall delivered, 40 sheets.', issues: 'The inspection got pushed.', next_steps: 'Tomorrow we start insulation.', weather: 'Sunny, 60 degrees.', customer_update: 'Great day on the job: the back wall is framed. The extra closet will cost 2500 dollars. Insulation starts tomorrow.' } }; };
const R = await VI._test.dailyLog(SAID, { name: 'Kitchen - Maple' }, '2026-12-07');
ok(R.ok && R.ai && /Framed the back wall/.test(R.log.work) && !/windows/.test(R.log.work), 'dailylog: the AI\'s log kept in the PM\'s words, the invented "new windows" dropped', R.log.work);
ok(!/2500|cost|dollar/i.test(R.customer) && /back wall is framed/.test(R.customer) && /Insulation starts tomorrow/.test(R.customer), 'dailylog: the customer draft has no price', R.customer);
ok(asked && asked.tool.name === 'daily_log' && /NEVER add anything that was not said/.test(asked.content[0].text) && /NO prices/.test(asked.content[0].text) && !/claude-|opus|sonnet|haiku/i.test(JSON.stringify(asked)), 'the prompt: keep his words, never invent, no prices / internal / pay / blame; no model named here');
AI.ask = async () => ({ ok: false, why: 'no answer' });
const R2 = await VI._test.dailyLog(SAID, {}, '2026-12-07');
ok(!R2.ok && /Framed the back wall/.test(R2.log.work) && R2.customer && !/2500/.test(R2.customer), 'no AI answer: his sentences sorted, a scrubbed draft', R2);
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(T.includes('window._gcVoiceLogLib = module.exports') && T.includes('__GC_PATCH_VOICELOG__') && T.includes(fs.readFileSync(path.join(build, 'tools/voicelog_tail.js'), 'utf8')) && T.includes(fs.readFileSync(path.join(build, 'netlify/functions/_lib/voicelog.js'), 'utf8')), 'index.html carries tools/voicelog_tail.js and _lib/voicelog.js word for word');
ok(!/claude-|opus|sonnet|haiku/i.test(fs.readFileSync(path.join(build, 'tools/voicelog_tail.js'), 'utf8') + fs.readFileSync(path.join(build, 'netlify/functions/_lib/voicelog.js'), 'utf8')), 'no model names in the page code / the rules');

/* ── B. the CRM ── */
const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray'), PM = acct('Demo PM');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const TOK = 'A'.repeat(43), TOK2 = 'B'.repeat(43);
H.resetCloud();
H.cset('users', [
  { id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true, phone: '9015550100' },
  { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', payType: 'salary_commission', active: true, phone: '9015550111' }]);
H.cset('projects', [
  { id: 'P1', po: 'PO-3001', name: 'Kitchen - Maple', client: 'Sample Homeowner A', address: '101 Demo St', type: 'Residential Reno', pm: 'Demo PM', status: 'Active', contract: 30000, contractSigned: true, updatedAt: ago(1), portalUrl: 'https://crm.example.test/portal.html#t=' + TOK },
  { id: 'P2', po: 'PO-3002', name: 'Roof - Oak', client: 'Sample Homeowner B', address: '202 Demo Ave', type: 'Roofing', pm: 'Demo PM', status: 'Active', contract: 15000, contractSigned: true, updatedAt: ago(2), portalOff: true },
  { id: 'P3', po: 'PO-3003', name: 'Deck - Birch', client: 'Sample Homeowner C', address: '303 Demo Ct', type: 'Residential Reno', pm: 'Demo PM', status: 'Active', contract: 9000, contractSigned: true, updatedAt: ago(3), portalUrl: 'https://crm.example.test/portal.html#t=' + TOK2 }]);
const NOW = new Date().toISOString();
H.cset('gc_photos', [
  { id: 'ph1', jobId: 'P1', ref: 'sb:crm-files/demo-wall.jpg', thumbRef: 'sb:crm-files/demo-wall.jpg', tag: 'During', note: 'Back wall framed', by: 'Demo PM', at: NOW, addedAt: NOW, updatedAt: NOW },
  { id: 'ph2', jobId: 'P1', ref: 'sb:crm-files/demo-headers.jpg', tag: 'During', note: 'Headers', by: 'Demo PM', at: NOW, addedAt: NOW, updatedAt: NOW },
  { id: 'ph3', jobId: 'P1', ref: 'sb:crm-files/demo-old.jpg', tag: 'Before', note: 'Old kitchen', by: 'Demo PM', at: ago(3), addedAt: ago(3), updatedAt: ago(3) }]);
H.cset('schedule', []); H.cset('leads', []); H.cset('subs', []); H.cset('projectDocs', []); H.cset('punch', []); H.cset('timesheets', []); H.cset('gc_sitebook', []);
/* the fake AI helper: the real rules on a made-up answer (with an invented line and a price in the customer update) */
H.onFn('voice-intake', ({ body, query }) => {
  if (query && query.caps) return { ok: true, ai: true, transcribe: false };
  if (body && body.action === 'dailylog') return Object.assign({ ok: true }, VL.normalize({ work: 'Framed the back wall and set the two headers. Installed new windows.', crew: 'Mike and Jose were here with the electrician.', materials: 'Drywall got delivered, 40 sheets.', issues: 'The inspection got pushed so we are waiting on the city.', next_steps: 'Tomorrow we start insulation.', weather: 'Sunny and 60 degrees.', customer_update: 'The back wall is framed and the headers are set. The extra closet is 2500 dollars. Insulation starts tomorrow.' }, body.text, body.job));
  return { ok: true, actions: [] };
});
const MOCK = () => {
  try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {}
  window.__sr = { starts: 0, last: null };
  function SR(){ this.lang = ''; this.continuous = false; this.interimResults = false; }
  SR.prototype.start = function(){ window.__sr.starts++; window.__sr.last = this; };
  SR.prototype.stop = function(){ this.stopped = true; var r = this; setTimeout(function(){ if (r.onend) r.onend(); }, 10); };
  window.SpeechRecognition = SR; window.webkitSpeechRecognition = SR;
  window.__say = function(t, interim){ var r = window.__sr.last; if (!r || !r.onresult) return false; var res = [[{ transcript: t }]]; res[0].isFinal = !interim; r.onresult({ resultIndex: 0, results: res }); return true; };
};
const sitebook = () => { let v = H.cget('gc_sitebook'); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return Array.isArray(v) ? v : []; };
const logOf = pid => { const r = sitebook().find(x => x && x.id === pid); return r ? (r.logs || []).filter(x => x && !x.deleted) : []; };
const proj = pid => { let v = H.cget('projects'); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return (Array.isArray(v) ? v : []).find(p => p && p.id === pid) || {}; };
const until = async (fn, ms) => { const t0 = Date.now(); let v; while (Date.now() - t0 < (ms || 25000)) { try { v = await fn(); } catch (e) { v = null; } if (v) return v; await sleep(400); } try { return await fn(); } catch (e) { return null; } };
const SENDS = /sms|twilio|texts|send-?mail|email|notify|resend|gmail/i;
const OPEN = [];
try {
  console.log('B. a PM on an iPhone');
  const c = await H.computer('PM', { build, mobile: true, init: MOCK }); OPEN.push(c);
  const pg = c.page();
  await H.signIn(c, PM, 9000);
  await H.waitFor(c, () => !!document.querySelector('#_gcJobPick .gc-pmf[data-fs="1"]') && !!document.querySelector('#gc-fh-tabs[data-ra-bar]'), null, 45000);
  await H.waitFor(c, () => !!window._gcVoiceLog && !!(window._gcRP && window._gcRP.site && window._gcRP.site().logStart) && (window._crm && window._crm.projects || []).length >= 3, null, 60000);
  await sleep(2500);
  const tap = async sel => { const L = pg.locator(sel).first(); await L.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {}); await L.tap({ timeout: 5000 }).catch(async () => { await L.evaluate(e => e.click()).catch(() => {}); }); await sleep(500); };
  const vtext = () => c.ev(() => (document.getElementById('gc-vl') || {}).innerText || '');
  const st = which => c.ev(w => { const b = document.querySelector('#gc-vl [data-vl-st="' + w + '"]'); return b ? b.textContent : ''; }, which);

  /* the job page */
  let btn = '';
  for (let k = 0; k < 3 && !btn; k++) { await c.ev(() => window._gcJobDashboard('P1')); btn = await H.waitFor(c, () => { const b = document.querySelector('#_gcJobDash [data-vl-open="P1"]'); return b ? b.textContent.trim() : ''; }, null, 10000); }
  ok(/Talk my daily log/.test(btn || ''), 'the PM\'s phone job page: 🎤 Talk my daily log', btn);
  await pg.screenshot({ path: SHOTS + 'job_page.png' });
  await tap('#_gcJobDash [data-vl-open="P1"]');
  ok(await c.ev(() => !!document.getElementById('gc-vl') && document.querySelector('#gc-vl [data-vl-f="job"]').value === 'P1'), 'a tap opens the sheet on this job');
  ok(await c.ev(() => getComputedStyle(document.querySelector('#gc-vl .in')).backgroundColor === 'rgb(255, 255, 255)'), 'the sheet is light (no navy)');

  /* talk */
  await tap('#gc-vl [data-vl="talk"]');
  const t1 = await c.ev(() => ({ starts: window.__sr.starts, cont: window.__sr.last && window.__sr.last.continuous, on: document.querySelector('#gc-vl [data-vl="talk"]').classList.contains('on'), lab: document.querySelector('#gc-vl [data-vl="talk"]').textContent }));
  ok(t1.starts === 1 && t1.cont && t1.on && /Done/.test(t1.lab), 'tap and talk: the phone\'s speech recognition listens (continuous), the button says Done + the clock', t1);
  await c.ev(() => window.__say('Framed the back wall and set the two headers', true)); await sleep(200);
  const live = await c.ev(() => document.querySelector('#gc-vl [data-vl-f="said"]').value);
  ok(/Framed the back wall/.test(live), 'the words show live while talking', live);
  await c.ev(t => window.__say(t), SAID); await sleep(200);
  await tap('#gc-vl [data-vl="talk"]');
  const said = await c.ev(() => document.querySelector('#gc-vl [data-vl-f="said"]').value);
  ok(said === SAID, 'Done: the whole transcript is in the box (editable)', said);
  ok(await c.ev(() => !document.querySelector('#gc-vl [data-vl="talk"]').classList.contains('on')), 'listening stopped');
  const fn0 = c.fn.length;
  await tap('#gc-vl [data-vl="make"]');
  await H.waitFor(c, () => { const b = document.querySelector('#gc-vl [data-vl-log]'); return b && !b.hidden && document.querySelector('#gc-vl [data-vl-f="work"]'); }, null, 15000);
  await H.waitFor(c, () => document.querySelectorAll('#gc-vl [data-vl-pick]').length >= 2, null, 15000); await sleep(500);
  const L = await c.ev(() => { const v = k => (document.querySelector('#gc-vl [data-vl-f="' + k + '"]') || {}).value; return { work: v('work'), crew: v('crew'), materials: v('materials'), issues: v('issues'), next: v('next'), weather: v('weather'), cust: v('cust'),
    photos: [...document.querySelectorAll('#gc-vl [data-vl-pick]')].map(x => x.getAttribute('data-vl-pick') + ':' + x.checked), warn: document.querySelector('#gc-vl [data-vl-cwarn]').textContent }; });
  const dl = c.fn.slice(fn0).find(x => x.name === 'voice-intake' && x.body && x.body.action === 'dailylog');
  ok(dl && dl.body.text === SAID && dl.body.job && dl.body.job.name === 'Kitchen - Maple', '✨ Make my daily log → the CRM\'s AI helper (voice-intake "dailylog") with the transcript', dl && dl.body);
  ok(/Framed the back wall/.test(L.work) && !/windows/.test(L.work) && /Mike and Jose/.test(L.crew) && /Drywall/.test(L.materials) && /inspection/.test(L.issues) && /insulation/.test(L.next) && /Sunny/.test(L.weather), 'the log: work · crew · materials · issues · next steps · weather, in his words (the invented line dropped)', L);
  ok(L.cust && !/\$|\d{3,}|dollar|cost|price|pay|internal|invoice|sub\b/i.test(L.cust) && /back wall is framed/.test(L.cust) && !L.warn, 'the customer DRAFT: friendly, no prices, no internal words', L.cust);
  ok(L.photos.join() === 'ph1:true,ph2:true', 'today\'s photos of the job, ticked (yesterday\'s not offered)', [L.photos, await c.ev(() => ({ recs: window._gcPhotos.records().map(r => [r.id, r.jobId, r.at, r.deleted, r.source]), today: window._gcVoiceLog.photosToday("P1").length }))]);
  ok(await c.ev(() => !!document.querySelector('#gc-vl [data-vl="post"]')), 'the job\'s portal is on: 📣 Post to portal is there');
  await pg.screenshot({ path: SHOTS + 'sheet_log.png' });

  /* nothing has been posted or saved yet */
  await sleep(1500);
  ok(!(proj('P1').portalPosts || []).length, 'nothing is posted without the tap (the cloud\'s job has no portal post)');
  ok(!logOf('P1').some(l => l.voice), 'nothing is saved before 💾 Save');

  /* untick one photo, save */
  await c.ev(() => { document.querySelector('#gc-vl [data-vl-pick="ph2"]').click(); });
  await tap('#gc-vl [data-vl="save"]');
  const s1 = await st('log');
  ok(/Saving|Saved/.test(s1), 'Save: "Saving…" first', s1);
  const saved = await until(async () => /✓ Saved/.test(await st('log')), 25000);
  const lg = logOf('P1').find(l => l.voice);
  ok(saved && lg, '"✓ Saved" — and the cloud has today\'s daily log', [await st('log'), lg && lg.id]);
  ok(lg && lg.voice[0].transcript === SAID && lg.voice[0].how === 'speech' && lg.voice[0].by === 'Demo PM', 'the log keeps the transcript (who, how)', lg && lg.voice);
  ok(lg && /Framed the back wall/.test(lg.work) && /inspection/.test(lg.delays) && /insulation/.test(lg.next) && /Mike and Jose/.test(lg.crew) && /Drywall/.test(lg.materials) && /Sunny/.test(lg.weather), 'the Site Book\'s daily log has every section', lg);
  ok(lg && lg.photos.map(x => x.id).join() === 'ph1' && lg.photos[0].ref === 'sb:crm-files/demo-wall.jpg', 'the photo ticked is attached (the unticked one is not)', lg && lg.photos);
  ok(!(proj('P1').portalPosts || []).length, 'saving did not post anything');

  /* a price typed into the draft blocks the post */
  await c.ev(() => { const t = document.querySelector('#gc-vl [data-vl-f="cust"]'); window.__draft = t.value; t.value = t.value + ' The extra closet is $2,500.'; t.dispatchEvent(new Event('input', { bubbles: true })); });
  const warn = await c.ev(() => document.querySelector('#gc-vl [data-vl-cwarn]').textContent);
  ok(/price or money/.test(warn), 'a price typed into the draft: a warning', warn);
  await tap('#gc-vl [data-vl="post"]'); await sleep(1500);
  ok(/Not posted/.test(await st('post')) && !(proj('P1').portalPosts || []).length, '… and Post refuses it (nothing in the portal)', await st('post'));
  await c.ev(() => { const t = document.querySelector('#gc-vl [data-vl-f="cust"]'); t.value = window.__draft; t.dispatchEvent(new Event('input', { bubbles: true })); });

  /* the tap */
  const fnP = c.fn.length;
  await tap('#gc-vl [data-vl="post"]');
  const posted = await until(() => (proj('P1').portalPosts || []).find(x => /^pp_vl_/.test(x.id)), 30000);
  ok(posted && posted.text === (await c.ev(() => window.__draft)) && posted.by === 'Demo PM' && posted.files.length === 1 && posted.files[0].ref === 'sb:crm-files/demo-wall.jpg', '📣 Post to portal → the job\'s portal posts (the draft, the photo ticked)', posted);
  ok(posted && !/\$|\d{3,}|dollar|cost|price/i.test(posted.text), 'the post has no price', posted && posted.text);
  const ps = await until(async () => /✓ Posted/.test(await st('post')) ? await st('post') : null, 30000);
  ok(!!ps, '"✓ Posted" once the cloud has it', [await st('post'), await c.ev(() => ({ vl: window._gcVoiceLog.state(), live: window._gcLiveDebug && window._gcLiveDebug(), q: window._gcSyncQ && window._gcSyncQ.state(), fg: window.__gcFG && window.__gcFG.state && { g: window.__gcFG.state().guarded, d: window.__gcFG.state().dirty } }))]);
  const sends = c.fn.slice(fnP).filter(x => SENDS.test(x.name)).map(x => x.name);
  ok(!sends.length, 'no e-mail or text to the customer', sends);
  const lg2 = await until(() => logOf('P1').find(l => l.portal === 'posted' && l.portalPostId === posted.id), 20000);
  ok(!!lg2, 'the daily log notes the portal post', logOf('P1').map(l => [l.portal, l.portalPostId]));
  await pg.screenshot({ path: SHOTS + 'sheet_posted.png' });
  await c.ev(() => window._gcVoiceLog.close());

  /* the Site Book shows it */
  const sbh = await c.ev(() => window._gcVoiceLog.sbHtml(window._gcRP.site().logGet('P1')));
  ok(/Said by Demo PM/.test(sbh) && /Next steps/.test(sbh) && /Posted to the customer portal/.test(sbh), 'the Site Book\'s daily log shows what was said and the post', sbh.slice(0, 200));

  /* portal off */
  await c.ev(() => window._gcVoiceLog.open('P2')); await sleep(300);
  await c.ev(() => { const t = document.querySelector('#gc-vl [data-vl-f="said"]'); t.value = 'Tore off the old shingles on the back side. Tomorrow we dry in.'; });
  await tap('#gc-vl [data-vl="make"]');
  await H.waitFor(c, () => !!document.querySelector('#gc-vl [data-vl-f="cust"]'), null, 15000);
  const off = await c.ev(() => ({ post: !!document.querySelector('#gc-vl [data-vl="post"]'), ask: !!document.querySelector('#gc-vl [data-vl="ask"]'), note: (document.querySelector('#gc-vl [data-vl-off]') || {}).textContent || '' }));
  ok(!off.post && !off.ask && /portal is off/.test(off.note), 'the job\'s portal is off: no post button (a note says why)', off);
  await c.ev(() => window._gcVoiceLog.close());

  /* no signal */
  await c.ev(() => window._gcVoiceLog.open('P3')); await sleep(300);
  /* no signal: every call to the cloud and to the CRM's functions fails (the harness answers through routes, so they are cut here) */
  const CUT = /ieeonhpfahmwwecizdut\.supabase\.co\/rest\/|\/\.netlify\/functions\//; const cut = r => r.abort('internetdisconnected');
  await c.ctx.route(CUT, cut);
  await c.ev(() => { const t = document.querySelector('#gc-vl [data-vl-f="said"]'); t.value = 'Set the deck posts and poured the footings. Tomorrow we frame the joists.'; });
  await tap('#gc-vl [data-vl="make"]');
  await H.waitFor(c, () => !!document.querySelector('#gc-vl [data-vl-f="work"]'), null, 15000);
  const offWork = await c.ev(() => document.querySelector('#gc-vl [data-vl-f="work"]').value);
  ok(/Set the deck posts/.test(offWork), 'no signal: the sentences are sorted on the phone, word for word', offWork);
  await tap('#gc-vl [data-vl="save"]');
  const q1 = await until(async () => /No signal/.test(await st('log')) ? await st('log') : null, 20000);
  ok(!!q1 && !/✓ Saved/.test(q1), 'no signal: "No signal — kept on this device", never "Saved"', await st('log'));
  ok(!logOf('P3').length, 'the cloud does not have it yet');
  ok(await c.ev(() => { const s = window._gcRP.site().state(); const lg = window._gcRP.site().logGet('P3'); return s.dirty && !!lg && /deck posts/.test(lg.work); }), 'it is queued on the phone (the Site Book\'s own queue)');
  await c.ctx.unroute(CUT, cut);
  const back = await until(async () => /✓ Saved/.test(await st('log')), 45000);
  ok(back && logOf('P3').some(l => /deck posts/.test(l.work || '')), 'signal back: it goes up by itself and then says "✓ Saved"', [await st('log'), logOf('P3').length, await c.ev(() => ({ sb: window._gcRP.site().state(), vl: window._gcVoiceLog.state(), online: navigator.onLine, hidden: document.hidden }))]);
  await c.ev(() => window._gcVoiceLog.close());
  ok(!c.errs.filter(e => /voicelog|_gcVoiceLog|gc-vl/i.test(e)).length, 'no page errors from the sheet', c.errs.slice(0, 5));
} catch (e) { fail++; console.log('  ✗ FAIL the browser run threw: ' + (e && e.stack || e)); }
for (const c of OPEN) await c.close().catch(() => {});
try { const b = OPEN[0] && OPEN[0].b; if (b) await b.close(); } catch (e) {}
console.log(`VOICELOG ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
