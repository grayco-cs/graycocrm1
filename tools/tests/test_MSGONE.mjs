// test_MSGONE.mjs <build-dir> — patch MSGONE (owner 12/23: "One should be able to text from GrayCo, use portal messages and email all from CRM
// directly in messages"). What people do, with made-up people; every server answer is faked here, nothing is sent:
//   a PM on a phone answers a customer who texted, answers a portal question, e-mails with a photo, writes a team note, starts a message to a
//   lead; a double tap; no signal, then signal (and a lost answer); data-entry mode; no phone on file; an APM; another PM; the owner on a computer.
import { pathToFileURL } from 'url'; import path from 'path'; import fs from 'fs'; import os from 'os';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href), build = path.resolve(process.argv[2] || '.'), sleep = H.sleep;
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const SHOT = process.env.GC_SHOT || '', shot = async (A, n) => { if (SHOT) await A.page().screenshot({ path: SHOT + '/msgone_' + n + '.png' }).catch(() => {}); };
const OWN = 'owner.sample@grayco-cs.com', PM = 'pm.sample@grayco-cs.com', PM2 = 'pm2.sample@grayco-cs.com', APM = 'apm.sample@grayco-cs.com';
Object.assign(H.ACCOUNTS, { [OWN]: { id: 'u-sown', name: 'Sample Owner', role: 'admin' }, [PM]: { id: 'u-spm', name: 'Sample Manager', role: 'staff' }, [PM2]: { id: 'u-spmb', name: 'Other Manager', role: 'staff' }, [APM]: { id: 'u-sapm', name: 'Sample Assistant', role: 'staff' } });
const ago = m => new Date(Date.now() - m * 60000).toISOString(), LINK = 'https://portal.grayco-cs.com/#t=' + 'a'.repeat(43);
H.resetCloud();
H.cset('users', [{ id: 'u-sown', name: 'Sample Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-spm', name: 'Sample Manager', email: PM, role: 'Project Manager', phone: '9015550141', active: true },
  { id: 'u-spmb', name: 'Other Manager', email: PM2, role: 'Project Manager', active: true }, { id: 'u-sapm', name: 'Sample Assistant', email: APM, role: 'APM', active: true }]);
const job = (id, name, client, pm, x) => Object.assign({ id, name, client, pm, po: 'PO-' + id, autoPO: 'PO-' + id, address: id.replace(/\D/g, '') + ' Sample St, Memphis, TN 38117', type: 'Residential', status: 'active', createdAt: ago(9000), updatedAt: ago(900) }, x);
H.cset('projects', [job('P1', 'Sample Remodel', 'Sample Homeowner', 'Sample Manager', { clientPhone: '(901) 555-0100', clientEmail: 'homeowner@example.com', portalUrl: LINK, contractValue: 48000 }),
  job('P2', 'Sample Deck', 'Portal Person', 'Sample Manager', { clientEmail: 'deck@example.com', portalUrl: LINK }), job('P3', 'Hidden Roof', 'Other Customer', 'Other Manager', { clientPhone: '9015550133' })]);
H.cset('customers', [{ id: 'C1', name: 'Sample Homeowner', phone: '9015550100', email: 'homeowner@example.com' }, { id: 'C9', name: 'Lone Customer', phone: '9015550190', email: 'lone@example.com' }]);
H.cset('leads', [{ id: 'L1', name: 'Sample Kitchen Lead', contactName: 'Lead Person', phone: '9015550155', email: 'lead@example.com', address: '55 Sample Oak Ln', stage: 'New Lead', pm: 'Sample Manager', source: 'Text message', createdAt: ago(300), updatedAt: ago(300) },
  { id: 'L2', name: 'Private Lead', contactName: 'Not Yours', phone: '9015550166', stage: 'New Lead', pm: 'Other Manager', createdAt: ago(300), updatedAt: ago(300) }]);
