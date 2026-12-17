/* ============================================================================
   GrayCo — PART OF A BID / QUOTE ACCEPTED, and BIDS WE GOT OFF THE PORTAL (patch BIDMANUAL, owner 12/1).
   netlify/functions/_lib/bidparts.js — pure rules (no I/O). subportal.js (the bid site), bid-hub.js (the CRM's 📨 Bids) and the
   bid site page all read a bid / material quote through these, so "what was accepted" is ONE answer everywhere.

   Owner (12/1): "if they send in multiple quotes be able to accept some part of the quote and not all when we accept, also be able to
   manually add bids here we got off portal so we can have them in the same place … if they aren't in the portal then send invite to
   email to sign up in portal"

   PARTS of a bid (collection bids) or a material quote (collection mquotes) — partsOf(rec, kind):
     · its priced LINES (a quote's line items; a bid's bid-form lines / a manual bid's lines) → one part per line (key "l:<line id>");
       a bid whose lines add up to less than its amount gets one more part "Rest of the bid (not itemized)" (key "rest")
     · no priced lines but 2+ attached files (one PDF per scope: patio doors / siding / windows) → one part per FILE (key "f:<file id>");
       the person enters the amount of that part when accepting it (the file has no number we can trust)
     · otherwise ONE part: the whole bid / quote (key "all")
   A quote's tax + freight follow its lines: the accepted share of them is prorated by the accepted lines' subtotal.

   The decision per part — rec.partState { <key>: { state: 'accepted' | 'declined' | 'open', amount?, at, by, byName, reason? } } — and
   EVERY decision in rec.acceptLog (who, when, which parts, the amount, the reason). Never trimmed, never purged.
   summary(rec, kind) → { state: 'open' | 'partial' | 'all' | 'declined', accepted, declined, open, of, amount, total, label, keys }
   apply(rec, kind) writes what everything else reads:
     bids    → accepted (any part accepted), rejected (every part declined), partial (some, not all), acceptedAmount
     mquotes → status 'submitted' | 'partial' | 'accepted' | 'declined', acceptedTotal
   A record decided before this patch (accepted: true / status 'accepted', no partState) counts as every part accepted.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (v == null || v === '') return 0; if (typeof v === 'number') return isFinite(v) ? v : 0; const n = parseFloat(String(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function has(v){ return !(v == null || v === '' || (typeof v === 'number' && !isFinite(v))) && isFinite(parseFloat(String(v).replace(/[$,\s]/g, ''))); }
function money(n){ return Math.round(num(n) * 100) / 100; }
function usd(n){ return '$' + money(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
const STATES = ['accepted', 'declined', 'open'];

/* the whole of it: a quote's total (lines + tax + freight), a bid's amount */
function totalOf(rec, kind){
  if (kind === 'mquotes') return has(rec && rec.total) ? money(rec.total) : money(arr(rec && rec.lines).reduce(function(t, l){ return t + num(l.total != null ? l.total : num(l.qty) * num(l.unitPrice)); }, 0) + num(rec && rec.tax) + num(rec && rec.freight));
  return money(rec && rec.amount);
}
function lineAmount(l){
  if (has(l.total)) return money(l.total);
  if (has(l.amount)) return money(l.amount);
  if (has(l.unitPrice)) return money(num(l.qty || 1) * num(l.unitPrice));
  return null;
}
function fileKey(d, i){ return 'f:' + (s(d.id) || s(d.fileRef) || s(d.name || d.fileName) || String(i)).slice(0, 120); }
function partsOf(rec, kind){
  rec = rec || {};
  const total = totalOf(rec, kind);
  const lines = arr(rec.lines).map(function(l, i){
    const a = lineAmount(l); if (a == null) return null;
    const label = s(l.desc || l.item || l.label) || 'Line ' + (i + 1);
    return { key: 'l:' + (s(l.id) || String(i + 1)), kind: 'line', label: label + (s(l.spec) ? ' · ' + s(l.spec) : ''), trade: s(l.trade), qty: has(l.qty) ? num(l.qty) : null, unit: s(l.unit), price: has(l.unitPrice) ? money(l.unitPrice) : null, amount: a };
  }).filter(Boolean);
  if (lines.length) {
    if (kind === 'mquotes') return lines;
    const sum = money(lines.reduce(function(t, p){ return t + p.amount; }, 0));
    if (total - sum > 0.009) lines.push({ key: 'rest', kind: 'rest', label: 'Rest of the bid (not itemized)', qty: null, unit: '', price: null, amount: money(total - sum) });
    return lines;
  }
  const docs = arr(rec.docs).filter(function(d){ return s(d.name || d.fileName); });
  if (docs.length >= 2) {
    const fa = rec.fileAmounts && typeof rec.fileAmounts === 'object' ? rec.fileAmounts : {};
    return docs.slice(0, 20).map(function(d, i){ const k = fileKey(d, i); return { key: k, kind: 'file', label: s(d.name || d.fileName), file: s(d.name || d.fileName), qty: null, unit: '', price: null, amount: has(fa[k]) ? money(fa[k]) : null }; });
  }
  return [{ key: 'all', kind: 'all', label: kind === 'mquotes' ? 'The whole quote' : 'The whole bid', qty: null, unit: '', price: null, amount: total }];
}
/* a record decided before parts existed: every part follows the old yes / no */
function stateMap(rec, kind, parts){
  const st = rec && rec.partState && typeof rec.partState === 'object' ? rec.partState : null;
  const out = {};
  if (st && Object.keys(st).length) { parts.forEach(function(p){ const x = st[p.key]; out[p.key] = x && STATES.indexOf(x.state) > -1 ? x : { state: 'open' }; }); return out; }
  const all = kind === 'mquotes' ? (rec && rec.status === 'accepted' ? 'accepted' : rec && rec.status === 'declined' ? 'declined' : 'open')
    : (rec && rec.accepted === true ? 'accepted' : rec && rec.rejected === true ? 'declined' : 'open');
  parts.forEach(function(p){ out[p.key] = { state: all }; });
  return out;
}
function partAmount(p, x){ return x && has(x.amount) ? money(x.amount) : p.amount; }
function summary(rec, kind){
  const parts = partsOf(rec, kind), st = stateMap(rec, kind, parts), total = totalOf(rec, kind);
  const acc = parts.filter(function(p){ return st[p.key].state === 'accepted'; }), dec = parts.filter(function(p){ return st[p.key].state === 'declined'; });
  let amount = money(acc.reduce(function(t, p){ return t + num(partAmount(p, st[p.key])); }, 0));
  if (kind === 'mquotes' && parts.length && parts[0].kind === 'line' && acc.length) {
    const lineSub = parts.reduce(function(t, p){ return t + p.amount; }, 0), extra = num(rec.tax) + num(rec.freight);
    if (acc.length === parts.length) amount = total;
    else if (lineSub > 0 && extra) amount = money(amount + extra * amount / lineSub);
  }
  const state = acc.length && acc.length === parts.length ? 'all' : acc.length ? 'partial' : dec.length && dec.length === parts.length ? 'declined' : 'open';
  const out = { state: state, accepted: acc.length, declined: dec.length, open: parts.length - acc.length - dec.length, of: parts.length, amount: state === 'all' ? total : amount, total: total, keys: acc.map(function(p){ return p.key; }) };
  out.label = label(out);
  return out;
}
function label(sm){
  if (!sm) return '';
  if (sm.state === 'partial') return 'Partly accepted (' + sm.accepted + ' of ' + sm.of + ' · ' + usd(sm.amount) + ' of ' + usd(sm.total) + ')';
  if (sm.state === 'all') return 'Accepted' + (sm.of > 1 ? ' (all ' + sm.of + ')' : '');
  if (sm.state === 'declined') return 'Declined';
  return sm.declined ? 'Open (' + sm.declined + ' of ' + sm.of + ' declined)' : 'Open';
}
/* the parts accepted — for the "your quote / bid was accepted" e-mail, the draft PO, the estimate line */
function acceptedParts(rec, kind){
  const parts = partsOf(rec, kind), st = stateMap(rec, kind, parts);
  return parts.filter(function(p){ return st[p.key].state === 'accepted'; }).map(function(p){ return Object.assign({}, p, { amount: partAmount(p, st[p.key]) }); });
}
/* every part with its decision — what the bid site shows (the picker, the status lines, the sub's / supplier's own view) */
function view(rec, kind){
  const parts = partsOf(rec, kind), st = stateMap(rec, kind, parts);
  return parts.map(function(p){ const x = st[p.key] || {}; const o = { key: p.key, kind: p.kind, label: p.label, qty: p.qty, unit: p.unit, price: p.price, amount: partAmount(p, x), state: x.state || 'open' }; if (x.state === 'declined' && x.reason) o.reason = x.reason; return o; });
}
/* write the derived fields everything else reads */
function apply(rec, kind){
  const sm = summary(rec, kind);
  rec.accept = { state: sm.state, accepted: sm.accepted, declined: sm.declined, of: sm.of, amount: sm.amount, total: sm.total, label: sm.label, parts: view(rec, kind) };
  if (kind === 'mquotes') {
    rec.status = sm.state === 'all' ? 'accepted' : sm.state === 'partial' ? 'partial' : sm.state === 'declined' ? 'declined' : 'submitted';
    rec.acceptedTotal = sm.state === 'open' || sm.state === 'declined' ? 0 : sm.amount;
  } else {
    rec.accepted = sm.accepted > 0; rec.rejected = sm.state === 'declined'; rec.partial = sm.state === 'partial';
    rec.acceptedAmount = rec.accepted ? sm.amount : 0;
  }
  return sm;
}
/* a person's decision. op = { accept: [keys], decline: [keys], reopen: [keys], amounts: { key: n }, reason }, who = { email, name }
   → { ok, rec, sm, newly: [keys newly accepted] } or { ok: false, error } */
