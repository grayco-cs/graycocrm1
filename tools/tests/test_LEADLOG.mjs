// test_LEADLOG.mjs <build-dir> — owner 12/3: "when we reach out via email here it should log that the calls and texts when we reach out
// to leads". The lead window (Leads tab): ✉️ E-mail carries the lead's CRM copy address in Bcc and the e-mail + the lead's replies show
// in Notes & activity (expandable); 📞 Call / 💬 Text → coming back shows an inline strip (Answered / No answer / Left voicemail + note;
// "What did you send?") saved with who / when; 🏢 Text from the GrayCo number follows data-entry mode; any outreach marks ✅ Contacted
// and the "Not contacted" count follows. Desktop and phone; no page errors, no dialogs. Made-up data only; lead-mail / texts mocked.
import { computer, signIn, sleep, cset, cget, resetCloud, waitFor, onFn } from './lib/wN/harness_N.mjs';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 400) : '')); };
const build = process.argv[2] || '.';
resetCloud(); const at = new Date(Date.now() - 2 * 3600e3).toISOString();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }]);
const L = (id, o) => Object.assign({ id, stage: 'New Lead', createdAt: at, updatedAt: at, source: 'Website (grayco-cs.com)', leadKind: 'Commercial' }, o);
cset('leads', [
  L('LEADIN-web1', { name: 'Commercial bid inquiry — Demo Ladder LLC', client: 'Pat Demo', phone: '(901) 555-0142', email: 'pat.demo@example.test' }),
  L('LCALL1', { name: 'Zedd Call Lead', client: 'Cal Demo', phone: '9015550143', email: 'cal.demo@example.test' }),
  L('LTXT1', { name: 'Zedd Text Lead', client: 'Tex Demo', phone: '9015550144' }),
  L('LPH1', { name: 'Zedd Phone Lead', client: 'Pho Demo', phone: '9015550145', email: 'pho.demo@example.test' })]);
