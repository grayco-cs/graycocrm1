#!/usr/bin/env python3
"""patch LEADAUTO (owner 12/23): "Steven added a lead into system and it auto to Grayco lead ... I don't want to have to check all this all the
time. If it's in our system already it's Grayco, if it's first entry from ... a pms profile it needs to be qualified correctly."

Before: every lead a PM typed in was a GrayCo lead until he ticked a box and an admin approved a card.
Now (by ROLE, never a name): when a PM saves a lead the server looks at everything the CRM has (leads open, lost, archived, deleted; customers;
jobs; Lead Inbox; calls; texts; bids; appointments; company e-mail; RoofScout) and decides by itself, nothing for an admin to check:
  - nothing earlier on that person / place, and the PM did not pick a GrayCo channel -> the PM's own lead (the same fields as an admin's OK);
  - already in the system, or it came through GrayCo, or the person is not a PM -> a GrayCo lead, with the reason.
An admin can switch it on the lead page with one press. The job made from the lead keeps the lead's answer (no second question).

Changes netlify/functions/_lib/lead-origin.js, netlify/functions/lead-source.js, tools/leadorigin_ui.js, tools/leadsrc_tail.js and their word-for-word
copies in index.html. Idempotent.
"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def P(r): return os.path.join(ROOT, r)
def rd(r): return open(P(r), encoding='utf-8', newline='').read()
def wr(r, t): open(P(r), 'w', encoding='utf-8', newline='').write(t)
MARK = 'patch LEADAUTO'

CORE = [
# the lock reason the server found
("  if (validCh(l.intakeChannel) === 'admin_handoff') return 'an owner / admin sent it'",
 "  if (obj(l.leadAuto).state === 'grayco' && s(l.leadAuto.why)) return s(l.leadAuto.why);   /* patch LEADAUTO: what the server found */\n  if (validCh(l.intakeChannel) === 'admin_handoff') return 'an owner / admin sent it'"),
# the decision
("/* an Admin confirms the channel / assignment of a new lead (one click), or changes them */",
 """/* patch LEADAUTO (owner 12/23): a lead a PM / estimator typed in is decided by itself. autoNeed: still open to decide (nobody decided it, made since
   AUTO_FROM; older ones keep what they have). autoLook: a GrayCo channel on it or picked by the PM ('' = look in the records). autoDecide: writes the
   server's answer { own, why, pm } on the lead — an admin's own choice always stands. */
var AUTO_FROM = Date.parse('2026-12-22T06:00:00Z'), AUTO_BY = 'the CRM';
function autoNeed(l){
  if (!l || !s(l.id) || l.deleted || obj(l.leadAuto).state || /^(approved|rejected)$/.test(ownState(l)) || l.officeIntake || l.assignedByAdmin === true) return false;
  if (!staffK(s(obj(l.intakeBy).kind)) || !(born(l) >= AUTO_FROM)) return false;
  return s(obj(l.intakeConfirm).state) !== 'confirmed';
}
function autoLook(l){
  var k = LOCK_CH[knownChannel(l)] ? knownChannel(l) : LOCK_CH[validCh(l && l.intakeChannel)] ? validCh(l.intakeChannel) : '';
  return k === 'admin_handoff' ? 'an owner / admin sent it' : k ? 'it came in through ' + CH[k][2] : '';
}
function autoDecide(lead, res, now){
  if (!autoNeed(lead) || !res || typeof res.own !== 'boolean') return { ok: false, error: 'Already decided.' };
  var o = clone(lead), at = iso(now || Date.now()), pm = s(res.pm || obj(o.intakeBy).name), why = s(res.why).slice(0, 200);
  if (res.own && pm) {
    if (!validCh(o.intakeChannel)) { o.intakeChannel = 'pm_own'; o.intakeChannelBy = AUTO_BY; }
    o = decideOwn(Object.assign(o, { pmOwn: Object.assign({ reason: 'first entry in our system' }, obj(o.pmOwn), { state: 'pending', pm: pm }) }), { name: AUTO_BY, kind: 'admin' }, 'approve', at).lead;
    o.leadSourceWhy = pm + '’s own lead — first entry in our system'; o.leadSource = 'Self-generated (' + pm + ')';
    o.trail = arr(o.trail).filter(function(e){ return e.ref !== 'own:approved'; }); addTrail(o, tline('own', at, AUTO_BY, pm + '’s own lead — nothing earlier in our system on this person or address', 'own:approved'));
  } else {
    toGrayCo(o, 'GrayCo lead — ' + why, AUTO_BY, at); delete o.pmOwn;
    addTrail(o, tline('own', at, AUTO_BY, '🏢 GrayCo lead — ' + why, 'own:auto'));
  }
  o.leadAuto = { state: res.own && pm ? 'own' : 'grayco', why: res.own && pm ? 'first entry in our system' : why, at: at };
  o.intakeConfirm = { state: 'confirmed', by: AUTO_BY, at: at };
  return { ok: true, lead: o };
}
/* an Admin confirms the channel / assignment of a new lead (one click), or changes them */"""),
# an admin's switch wins over the automatic answer
("  var o = clone(lead), at = iso(now || Date.now()), by = s(admin.name), pm = ownPm(o);\n",
 "  var o = clone(lead), at = iso(now || Date.now()), by = s(admin.name), pm = ownPm(o) || (staffK(s(obj(o.intakeBy).kind)) ? s(obj(o.intakeBy).name) : '');\n  if (o.leadAuto) o.leadAuto = Object.assign({}, o.leadAuto, { state: 'admin', was: s(o.leadAuto.state), by: by });   /* patch LEADAUTO: an admin's choice stands */\n"),
# not on the check list
("if (k) fix(l.id).channel = k; else item(l, 'channel', 'How it came in is not set'); }",
 "if (k) fix(l.id).channel = k; else if (!l.leadAuto && !autoNeed(l)) item(l, 'channel', 'How it came in is not set'); }"),
("  atCreate: atCreate, claimOwn: claimOwn,", "  autoNeed: autoNeed, autoLook: autoLook, autoDecide: autoDecide, atCreate: atCreate, claimOwn: claimOwn,"),
]

UI = [
('openPanel: openPanel, drawBar: drawBar };',
 'openPanel: openPanel, drawBar: drawBar, drawDrawer: drawDrawer };'),
# the answer is written in the ledger of decisions
("function replaceWith(res){ return function(x){ var r = res(x); return r && r.ok ? r.lead : x; }; }\n",
 """/* patch LEADAUTO: whose lead it is, once decided, is written in the ledger of decisions (ACCTSTICK _gcDecide) — else its older entry puts the old answer back */
