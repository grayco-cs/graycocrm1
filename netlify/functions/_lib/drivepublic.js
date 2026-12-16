/* netlify/functions/_lib/drivepublic.js — patch DLFIX-DRIVE (owner 12/16: "the google drive links we get should be sent to admin to make public or
   for everyone to view; if we send them in, that should be a notification admin or office gets").

   A Google Drive / Docs link put on a bid job (staff post / 🔗 plan link added, the bid inbox's import, the bid site's own staff save) that
   anyone-with-the-link can NOT open yet (an unauthenticated check, no Google sign-in) → ONE ✅ Approvals card (🔔 + the phone ping, through the
   normal card path _lib/apprinbox.js) for the ADMIN and OFFICE roles (by role, never a name; never a PM-only person):
       "🔗 Make this Google Drive link viewable by anyone — <job / bid name>"   · the file name · steps: In Drive: Share → General access →
       Anyone with the link → Viewer → Copy link. Then press ✅ Done.
   One card per link (its key is the Drive file id). No text, no e-mail. We have no Drive write access for those files — nothing here changes
   sharing (_lib/driveopen.js still tries where GrayCo's own service account can; a link it opened never makes a card).
   ✅ Done (Approve on the card, or ✅ Done on the CRM's 🔗 Drive links block) → the link is checked again, unauthenticated:
       opens for anyone → the link is marked "public ✓" (gc_kv gc_drive_public) and the card is done;
       still private   → the card stays open: "still private — anyone-with-link not set yet".
   Subs: until a link is public ✓ (or its PDF copy is in the bid site's store, _lib/drivepdf.js), the bid site shows "This file is a Google Drive
   link that isn't shared yet — message <estimator> / <PM>" + 💬 Message them instead of Google's sign-in wall (subportal.js 'link-state'). */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function clip(v, n){ return s(v).slice(0, n); }
function IB(){ return require('./apprinbox.js'); }
function DO(){ return require('./driveopen.js'); }
const LEDGER = 'gc_drive_public', KIND = 'drive_public';
const STEPS = 'In Drive: Share → General access → Anyone with the link → Viewer → Copy link. Then press ✅ Done.';
const STILL = 'still private — anyone-with-link not set yet';

function isDrive(url){ let u = null; try { u = new URL(s(url)); } catch (e) { return false; } return u.protocol === 'https:' && /^(drive|docs)\.google\.com$/i.test(u.hostname); }
function keyOf(url){ const fid = DO().fileIdOf(url); return 'drvpub:' + (fid ? fid.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80) : crypto.createHash('sha1').update(s(url)).digest('hex').slice(0, 20)); }

/* does the link open for someone with no Google sign-in? { open: true | false | null (could not tell), why } */
async function check(url, fetchImpl){
  const f = fetchImpl || D.fetch;
  if (!isDrive(url)) return { open: null, why: 'not a Google Drive link' };
  const ac = new AbortController(), t = setTimeout(function(){ ac.abort(); }, 7000);
  try {
    const r = await f(s(url), { redirect: 'manual', signal: ac.signal, headers: { 'User-Agent': 'Mozilla/5.0 (GrayCo link check)' } });
    const loc = s(r.headers && r.headers.get ? r.headers.get('location') : '');
    if (r.status >= 300 && r.status < 400) { const login = /accounts\.google\.com|ServiceLogin/i.test(loc); return { open: !login, why: login ? 'sign-in required' : 'redirect' }; }
    if (r.status === 401 || r.status === 403) return { open: false, why: 'restricted' };
    if (r.status === 404) return { open: false, why: 'not found' };
    let txt = ''; try { txt = (await r.text()).slice(0, 200000); } catch (e) {}
    if (/ServiceLogin|You need access|Request access|accounts\.google\.com\/v3\/signin/i.test(txt)) return { open: false, why: 'restricted' };
    return r.status === 200 ? { open: true, why: 'opens' } : { open: null, why: 'status ' + r.status };
  } catch (e) { return { open: null, why: 'could not check' }; } finally { clearTimeout(t); }
}

/* tests swap these */
const D = {
  fetch: function(u, o){ return fetch(u, o); },
  ledger: async function(){ const c = await IB().D.kvListRead(LEDGER); return (c && c.list) || []; },
  ledgerPut: function(rec){ return IB().D.kvListUpdate(LEDGER, function(l){ const i = l.findIndex(function(x){ return x && x.key === rec.key; }); if (i >= 0) l[i] = Object.assign({}, l[i], rec); else l.push(rec); return { list: l.slice(-2000), check: function(){ return true; } }; }); },
  addCard: function(c){ return IB().addCard(c); },
  reopen: function(key, sub){ const k = /^card:/.test(key) ? key : 'card:' + key, at = new Date().toISOString();
    return IB().D.kvListUpdate(IB().CARDS, function(l){ const x = l.find(function(y){ return y && y.key === k; }); if (!x) return { list: null };
      x.status = 'waiting'; x.sub = sub; x.updatedAt = at; x.seenAt = at; delete x.doneAt; delete x.doneBy; delete x.doneEmail; return { list: l, check: function(){ return true; } }; }); },
  resolve: function(key, why, by){ return IB().resolveCard(key, 'done', why, by); },
};