const SENT = new Date(Date.now() + 30000).toISOString(), REPLY = new Date(Date.now() + 90 * 60e3).toISOString();
const MAIL = { 'LEADIN-web1': [
  { id: 'em_r1', mid: '<reply-1@x>', kind: 'email', dir: 'in', via: 'history', at: REPLY, from: { name: 'Pat Demo', email: 'pat.demo@example.test' }, to: ['wjohnson@grayco-cs.com'], subject: 'Re: Commercial bid inquiry', text: 'Friday at 10 works. Gate code 1234.', files: [] },
  { id: 'em_s1', mid: '<sent-1@x>', kind: 'email', dir: 'out', via: 'bcc', at: SENT, from: { name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com' }, to: ['pat.demo@example.test'], subject: 'Commercial bid inquiry', text: 'Hi Pat,\n\nThanks for reaching out. Can we walk the building Friday at 10?\n\nWesley', files: ['scope.pdf'] }] };
let mailAsks = 0;
onFn('lead-mail', ({ query }) => { mailAsks++; return { ok: true, address: 'lead+x@in.grayco-cs.com', entries: MAIL[query.lead] || [] }; });
let TX = { ready: true, paused: true }; const texts = [];
onFn('texts', ({ query, body }) => {
  if (query.phonetext) return { ok: true, ready: true, from: '(901) 555-0100' };
  if (query.status) return { ok: true, ready: TX.ready, paused: TX.paused, number: '(901) 555-0100' };
  if (query.send) { if (TX.paused) return { status: 409, body: { ok: false, paused: true, error: '⏸ Data-entry mode is on — no texts go out until an admin turns it off.' } }; texts.push(body); return { ok: true, id: 'SMSO_1', message: { id: 'SMSO_1' } }; }
  return { ok: true };
});
const NOLINK = () => document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href^="tel:"],a[href^="sms:"],a[href*="mail.google.com"]'); if (a) e.preventDefault(); }, true);   /* the test never dials or opens Gmail */

async function run(A, label, phone){
  const errs = A.errs;
  await A.page().addInitScript(NOLINK); await A.ev(NOLINK);
  await A.ev(() => window._setView('leads')); await sleep(3000);
  const lead = id => A.ev(id => JSON.parse(JSON.stringify(window._crm.leads.find(l => l.id === id) || null)), id);
  const nc = () => A.ev(() => { const b = document.querySelector('[data-gclu-cnt="nc"] b'); return b ? +b.textContent : null; });
  const drawer = () => A.ev(() => { if (window._gcLeadPage) { [...document.querySelectorAll('#gcl-drawer [data-lpg]')].forEach(x => window._gcLeadPage.show(x.getAttribute('data-lpg'))); } const d = document.getElementById('gcl-drawer'); return d ? d.innerText : ''; });
  const open = async id => { await A.ev(id => window._gcLeadsHub.close && window._gcLeadsHub.close(), id); await A.ev(id => window._gcLeadsHub.open(id), id); await sleep(1500); };

  /* ✉️ E-mail */
  const nc0 = await nc();
  await open('LEADIN-web1');
  const em = await A.ev(() => { const a = document.querySelector('#gcl-drawer a[data-d="log"][data-k="email"]'); return a ? a.href : ''; });
  ok(label + ': ✉️ E-mail opens Gmail compose with the lead\'s CRM copy address in Bcc', /mail\.google\.com\/mail\/\?view=cm&fs=1&to=pat\.demo%40example\.test&su=/.test(em) && /&bcc=lead%2Bleadin-web1%40in\.grayco-cs\.com$/.test(em), em);
  const cap = await A.ev(() => (document.querySelector('#gcl-drawer .gcll-cap') || {}).textContent || '');
  ok(label + ': the caption says what gets logged', /tap how it went/.test(cap) && /keep the CRM copy address in Bcc/.test(cap) && /✅ Contacted/.test(cap) && !/Calls, texts and e-mails you start here are logged on the lead\./.test(await drawer()), cap);
  await waitFor(A, () => document.querySelectorAll('#gcl-drawer details.gcll-em').length === 2, null, 8000);
  const ems = await A.ev(() => [...document.querySelectorAll('#gcl-drawer details.gcll-em')].map(d => ({ s: d.querySelector('summary').textContent, open: d.open })));
  ok(label + ': the e-mail he sent and the lead\'s reply are in Notes & activity ("✉️ E-mail to Pat Demo — subject — first lines…")', ems.length === 2 && ems.some(x => /^✉️ E-mail to Pat Demo — Commercial bid inquiry — Hi Pat, Thanks for reaching out/.test(x.s)) && ems.some(x => /^✉️ E-mail from Pat Demo — Re: Commercial bid inquiry — Friday at 10 works/.test(x.s)) && ems.every(x => !x.open), ems);
  const inNotes = await A.ev(() => { const d = document.querySelector('#gcl-drawer details.gcll-em'); const sec = d && d.closest('section'); return sec ? (sec.querySelector('h4') || {}).textContent : ''; });
  ok(label + ': …under 📝 Notes & activity', /Notes & activity/.test(inNotes), inNotes);
  await A.ev(() => { const d = [...document.querySelectorAll('#gcl-drawer details.gcll-em')].find(x => /E-mail to/.test(x.textContent)); d.querySelector('summary').click(); }); await sleep(300);
  const body = await A.ev(() => { const d = [...document.querySelectorAll('#gcl-drawer details.gcll-em')].find(x => /E-mail to/.test(x.textContent)); return d && d.open ? d.querySelector('.gcll-txt').innerText + ' | ' + d.innerText : ''; });
  ok(label + ': tap → the whole e-mail (who, to, text, attachment names)', /walk the building Friday at 10\?\s*\n*\s*Wesley/.test(body) && /From Wesley Johnson · To pat\.demo@example\.test/.test(body) && /scope\.pdf/.test(body), body.slice(0, 300));
  const l1 = await lead('LEADIN-web1');
  ok(label + ': a logged e-mail marks the lead ✅ Contacted with the first-contact time (when it was sent)', l1.contactedAt === SENT && l1.stage === 'Contacted' && /Wesley/.test(l1.contactedBy), { c: l1.contactedAt, s: l1.stage, by: l1.contactedBy });
  await sleep(1200); const nc1 = await nc();
  ok(label + ': the "Not contacted" count follows', nc0 != null && nc1 === nc0 - 1, { nc0, nc1 });
  /* tapping ✉️ logs the tap; coming back asks for the e-mail again (once) */
  const asks0 = mailAsks;
  await A.ev(() => document.querySelector('#gcl-drawer a[data-d="log"][data-k="email"]').click()); await sleep(800);
  await A.ev(() => { window.dispatchEvent(new Event('blur')); }); await sleep(200); await A.ev(() => { window.dispatchEvent(new Event('focus')); }); await sleep(1200);
  ok(label + ': back from Gmail → the lead window looks for the new e-mail (one ask, no timer)', mailAsks === asks0 + 1, { asks0, now: mailAsks });
  const act1 = (await lead('LEADIN-web1')).activity || [];
  const tl = await drawer();
  ok(label + ': the bare "E-mailed from the Leads tab" stays on the lead but is not shown next to the real e-mail', act1.some(a => a.type === 'email' && /E-mailed from the Leads tab/.test(a.text)) && !/E-mailed from the Leads tab/.test(tl), act1.map(a => a.text));

  /* 📞 Call → away → back → strip */
  await open('LCALL1');
  await A.ev(() => document.querySelector('#gcl-drawer a[data-d="log"][data-k="call"]').click()); await sleep(300);
  await A.ev(() => window._gcLeadsHub.open('LCALL1')); await sleep(400);   /* the lead refreshes (new data) while the Call / Text menu is open */
  await A.ev(() => { const b = document.querySelector('.gcpt-menu [data-pt="call"]'); if (b) b.click(); }); await sleep(300);   /* 📞 → the menu (PHONETEXT) → Call */
  await A.ev(() => { window.dispatchEvent(new Event('blur')); });
  let c1 = await lead('LCALL1');
  ok(label + ': 📞 Call is logged at once ("Called from the Leads tab", who / when) and marks ✅ Contacted', (c1.activity || []).some(a => a.type === 'call' && a.text === 'Called from the Leads tab' && /Wesley/.test(a.by) && a.at) && !!c1.contactedAt && c1.stage === 'Contacted', { a: c1.activity, c: c1.contactedAt });
  await sleep(3000);
  ok(label + ': no strip while the person is still on the phone', !(await A.ev(() => !!document.querySelector('#gcl-drawer .gcll-strip'))));
  await A.ev(() => { window.dispatchEvent(new Event('focus')); }); await sleep(800);
  const strip = await A.ev(() => { const s = document.querySelector('#gcl-drawer .gcll-strip[data-gcll="call"]'); return s ? { t: s.innerText, b: [...s.querySelectorAll('[data-d="llout"]')].map(b => b.textContent), w: s.getBoundingClientRect().width, dw: document.getElementById('gcl-drawer').clientWidth } : null; });
  ok(label + ': back in the CRM → "📞 How did the call go?" Answered / No answer / Left voicemail + note, inline', strip && /How did the call go\?/.test(strip.t) && strip.b.join('|') === '✅ Answered|📵 No answer|📼 Left voicemail' && strip.w <= strip.dw, strip);
  await A.page().click('#gcl-drawer [data-gcll-in="note"]'); await A.page().keyboard.type('Wants a quote by Friday');
  await A.ev(() => window._gcLeadsHub.open('LCALL1')); await sleep(300);   /* a redraw while typing keeps the words */
  const kept = await A.ev(() => { const i = document.querySelector('#gcl-drawer [data-gcll-in="note"]'); return { v: i && i.value, f: document.activeElement === i }; });
  ok(label + ': a redraw while typing keeps what was typed (and the cursor)', kept.v === 'Wants a quote by Friday' && kept.f, kept);
  await A.ev(() => document.querySelector('#gcl-drawer [data-d="llout"][data-o="answered"]').click()); await sleep(1500);
  c1 = await lead('LCALL1');
  const calls = (c1.activity || []).filter(a => a.type === 'call');
  ok(label + ': one tap saves it — "📞 Called from the Leads tab — ✅ Answered: Wants a quote by Friday" with who / when (one entry)', calls.length === 1 && calls[0].text === 'Called from the Leads tab — ✅ Answered: Wants a quote by Friday' && /Wesley/.test(calls[0].savedBy) && c1.lastCallOutcome === 'answered', calls);
  const t2 = await drawer();
  ok(label + ': …on Notes & activity, and the strip is gone', /📞 Called from the Leads tab — ✅ Answered: Wants a quote by Friday/.test(t2) && !(await A.ev(() => !!document.querySelector('#gcl-drawer .gcll-strip'))));
  /* a call nobody answers about: the plain entry stays */
  await A.ev(() => document.querySelector('#gcl-drawer a[data-d="log"][data-k="call"]').click()); await sleep(400); await A.ev(() => { const b = document.querySelector('.gcpt-menu [data-pt="call"]'); if (b) b.click(); }); await sleep(3200);   /* 📞 → the menu (PHONETEXT) → Call */
  await A.ev(() => document.querySelector('#gcl-drawer [data-d="llx"]').click()); await sleep(800);
  c1 = await lead('LCALL1');
  ok(label + ': ✕ Not now → the plain "📞 Called from the Leads tab" entry stays as it was', (c1.activity || []).filter(a => a.type === 'call').map(a => a.text).join('|') === 'Called from the Leads tab — ✅ Answered: Wants a quote by Friday|Called from the Leads tab' && !(await A.ev(() => !!document.querySelector('#gcl-drawer .gcll-strip'))), c1.activity);

  /* 💬 Text → the number's menu (PHONETEXT) → Text from GrayCo number → type → Send: on the lead's notes, ✅ Contacted (TEXTLOG) */
  TX = { ready: true, paused: false };
  await open('LTXT1');
  await A.ev(() => document.querySelector('#gcl-drawer a[data-d="log"][data-k="text"]').click()); await sleep(500);
  await A.ev(() => { const b = document.querySelector('.gcpt-menu [data-pt="text"]'); if (b) b.click(); });
  const on = await waitFor(A, () => { const b = document.querySelector('.gcpt-box'), r = b && b.querySelector('#gcpt-rec'), q = b && b.querySelector('[data-px="send"]'); return q && !q.disabled ? (r ? r.options[r.selectedIndex].text : 'none') : null; }, null, 8000);
  ok(label + ': 💬 Text → the box opens, saving on this lead', /Lead: /.test(on || ''), on);
  await A.page().fill('.gcpt-box #gcpt-text', 'Hi Tex, this is Wesley with GrayCo. When can we come by?');
  await A.ev(() => document.querySelector('.gcpt-box [data-px="send"]').click()); await sleep(500);
  await A.ev(() => { const b = document.querySelector('.gcpt-box [data-px="anyway"]'); if (b) b.click(); });   /* the test may run at night: the box asks first */
  await waitFor(A, () => !document.querySelector('.gcpt-box'), null, 8000); await sleep(1500);
  const x1 = await lead('LTXT1'), tx = (x1.activity || []).filter(a => a.type === 'text');
  ok(label + ': the text is on Notes & activity once, with who / when; ✅ Contacted', tx.length === 1 && tx[0].text === '💬 Text from the GrayCo number: "Hi Tex, this is Wesley with GrayCo. When can we come by?"' && /Wesley/.test(tx[0].by) && tx[0].at && !!x1.contactedAt, { tx, c: x1.contactedAt });
  ok(label + ': …and it shows on the open lead', /When can we come by\?/.test(await drawer()));

  /* 🏢 Text from the GrayCo number — data-entry mode first */
  TX = { ready: true, paused: true };
  const gcb = await A.ev(() => !!document.querySelector('#gcl-drawer [data-d="llgc"]'));
  ok(label + ': "🏢 Text from the GrayCo number" is offered (the CRM can text from the business number)', gcb);
  await A.ev(() => document.querySelector('#gcl-drawer [data-d="llgc"]').click()); await sleep(1500);
  const gp = await A.ev(() => { const s = document.querySelector('#gcl-drawer .gcll-gc'); return s ? { t: s.innerText, dis: s.querySelector('[data-d="llgcsend"]').disabled } : null; });
  ok(label + ': in data-entry mode it says "⏸ won\'t be sent — data-entry mode" and Send is off', gp && /won't be sent — data-entry mode/.test(gp.t) && gp.dis, gp);
  TX = { ready: true, paused: false };
  await A.ev(() => document.querySelector('#gcl-drawer [data-d="llgcx"]').click()); await sleep(300);
  await A.ev(() => document.querySelector('#gcl-drawer [data-d="llgc"]').click()); await sleep(1500);
  await A.page().click('#gcl-drawer [data-gcll-in="gc"]'); await A.page().keyboard.type('Following up on your roof');
  await A.ev(() => document.querySelector('#gcl-drawer [data-d="llgcsend"]').click()); await sleep(1800);
  const x2 = await lead('LTXT1'), sentTxt = texts[texts.length - 1];
  ok(label + ': sent from the GrayCo number (texts.js) and logged on the lead', sentTxt && sentTxt.to === '9015550144' && sentTxt.text === 'Following up on your roof' && (x2.activity || []).some(a => a.type === 'text' && a.text === '💬 Text from the GrayCo number: "Following up on your roof"'), { sentTxt, a: x2.activity });
  await A.ev(() => window._gcLeadsHub.close && window._gcLeadsHub.close());
  ok(label + ': no dialogs (alert / confirm / prompt)', !A.dialogs.length, A.dialogs);
  ok(label + ': no page errors', !errs.length, errs);
}

const A = await computer('wjohnson@grayco-cs.com', { build });
await signIn(A, 'wjohnson@grayco-cs.com', 15000); await sleep(6000);
await run(A, 'desktop');
await A.close();

/* phone */
resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }]);
/* patch APPLEADS (owner 12/7): in the app an admin sees only Priority 10 commercial bid leads — these commercial leads are Priority 10 */
const P10 = o => Object.assign({ priority: 10 }, o);
cset('leads', [
  L('LEADIN-web1', P10({ name: 'Commercial bid inquiry — Demo Ladder LLC', client: 'Pat Demo', phone: '(901) 555-0142', email: 'pat.demo@example.test' })),
  L('LCALL1', P10({ name: 'Zedd Call Lead', client: 'Cal Demo', phone: '9015550143', email: 'cal.demo@example.test' })),
  L('LTXT1', P10({ name: 'Zedd Text Lead', client: 'Tex Demo', phone: '9015550144' })),
  L('LPH1', P10({ name: 'Zedd Phone Lead', client: 'Pho Demo', phone: '9015550145', email: 'pho.demo@example.test' }))]);
const B = await computer('wjohnson@grayco-cs.com', { build, mobile: true });
await B.ctx.addInitScript(() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} });
await signIn(B, 'wjohnson@grayco-cs.com', 15000); await sleep(6000);
await run(B, 'phone');
const wide = await B.ev(() => { window._gcLeadsHub.open('LPH1'); const d = document.getElementById('gcl-drawer'); return d ? { sw: d.scrollWidth, cw: d.clientWidth } : null; });
ok('phone: the lead window has no sideways scroll', wide && wide.sw <= wide.cw + 1, wide);
await B.close();

const n = R.filter(Boolean).length; console.log('LEADLOG ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