var TELL = ['commissionSource', 'pmSourced', 'selfGenerated', 'leadIsMine', 'ownLead', 'graycoOrigin', 'broughtInBy', 'leadOwner', 'leadSource', 'leadSourceTag', 'leadSourceWhy', 'ownLeadClaim', 'leadOrigin', 'pmOwn', 'leadAuto', 'intakeConfirm', 'intakeChannel', 'intakeChannelBy', 'source', 'originWas', 'trail'];
function replaceWith(res){ return function(x){ var r = res(x); if (!r || !r.ok) return x;
  try { if (typeof W._gcDecide === 'function') { var ch = {}, n = 0; TELL.forEach(function(k){ if (JSON.stringify(x[k]) !== JSON.stringify(r.lead[k])) { ch[k] = r.lead[k]; n++; } }); if (n) W._gcDecide('leads', s(x.id), ch, { what: 'whose lead' }); } } catch (e) {}
  return r.lead; }; }
"""),
("  var r = GO.claimOwn(l, a, reason, ctx()); if (!r.ok) return Promise.resolve(r);",
 "  var r = GO.claimOwn(l, a, reason, ctx()); if (!r.ok) return Promise.resolve(r);"),
# after a new lead
("  if (r.refused) toast('🏢 Saved as a GrayCo lead — ' + r.refused);\n",
 "  if (r.refused) toast('🏢 Saved as a GrayCo lead — ' + r.refused);\n  if (GO.autoNeed(L)) autoSoon(3000);   /* patch LEADAUTO */\n"),
("/* ── 2. the ＋ New lead form block ── */",
 """/* patch LEADAUTO (owner 12/23): whose lead it is, decided by itself — the server looks at everything we have (this page only holds this person's own
   records). Asked after a new lead and when the Leads tab opens; no timer of its own. An answer that never comes leaves the lead as it was. */