H.cset('subs', [{ id: 'S1', name: 'Sample Gutters LLC', company: 'Sample Gutters LLC', phone: '9015550177', trade: 'Gutters' }]);
for (const k of ['estimates', 'invs', 'cos', 'projectDocs', 'gc_office_tasks']) H.cset(k, []);
H.cset('gc_job_messages', JSON.stringify([{ id: 'SMS_1', pid: 'P1', authorId: 'sms:9015550100', authorName: 'Sample Homeowner 📱', text: 'Can you come Friday instead?', tags: [], at: ago(30), source: 'sms', channel: 'sms', dir: 'in', smsFrom: '9015550100' },
  { id: 'M_1', pid: 'P1', authorId: 'u-sown', authorName: 'Sample Owner', text: 'Order the tile by Monday', tags: [], at: ago(200), notify: [{ id: 'u-spm', e: PM, n: 'Sample Manager', why: 'pm' }] },
  { id: 'SMS_3', pid: 'P3', authorId: 'sms:9015550133', authorName: 'Other Customer 📱', text: 'Secret roof words', tags: [], at: ago(20), source: 'sms', channel: 'sms', dir: 'in', smsFrom: '9015550133' }]));
/* the server, faked the way it answers: one cid = one send */
const S = { paused: false, texts: [], portal: [{ id: 'M9', projectId: 'P2', side: 'them', by: 'Portal Person', text: 'Is the $1,200 stain included?', at: ago(15), read: false }], mails: [] };
const kv = () => { const v = H.cget('gc_job_messages'); return typeof v === 'string' ? JSON.parse(v) : v || []; };
const who = A => A.who;
function texts({ body, query, A }){
  if (query.status) return { ok: true, ready: true, paused: S.paused, number: '(901) 555-0199' };
  if (query.fromfor) return { ok: true, number: '9015550199', label: 'Sending from (901) 555-0199', local: false };
  if (query.send) {
    if (S.paused && !body.manual) return { status: 409, body: { ok: false, paused: true, error: '⏸ Data-entry mode is on — no texts go out until an admin turns it off.' } };
    const id = 'SMSO_' + body.cid, had = S.texts.find(t => t.cid === body.cid); S.asked = (S.asked || 0) + 1; if (had) return { ok: true, dup: true, id, message: had.m };
    const m = { id, pid: body.pid, authorId: who(A), authorName: 'Sample Manager 📱 (text to ' + body.to + ')', text: body.text, tags: [], at: new Date().toISOString(), source: 'sms', channel: 'sms', dir: 'out', smsTo: body.to, files: body.files };
    if (body.manual) { m.manual = true; if (body.rec) { m.recKind = body.rec.kind; m.recId = body.rec.id; } }
    S.texts.push(Object.assign({ m }, body)); H.cset('gc_job_messages', JSON.stringify(kv().concat([m]))); return { ok: true, id, message: m };
  }
  return { ok: true };
}
H.onFn('texts', texts);
H.onFn('portal-access', ({ body, A }) => {
  if (body.action === 's-sync') { const u = {}; S.portal.filter(m => m.side === 'them' && !m.read).forEach(m => { u[m.projectId] = { c: (u[m.projectId] || { c: 0 }).c + 1, subs: {}, total: 1, last: m.at }; }); return { ok: true, events: [], unread: u, links: {}, waiting: [], bids: [], codes: [], me: who(A) }; }
  if (body.action === 's-answered') { S.marked = (S.marked || 0) + 1; S.wait = null; return { ok: true, stopped: true }; }
  if (body.action === 's-thread') { const l = S.portal.filter(m => m.projectId === body.projectId && body.party === 'c'); l.forEach(m => { if (m.side === 'them') m.read = true; }); return { ok: true, waiting: S.wait, messages: l.map(m => ({ id: m.id, mine: m.side === 'gc', by: m.by, text: who(A) === APM ? m.text.replace(/\$[\d,]+/g, '—') : m.text, at: m.at, read: m.read, files: [] })) }; }
  if (body.action === 's-send') { const id = 'Mc' + body.cid; if (S.portal.some(m => m.id === id)) return { ok: true, id, dup: true }; S.portal.push({ id, projectId: body.projectId, party: body.party, side: 'gc', by: who(A), text: body.text, files: body.files, at: new Date().toISOString(), read: false }); return { ok: true, id }; }
  return { ok: true };
});
H.onFn('send-email', ({ body, A }) => { S.mails.push(Object.assign({ who: who(A) }, body)); return { ok: true, id: 're_1', paused: S.paused, entry: { id: 'em_' + body.cid, at: new Date().toISOString(), by: 'x', from: who(A), to: [body.to], subject: body.subject, text: 'x', pid: body.pid } }; });
H.onFn('comms', ({ query }) => ({ ok: true, job: query.job, items: query.job === 'P1' ? [{ id: 'g1', kind: 'email', dir: 'in', via: 'gmail', at: ago(100), from: { name: 'Sample Homeowner', email: 'homeowner@example.com' }, subject: 'Tile color', text: 'We like the gray one.', files: [] }] : [] }));
H.onFn('job-notify', () => ({ ok: true, to: [] }));
/* the "wrong site" bar belongs to this test's own address, a real person never has it */
const INIT = 'window.__GC_MAIL_UNDO_MS__=6000;document.addEventListener("DOMContentLoaded",function(){new MutationObserver(function(){[].forEach.call(document.body.children,function(e){if(e.style&&e.style.position==="fixed"&&/WRONG SITE/.test(e.textContent||""))e.style.display="none";});}).observe(document.body,{childList:true});});';
async function comp(n, em, ph){ const A = await H.computer(n, ph ? { build, mobile: true, init: INIT } : { build, viewport: { width: 1440, height: 900 }, init: INIT }); A.who = em; await H.signIn(A, em, 9000);
  await H.waitFor(A, () => !!(window._gcMsgOne && window._gcSubHub && (window._crm && window._crm.projects || []).length && (window._crm.users || []).length > 2), null, 60000); await A.ev(() => window._gcSubHub.sync()).catch(() => {}); await sleep(1200); return A; }
