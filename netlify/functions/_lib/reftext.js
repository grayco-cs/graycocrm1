/* ============================================================================
   GrayCo — THE ONE TEXT TO A REFERRED FRIEND.   netlify/functions/_lib/reftext.js   (patch REFTEXT)
   Owner 12/24: "They can enter their friends name into their portal for referral credits … text their friend from our Grayco text".

   The portal's "Refer a friend" card (portal-sign.js refer) asks here. The rules:
     · only when the member pressed "Send. GrayCo will text them." with "Please only add friends who said it is OK …" above it: those
       words, who pressed and when are kept with the text (an older page sends no such mark → no text, the lead as always)
     · ONE text, ever, per friend's number (claimed before it goes, never given back)
     · never to a number that said STOP or no, a staff member, a sub, a customer or a lead we have, a commercial contact, our own number;
       a list that cannot be read = no text. The answer to the member never says why.
     · at most 5 a day per member and 20 a day in all, counted on the day the text goes
     · through the customer-text path (custreach.sendText → pause, 9 AM–5 PM Central, the per-person and look-alike limits);
       outside the hours it waits for the next morning, and is looked at again before it goes (custstale.js → stale())
     · data-entry mode: no text, and none later for a friend entered then — a person works the lead
     · the friend's answer goes on their lead and tells the people who hear about a new lead's answer (missed-call.js: owner[number])
   Store: gc_ref_texts (the server-only table). The words: msgcatalog.js FRIEND_TEXT.
   ========================================================================== */
'use strict';
const KEY = 'gc_ref_texts', PER_MEMBER = 5, PER_DAY = 20, FROM = require('./startday.js').LABEL;
const OK_WORDS = 'Please only add friends who said it is OK for us to text them.';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function phone10(v){ let d = s(v).replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) ? d : ''; }
function now(){ return require('./pause.js')._clock.now(); }
function BI(){ return require('../bid-inbox.js')._lib; }
function core(){ return require('../portal.js')._core; }
function MC(){ return require('../missed-call.js')._test; }
function CQ(){ return require('./custquiet.js'); }
function PW(){ return require('./personwall.js'); }
function dayOf(ms){ const p = CQ().parts(ms); return [p.y, ('0' + p.mo).slice(-2), ('0' + p.d).slice(-2)].join('-'); }

