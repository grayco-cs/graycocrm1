#!/usr/bin/env python3
"""patch AWARDWON (owner 12/23): no award e-mail / text / "accepted" to a sub until GrayCo WON the job and their bid is the one picked.
Picking a bid before that = Selected (quiet, in our number); when the job is won the selected bid is awarded and e-mailed once.
Server: _lib/jobwon.js (the rule), bid-hub.js, subportal.js, _lib/bidmail.js. CRM page: the 🏆 Award sheet says so, awardsub_tail.js. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); M = 'patch AWARDWON'; n = 0
def patch(f, pairs):
    global n
    p = os.path.join(R, f); t = open(p, encoding='utf-8').read()
    for a, b in pairs:
        if b in t: continue
        c = t.count(a)
        if c != 1: sys.exit('%s: anchor found %d times: %s' % (f, c, a[:90]))
        t = t.replace(a, b); n += 1
    open(p, 'w', encoding='utf-8').write(t)
patch('netlify/functions/bid-hub.js', [
("  let wantMail = on && b.mail !== false;\n", "  let wantMail = on && b.mail !== false;\n  const JW = require('./_lib/jobwon.js'), pick = on && !(await JW.wonNow(job));   /* patch AWARDWON: not won yet → the bid is only SELECTED: no e-mail, no text, the sub sees nothing new */\n"),
("    if (on) { const lh = await licHold(email, trade, us); if (lh.length) return licErr(lh); }   /* patch LICAWARD */\n",
 "    if (pick) { let hitS = null;   /* patch AWARDWON */\n      await L.kvCas(T.KV_SUBBIDS, v => { const l = arr(v), x = l.find(y => y && y.id === sp.id); if (!x) return undefined; if (sp.part) x.partPicks = Object.assign({}, x.partPicks, { [sp.part]: { at, by: who.email, trade } }); x.selected = true; x.selectedAt = at; x.selectedBy = who.email; x.awardHeld = { at, by: who.email, pm, exclusions }; hitS = x; return l; });\n      return hitS ? { ok: true, awarded: false, selected: true, notWon: true, notSelected: 0, mail: { sent: false, skipped: JW.WHY } } : { code: 404, error: 'No such sub bid.' }; }\n    if (b.auto === true) wantMail = !!cur.awardHeld;   /* patch AWARDWON: the job was won → the award e-mail that waited (never one for an old pick) */\n    if (on) { const lh = await licHold(email, trade, us); if (lh.length) return licErr(lh); }   /* patch LICAWARD */\n"),
("x.awardedAt = onx ? (on ? at : s(x.awardedAt)) : ''; x.awardedBy = who.email;\n", "x.awardedAt = onx ? (on ? at : s(x.awardedAt)) : ''; x.awardedBy = who.email; if (!on && b.keepSelected !== true) { x.selected = false; delete x.awardHeld; }   /* patch AWARDWON: Undo of a picked bid */\n"),
("    if (d.manual && b.mail !== true) wantMail = false;", "    if (b.auto === true) wantMail = !!d.awardHeld && !d.manual;   /* patch AWARDWON */\n    if (d.manual && b.mail !== true) wantMail = false;"),
("    if (on) { const lh = await licHold(email, s(d.trade) || s(b.trade), us); if (lh.length) return licErr(lh); }   /* patch LICAWARD */\n",
 "    if (pick) { const sel = Object.assign({}, d, { accepted: true, rejected: false, acceptedAt: at, acceptedBy: who.email, awardHeld: { at, by: who.email, pm, exclusions } });   /* patch AWARDWON: = the bid site's Accept: Selected, pending our win. The other bids stay open */\n      try { const BPX3 = require('./_lib/bidparts.js'); if (BPX3.summary(d, 'bids').state === 'open') BPX3.setAll(sel, 'bids', 'accepted', { email: who.email, name: who.name }, at, '✅ selected in the CRM (job not won yet)'); } catch (e) {}\n      await SP.upsertRows([SP.rowFor('bids', sel)], who.email); return { ok: true, awarded: false, selected: true, notWon: true, notSelected: 0, mail: { sent: false, skipped: JW.WHY } }; }\n    if (on) { const lh = await licHold(email, s(d.trade) || s(b.trade), us); if (lh.length) return licErr(lh); }   /* patch LICAWARD */\n"),
("awardExclusions: exclusions, awardPo: awardPo } : { accepted: false, acceptedAt: '', awardPo: '' }, out.mail.sent", "awardExclusions: exclusions, awardPo: awardPo } : { accepted: false, acceptedAt: '', awardPo: '', awardHeld: null /* patch AWARDWON */ }, out.mail.sent"),
("  let pm = pmOf(b, who), planC = null; const exclusions = cleanList(b.exclusions);\n", "  let pm = pmOf(b, who), planC = null; const exclusions = cleanList(b.exclusions);\n  if (on && b.auto === true && src !== 'email') { const h0 = await SP.getRow('bids', id).catch(() => null), hd = h0 && h0.data && h0.data.awardHeld; if (hd) { if (hd.pm && s(hd.pm.name)) pm = hd.pm; if (!exclusions.length) exclusions.push.apply(exclusions, cleanList(hd.exclusions)); } }   /* patch AWARDWON: the PM + the questions written when the bid was picked */\n"),
])
patch('netlify/functions/_lib/bidmail.js', [
("  const c = await cfg(); if (!c.accepted) return { sent: false, off: true };\n", "  const c = await cfg(); if (!c.accepted) return { sent: false, off: true };\n  if (!(await require('./jobwon.js').wonNow(job))) return { sent: false, held: true, skipped: require('./jobwon.js').WHY };   /* patch AWARDWON (owner 12/23): the last gate — nothing before the job is won */\n"),
("async function addendum(job, a){\n", """/* patch AWARDWON: the job is won → the supplier quotes picked while bidding get their one "accepted" e-mail (the sub bids: bid-hub award auto).
   Only the ones that waited (awardHeld); asked by bid-alerts.js. */