async function isPublic(url){ const k = keyOf(url); const l = await D.ledger().catch(function(){ return []; }); const x = l.find(function(y){ return y && y.key === k; }); return !!(x && x.state === 'public'); }

/* links: [{ url, label }] just put on a job / bid; ctx: { where (job / bid name), jobId, by, checked: { <url>: { open } } }
   → a card for each Drive link that does not open for everyone (one per link — the same key only refreshes it) */
async function queue(links, ctx){
  ctx = ctx || {};
  const out = [], seen = {};
  const led = await D.ledger().catch(function(){ return []; });
  for (const l of (Array.isArray(links) ? links : [])) {
    const url = s(l && l.url); if (!isDrive(url)) continue;
    const key = keyOf(url); if (seen[key]) continue; seen[key] = 1;
    const have = led.find(function(y){ return y && y.key === key; });
    if (have && have.state === 'public') { out.push({ key: key, state: 'public' }); continue; }
    const pre = ctx.checked && ctx.checked[url];
    const ck = pre && pre.open !== undefined ? pre : await check(url);
    if (ck.open === true) { await D.ledgerPut({ key: key, url: url, state: 'public', at: new Date().toISOString(), by: 'link check' }).catch(function(){}); out.push({ key: key, state: 'public' }); continue; }
    const name = clip(l.label || l.name, 120) || 'Google Drive link', where = clip(ctx.where, 80) || 'a bid job';
    const r = await D.addCard({ key: key, kind: KIND, title: '🔗 Make this Google Drive link viewable by anyone — ' + where, sub: name, jobId: clip(ctx.jobId, 80),
      roles: ['admin', 'office'], onApprove: STEPS, where: 'Google Drive', risk: 'low', handler: 'drivepublic.js',
      meta: { url: url, file: name, where: where, steps: STEPS, jobId: clip(ctx.jobId, 80), why: clip(ck.why, 60) } });
    await D.ledgerPut({ key: key, url: url, state: 'private', at: new Date().toISOString(), by: clip(ctx.by, 80), label: name, where: where }).catch(function(){});
    out.push({ key: key, state: 'private', card: !!(r && r.ok) });
  }
  return out;
}

/* ✅ Done (Approve) on the card → check again; public ✓ → done; still private → the card stays open */
async function onInboxDecision(card, decision, who){
  const url = s(card && card.meta && card.meta.url), key = s(card && card.key).replace(/^card:/, '');
  if (decision !== 'approved' || !url) return { ok: true };
  const ck = await check(url);
  if (ck.open === true) {
    await D.ledgerPut({ key: key, url: url, state: 'public', at: new Date().toISOString(), by: s(who && (who.name || who.email)) });
    return { ok: true, public: true, said: 'public ✓' };
  }
  await D.reopen(key, clip(card.meta && card.meta.file, 100) + ' — ' + STILL);
  return { ok: false, public: false, stillPrivate: true, error: STILL };
}

/* ✅ Done on the CRM's 🔗 block (admin / office — the caller checks the role): the same check; public ✓ → the card is done, else it stays */
async function done(key, who){
  const k = /^card:/.test(s(key)) ? s(key) : 'card:' + s(key);
  const c = await IB().D.kvListRead(IB().CARDS); const card = ((c && c.list) || []).find(function(x){ return x && x.key === k && x.kind === KIND; });
  if (!card) return { ok: false, gone: true, error: 'That link is done already.' };
  if (card.status !== 'waiting') return { ok: true, public: card.status === 'done' || card.status === 'approved', already: true };
  const url = s(card.meta && card.meta.url), ck = await check(url);
  if (ck.open === true) {
    await D.ledgerPut({ key: k.replace(/^card:/, ''), url: url, state: 'public', at: new Date().toISOString(), by: s(who && (who.name || who.email)) });
    await D.resolve(k, 'public ✓ (anyone with the link can view)', s(who && (who.name || who.email)));
    return { ok: true, public: true, said: 'public ✓' };
  }
  await D.reopen(k, clip(card.meta && card.meta.file, 100) + ' — ' + STILL);
  return { ok: true, public: false, stillPrivate: true, said: STILL };
}
/* the CRM's 🔗 Drive links block: the waiting cards (admin / office only — the caller checks the role) */
async function waiting(){
  const c = await IB().D.kvListRead(IB().CARDS); const l = (c && c.list) || [];
  return l.filter(function(x){ return x && x.kind === KIND && x.status === 'waiting'; }).map(function(x){ return { key: x.key, title: x.title, file: s(x.meta && x.meta.file), url: s(x.meta && x.meta.url), where: s(x.meta && x.meta.where), sub: x.sub, steps: STEPS, createdAt: x.createdAt }; });
}

module.exports = { isDrive, keyOf, check, queue, onInboxDecision, done, isPublic, waiting, D, LEDGER, KIND, STEPS, STILL };