/* ── names are typed by people: letters only, no links, no codes ── */
function words(v, n){
  return s(v).normalize('NFC').split(/\s+/).filter(function(w){ return !/[\d@\/:_<>\\#$%^*={}\[\]|~]/.test(w) && !/\.[^\s.]{2,}/.test(w); })
    .map(function(w){ return w.replace(/[^\p{L}\p{M}'’&.-]/gu, ''); }).filter(function(w){ return /\p{L}/u.test(w) || w === '&'; }).join(' ').replace(/^[^\p{L}]+|[&\s-]+$/gu, '').slice(0, n).trim();
}
function firstOf(v){ const w = words(v, 60).split(' ')[0] || ''; return /^\p{L}[\p{L}\p{M}'’-]{0,19}$/u.test(w) ? w : ''; }
function memberOf(v){ return words(v, 40); }
/* the exact words, with {first} still open: the card shows them and fills the name in the same way */
function template(memberName){ const m = memberOf(memberName); return m ? require('./msgcatalog.js').FRIEND_TEXT.split('{member}').join(m) : ''; }
function fill(tpl, first){ return first ? s(tpl).split('{first}').join(first) : s(tpl).replace('Hi {first},', 'Hi,'); }

async function paused(){ try { return await require('./pause.js').isPaused(); } catch (e) { return true; } }
async function switchedOff(){ try { const ST = require('./stafftext.js'); return ST.modeOf(await ST.settings(), 'c_friend_text') === 'off'; } catch (e) { return true; } }
/* what the card may promise → { on, from, tpl, ok } */
async function state(memberName){
  const t = template(memberName), p = await paused(), on = !!t && !p && !(await switchedOff());
  return { on: on, from: p ? FROM : '', tpl: on ? t : '', ok: on ? OK_WORDS : '' };
}

/* every phone on a job, a sub or a vendor: adjusterPhone, gcPhone, apPhone, cell …, and the people in its contact lists (personwall reads only the main ones) */
function phonesOf(r, deep){
  return Object.keys(r).reduce(function(a, k){
    const v = r[k];
    if (/(phone|cell|mobile|tel)\d?$/i.test(k)) return a.concat((Array.isArray(v) ? v : [v]).filter(function(x){ return typeof x === 'string' || typeof x === 'number'; }).map(phone10));
    if (deep !== false && v && typeof v === 'object') (Array.isArray(v) ? v : [v]).forEach(function(x){ if (x && typeof x === 'object' && !Array.isArray(x)) a = a.concat(phonesOf(x, false)); });
    return a;
  }, []);
}
/* why this number gets no text → '' = nobody we know. Throws when a list cannot be read (= no text). own: the friend's own new lead */
async function known(ph, email, own){
  const C = core(), P = PW(), d = await C.kvRead(['projects', 'customers', 'subs', 'vendors', 'leads', 'users']);
  if (!arr(d.projects).length && !arr(d.customers).length) throw new Error('the customer list could not be read');
  const st = await MC().stateGet(); if (!st || typeof st !== 'object') throw new Error('the text list could not be read');
  if (st.optout && st.optout[ph]) return 'STOP';
  const rec = require('./smsconsent.js').recordFor(d, ph, st.consent); if (rec && rec.status === 'no') return 'said no to texts';
  if (ph === phone10(process.env.TWILIO_FROM) || ph === '9015850944') return 'our own number';
  const mine = ['t:' + ph]; if (s(email)) { const e = P.clean(email); if (e) mine.push(e); }
  const has = function(r){ return P.contactsOf(r).some(function(a){ return mine.indexOf(a) >= 0; }); };
  if (arr(d.users).some(function(u){ return has(u) || phone10(require('./staffphone.js').of(u)) === ph; })) return 'staff';
  if (arr(d.subs).concat(arr(d.vendors)).some(has)) return 'a sub';
  if (arr(d.customers).some(has) || arr(d.projects).some(has)) return 'a customer';
  if (arr(d.projects).concat(arr(d.subs), arr(d.vendors)).some(function(x){ return phonesOf(x).indexOf(ph) >= 0; })) return 'on one of our jobs or subs';
  const lead = s(own), isOwn = function(l){ return !!lead && [l.id, l.inboxId, l.key, s(l.id).replace(/^LEADIN-/, 'LI-')].map(s).indexOf(lead) >= 0; };
  const inbox = await BI().kvGet('gc_lead_inbox');
  if (arr(d.leads).concat(arr(inbox)).some(function(l){ return !isOwn(l) && has(l); })) return 'a lead';
  if (await require('./nocommtext.js').isCommercialBidNumber(ph)) return 'a commercial contact';
  return '';
}

/* before the lead is made: may this friend be texted at all? → { go, why } */
async function check(o){
  const ph = phone10(o.phone);
  if (o.ok !== true) return { why: 'the OK was not shown' };
  if (!ph) return { why: 'no mobile number' };
  if (await paused()) return { why: 'data-entry mode' };
  if (await switchedOff()) return { why: 'switched off' };
  try { const w = await known(ph, o.email); return w ? { why: w } : { go: true, ph: ph }; } catch (e) { return { why: 'could not check: ' + s(e && e.message).slice(0, 80) }; }
}

/* the claim: one per number for ever, 5 / 20 a day (the day it goes) → '' or why not */
async function claim(rec){
  let why = '';
  await BI().kvCas(KEY, function(v){
    const l = arr(v), day = l.filter(function(x){ return x.day === rec.day; }); why = '';
    if (l.some(function(x){ return x.ph === rec.ph; })) why = 'already texted once';
    else if (day.filter(function(x){ return x.memberId === rec.memberId; }).length >= PER_MEMBER) why = PER_MEMBER + ' a day for this member';
    else if (day.length >= PER_DAY) why = PER_DAY + ' a day in all';
    return why ? undefined : l.concat([rec]);
  });
  return why;
}
async function mark(ph, fn){ try { await BI().kvCas(KEY, function(v){ const l = arr(v), x = l.find(function(y){ return y.ph === ph; }); if (!x) return undefined; fn(x); return l; }); } catch (e) {} }

/* o = { pre: check()'s answer, member: { id, name }, friend: { name }, leadId, referralId, shown, lang, by } → { sent, when: 'now' | 'today' | 'tomorrow', why } */
async function send(o){
  const pre = o.pre || {}; if (!pre.go) return { sent: false, why: pre.why };
  const ph = pre.ph, m = o.member || {}, tpl = template(m.name), t = now();
  if (!tpl || !s(m.id) || !s(o.leadId) || !s(o.referralId)) return { sent: false, why: 'no member or lead' };
  const text = fill(tpl, firstOf((o.friend || {}).name)), quiet = CQ().textQuiet(t), at = new Date(t).toISOString();
  const rec = { ph: ph, refId: s(o.referralId), leadId: s(o.leadId), memberId: s(m.id), member: s(m.name).slice(0, 80), at: at, day: dayOf(quiet ? CQ().nextRelease(t) : t), text: text,
    ok: { words: OK_WORDS, shown: s(o.shown).replace(/[<>\u0000-\u001f]/g, ' ').slice(0, 300), lang: s(o.lang).slice(0, 5), by: s(o.by).slice(0, 80), at: at }, status: 'claimed' };
  let no = ''; try { no = await claim(rec); } catch (e) { no = 'could not claim'; }
  if (no) return { sent: false, why: no };
  /* their answer goes on this lead */
  try { await MC().stateCas(function(st){ st.owner = st.owner && typeof st.owner === 'object' ? st.owner : {}; if (st.owner[ph] && s(st.owner[ph].lead)) return undefined; st.owner[ph] = { lead: s(o.leadId), at: at }; return true; }); }
  catch (e) { await mark(ph, function(x){ x.status = 'not sent'; x.why = 'the answer could not be tied to the lead'; }); return { sent: false, why: 'state' }; }
  let r = null;
  try { r = await CQ().run('customer', function(){ return require('./custreach.js').sendText(ph, text, ''); }, { auto: true, msgKey: 'friend_text:' + rec.refId }); } catch (e) { r = { ok: false, why: s(e && e.message) }; }
  const good = !!(r && r.ok), held = good && r.held ? r.held : null;
  await mark(ph, function(x){ x.status = held ? 'waiting' : good ? 'sent' : 'not sent'; if (held) x.releaseAt = s(held.releaseAt); if (!good) x.why = s(r && r.why).slice(0, 160); });
  if (!good) return { sent: false, why: s(r && r.why) };
  try { await require('./textlead.js').onOutbound({ leadId: rec.leadId, ph: ph, at: at, text: (held ? '(waits for the text hours) ' : '') + text, who: 'the referral text (' + rec.member + ' said it is OK)', id: 'FT_' + rec.refId }); } catch (e) {}
  if (held && !quiet) return { sent: true, when: 'later' };   /* a limit holds it: nothing is promised */
  return { sent: true, when: !held ? 'now' : dayOf(Date.parse(held.releaseAt) || t) === dayOf(t) ? 'today' : 'tomorrow' };
}

/* a text that waited: still true? (custstale.js, right before it goes) → '' or why it is dropped; throws = kept, not sent */
async function stale(refId){
  const x = arr(await BI().kvGet(KEY)).find(function(y){ return y.refId === s(refId); }); if (!x) return 'its record is gone';
  const w = (await switchedOff()) ? 'the owner switched the friend text off' : await known(x.ph, '', x.leadId); if (w) await mark(x.ph, function(y){ y.status = 'not sent'; y.why = w; });
  return w ? 'not sent: ' + w : '';
}
module.exports = { KEY, PER_MEMBER, PER_DAY, OK_WORDS, FROM, firstOf, memberOf, template, fill, state, known, check, send, stale, phone10 };
