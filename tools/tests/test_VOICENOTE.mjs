// test_VOICENOTE.mjs <build-dir> — patch VOICENOTE (hands-free 🎤 voice note) + patch SUBFILTER, made-up data only.
//   The owner on an iPhone (390 wide, iPhone Safari user agent, the installed app = standalone), a mocked SpeechRecognition that
//   "hears" fake results, a mocked speechSynthesis that records what is said out loud:
//   · node: _gcVoiceNote.parse — post / post it / save / send it / post to <job> / which job / cancel / new line
//   · 🚗 Drive mode → 🎤 Voice note: the sheet opens IN the tap and listens at once (one start, no second tap), "🎙 Listening…" and
//     the words as they come; no other page / tab / view between the tap and the sheet (setView, hash, grayco_view, the Home kept)
//   · "post" → saved on the job's notes without the word "post", and "Posted to <job>" said out loud
//   · "cancel" → nothing saved, the sheet gone, "Cancelled" said
//   · "post to Brinkley" → that job picked, the note on it, "Posted to Brinkley …"
//   · a silence (the phone ends the recognition) → it listens again by itself; ⏹ Stop → it does not
//   · a blocked sub (Knockout …) and an unapproved portal sign-up named in the words: never in the Who field / suggestions / hint /
//     schedule entry / Find a Sub; only an approved flooring sub is hinted (staff only); nothing is sent to any sub
//   · the red 🎤 (no Speak) listens at once too; the installed app (standalone) listens too
// Usage: node test_VOICENOTE.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const build = process.argv[2];
if (!build) { console.error('usage: node test_VOICENOTE.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/voicenote/';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}

/* ── A. node: the words ── */
console.log('A. the commands (node)');
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const blk = /<script id="gc-patch-voicenote">([\s\S]*?)<\/script>/.exec(html);
ok(!!blk && html.indexOf('<script id="gc-patch-voicenote">') < html.indexOf('</head>'), 'the VOICENOTE script is in <head> (its tap listener is the first on the window)');
const fw = { document: { getElementById(){ return null; }, querySelectorAll(){ return []; } }, addEventListener(){}, setTimeout };
fw.window = fw; vm.runInNewContext(blk[1], { window: fw });
const P = fw._gcVoiceNote.parse;
const pc = (t, cmd, job, text) => { const r = P(t); ok(r.cmd === cmd && r.job === (job || '') && r.text === (text == null ? r.text : text), JSON.stringify(t) + ' → ' + (cmd || 'text') + (job ? ' (' + job + ')' : ''), r); };
pc('post', 'post', '', ''); pc('Post.', 'post', '', ''); pc('post it', 'post', '', ''); pc('save', 'post', '', ''); pc('send it', 'post', '', '');
pc('tile is set in the main bath post it', 'post', '', 'tile is set in the main bath');
pc('post to Brinkley', 'post', 'Brinkley', ''); pc('drywall delivered, post to the Brinkley job', 'post', 'Brinkley', 'drywall delivered,');
pc('cancel', 'cancel', '', ''); pc('never mind', 'cancel', '', ''); pc('which job', 'which', '', '');
pc('set the fence post', '', '', 'set the fence post'); pc('save the old cabinets for the customer', '', '');
ok(P('first coat done new line second coat tomorrow').text === 'first coat done\nsecond coat tomorrow', '"new line" → a new line');

/* ── B. the CRM ── */
const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const NICK = acct('Nick Gray');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true, phone: '9015550100' }]);
H.cset('projects', [
  { id: 'PD1', po: 'PO-5001', name: 'Druluck - Tree & roof', client: 'Sample Druluck', address: '77 Demo Oak Dr', type: 'Residential Reno', pm: 'Nick Gray', status: 'Active', contract: 12000, contractSigned: true, updatedAt: ago(0) },
  { id: 'PD2', po: 'PO-5002', name: 'Brinkley - Kitchen', client: 'Sample Brinkley', address: '12 Demo Elm St', type: 'Residential Reno', pm: 'Nick Gray', status: 'Active', contract: 30000, contractSigned: true, updatedAt: ago(1) }]);