var AUTO = { t: 0, busy: false, tried: {} };
function autoSoon(ms){ if (AUTO.t) return; AUTO.t = setTimeout(function(){ AUTO.t = 0; autoRun(); }, ms || 1500); }
function autoRun(){
  if (AUTO.busy) return Promise.resolve(0);
  var L = leadsNow().filter(function(l){ return GO.autoNeed(l) && (AUTO.tried[s(l.id)] || 0) < 3; }).slice(0, 20); if (!L.length) return Promise.resolve(0);
  AUTO.busy = true; L.forEach(function(l){ AUTO.tried[s(l.id)] = (AUTO.tried[s(l.id)] || 0) + 1; });
  var slim = L.map(function(l){ var o = {}; ['id', 'name', 'title', 'client', 'company', 'phone', 'email', 'address', 'jobAddress', 'city', 'zip', 'createdAt', 'source', 'leadSource', 'origin', 'intakeChannel'].forEach(function(k){ if (typeof l[k] === 'string') o[k] = l[k].slice(0, 300); });
    o.by = s((l.intakeBy || {}).name); return o; });
  return callServer({ action: 'origin-auto', leads: slim }).then(function(sv){
    AUTO.busy = false; var A = sv && sv.ok && sv.answers ? sv.answers : null; if (!A) return 0;
    return L.reduce(function(pr, l){ return pr.then(function(n){ var r = A[s(l.id)]; if (!r) return n;
      return save(l.id, replaceWith(function(x){ return GO.autoDecide(x, r); })).then(function(){ return n + 1; }); }); }, Promise.resolve(0)).then(function(n){ if (n) drawAll(); return n; });
  }, function(){ AUTO.busy = false; return 0; });
}
/* patch LEADAUTO: the job made from a lead keeps the lead's answer (leadsrc_tail stampNew) → { source, owner, by } | null */
function answerFor(j){
  var id = s(j && (j.leadId || j.fromLeadId || j.sourceLeadId)); if (!id) return null; var l = byId(id); if (!l || !l.leadAuto) return null;
  var own = GO.ownState(l) === 'approved'; return { source: own ? 'self' : 'company', owner: own ? GO.ownPm(l) : '', by: s(l.leadAuto.by) || 'the CRM', why: s(l.leadAuto.why) };
}

/* ── 2. the ＋ New lead form block ── */"""),
# the form: no box to tick, no reason, no admin's OK
("""+ chanOptions(def, false) + '</select>';
  if (GO.staffK(a.kind)) h += '<div data-lo="lockline" style="margin-top:8px"></div><label style="display:flex;gap:8px;align-items:center;margin-top:8px;min-height:32px"><input type="checkbox" data-lo="own"> <span>This is my own lead (I brought it in)</span></label>'
    + '<input data-lo="why" placeholder="How did you get it? (for example: my neighbor / personal referral)" style="display:none;width:100%;margin-top:6px;min-height:34px;padding:4px 8px;border:1px solid #c9c4e6;border-radius:8px;box-sizing:border-box">'
    + '<div style="color:#55626F;font-size:12px;margin-top:4px">Unchecked = a 🏢 GrayCo lead. Checked = waits for an admin’s OK.</div>'
""",
"""+ chanOptions(def, false) + '</select>';
  if (GO.staffK(a.kind)) h += '<div data-lo="lockline" style="margin-top:8px"></div>'   /* patch LEADAUTO: nothing to tick — the CRM checks it */
    + (a.kind === 'pm' ? '<div style="color:#55626F;font-size:12px;margin-top:4px">New to our system = your lead. Already in it, or from GrayCo = a GrayCo lead.</div>' : '')
"""),
("""      if (lk) { own.checked = false; own.disabled = true; line.innerHTML = '<b>🏢 GrayCo lead</b> <span style="color:#55626F">— ' + esc(lk) + '</span>'; } else { own.disabled = false; line.innerHTML = ''; }
      q('why').style.display = own.checked ? '' : 'none';
      p.own = !!own.checked && !own.disabled; p.reason = s(q('why').value);