const th = A => A.ev(() => (document.querySelector('#_jmThread') || {}).innerText || ''), way = A => A.ev(() => (document.querySelector('.mo-box') || { getAttribute(){} }).getAttribute('data-way'));
const box = A => A.ev(() => ({ way: document.querySelector('.mo-box').getAttribute('data-way'), say: [...document.querySelectorAll('.mo-box [data-mo-to],.mo-box .gctx-bar,.mo-box [data-mo-mail],.mo-box .mo-whynot')].filter(e => e.offsetParent).map(e => e.innerText + ' ' + [...e.querySelectorAll('input')].map(i => i.value).join(' ')).join(' | '), send: document.querySelector('#_jmSend').textContent, off: document.querySelector('#_jmSend').disabled, no: [...document.querySelectorAll('[data-mo-way].no')].map(b => b.getAttribute('data-mo-way') + ':' + (b.querySelector('small') || {}).textContent) }));
const tapB = async (A, sel) => { const l = A.page().locator(sel).first(); try { if (A.ph) await l.tap({ timeout: 8000 }); else await l.click({ timeout: 8000 }); } catch (e) { await shot(A, 'covered'); throw new Error(String(e).split('\n')[0] + ' ' + sel + ' covered by ' + await A.ev(q => { const r = document.querySelector(q).getBoundingClientRect(); let x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), o = []; while (x && x !== document.body) { o.push(x.tagName + '#' + x.id + '.' + x.className + ' ' + (x.textContent || '').slice(0, 60)); x = x.parentElement; } return o.join(' < '); }, sel)); } await sleep(250); };
const write = async (A, t) => { await A.page().locator('#_jmText').click(); await A.page().keyboard.type(t, { delay: 4 }); };
const openJob = async (A, id, n) => { await A.ev(id => { document.querySelectorAll('#_gcJobMsgOv,#gcmo-new').forEach(o => o.remove()); window._gcOpenJobMessages(id); }, id); await H.waitFor(A, () => !!document.querySelector('.mo-box'), null, 8000).catch(() => {}); await sleep(1500);
  if (!(await A.ev(() => !!document.querySelector('.mo-box')))) { console.log('  · no box: ' + JSON.stringify(await A.ev(i => ({ ov: (document.querySelector('#_gcJobMsgOv') || {}).innerText || 'no window', job: ((window._crm.projects || []).find(p => p.id === i) || {}).name || 'no job', up: Math.round(performance.now() / 1000), me: ((window._crm.currentUser || {}).role) }), id))); await shot(A, 'nobox'); if (!n) { await sleep(6000); return openJob(A, id, 1); } } };
