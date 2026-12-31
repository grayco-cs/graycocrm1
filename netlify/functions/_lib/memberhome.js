/* ============================================================================
   GrayCo — THE PORTAL OF SOMEBODY WHO SIGNED UP AND HAS NO JOB YET.   netlify/functions/_lib/memberhome.js   (patch SIGNUPHOME)
   Owner 12/31: "When they sign up they get the text with their portal link." "Customers can have portal without a job but their portal has
   request project on home screen."

   The page: portal.grayco-cs.com/my#<key> (portal-member.html): Request a project, their GrayCo credit, refer a friend, call / text us.
   Nothing of any job is on it. When they have a job, their job's portal stays behind its own sign-in; the page only points there.
   The text, one per sign-up:
     · only to people who signed up on the website themselves from December 31, 2026 on; ONE text ever per mobile number (claimed first)
     · never after STOP or a "no" to texts, never to a commercial bid contact; a list that cannot be read = not now
     · Central 9 AM–5 PM only; a sign-up at night waits here for the morning. HOUR an hour and DAY a day, so a busy evening never becomes a
       pile of texts at 9 AM (and the mass-send guard of custquiet.js stays on behind it)
     · it is the answer to their own sign-up, so it goes in data-entry mode too; the owner's switch: 📱 Texts & e-mails (c_signup_text)
   Store: gc_ref_home (server only): one row per member { id, k, ph, st, at, tries, why, reqs }.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const KEY = 'gc_ref_home', FROM = Date.parse('2026-12-31T06:00:00Z'), HOUR = 15, DAY = 75, TRIES = 3, REQS_DAY = 5, REFS_DAY = 10;
const PAGE = 'https://portal.grayco-cs.com/my#', KEY_RE = /^[a-f0-9]{40}$/;
const s = v => v == null ? '' : String(v).trim();
const arr = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
function R(){ return require('./referral.js'); }
function BI(){ return require('../bid-inbox.js')._lib; }
function CQ(){ return require('./custquiet.js'); }
function now(){ return require('./pause.js')._clock.now(); }
function iso(t){ return new Date(t == null ? now() : t).toISOString(); }
function phone10(v){ return require('./reftext.js').phone10(v); }
function linkOf(row){ return PAGE + row.k; }
function mine(m){ return !!m && m.source === 'website' && Date.parse(m.createdAt) >= FROM; }
async function rows(){ return arr(await BI().kvGet(KEY)); }
/* change the list; fn(list) → false = nothing to save */
async function change(fn){ let out; await BI().kvCas(KEY, v => { const l = arr(v); out = fn(l); return out === false ? undefined : l; }); return out; }
async function patch(id, o){ await change(l => { const x = l.find(y => y.id === id); if (!x) return false; Object.assign(x, o); }); }
/* the member's row, with their key; made when it is not there yet */
async function rowOf(m){
  const had = (await rows()).find(x => x.id === m.id); if (had) return had;
  return change(l => { const x = l.find(y => y.id === m.id); if (x) return x; const n = { id: m.id, k: crypto.randomBytes(20).toString('hex'), ph: phone10(m.phone), st: 'new', at: iso(), tries: 0, reqs: [] }; l.push(n); return n; });
}