function decide(rec0, kind, op, who, at){
  op = op || {}; who = who || {}; at = at || new Date().toISOString();
  const rec = JSON.parse(JSON.stringify(rec0 || {}));
  const parts = partsOf(rec, kind), byKey = {}; parts.forEach(function(p){ byKey[p.key] = p; });
  const pick = function(v){ if (v === '*') return parts.map(function(p){ return p.key; }); return (Array.isArray(v) ? v : []).map(s).filter(function(k, i, a){ return k && a.indexOf(k) === i; }); };
  const acc = pick(op.accept), dec = pick(op.decline), reo = pick(op.reopen), amounts = op.amounts && typeof op.amounts === 'object' ? op.amounts : {};
  const bad = acc.concat(dec, reo).filter(function(k){ return !byKey[k]; });
  if (bad.length) return { ok: false, error: 'That part is not on this ' + (kind === 'mquotes' ? 'quote' : 'bid') + ' (' + bad[0] + ').' };
  if (!acc.length && !dec.length && !reo.length) return { ok: false, error: 'Pick the part(s) to accept or decline.' };
  if (acc.some(function(k){ return dec.indexOf(k) > -1; })) return { ok: false, error: 'A part cannot be accepted and declined at once.' };
  const reason = s(op.reason).slice(0, 500);
  if (dec.length && !reason && op.needReason !== false) return { ok: false, error: 'Say why the rest is declined (the reason is kept with the bid).' };
  const before = stateMap(rec, kind, parts), st = {};
  Object.keys(before).forEach(function(k){ st[k] = Object.assign({}, before[k]); });
  for (const k of acc) {
    const p = byKey[k];
    let amt = has(amounts[k]) ? money(amounts[k]) : (st[k] && has(st[k].amount) ? money(st[k].amount) : p.amount);
    if (p.kind === 'file' && (amt == null || !(amt > 0))) return { ok: false, error: 'Enter the amount for "' + p.label + '" — the file has no itemized price.' };
    st[k] = { state: 'accepted', at: at, by: low(who.email), byName: s(who.name) };
    if (p.kind === 'file' || (has(amounts[k]) && money(amounts[k]) !== p.amount)) st[k].amount = amt;
  }
  dec.forEach(function(k){ st[k] = { state: 'declined', at: at, by: low(who.email), byName: s(who.name), reason: reason }; });
  reo.forEach(function(k){ st[k] = { state: 'open', at: at, by: low(who.email), byName: s(who.name) }; });
  const newly = acc.filter(function(k){ return !before[k] || before[k].state !== 'accepted'; });
  rec.partState = st;
  if (parts.some(function(p){ return p.kind === 'file'; })) { const fa = Object.assign({}, rec.fileAmounts || {}); acc.forEach(function(k){ if (st[k].amount != null) fa[k] = st[k].amount; }); rec.fileAmounts = fa; }
  const sm = apply(rec, kind);
  const lab = function(ks){ return ks.map(function(k){ return byKey[k].label; }); };
  rec.acceptLog = arr(rec.acceptLog).concat([{ at: at, by: low(who.email), byName: s(who.name), accepted: acc, acceptedLabels: lab(acc), declined: dec, declinedLabels: lab(dec), reopened: reo, reason: reason || undefined, amount: sm.amount, total: sm.total, state: sm.state }]);
  if (sm.state !== 'open') { rec.decidedAt = at; rec.decidedBy = low(who.email); }
  if (kind === 'bids') {
    if (rec.accepted && !(rec0 && rec0.accepted)) { rec.acceptedAt = at; rec.acceptedBy = s(who.name) || low(who.email); }
    if (!rec.accepted) { rec.acceptedAt = null; rec.acceptedBy = null; }
    if (rec.rejected) { rec.rejectedAt = at; rec.rejectedBy = s(who.name) || low(who.email); } else if (rec0 && rec0.rejected) { rec.rejectedAt = null; rec.rejectedBy = null; }
  }
  return { ok: true, rec: rec, sm: sm, newly: newly };
}
/* the old one-button yes / no (an older bid-site page, the CRM's 🏆 Award / Undo): every part follows, logged */
function setAll(rec, kind, state, who, at, why){
  at = at || new Date().toISOString(); who = who || {};
  const parts = partsOf(rec, kind), st = {};
  parts.forEach(function(p){ st[p.key] = { state: state, at: at, by: low(who.email), byName: s(who.name) }; });
  rec.partState = st;
  const keep = { accepted: rec.accepted, rejected: rec.rejected };
  const sm = apply(rec, kind);
  if (kind === 'bids' && state === 'accepted' && keep.accepted) rec.accepted = true;
  rec.acceptLog = arr(rec.acceptLog).concat([{ at: at, by: low(who.email), byName: s(who.name), all: state, why: s(why) || undefined, amount: sm.amount, total: sm.total, state: sm.state }]);
  return sm;
}
/* what a sub / supplier sees of the decision on their own bid / quote: each part's state, no GrayCo names or e-mails */
function subView(rec, kind){
  if (!rec || typeof rec !== 'object') return rec;
  const out = Object.assign({}, rec);
  delete out.acceptLog; delete out.enteredBy; delete out.invite; delete out.gcOnly;
  ['log', 'history', 'withdrawn', 'withdrawnAt', 'withdrawnBy', 'withdrawnWhy', 'restoredAt', 'restoredBy', 'editedBy', 'crmSubId', 'pickedFrom', 'inviteLog', 'linkedVia'].forEach(function(k){ delete out[k]; });   /* patch MANUALBID: GrayCo's own history / names stay with GrayCo */
  if (out.partState && typeof out.partState === 'object') { const ps = {}; Object.keys(out.partState).forEach(function(k){ const x = out.partState[k] || {}; ps[k] = { state: x.state }; if (x.amount != null) ps[k].amount = x.amount; if (x.state === 'declined' && x.reason) ps[k].reason = x.reason; }); out.partState = ps; }
  return out;
}