const SUBS = [
  { id: 'SB1', name: 'Knockout Interiors', contact: 'Dustin Sample', trade: 'Flooring', isSub: true, email: 'ko@demo.test', phone: '9015550170', subFlag: 'dnu', subBlocked: { id: 'blk1', email: 'ko@demo.test', at: ago(6), by: 'Nick Gray' } },
  { id: 'SBPpend', name: 'Pending Floors LLC', contact: 'Pat Sample', trade: 'Flooring', isSub: true, email: 'pend@demo.test', source: 'portal', portalHold: true, portal: { status: 'pending' } },
  { id: 'SG1', name: 'Sample Floor Pros', contact: 'Gale Sample', trade: 'Flooring', isSub: true, email: 'floorpros@demo.test', status: 'Active' }];
H.cset('subs', SUBS); H.cset('vendors', SUBS); H.cset('schedule', []); H.cset('leads', []); H.cset('projectDocs', []);
const MOCK = () => {
  try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {}
  window.__sr = { starts: 0, stops: 0, last: null, inClick: [] };
  function SR(){ this.lang = ''; this.continuous = false; this.interimResults = false; }
  SR.prototype.start = function(){ window.__sr.starts++; window.__sr.last = this; window.__sr.inClick.push(!!window.__inClick); };
  SR.prototype.stop = function(){ window.__sr.stops++; this.stopped = true; };
  window.SpeechRecognition = SR; window.webkitSpeechRecognition = SR;
  window.__say = function(t, interim){ const r = window.__sr.last; if (!r || !r.onresult) return false; const res = [[{ transcript: t }]]; res[0].isFinal = !interim; r.onresult({ resultIndex: 0, results: res }); return true; };
  window.__spoken = [];
  window.SpeechSynthesisUtterance = function(t){ this.text = t; };
  try { Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak(u){ window.__spoken.push(u.text); }, cancel(){} } }); } catch (e) {}
  /* where the screen goes: views, hash, history, the screens put on the page */
  window.__nav = []; const rec = (k, v) => { if (window.__navOn) window.__nav.push(k + ':' + v); };
  addEventListener('click', () => { window.__inClick = true; setTimeout(() => { window.__inClick = false; }, 0); }, true);
  const si = Storage.prototype.setItem; Storage.prototype.setItem = function(k, v){ if (k === 'grayco_view') rec('view', v); return si.apply(this, arguments); };
  addEventListener('hashchange', () => rec('hash', location.hash));
  addEventListener('popstate', () => rec('pop', location.href));
  /* (no wrapper on window._setView: a recorder over it fights the CRM's own wrapper marks and stacks layers) — the view is grayco_view */
  const ps = history.pushState; history.pushState = function(st, t, u){ if (!(st && st.gcNav)) rec('push', u); return ps.apply(this, arguments); };
  document.addEventListener('DOMContentLoaded', () => new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.id !== '_gcMicOv' && (n.matches('.gc-ra-sheet,.gc-fh-sheet,.gc-pmf-sheet,.gcji-page,#gcja-job,#_gcJobDash,.gc-fs-sheet,._gcSheetOv'))) rec('screen', n.id || n.className); }))).observe(document.body, { childList: true }));
};
const OPEN = [];
async function phone(who){
  const c = await H.computer(who, { build, mobile: true, init: MOCK }); OPEN.push(c);
  await H.signIn(c, NICK, 9000);
  await H.waitFor(c, () => !!document.querySelector('#_gcJobPick') && !!window._gcAUTAI && !!window._gcVoiceNote, null, 60000);
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 2 && (window._crm.subs || []).some(r => r && r.id === 'SG1'), null, 30000);
  await sleep(2500);
  /* 🚗 Drive mode on for this person (it is off by default, per person) */
  await c.ev(() => { try { if (window._gcDriveMode && !window._gcDriveMode.on()) window._gcDriveMode.set(true); } catch (e) {} });
  await H.waitFor(c, () => { const b = document.querySelector('#_gcJobPick .gc-fs-drive [data-fs-dr="voice"]'); if (!b) window.dispatchEvent(new Event('resize')); return !!(b && b.getClientRects().length); }, null, 30000);
  return c;
}
const until = async (fn, ms) => { const t0 = Date.now(); let v; while (Date.now() - t0 < (ms || 20000)) { try { v = await fn(); } catch (e) { v = null; } if (v) return v; await sleep(300); } try { return await fn(); } catch (e) { return null; } };
const proj = (c, id) => c.ev(i => (window._crm.projects || []).find(p => p && p.id === i) || null, id);
const SENDFN = /sms|twilio|text-|send-?mail|email-send|notify|resend|gmail|invite/i, SENDOP = /send|invite|notify|text|sms|mail|share|post|award|offer/i;
const isSend = x => { const b = (x && x.body) || {}; return SENDFN.test(s0(x && x.name)) || (/portal-access|subportal|sub-portal|bid-hub|gc-portal|comms/i.test(s0(x && x.name)) && SENDOP.test(s0(b.action) + ' ' + s0(b.op))); };
function s0(v){ return v == null ? '' : String(v); }
async function tapSel(c, sel){
  const L = c.page().locator(sel).first(); await L.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {}); await sleep(250);
  const bb = await L.boundingBox().catch(() => null);
  const hit = bb ? await c.ev(p => { const e = document.elementFromPoint(p.x, p.y); return e ? (e.id || e.className || e.tagName) + ' < ' + (e.parentElement && (e.parentElement.id || e.parentElement.className)) : 'none'; }, { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 }) : 'no box';
  if (process.env.VN_DEBUG) console.log('    tap', sel, JSON.stringify(bb), hit);
  if (bb) await c.page().touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); else await L.evaluate(e => e.click()).catch(() => {});
}
async function openDrive(c){
  await c.ev(() => { window._gcAUTAI.closeMic(); window.__sr.starts = 0; window.__sr.inClick = []; window.__spoken = []; });
  await H.waitFor(c, () => [...document.querySelectorAll('[data-ra-a="speak"]')].some(b => b.getClientRects().length), null, 8000);
  const sel = await c.ev(() => { const b = [...document.querySelectorAll('#_gcJobPick .gc-fs-drive [data-fs-dr="voice"], #_gcJobPick [data-ra-a="speak"]')].find(x => x.getClientRects().length); if (!b) return ''; b.setAttribute('data-vn-test', '1'); return '[data-vn-test="1"]'; });
  if (sel) { await tapSel(c, sel); await c.ev(() => { const b = document.querySelector('[data-vn-test]'); if (b) b.removeAttribute('data-vn-test'); }); }
  if (!(await c.ev(() => !!document.getElementById('_gcMicOv')))) await c.ev(() => { const b = document.createElement('button'); b.setAttribute('data-ra-a', 'speak'); document.body.appendChild(b); b.click(); b.remove(); });
  await sleep(500);
}