/* ── the text ── */
function words(m, row, credit){
  const f = require('./reftext.js').firstOf(m.name);
  return (f ? 'Hi ' + f + ', welcome' : 'Welcome') + ' to GrayCo Construction Services! ' + (credit > 0 ? 'Your $' + credit + ' of GrayCo credit is saved. ' : '')
    + 'Your portal, to request a project and refer friends: ' + linkOf(row) + ' Reply STOP to opt out.';
}
async function switchedOff(){ try { const ST = require('./stafftext.js'); return ST.modeOf(await ST.settings(), 'c_signup_text') === 'off'; } catch (e) { return true; } }
/* who still waits for theirs: takes up to n of them, so two runs never text the same person */
async function take(n, only){
  const t = now(), mem = (await R().members()).filter(mine).filter(m => !only || m.id === only); if (!mem.length) return [];
  for (const m of mem) { const h = (await rows()).some(x => x.id === m.id); if (!h) await rowOf(m); }
  let got = [];
  await change(l => {
    got = []; const sent = l.filter(x => x.sentAt), hour = sent.filter(x => t - Date.parse(x.sentAt) < 3600e3).length, day = sent.filter(x => t - Date.parse(x.sentAt) < 86400e3).length;
    let room = Math.min(n, HOUR - hour, DAY - day), ch = false;
    for (const x of l) {
      if (x.st !== 'new' || (only && x.id !== only) || !mem.some(m => m.id === x.id)) continue;
      if (!x.ph) { x.st = 'no text'; x.why = 'no mobile number'; ch = true; continue; }
      if (l.some(y => y !== x && y.ph === x.ph && /^(sending|sent)$/.test(y.st))) { x.st = 'no text'; x.why = 'this number already got one'; ch = true; continue; }
      if (room-- <= 0) break;
      x.st = 'sending'; x.sentAt = iso(t); x.tries = (x.tries || 0) + 1; got.push(Object.assign({}, x)); ch = true;
    }
    return ch ? undefined : false;
  });
  return got.map(x => ({ row: x, m: mem.find(m => m.id === x.id) }));
}
async function run(o){
  o = o || {}; const out = { sent: 0 };
  if (CQ().textQuiet(now())) return Object.assign(out, { quiet: true });
  if (await switchedOff()) return Object.assign(out, { off: true });
  for (const g of await take(o.max || 5, o.only)) {
    let r = null;
    try {
      if (await require('./nocommtext.js').isCommercialBidNumber(g.row.ph)) r = { ok: false, why: 'a commercial contact' };
      else { const b = await R().balance(g.m.id);
        r = await CQ().run('customer', () => require('./custreach.js').sendText(g.row.ph, words(g.m, g.row, b), ''), { answer: 1, signup: 1, mainFive: 'welcome_signup:' + g.m.id }); }
    } catch (e) { r = { ok: false, why: 'try again: ' + s(e && e.message) }; }
    if (r && r.ok) { out.sent++; await patch(g.row.id, { st: 'sent', why: '' }); continue; }
    const why = s(r && r.why).slice(0, 160), last = /^STOP$|declined|commercial|no mobile/.test(why) || g.row.tries >= TRIES;
    await patch(g.row.id, { st: last ? 'no text' : 'new', sentAt: '', why });
  }
  return out;
}
/* right after a sign-up; never in the way of its answer */
async function joined(id){ try { return await run({ max: 1, only: s(id) }); } catch (e) { try { console.error('[signup text] ' + (e && e.message)); } catch (x) {} return { sent: 0 }; } }

/* ── the sign-in page: somebody without a job asks for a code with the mobile / e-mail they signed up with → their link ── */
async function byContact(kind, value){ return (await R().members()).filter(m => m.source === 'website').find(m => kind === 'phone' ? phone10(m.phone) === value : s(m.email).toLowerCase() === value) || null; }