/* ── MANUAL (off-portal) bids and quotes ── */
const VIA = ['email', 'paper', 'phone', 'text', 'in person'];
const TRADES = ['Plumbing', 'HVAC', 'Electrical', 'Roofing', 'Framing', 'Drywall', 'Painting', 'Flooring', 'Concrete', 'Masonry', 'Siding', 'Windows & doors', 'Insulation', 'Cabinets & countertops', 'Tile', 'Landscaping', 'Site work', 'Demolition', 'Fire protection', 'Low voltage', 'Metal stairs', 'Other'];   /* patch METALSTAIRS */
function day10(v){ const m = /^(\d{4}-\d{2}-\d{2})/.exec(s(v)); return m ? m[1] : ''; }
function manualLines(v){
  return arr(v).slice(0, 100).map(function(l, i){
    const qty = has(l.qty) ? num(l.qty) : 1, price = has(l.unitPrice) ? num(l.unitPrice) : (has(l.amount) ? num(l.amount) / (qty || 1) : 0);
    return { id: s(l.id).slice(0, 40) || 'm' + (i + 1), desc: s(l.desc || l.item).slice(0, 300), spec: s(l.spec).slice(0, 300), qty: qty, unit: s(l.unit).slice(0, 20), unitPrice: money(price), total: money(has(l.amount) && !has(l.unitPrice) ? num(l.amount) : qty * price) };
  }).filter(function(l){ return l.desc && (l.total || l.unitPrice); });
}
/* body (the Add-a-bid form) → the record, stored like a portal bid / quote. Errors → { error } */
function manualRecord(kind, b, who, ids){
  b = b || {}; who = who || {};
  const at = new Date().toISOString(), company = s(b.company).slice(0, 120), email = low(b.email).slice(0, 200);
  if (!company) return { error: 'Enter the company.' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'That e-mail does not look right.' };
  const lines = manualLines(b.lines), amt = has(b.amount) ? money(b.amount) : 0;
  if (!(amt > 0) && !lines.length) return { error: 'Enter the amount (or its lines).' };
  const base = {
    id: s(ids && ids.id), jobId: s(b.jobId), source: 'manual', manual: true,
    userId: '', userName: s(b.contact).slice(0, 120), userCompany: company, userEmail: email, userPhone: s(b.phone).replace(/[^\d+().\- x]/g, '').slice(0, 40),
    contactName: s(b.contact).slice(0, 120), contactEmail: email, contactPhone: s(b.phone).replace(/[^\d+().\- x]/g, '').slice(0, 40),
    trade: s(b.trade).slice(0, 80), inclusions: s(b.inclusions).slice(0, 4000), exclusions: s(b.exclusions).slice(0, 4000),
    validUntil: day10(b.validUntil), leadTime: s(b.leadTime).slice(0, 120), receivedAt: day10(b.receivedAt) || at.slice(0, 10),
    receivedVia: VIA.indexOf(low(b.via)) > -1 ? low(b.via) : 'email', notes: s(b.notes).slice(0, 4000), docs: arr(b.docs).slice(0, 10),
    enteredBy: { email: low(who.email), name: s(who.name), at: at }, enteredAt: at, submittedAt: (day10(b.receivedAt) ? day10(b.receivedAt) + 'T12:00:00.000Z' : at), updatedAt: at
  };
  if (kind === 'mquotes') {
    const ls = lines.length ? lines : [{ id: 'm1', desc: (base.trade || 'Materials') + ' — per the quote', spec: '', qty: 1, unit: 'LS', unitPrice: amt, total: amt }];
    const sub = money(ls.reduce(function(t, l){ return t + l.total; }, 0));
    Object.assign(base, { lines: ls, subtotal: sub, tax: money(b.tax), freight: money(b.freight), status: 'submitted' });
    base.total = money(sub + base.tax + base.freight);
  } else {
    Object.assign(base, { amount: amt || money(lines.reduce(function(t, l){ return t + l.total; }, 0)), lines: lines.length ? lines : undefined, scope: s(b.inclusions).slice(0, 4000), accepted: false, rejected: false });
    if (!base.lines) delete base.lines;
  }
  return { rec: base };
}
module.exports = { view, partsOf, summary, label, acceptedParts, apply, decide, setAll, subView, totalOf, manualRecord, manualLines, VIA, TRADES, usd, money };