""",
"""      line.innerHTML = lk ? '<b>🏢 GrayCo lead</b> <span style="color:#55626F">— ' + esc(lk) + '</span>' : '';   /* patch LEADAUTO */
"""),
("var lk = GO.lockReason(fl, ctx()), own = q('own'), line = q('lockline');", "var lk = GO.lockReason(fl, ctx()), line = q('lockline');"),
# the lead page
("  var who = st === 'approved' ? '👤 ' + esc(GO.ownPm(l)) + '’s own lead ✓'",
 "  var la = l.leadAuto || {}, sw = a.kind === 'admin' && staffIn(l) ? '<div style=\"margin-top:6px\"><button type=\"button\" data-lo-switch=\"' + (st === 'approved' ? 'grayco' : 'approve') + '\" style=\"min-height:34px;border:1px solid #c9c4e6;border-radius:8px;background:#fff;padding:4px 10px;cursor:pointer\">' + (st === 'approved' ? '🏢 Change to a GrayCo lead' : '👤 Change to ' + esc(s(l.intakeBy.name)) + '’s own lead') + '</button></div>' : '';   /* patch LEADAUTO: one press for an admin */\n"
 "  var who = st === 'approved' ? '👤 ' + esc(GO.ownPm(l)) + '’s own lead ✓' + (la.state === 'own' ? ' <span style=\"color:#55626F\">— first entry in our system</span>' : '')"),
("+ (mine && !st && !lk ? '<div style=\"margin-top:6px\"><button type=\"button\" data-lo-own=\"open\"",
 "+ sw + (mine && !st && !lk && !GO.autoNeed(l) ? '<div style=\"margin-top:6px\"><button type=\"button\" data-lo-own=\"open\""),
("    sec.addEventListener('click', function(ev){ var b = ev.target.closest && ev.target.closest('[data-lo-own]'); if (!b) return;",
 "    sec.addEventListener('click', function(ev){ var z = ev.target.closest && ev.target.closest('[data-lo-switch]'); if (z) { decide(sec.getAttribute('data-lead'), z.getAttribute('data-lo-switch')); return; }   /* patch LEADAUTO */\n      var b = ev.target.closest && ev.target.closest('[data-lo-own]'); if (!b) return;"),
("function drawDrawer(){\n", "function staffIn(l){ return !!(l && l.intakeBy && GO.staffK(s(l.intakeBy.kind)) && s(l.intakeBy.name)); }\nfunction drawDrawer(){\n"),
# when the Leads tab opens
("if (v === 'leads' && lastView !== 'leads') pullSide(); lastView = v; }",
 "if (v === 'leads' && lastView !== 'leads') { pullSide(); autoSoon(1500); } lastView = v; }"),
("W.GCLeadOriginUI = { actor: actor, onCreate: onCreate,", "W.GCLeadOriginUI = { actor: actor, onCreate: onCreate, autoRun: autoRun, answerFor: answerFor,"),
]

TAIL = [
('Object.assign(q, { leadSrcCheck: st.leadSrcCheck }, CFG.on ? {} : st); }',
 "Object.assign(q, { leadSrcCheck: st.leadSrcCheck }, CFG.on && st.leadSrcCheck.state !== 'confirmed' ? {} : st); }"),
("  var c = cfgNow(); if (!c || !c.since || born(j) < LC.ms(c.since)) return j;   /* made before the check: it keeps its values */\n  try {\n",
 "  var c = cfgNow(); if (!c || !c.since || born(j) < LC.ms(c.since)) return j;   /* made before the check: it keeps its values */\n  try {\n"
 "    var la = W.GCLeadOriginUI && W.GCLeadOriginUI.answerFor ? W.GCLeadOriginUI.answerFor(j) : null;   /* patch LEADAUTO: made from a lead that is already decided — the same answer, no card */\n"
 "    if (la) return Object.assign({}, j, LC.decisionFields(Object.assign({}, j, { leadSrcCheck: { v: 1, log: [], proposed: la.source, owner: la.owner, label: la.source === 'self' ? la.owner + '’s own lead' : 'GrayCo lead', why: 'the lead’s own answer' } }), la.source, { name: la.by }, Date.now(), 'from its lead').fields);\n"),
]

# the lead page draws "Whose lead" as it opens; a job made from a lead keeps the answer (index.html only)
PAGE = [
('MO.observe(d, { childList: true, subtree: true }); try { tidy(); } catch (e) {}',
 'MO.observe(d, { childList: true, subtree: true }); try { tidy(); } catch (e) {}\n  try { W.GCLeadOriginUI.drawDrawer(); } catch (e) {}   /* patch LEADAUTO: whose lead, drawn as the page opens */'),
]
STAMP = [
("  try { if (W.GCPmTrackCore) o = W.GCPmTrackCore.withHistory(r, o, { auto: 'entered by hand (' + m.name + ')'",
 "  if (kind === 'job') { try { if (W.GCLeadOriginUI && W.GCLeadOriginUI.answerFor(o)) o = W._gcLeadChk.stampNew(o, m.name); } catch (e) {} }   /* patch LEADAUTO: a job made from a lead keeps the lead's answer */\n  try { if (W.GCPmTrackCore) o = W.GCPmTrackCore.withHistory(r, o, { auto: 'entered by hand (' + m.name + ')'"),
]
SERVER = [
("  if (b.action === 'origin-own' || b.action === 'origin-decide') {",
 """  /* ── patch LEADAUTO (owner 12/23): leads a PM typed in, decided by the records — already in our system (any store, any age) or through GrayCo =
     a GrayCo lead; the first entry, by a PM (role) = that PM's own. Only the answer and what kind of record matched goes back, never whose. ── */
  if (b.action === 'origin-auto') {
    const GO = require('./_lib/lead-origin.js'), ask = arr(b.leads).filter(l => l && s(l.id)).slice(0, 20); if (!ask.length) return J(event, 200, { ok: true, answers: {} });
    const L = await lists(), em = s(who.email).toLowerCase(), me = L.users.find(u => u && s(u.email).toLowerCase() === em) || null;
    const staffWide = isAdmin(who) || !!who.office, records = LC.collect(storesFrom(L)), mail = LC.collectMail(await mailRows(L.kv)), answers = {}, log = [];
    for (const x of ask) {
      const saved = L.leads.find(l => l && s(l.id) === s(x.id)), lead = Object.assign({}, x, saved || {});
      const maker = staffWide ? s(obj(lead.intakeBy).name || x.by || lead.createdByPm || lead.createdBy) : s(me && me.name), mu = LC.userFor(L.users, maker);
      let own = false, why = GO.autoLook(lead) || (x.intakeChannel ? GO.autoLook(Object.assign({}, lead, { intakeChannel: x.intakeChannel })) : '');
      if (!why && !PT.isPmRole(mu)) why = 'it was not entered by a PM';
      if (!why) {
        const at = Math.min(Date.parse(lead.createdAt) || Date.now(), Date.now()), clean = Object.assign({}, lead, { source: /^self-generated/i.test(s(lead.source)) ? '' : lead.source, leadSource: '', commissionSource: '' });
        const p = LC.propose(clean, { records: records, mail: mail, mailChecked: true, users: L.users, seats: L.seats, creator: maker, creatorUser: mu, at: at });
        if (p.proposed === 'self') { const rs = (await rsNear(lead.address, lead)).filter(r => (Date.parse(r.created_at || r.at) || 0) < at - 60000); if (rs.length) why = 'already in our system (RoofScout)'; else own = true; }
        else { const m = arr(p.matches)[0]; why = m ? 'already in our system — same ' + (arr(m.via)[0] || 'person') + (p.first && p.first.at ? ', since ' + new Date(p.first.at).toLocaleDateString('en-US', { timeZone: 'America/Chicago' }) : '') : s(p.why) || 'already in our system'; }
      }
      answers[s(x.id)] = { own: own, pm: own ? s(mu && mu.name || maker) : '', why: own ? 'first entry in our system' : why };
      log.push({ id: s(x.id), maker: maker, own: own, why: why });
    }
    const kv = await kvRead([GO.SIDE_KEY]), list = arr(kv[GO.SIDE_KEY]).filter(y => y && typeof y === 'object'), t = new Date().toISOString();
    log.forEach(z => { let row = list.find(y => s(y.id) === z.id); if (!row) { row = { id: z.id }; list.push(row); } row.own = arr(row.own).concat([{ at: t, by: 'the CRM', kind: 'auto', action: 'origin-auto', maker: z.maker, state: z.own ? 'approved' : 'grayco', reason: z.why }]).slice(-20); });
    await kvWrite(GO.SIDE_KEY, list);
    return J(event, 200, { ok: true, answers: answers });
  }
  if (b.action === 'origin-own' || b.action === 'origin-decide') {"""),
]

def main():
    idx = rd('index.html'); out = {}; n = 0
    for rel, edits in (('netlify/functions/_lib/lead-origin.js', CORE), ('tools/leadorigin_ui.js', UI), ('tools/leadsrc_tail.js', TAIL), ('tools/leadpage_block.js', PAGE)):
        t = rd(rel)
        if MARK in t: continue
        assert idx.count(t.strip('\n')) == 1, ('not word for word in index.html', rel, idx.count(t.strip('\n')))
        new = t
        for a, b in edits:
            assert new.count(a) == 1, ('anchor', rel, new.count(a), a[:110]); new = new.replace(a, b)
        idx = idx.replace(t.strip('\n'), new.strip('\n')); out[rel] = new; n += 1
    rel = 'netlify/functions/lead-source.js'; t = rd(rel)
    if MARK not in t:
        for a, b in SERVER:
            assert t.count(a) == 1, ('anchor', rel, t.count(a), a[:110]); t = t.replace(a, b)
        out[rel] = t; n += 1
    for a, b in STAMP:
        if b in idx: continue
        assert idx.count(a) == 1, ('anchor', 'index.html stamp', idx.count(a)); idx = idx.replace(a, b); n += 1
    if not n: print('LEADAUTO: already patched'); return
    for r in out: wr(r, out[r])
    wr('index.html', idx); print('LEADAUTO: patched', n, 'files')
main()