/* ── the page ── */
async function open(k){
  if (!KEY_RE.test(s(k))) return null; const row = (await rows()).find(x => x.k === s(k)); if (!row) return null;
  const m = await R().memberById(row.id); return m ? { row, m } : null;
}
async function hasJob(m){
  const ph = phone10(m.phone); if (!ph) return false;
  try { const C = require('../portal.js')._core, d = await C.crmData(false); return arr(d.projects).some(p => p.deleted !== true && p.archived !== true && [p.clientPhone, p.customerPhone, p.phone].map(phone10).indexOf(ph) >= 0); } catch (e) { return false; }
}
function today(l){ return arr(l).filter(x => now() - Date.parse(x.at) < 86400e3).length; }
async function state(x){
  const p = { id: '-', client: x.m.name, clientEmail: x.m.email, clientPhone: x.m.phone }, st = await R().portalState(p, null, x.m);
  return { ok: true, name: require('./reftext.js').firstOf(x.m.name), balance: st.balance, history: st.history, referrals: st.referrals, code: x.m.code, link: st.member && st.member.link, job: await hasJob(x.m),
    requests: arr(x.row.reqs).slice(-10).reverse().map(r => ({ at: r.at, work: r.work, address: r.address })) };
}
const WORK = { kitchen: 'Kitchen', bath: 'Bathroom', roof: 'Roof', addition: 'Addition or new build', repair: 'Repair or handyman', damage: 'Water, fire or storm damage', commercial: 'Commercial', other: 'Something else' };
function text(v, n){ return s(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F<>]/g, '').slice(0, n); }
async function request(x, b){
  const work = WORK[s(b.work)], address = text(b.address, 200).replace(/\s+/g, ' '), said = text(b.text, 1500);
  if (!work) return { code: 400, body: { ok: false, field: 'work', error: 'Pick what you need done.' } };
  if (address.length < 8 || !/\d/.test(address) || !/[a-z]{2}/i.test(address)) return { code: 400, body: { ok: false, field: 'address', error: 'Type the full address (number, street, city).' } };
  if (said.length < 5) return { code: 400, body: { ok: false, field: 'text', error: 'Tell us what you need (a few words is fine).' } };
  const same = arr(x.row.reqs).find(r => r.work === work && r.address === address && r.text === said && now() - Date.parse(r.at) < 86400e3);
  if (!same) {
    if (today(x.row.reqs) >= REQS_DAY) return { code: 429, body: { ok: false, error: 'That is enough for one day. Please call GrayCo 901-585-0944.' } };
    const id = 'MRQ-' + crypto.randomBytes(6).toString('hex');
    const r = await require('../website-intake.js').fromPortalRequest({ reqId: id, portal: 'customer', name: x.m.name, email: x.m.email, phone: x.m.phone, address, workType: s(b.work), workLabel: work,
      leadKind: b.work === 'commercial' ? 'commercial' : b.work === 'damage' ? 'insurance' : 'residential', text: said, urgency: b.soon === true ? 'soon' : 'normal', contact: 'call or text' });
    if (!r || !r.id) return { code: 503, body: { ok: false, error: 'We could not save it just now. Please try again, or call GrayCo 901-585-0944.' } };
    await change(l => { const y = l.find(z => z.id === x.row.id); if (!y) return false; y.reqs = arr(y.reqs).concat([{ id, at: iso(), work, address, text: said, leadId: s(r.id) }]).slice(-30); });
  }
  return { code: 200, body: Object.assign(await state(await open(x.row.k)), { done: 'We got it! A GrayCo project manager will contact you.' }) };
}
async function refer(x, b){
  const f = { name: text(b.name, 80), phone: text(b.phone, 30), email: text(b.email, 120), note: text(b.note, 400) };
  const n = (await R().referrals()).filter(r => r.memberId === x.m.id); if (n.filter(r => now() - Date.parse(r.createdAt) < 86400e3).length >= REFS_DAY) return { code: 429, body: { ok: false, error: 'That is enough for one day. Please call GrayCo 901-585-0944.' } };
  try { await R().refer(x.m, f, { via: 'portal', by: 'their own portal page', how: 'from the customer portal (referral program)' }); }
  catch (e) { if (e && e.plain) return { code: 400, body: { ok: false, error: e.plain } }; throw e; }
  return { code: 200, body: Object.assign(await state(x), { done: 'Thank you! We will reach out to them. You earn GrayCo credit when they hire us.' }) };
}
async function portal(b){
  const x = await open(b.k); if (!x) return { code: 404, body: { ok: false, error: 'This link does not work any more. Please call GrayCo 901-585-0944.' } };
  if (b.action === 'request') return request(x, b);
  if (b.action === 'refer') return refer(x, b);
  return { code: 200, body: await state(x) };
}
module.exports = { KEY, HOUR, DAY, WORK, linkOf, rowOf, rows, words, run, joined, byContact, portal };