const until = async (f, ms) => { const t = Date.now(); let v; while (Date.now() - t < (ms || 9000)) { v = await f(); if (v) return v; await sleep(200); } return v; };
try {
  const A = await comp('PMPHONE', PM, true); A.ph = true; const P = A.page();
  /* 1. the way in, on a phone */
  await A.ev(() => { const w = document.querySelector('#_hwDismiss'); if (w) w.click(); }); await A.ev(() => window._gcPickJobForMessages()); await sleep(600); await shot(A, 'phone_list');
  const li = await A.ev(() => { const o = document.querySelector('[data-mo-pick]'); return o ? { t: o.innerText, b: !!o.querySelector('[data-mo-new]') } : null; });
  ok(li && li.b && /＋ New message/.test(li.t), 'the phone\'s Messages list has ＋ New message on top', li); ok(li && !/Hidden Roof/.test(li.t), 'the PM\'s list has only his own jobs', li && li.t);
  await tapB(A, '[data-mo-pick] [data-pid="P1"]'); await H.waitFor(A, () => !!document.querySelector('.mo-box'), null, 8000); await sleep(1500);
  let b = await box(A), t = await th(A);
  ok(b.way === 'text' && /Sample Homeowner/.test(b.say) && /\(901\) 555-0100/.test(b.say) && /555-0199/.test(b.say) && b.send === 'Send text', 'they texted last: it starts on 📱 Text and says who gets it and from which number', b);
  ok(t.indexOf('Order the tile') >= 0 && t.indexOf('Order the tile') < t.indexOf('gray one') && t.indexOf('gray one') < t.indexOf('come Friday'), 'one thread in time order: team note, e-mail, text', t);
  const ui = await A.ev(() => { const w = [...document.querySelectorAll('[data-mo-way]')].map(e => e.getBoundingClientRect()), s = [...document.querySelectorAll('.mo button,.mo input,.mo textarea')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).map(e => (e.id || e.className || e.textContent) + ':' + Math.round(e.getBoundingClientRect().height)); return { n: w.length, same: new Set(w.map(r => Math.round(r.width) + 'x' + Math.round(r.height))).size, small: s, sw: document.documentElement.scrollWidth, cw: innerWidth, bottom: Math.round(document.querySelector('#_jmSend').getBoundingClientRect().bottom), h: innerHeight }; });
  ok(ui.n === 4 && ui.same === 1, '4 choices of the same size', ui); ok(!ui.small.length && ui.sw <= ui.cw && ui.bottom <= ui.h, 'every button is 44 px, nothing sticks out, Send is on the screen', ui); await shot(A, 'phone_text');
  /* 2. answer the text; a double tap */
  await write(A, 'Friday at 9 works'); await P.evaluate(() => { const s = document.querySelector('#_jmSend'); s.click(); s.click(); }); await until(() => S.texts.length); await sleep(900);
  ok(S.texts.length === 1 && S.texts[0].to === '9015550100' && S.texts[0].pid === 'P1' && !S.texts[0].manual, 'a double tap on Send sends one text, through the job\'s own text sender', S.texts); t = await th(A);
  ok(/Friday at 9 works/.test(t) && /📱 Text/.test(t) && /✓ Sent/.test(t) && (t.match(/Friday at 9 works/g) || []).length === 1, 'it shows once in the same thread, marked 📱 and ✓ Sent', t);
  /* PORTALREPLY (owner 12/23): nobody has answered the customer's portal message: since when, and one button that stops the reminders */
  S.wait = { since: ago(200), n: 2 }; await openJob(A, 'P1'); t = await th(A);
  ok(/2 portal messages wait for an answer since/.test(t) && await A.ev(() => { const x = document.querySelector('[data-mo="answered"]'); return !!x && x.getBoundingClientRect().height >= 43.5; }), 'an unanswered portal message says since when, with a 44 px "No reply needed"', t.slice(-200)); await A.ev(() => document.querySelector('[data-mo="answered"]').scrollIntoView({ block: 'center' })); await shot(A, 'phone_wait');
  await tapB(A, '[data-mo="answered"]'); await until(() => S.marked); await sleep(500); ok(S.marked === 1 && !/wait for an answer/.test(await th(A)), 'one tap: marked, the line is gone', S.marked);
  /* 3. team note, and words written for the team never slip to the customer */
  await tapB(A, '[data-mo-way="team"]'); b = await box(A); ok(b.send === 'Send to the team' && /customer never sees/i.test(b.say), '👥 Team says plainly who sees it', b); await shot(A, 'phone_team');
  await write(A, 'He is slow to pay, careful'); await tapB(A, '[data-mo-way="text"]');
  const ask = await A.ev(() => { const a = document.querySelector('.mo-ask'); return { t: a && !a.hidden ? a.innerText : '', way: document.querySelector('.mo-box').getAttribute('data-way'), off: document.querySelector('#_jmSend').disabled }; });
  ok(/words were for the team/.test(ask.t) && ask.way === 'team' && ask.off, 'Team to Text with words typed: it asks once on the page and cannot send meanwhile', ask); await shot(A, 'phone_ask');
  await tapB(A, '[data-mo="ask-stay"]'); await tapB(A, '#_jmSend'); await until(() => kv().some(m => /slow to pay/.test(m.text)));
  const tm = kv().find(m => /slow to pay/.test(m.text)); ok(tm && !tm.channel && tm.pid === 'P1' && S.texts.length === 1 && S.portal.length === 1 && !S.mails.length, 'the team note went to the team only', tm);
  /* 4. e-mail with a photo */
  await tapB(A, '[data-mo-way="email"]'); b = await box(A); ok(b.way === 'email' && /homeowner@example\.com/.test(b.say) && /Re: Tile color/.test(b.say), 'E-mail: to the address on file, "Re:" their subject', b);
  const png = path.join(os.tmpdir(), 'msgone_photo.png'); fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', 'base64'));
  await P.setInputFiles('[data-mo-file]', png); await H.waitFor(A, () => /📎/.test((document.querySelector('.mo-fl') || {}).textContent || ''), null, 9000); await write(A, 'Here is the gray tile'); await shot(A, 'phone_email'); await tapB(A, '#_jmSend'); await until(() => S.mails.length);
  const ml = S.mails[0] || {}; ok(S.mails.length === 1 && ml.mode === 'personal' && ml.to === 'homeowner@example.com' && /gray tile/.test(ml.html) && (ml.attachments || []).length === 1 && ml.attachments[0].content && ml.pid === 'P1' && ml.cid, 'one e-mail from his own address with the photo', Object.assign({}, ml, { attachments: (ml.attachments || []).map(a => a.filename) }));
  await write(A, 'Forget this one'); await tapB(A, '#_jmSend'); await shot(A, 'phone_undo'); await tapB(A, '[data-mo="undo"]'); await sleep(6500); ok(S.mails.length === 1 && await A.ev(() => document.querySelector('#_jmText').value) === 'Forget this one', '↩ Undo on an e-mail: not sent, the words are back', S.mails.length); await A.ev(() => { const x = document.querySelector('#_jmText'); x.value = ''; x.dispatchEvent(new Event('input', { bubbles: true })); });
  ok(!(await A.ev(() => { const b = document.getElementById('gc-fs-tback'); return b && getComputedStyle(b).display !== 'none'; })), 'no floating button sits on the box');
  /* 5. a portal question */
  await tapB(A, '#_jmX'); await A.ev(() => window._gcSubHub.sync()); await A.ev(() => window._gcPickJobForMessages()); await sleep(500);
  ok(await A.ev(() => /1/.test((document.querySelector('[data-mo-pick] [data-pid="P2"] span + span') || {}).textContent || '')), 'the portal question counts on the job\'s row'); await tapB(A, '[data-mo-pick] [data-pid="P2"]'); await H.waitFor(A, () => /stain included/.test((document.querySelector('#_jmThread') || {}).innerText || ''), null, 9000); await sleep(400); b = await box(A);
  ok(b.way === 'portal' && b.send === 'Send in portal' && /Portal Person/.test(b.say), 'they wrote in the portal: it starts on 🌐 Portal', b); ok(b.no.some(x => /^text:Add a phone/.test(x)), 'no phone on file: 📱 Text is greyed "Add a phone"', b.no);
  await write(A, 'Yes, it is included'); await tapB(A, '#_jmSend'); await until(() => S.portal.length > 1); ok(S.portal.length === 2 && S.portal[1].party === 'c' && S.portal[1].text === 'Yes, it is included', 'the answer is in the customer\'s portal, once', S.portal.slice(1)); await sleep(700); await shot(A, 'phone_portal');
  ok(await A.ev(() => window._gcUnread('P2').customer) === 0, 'the question is no longer unread');
  await tapB(A, '[data-mo-way="text"]'); await P.fill('.mo .gctx-to', '901-555-0122'); await sleep(200); await tapB(A, '[data-mo="savephone"]'); await sleep(1500);
  ok((await A.ev(() => (window._crm.projects.find(p => p.id === 'P2') || {}).clientPhone)) === '(901) 555-0122', '"Add a phone" saves it on the job'); b = await box(A); ok(!b.off && !b.no.some(x => /^text/.test(x)), 'and 📱 Text works now', b);
  /* 6. no signal; the answer lost on the way back */
  await A.ctx.setOffline(true); await write(A, 'On my way'); await tapB(A, '#_jmSend'); await sleep(700); t = await th(A); ok(/On my way/.test(t) && /Waiting for signal/.test(t) && S.texts.length === 1, 'no signal: "Waiting for signal", kept on the phone', t.slice(-200)); await shot(A, 'phone_nosignal');
  let lost = 0; await A.ctx.route('**/.netlify/functions/texts?send=1', async r => { if (lost++) return r.fallback(); texts({ body: JSON.parse(r.request().postData()), query: { send: '1' }, A }); await r.abort(); });
  await A.ctx.setOffline(false); await until(() => lost > 0, 12000); await sleep(1200); await A.ev(() => window._gcMsgOne.tick()); await until(() => S.asked >= 3, 9000); await sleep(1200); await A.ev(() => window._gcMsgOne.tick()); await sleep(600);
  ok(S.texts.filter(x => x.text === 'On my way').length === 1 && (await A.ev(() => window._gcMsgOne.queue().find(i => i.text === 'On my way') || { st: 'ok' })).st === 'ok', 'signal back, the first answer lost: asked again with the same id, sent once', { lost, texts: S.texts.map(x => x.text) }); t = await th(A); ok((t.match(/On my way/g) || []).length === 1 && !/Waiting for signal/.test(t), 'and it shows once', t.slice(-200));
  /* 7. ＋ New message to a lead */
  await tapB(A, '#_jmX'); await A.ev(() => window._gcMsgOne.pick()); await P.fill('#gcmo-new input', '5550155'); await sleep(300); await shot(A, 'phone_new'); let r = await A.ev(() => [...document.querySelectorAll('#gcmo-new [data-k]')].map(x => x.innerText)); ok(r.length === 1 && /Lead Person/.test(r[0]), '＋ New message finds a lead by phone', r);
  for (const [v, no] of [['Hidden', 'another PM\'s job'], ['Not Yours', 'another PM\'s lead'], ['Lone', 'a customer with no job of his']]) { await P.fill('#gcmo-new input', v); await sleep(200); ok(!(await A.ev(() => document.querySelectorAll('#gcmo-new [data-k]').length)), 'the PM does not find ' + no); }
  await P.fill('#gcmo-new input', 'kitchen lead'); await sleep(250); ok(!(await A.ev(() => document.querySelector('#gcmo-new input[type=checkbox],#gcmo-new select[multiple]'))), 'one at a time: no way to pick many'); await tapB(A, '#gcmo-new [data-k="lead"]'); await sleep(900);
  b = await box(A); ok(b.no.some(x => /^portal:No portal yet/.test(x)), 'a lead: 🌐 Portal greyed "No portal yet"', b); await tapB(A, '[data-mo-way="text"]'); await write(A, 'Hi, when can we come look?'); await tapB(A, '#_jmSend'); await until(() => S.texts.some(x => /come look/.test(x.text)));
  const lt = S.texts.find(x => /come look/.test(x.text)) || {}; ok(lt.to === '9015550155' && lt.manual === true && lt.rec && lt.rec.kind === 'lead' && lt.rec.id === 'L1', 'the lead gets the text, saved on the lead', lt); await sleep(500); ok(/come look/.test(await th(A)), 'and it is in the lead\'s thread');
  /* 8. data-entry mode: the same rule as today, said plainly */
  S.paused = true; await A.ev(() => window._gcTexts.status(true)); await openJob(A, 'P1'); b = await box(A); ok(b.no.includes('text:Paused') && b.no.includes('email:Paused') && b.way !== 'text' && b.way !== 'email', 'data-entry mode: Text and E-mail greyed "Paused"', b); await tapB(A, '[data-mo-way="text"]'); b = await box(A); ok(b.off && /Data-entry mode/.test(b.say), 'tapping it says why, Send is off', b); await shot(A, 'phone_paused'); S.paused = false;
  /* 9. someone answers inside the thread / tap outside closes / the PM's old reload */
  ok(!A.dialogs.length && !A.errs.length, 'no pop-up dialogs, no page errors', [A.dialogs, A.errs]); await A.close();

  const B = await comp('PM2', PM2, true); B.ph = true; await B.ev(() => window._gcOpenJobMessages('P1')); await sleep(900); const no = await B.ev(() => (document.querySelector('#_gcJobMsgOv') || {}).innerText || ''); ok(/not one of yours/.test(no) && !/Friday/.test(no), 'another PM cannot see that job', no.slice(0, 200)); await B.close();

  S.portal.push({ id: 'M10', projectId: 'P2', side: 'them', by: 'Portal Person', text: 'Did the $900 check come?', at: new Date().toISOString(), read: false });
  const C = await comp('APM', APM, true); C.ph = true; await openJob(C, 'P2'); await H.waitFor(C, () => /check come/.test(document.querySelector('#_jmThread').innerText), null, 9000); t = await th(C); b = await box(C);
  ok(b.way === 'portal' && /check come/.test(t) && !/\$\d/.test(t), 'an APM sees the portal question with no money, and can answer', [b.way, t.slice(-160)]); const n0 = S.portal.length; await write(C, 'I will ask the office'); await tapB(C, '#_jmSend'); await until(() => S.portal.length > n0); ok(S.portal.length === n0 + 1, 'the APM\'s answer is in the portal');
  ok(!(await C.ev(() => /portal\.grayco|#t=/.test(document.querySelector('#_gcJobMsgOv').innerHTML))), 'and there is no way into the customer portal there'); await C.close();

  const O = await comp('OWNER', OWN, false); await O.ev(() => { document.querySelectorAll('#_gcJobMsgOv').forEach(o => o.remove()); window._setView && window._setView('messages'); }); await H.waitFor(O, () => !!document.querySelector('#gc-rp-msg .mo-newbtn'), null, 12000); await sleep(600); await shot(O, 'desk_list');
  ok(!(await O.ev(() => window._gcMsgUnsorted().length)), 'the text he wrote to a lead is not "Unsorted"', await O.ev(() => window._gcMsgUnsorted().map(m => m.text)));
  ok(await O.ev(() => !!document.querySelector('#gc-rp-msg [data-mo-new]')), 'computer: ＋ New message is at the top of 💬 Messages'); await tapB(O, '#gc-rp-msg [data-mo-new]'); await O.page().fill('#gcmo-new input', 'homeowner'); await sleep(300); await tapB(O, '#gcmo-new [data-k="cust"]'); await sleep(1800); b = await box(O); t = await th(O);
  ok(/Friday at 9 works/.test(t) && /gray one/.test(t) && b.no.length === 0, 'the owner picks the customer and gets the job\'s whole thread, all four ways open', b); await shot(O, 'desk_thread');
  await O.page().mouse.click(8, 450); await sleep(400); ok(!(await O.ev(() => document.querySelector('#_gcJobMsgOv'))), 'a click outside closes it');
  await O.ev(() => window._gcMsgOne.open('user', 'u-spm')); await sleep(600); b = await box(O); ok(b.no.map(x => x.split(':')[0]).join() === 'team,portal' && b.way === 'text', 'an employee: Text and E-mail, the others greyed', b); await tapB(O, '#_jmX');
  await O.ev(() => window._gcMsgOne.open('sub', 'S1')); await sleep(600); b = await box(O); ok(b.no.some(x => /^portal:No job yet/.test(x)) && b.way === 'text', 'a sub with no job: Portal greyed with the reason', b); await tapB(O, '[data-mo-way="text"]'); await write(O, 'Can you look at gutters'); await tapB(O, '#_jmSend'); await until(() => S.texts.some(x => /gutters/.test(x.text))); ok((S.texts.find(x => /gutters/.test(x.text)) || {}).purpose === 'subs', 'a sub\'s text goes out on the subs line', S.texts.slice(-1));
  ok(!O.dialogs.length && !O.errs.length, 'computer: no pop-up dialogs, no page errors', [O.dialogs, O.errs]);
} catch (e) { fail++; console.log('  ✗ FAIL crashed ' + (e && e.stack || e)); }
console.log(`MSGONE: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