try {
  console.log('B. the owner on an iPhone — 🚗 Drive mode → 🎤 Voice note');
  const c = await phone('NICK');
  const fn0 = c.fn.length;
  /* the tap, synchronously: the sheet is there and listening when the click returns */
  const sync = await c.ev(() => { window.__nav = []; window.__navOn = true; const v0 = localStorage.getItem('grayco_view'); const b = document.querySelector('#_gcJobPick .gc-fs-drive [data-fs-dr="voice"]'); if (!b) return { none: true };
    b.click(); return { v0, open: !!document.getElementById('_gcMicOv'), starts: window.__sr.starts, inClick: window.__sr.inClick.slice() }; });
  ok(sync.open && sync.starts === 1, 'the sheet opens and the phone listens inside the tap itself (one step, one start)', sync);
  ok(sync.inClick && sync.inClick[0] === true, 'the recognition starts during the tap (iOS needs the tap)', sync.inClick);
  await sleep(1500);
  const nav = await c.ev(() => ({ nav: window.__nav.slice(), view: localStorage.getItem('grayco_view'), home: !!document.querySelector('#_gcJobPick'), panel: (document.querySelector('#_gcVnLive [data-vn="big"]') || {}).textContent, recHidden: (document.getElementById('_gcMicRec') || {}).style && document.getElementById('_gcMicRec').style.display, starts: window.__sr.starts }));
  ok(nav.nav.length === 0, 'no other page, tab, view, hash or screen between the tap and the voice note', nav.nav);
  ok(nav.view === sync.v0 && nav.home, 'the screen underneath stays the Home (grayco_view unchanged)', nav);
  ok(/🎙 Listening/.test(nav.panel || '') && nav.recHidden === 'none' && nav.starts === 1, 'a big "🎙 Listening…" — no "Tap to talk" to press, still one start', nav);
  await c.ev(() => { window.__navOn = false; window._gcAUTAI.closeMic(); });

  /* a real finger tap on the Drive mode tile */
  await c.ev(() => { window.__nav = []; window.__navOn = true; });
  await c.ev(() => { window._gcAUTAI.closeMic(); window.__sr.starts = 0; try { if (window._gcDriveMode && !window._gcDriveMode.on()) window._gcDriveMode.set(true); } catch (e) {} });
  /* the 🚗 Drive mode tile, or the 🎤 Speak tile when this person's Drive mode is off (a cloud copy of the prefs can turn it off) */
  await H.waitFor(c, () => [...document.querySelectorAll('#_gcJobPick .gc-fs-drive [data-fs-dr="voice"], #_gcJobPick [data-ra-a="speak"]')].some(b => b.getClientRects().length), null, 20000); await sleep(800);
  /* the Home is drawn again now and then: find the tile and tap its spot at once (again if the tap landed on a redrawn tile) */
  for (let k = 0; k < 12 && !(await c.ev(() => !!document.getElementById('_gcMicOv'))); k++) {
    const pt = await c.ev(() => { const b = [...document.querySelectorAll('#_gcJobPick .gc-fs-drive [data-fs-dr="voice"], #_gcJobPick [data-ra-a="speak"]')].find(x => { const r = x.getBoundingClientRect(); return r.height > 20 && r.top >= 0 && r.bottom <= innerHeight; });
      if (!b) { const x = [...document.querySelectorAll('#_gcJobPick .gc-fs-drive [data-fs-dr="voice"], #_gcJobPick [data-ra-a="speak"]')].find(y => y.getClientRects().length); if (x) x.scrollIntoView({ block: 'center' }); return null; } const r = b.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2, h = document.elementFromPoint(x, y); return h && (h === b || b.contains(h)) ? { x, y } : null; });
    if (pt) await c.page().touchscreen.tap(pt.x, pt.y);
    await sleep(500);
  }
  const t1 = await c.ev(() => ({ open: !!document.getElementById('_gcMicOv'), starts: window.__sr.starts, nav: window.__nav.slice(), taps: window._gcVoiceNote.state().taps }));
  ok(t1.open && t1.starts === 1 && t1.nav.length === 0, 'a finger tap: the voice note at once, listening, nothing else on the way', t1);
  await c.ev(() => { window.__navOn = false; });
  await sleep(700);
  ok((await c.ev(() => window.__sr.starts)) === 1, 'a second press of the same tap (the tap-replay) does not open it again', await c.ev(() => window.__sr.starts));

  /* live words, then "post" */
  await c.ev(() => window.__say('tile is set in the', true)); await sleep(200);
  const live1 = await c.ev(() => document.querySelector('#_gcVnLive [data-vn="live"]').textContent);
  ok(/tile is set in the/.test(live1), 'the words show as they come (live transcript)', live1);
  await c.ev(() => window.__say('Tile is set in the main bath')); await sleep(300);
  const job0 = await c.ev(() => document.getElementById('_gcMicJob').value);
  const jn0 = job0 === 'PD2' ? 'Brinkley - Kitchen' : 'Druluck - Tree & roof';
  await c.page().screenshot({ path: SHOTS + 'listening_390.png', scale: 'css' });
  await c.ev(() => window.__say('post'));
  const posted = await until(() => c.ev(() => window.__spoken.find(t => /^Posted/.test(t)) || null), 12000);
  const diag = posted ? null : await c.ev(() => { Error.stackTraceLimit = 60; try { window._setProjects(L => (L || []).map(p => p && p.id === 'PD1' ? Object.assign({}, p, { updates: [{ text: 'diag', at: new Date().toISOString() }].concat(p.updates || []), updatedAt: new Date().toISOString() }) : p)); return 'setProjects ok'; } catch (e) { return String(e && e.stack).split('\n').slice(0, 60).join('\n'); } });
  ok(!!posted && posted.indexOf('Posted to ' + jn0) === 0, '"post" → "Posted to ' + jn0 + '" said out loud', { posted, spoken: await c.ev(() => window.__spoken), diag });
  await until(async () => { const p = await proj(c, job0); return p && (p.updates || []).some(u => /Tile is set in the main bath/.test(u.text)); }, 8000);
  const p0 = await proj(c, job0);
  const u0 = p0 && (p0.updates || [])[0];
  ok(!!u0 && /Tile is set in the main bath/.test(u0.text) && !/post\b/i.test(u0.text) && u0.source === 'voice', 'saved in the job\'s notes, without the word "post"', { u0, job0, other: await proj(c, job0 === 'PD1' ? 'PD2' : 'PD1').then(p => p && p.updates) });
  await sleep(1800);
  ok(!(await c.ev(() => !!document.getElementById('_gcMicOv'))), 'the sheet closes by itself after posting');

  /* "cancel" */
  await openDrive(c);
  const n1 = ((await proj(c, 'PD1')).updates || []).length + ((await proj(c, 'PD2')).updates || []).length;
  await c.ev(() => window.__say('this one is wrong')); await sleep(200);
  await c.ev(() => window.__say('cancel')); await sleep(600);
  const cx = await c.ev(() => ({ open: !!document.getElementById('_gcMicOv'), spoken: window.__spoken.slice() }));
  const n2 = ((await proj(c, 'PD1')).updates || []).length + ((await proj(c, 'PD2')).updates || []).length;
  ok(!cx.open && n2 === n1 && cx.spoken.some(t => /^Cancelled/.test(t)), '"cancel" → nothing saved, the sheet gone, "Cancelled" said', { cx, n1, n2 });

  /* "post to Brinkley" */
  await openDrive(c);
  await c.ev(() => { const s = document.getElementById('_gcMicJob'); s.value = 'PD1'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await c.ev(() => window.__say('Drywall delivered to the garage')); await sleep(200);
  await c.ev(() => window.__say('which job')); await sleep(200);
  ok((await c.ev(() => window.__spoken.slice(-1)[0] || '')).indexOf('This note goes to Druluck') === 0, '"which job" → it says which job the note goes to');
  await c.ev(() => window.__say('post to Brinkley'));
  const p2s = await until(() => c.ev(() => window.__spoken.find(t => /^Posted/.test(t)) || null), 12000);
  await until(async () => { const p = await proj(c, 'PD2'); return p && (p.updates || []).some(u => /Drywall delivered/.test(u.text)); }, 8000);
  const pb = await proj(c, 'PD2'), ub = pb && (pb.updates || [])[0];
  ok(/^Posted to Brinkley - Kitchen/.test(p2s || ''), '"post to Brinkley" → "Posted to Brinkley - Kitchen"', { p2s, spoken: await c.ev(() => window.__spoken), res: await c.ev(() => [...document.querySelectorAll('._gcARes, #_gcVnLive [data-vn="msg"]')].map(x => x.textContent)), job: await c.ev(() => document.getElementById('_gcMicJob') && document.getElementById('_gcMicJob').value) });
  ok(!!ub && /^(🎤 )?Drywall delivered to the garage$/.test(ub.text.trim()) && !/which job|post to/i.test(ub.text), 'the note is on the Brinkley job, without the command words', ub);
  ok(!((await proj(c, 'PD1')).updates || []).some(u => /Drywall delivered/.test(u.text)), 'and not on the job that was picked before');

  /* a silence → listens again; ⏹ Stop → no more */
  await openDrive(c);
  const r1 = await c.ev(() => { const r = window.__sr.last; r.onend(); return window.__sr.starts; });
  ok(r1 === 2, 'a silence (the phone ended the recognition) → it listens again by itself', r1);
  await c.ev(() => document.querySelector('#_gcVnLive [data-vn="stop"]').click()); await sleep(200);
  const r2 = await c.ev(() => { const r = window.__sr.last; try { r.onend(); } catch (e) {} return { starts: window.__sr.starts, big: document.querySelector('#_gcVnLive [data-vn="big"]').textContent, btn: document.querySelector('#_gcVnLive [data-vn="stop"]').textContent, post: !!document.querySelector('#_gcVnLive [data-vn="post"]') }; });
  ok(r2.starts === 2 && /Not listening/.test(r2.big) && /Listen/.test(r2.btn) && r2.post, '⏹ Stop → it stays stopped; 🎙 Listen and ✅ Post stay as buttons', r2);
  const until0 = await c.ev(() => window._gcVoiceNote.state().until - Date.now());
  ok(until0 > 100000 && until0 <= 120000, 'the hands-free window is about 2 minutes', until0);
  await c.ev(() => window._gcAUTAI.closeMic());

  /* the blocked / unapproved subs */
  console.log('C. a blocked and an unapproved sub named in the words');
  await openDrive(c);
  await c.ev(() => window.__say('Knockout flooring Monday at 8 am for 2 days')); await sleep(900);
  const ko = await c.ev(() => { const ov = document.getElementById('_gcMicOv'); return { html: ov.innerHTML, hint: (document.querySelector('#_gcVnLive [data-vn="hint"]') || {}).textContent || '', chips: [...ov.querySelectorAll('#_gcMicDest .on')].map(b => b.getAttribute('data-d')).join() }; });
  await c.ev(() => document.getElementById('_gcMicGo').click()); await sleep(600);
  const card = await c.ev(() => { const w = document.querySelector('[data-vs] [data-v="who"]'); const dl = [...document.querySelectorAll('#_gcVsWho option')].map(o => o.value); return { who: w ? w.value : null, dl, html: document.getElementById('_gcMicOv').innerHTML.replace(/<textarea[\s\S]*?<\/textarea>/g, '').replace(/<div class="gcvn-live"[\s\S]*?<\/div>/, '') }; });
  ok(ko.chips === 'sched', 'the words read as a schedule entry', ko.chips);
  ok(card.who !== null && !/knockout|pending|dustin/i.test(card.who), 'the Who field never names the blocked / unapproved sub', card.who);
  ok(!card.dl.some(n => /knockout|pending floors/i.test(n)) && card.dl.includes('Sample Floor Pros'), 'the Who suggestions: the approved sub only', card.dl);
  ok(/Sample Floor Pros/.test(ko.hint) && /Staff only/.test(ko.hint) && !/Knockout|Pending/i.test(ko.hint), 'the trade hint (staff only) lists the approved flooring sub only', ko.hint);
  ok(!/Knockout Interiors|Pending Floors/.test(card.html), 'neither hidden sub\'s name is anywhere on the sheet (outside what was said)');
  await c.ev(() => { const w = document.querySelector('[data-vs] [data-v="who"]'); w.value = 'Knockout'; w.dispatchEvent(new Event('input', { bubbles: true })); });
  await c.ev(() => window.__say('post'));
  await until(() => c.ev(() => window.__spoken.find(t => /^Posted|^Not posted/.test(t)) || null), 12000);
  const sch = await c.ev(() => { let L = null; try { window._setSchedule(p => { L = p; return p; }); } catch (e) {} return (L || []).filter(x => x && x.source === 'voice'); });
  ok(sch.length >= 1 && sch.every(x => !/knockout|pending/i.test(JSON.stringify([x.vendor, x.notes, x.sub, x.subId, x.vendorId]))), 'the schedule entry never carries the blocked sub (even typed in)', sch.map(x => [x.vendor, x.notes]));
  const sent = c.fn.slice(fn0).filter(isSend);
  ok(sent.length === 0, 'nothing was sent to any sub (no text / e-mail / invite / portal call) during any voice note', sent.map(x => JSON.stringify(x).slice(0, 160)));
  /* Find a Sub */
  await c.ev(() => window._gcOpenSubSearch && window._gcOpenSubSearch()); await sleep(700);
  const fs1 = await c.ev(() => { const o = document.querySelector('._gcSheetOv'); const t = o ? o.innerText : ''; if (o) o.remove(); return t; });
  ok(/Sample Floor Pros/.test(fs1) && !/Knockout|Pending Floors/.test(fs1), 'Find a Sub lists the approved sub only', fs1.slice(0, 300));
  await c.page().screenshot({ path: SHOTS + 'after_sub_390.png', scale: 'css' });

  /* the red 🎤 and the installed app */
  console.log('D. the red 🎤 and the installed app');
  await c.ev(() => { window._gcAUTAI.closeMic(); window.__sr.starts = 0; window._gcAUTAI.mic(); });
  ok((await c.ev(() => ({ s: window.__sr.starts, p: !!document.getElementById('_gcVnLive') }))).s === 1, 'the red 🎤 / 💎 Voice note (no Speak) listens at once too');
  await c.ev(() => window._gcAUTAI.closeMic());
  const c2 = c;
  const sa = await c2.ev(() => { window._gcAUTAI.closeMic(); const mm = window.matchMedia; window.matchMedia = q => /display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} } : mm.call(window, q); try { Object.defineProperty(navigator, 'standalone', { configurable: true, get: () => true }); } catch (e) {}
    const st = window.matchMedia('(display-mode: standalone)').matches; window.__sr.starts = 0; const b = document.querySelector('#_gcJobPick .gc-fs-drive [data-fs-dr="voice"]'); if (b) b.click(); else window._gcAUTAI.speak(); return { st, starts: window.__sr.starts, panel: !!document.getElementById('_gcVnLive'), focused: document.activeElement && document.activeElement.id }; });
  ok(sa.st && sa.starts === 1 && sa.panel && sa.focused !== '_gcMicText', 'the installed iPhone app (standalone): it listens at once (no keyboard focus instead)', sa);
  await c2.page().screenshot({ path: SHOTS + 'standalone_390.png', scale: 'css' });
  /* the recorder itself: a real view change is seen */
  const rc = await c.ev(async () => { window._gcAUTAI.closeMic(); window.__nav = []; window.__navOn = true; try { window._setView('leads'); } catch (e) {} await new Promise(r => setTimeout(r, 800)); window.__navOn = false; return window.__nav.slice(); });
  ok(rc.some(x => /^view:leads/.test(x)), 'the page/view recorder sees a real view change (so "nothing visited" above means nothing)', rc);
} catch (e) {
  fail++; console.log('  ✗ FAIL exception: ' + (e && e.stack || e));
} finally {
  for (const c of OPEN) { try { await c.close(); } catch (e) {} }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