async function heldQuotes(o){
  const H = SP(), JW = require('./jobwon.js'), out = { waiting: 0, sent: 0 }, jobs = {}; o = o || {};
  for (const r of (await H.listRows([H.eq('collection', 'mquotes')]))) {
    const d = r.data || {}; if (!d.awardHeld || d.acceptMailedAt || d.manual || !/^(accepted|partial)$/.test(s(d.status))) continue;
    const jid = s(d.jobId); if (jobs[jid] === undefined) { const j = await H.getRow('jobs', jid); jobs[jid] = j ? j.data : null; }
    if (!jobs[jid] || !(await JW.wonNow(jobs[jid]))) { out.waiting++; continue; }
    const BP = require('./bidparts.js'), sm = BP.summary(d, 'mquotes'), rec = Object.assign({}, d, { awardHeld: null, acceptMailedAt: new Date().toISOString() });
    await H.upsertRows([H.rowFor('mquotes', rec)], 'auto@server');   /* stamped first: never a second one */
    const m = await accepted(jobs[jid], s(d.userEmail).toLowerCase(), true, { parts: BP.acceptedParts(d, 'mquotes'), summary: sm }); if (m.sent) out.sent++;
  }
  return out;
}
async function addendum(job, a){
"""),
("module.exports = {", "module.exports = { heldQuotes,"),
])
patch('netlify/functions/subportal.js', [
("&& okEmail(low(old.userEmail))) { rec.acceptMailedAt = new Date().toISOString(); notes.push(", "&& okEmail(low(old.userEmail))) { if (!(await awardWon(old.jobId))) rec.awardHeld = { at: new Date().toISOString(), by: who.email }; /* patch AWARDWON */ else rec.acceptMailedAt = new Date().toISOString(), notes.push("),
("okEmail(low(rec.userEmail || (old && old.userEmail)))) { rec.awardMailedAt = new Date().toISOString(); notes.push(", "okEmail(low(rec.userEmail || (old && old.userEmail)))) { if (!wonHold[rec.id]) rec.awardHeld = { at: new Date().toISOString(), by: who.email }; /* patch AWARDWON: picked, not won yet → quiet */ else rec.awardMailedAt = new Date().toISOString(), notes.push("),
("      } else { const phHold = {};", "      } else { const phHold = {}, wonHold = {}; if (key === 'bids') for (const r of upsert) if (r && r.accepted === true && !((existing[r.id] || {}).data || {}).accepted) wonHold[r.id] = await awardWon(r.jobId);   /* patch AWARDWON */"),
("'appliedToJob', /* patch AWARDSUB: GrayCo's award", "'appliedToJob', 'awardHeld', /* patch AWARDSUB: GrayCo's award"),
("async function bidParts(who, b){\n", "async function awardWon(jobId){ try { const j = await getRow('jobs', s(jobId)); return !!j && await require('./_lib/jobwon.js').wonNow(j.data); } catch (e) { return false; } }   /* patch AWARDWON */\n/* patch AWARDWON: what the bidder / supplier sees — a bid picked for our number is still just \"sent\" to them until it is really awarded (or they were already told) */\nfunction notToldYet(o){ return !!(o && o.awardHeld && !o.crmAwardedAt && !o.awardMailedAt && !o.acceptMailedAt); }\nfunction quietPick(o){ if (!o) return o; if (notToldYet(o)) { ['accepted', 'acceptedAt', 'acceptedBy', 'acceptedAmount', 'acceptedTotal', 'partial', 'partState', 'accept', 'awardPm', 'awardExclusions'].forEach(function(k){ delete o[k]; }); if (/^(accepted|partial)$/.test(s(o.status))) o.status = 'submitted'; } delete o.awardHeld; return o; }\nasync function bidParts(who, b){\n"),
("BPT().acceptedParts(rec, kind); out.mail = await", "BPT().acceptedParts(rec, kind); if (!(await awardWon(rec.jobId))) rec.awardHeld = rec.awardHeld || { at: new Date().toISOString(), by: who.email };   /* patch AWARDWON */ out.mail = await"),
("return BPT().subView(r.data, 'mquotes'); }) : [];", "return quietPick(BPT().subView(r.data, 'mquotes')); }) : [];   /* patch AWARDWON */"),
("const b = BRV().subView(BPT().subView(clone(r.data), 'bids'));", "const b = quietPick(BRV().subView(BPT().subView(clone(r.data), 'bids')));   /* patch AWARDWON */"),
])
patch('netlify/functions/bid-alerts.js', [
("  try { if (dueHour()) out.dueReminders =", "  try { out.heldQuotes = await require('./_lib/bidmail.js').heldQuotes(); } catch (e) { out.heldQuotes = { error: L.s(e && e.message) }; }   /* patch AWARDWON */\n  try { if (dueHour()) out.dueReminders ="),
])
AS = [
("auto: true, mail: false, notifyOthers: false, trade: a.trade, po:", "auto: true, notifyOthers: false /* patch AWARDWON: the server e-mails the award that waited */, trade: a.trade, po:"),
("      if (a.awarded && !a.auto) {   /* 🏆 GrayCo's explicit award: on the job once */\n", "      if (a.awarded && !a.auto && !isWon(p)) { steps.push(function(){ return noteSelection(pid, a, s(j.id)); }); return; }   /* patch AWARDWON: awarded before we won (an older one) → on the job when it is won */\n      if (a.awarded && !a.auto) {   /* 🏆 GrayCo's explicit award: on the job once */\n"),
("  pid = s(pid); if (!pid || !b || !proj(pid)) return Promise.resolve(null);\n  return awardTo(", "  pid = s(pid); if (!pid || !b || !proj(pid)) return Promise.resolve(null);\n  if (!isWon(proj(pid))) return noteSelection(pid, fromBid(b), s(jobId)) || Promise.resolve(null);   /* patch AWARDWON: not won → only the job's pick for that trade */\n  return awardTo("),
("W._gcAwardSub = {", "W._gcAwardSub = { isWon: function(pid){ return isWon(proj(pid)); },"),
]
patch('tools/awardsub_tail.js', AS)
patch('index.html', AS + [
("    + (b.awardMailedAt ? '<label class=\"ck\"><input type=\"checkbox\" data-be-again>", "    + (!wonJ ? '<div class=\"sec g\" data-be-notwon=\"1\"><b>🤫 We have not won this job yet.</b> Their bid is used in our number and nothing is sent to them. When the job is marked won, they are put on it and get the award e-mail by itself.</div>' :   /* patch AWARDWON */ b.awardMailedAt ? '<label class=\"ck\"><input type=\"checkbox\" data-be-again>"),
("  box.innerHTML = '<button type=\"button\" class=\"b x\" data-be=\"cfcancel\">✕</button><div class=\"cf\" data-be-confirm=\"' + esc(key) + '\"><h3>🏆 Award ' +", "  var wonJ = !!(p && W._gcAwardSub && W._gcAwardSub.isWon && W._gcAwardSub.isWon(pid));   /* patch AWARDWON */\n  box.innerHTML = '<button type=\"button\" class=\"b x\" data-be=\"cfcancel\">✕</button><div class=\"cf\" data-be-confirm=\"' + esc(key) + '\"><h3>' + (wonJ ? '🏆 Award ' : '✅ Use ') +"),
("data-be=\"cfgo\">🏆 Award</button>", "data-be=\"cfgo\">' + (wonJ ? '🏆 Award' : '✅ Use this bid') + '</button>"),
("    var m = r && r.mail || {}, mailTxt = m.sent ?", "    if (r && r.notWon) { if (C.pid) said(putLine(C.pid, b, jobOf(UI.jobId), false, { exclusions: C.gaps.filter(function(x){ return x.kind === 'exc'; }).map(function(x){ return x.label; }), gaps: C.gaps, note: noteTxt, pm: C.pm, mail: null }), '✅ Selected. Nothing was sent to them'); else toast('✅ Selected. Nothing was sent to them; the award goes out when we win the job.'); note({ op: 'select', key: C.key }); return; }   /* patch AWARDWON */\n    var m = r && r.mail || {}, mailTxt = m.sent ?"),
("fn('bid-hub', { op: 'award', jobId: t.getAttribute('data-job'), source: t.getAttribute('data-src'), id: t.getAttribute('data-id'), on: on }).then(function(){\n", "fn('bid-hub', { op: 'award', jobId: t.getAttribute('data-job'), source: t.getAttribute('data-src'), id: t.getAttribute('data-id'), on: on }).then(function(rw){\n    if (rw && rw.notWon) { toast('✅ Selected. Nothing was sent to them; the award goes out when we win the job.'); if (D.getElementById('gcsys-modal')) openBids(t.getAttribute('data-job')); LSB.at = 0; LSB.key = ''; return; }   /* patch AWARDWON */\n"),
("var acts = (aw ? (b.awarded ?", "var acts = (aw ? (b.awarded || b.selected /* patch AWARDWON */ ?"),
(">Undo award</button>' : '<button type=\"button\" class=\"b gold\" data-be=\"award\"", ">' + (b.awarded ? 'Undo award' : '↩ Do not use this bid') + '</button>' : '<button type=\"button\" class=\"b gold\" data-be=\"award\""),
])
print('patched %d' % n if n else 'already patched')
