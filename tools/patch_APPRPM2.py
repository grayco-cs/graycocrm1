#!/usr/bin/env python3
"""Idempotent patch APPRPM2 (applied after patch_APPRPM.py): the PM for the first e-mail to a new lead (owner 12/3: "when i approve here the
email i should also match with a pm so when i send it it says who will get the lead for us and who will be calling, and then if i send the
lead to a pm they get the grayco text notification for the lead to call any documents for them will be in the link for the crm").

On a "✉️ First e-mail to a new lead" card in ✅ Approvals the office / an admin (by role, the people who may 📤 Send to PM; nobody while
"View as") get "👷 PM for this lead": inline (no popup), the staff whose ROLE is PM. Preselected: the lead's own PM, else the CRM's
lead-routing default (⚙ Lead settings → Default PM) when that person is a PM.
  · a tap → portal approval op 'setpm' (office / admin, PM role only): meta.pm { id, name, email } on the item and ONE line in the e-mail
    "<PM>, your GrayCo project manager, will call you shortly at <customer phone> — you can reach them at <work phone> / <work e-mail>"
    (only what the staff record has); ✉️ The e-mail shows it; the card shows the line too
  · the confirm row: "This sends it to <addr> — <PM> will call them."
  · ✅ Yes, approve OR ✅ Approve — don't send (the one approval door, window._gcApprovalAct 'approve'): a preselected PM not saved yet is
    saved first (so the e-mail names them), then — once the approval went through — the lead goes to that PM through the same 📤 Send to
    PM path (window._gcSendPm.send → texts.js ?sendpm, with deep: their GrayCo text / e-mail "New lead to call: <name>, <phone>,
    <address>" + the CRM link to the lead, #leads&lead=<id>, where the customer's message, contact and every document are). Nothing else
    goes to the customer. Data-entry mode: the customer e-mail is held by the server as always; the PM's text / e-mail are staff and go.
No timers; the people list and the default are read once, when such a card is shown. Every find-string must occur exactly once.
Usage: python3 tools/patch_APPRPM2.py [index.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch APPRPM2'
if MARK in src:
    print('APPRPM2: already patched'); sys.exit(0)
if '/* patch APPRPM' not in src:
    print('APPRPM2: run tools/patch_APPRPM.py first'); sys.exit(1)

def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('APPRPM2 find-string count != 1', n, old[:90])
    src = src.replace(old, new)

# 1. 📤 Send to PM (the page side): an optional 4th argument { deep: true } → the CRM link to the lead in the PM's text / e-mail
rep("""function send(id, email, note){
  var l = byId(id); if (!l) return Promise.resolve(note0({ id: id, error: 'no lead' }));""",
    """function send(id, email, note, opt){   """ + MARK + """: opt.deep — the CRM link to the lead in their text / e-mail */
  var l = byId(id); if (!l) return Promise.resolve(note0({ id: id, error: 'no lead' }));""")
rep("""{ leadId: l.id, to: email, note: s(note).slice(0, 300), lead: JSON.parse(JSON.stringify(snap)) }""",
    """{ leadId: l.id, to: email, note: s(note).slice(0, 300), lead: JSON.parse(JSON.stringify(snap)), deep: !!(opt && opt.deep) }""")

# 2. the card: the picker under the buttons, and in the confirm row
rep("""  return '<div class="apx-bs">' + h + '</div>' + apmBox(r, where);""",
    """  return '<div class="apx-bs">' + h + '</div>' + apmBox(r, where) + apm2Box(r, where);   """ + MARK + """ */""")
rep("""if (r.approve && CONF[r.key]) return apmConf(r) /* patch APPRPM */ +""",
    """if (r.approve && CONF[r.key]) return apmConf(r) /* patch APPRPM */ + apm2Box(r, where) """ + MARK + """ */ +""")

# 3. the confirm row's words: "This sends it to <addr> — <PM> will call them."
rep("""'<div class="apx-conf"><span>' + esc(r.approve.what || 'Approve this?') + '</span>""",
    """'<div class="apx-conf"><span data-apx-what="' + esc(r.key) + '">' + esc(apm2What(r)) + '</span>""")

# 4. the lead window's 📐 Plans & files: the lead's own copy of the documents that came with it (l.docs — the Lead Inbox's attachments /
#    website uploads, copied onto the CRM lead when it was imported) count too. Before, they showed only when this computer had the
#    Lead Inbox list cached (the office) — the PM who got the lead (by assignment; whoever may open the lead) saw "No plans yet".
rep("""arr(l.files).concat(arr(it.files)).forEach(function(f){ if (f && s(f.ref) && f.kind !== 'email' && !seen[f.ref])""",
    """arr(l.files).concat(arr(it.files)).concat(arr(l.docs)).forEach(function(f){ if (f && s(f.ref) && f.kind !== 'email' && !seen[f.ref])   """ + MARK + """: + the lead's own documents */""")

BLOCK = MARK + r""" (owner 12/3): the PM for the first e-mail to a new lead ── */
var A2 = { open: {}, busy: {}, msg: {}, dflt: null, dfltBusy: false, sent: {}, shown: {} };
function apm2ById(id){ id = s(id); return queue().filter(function(y){ return y && s(y.id) === id; })[0] || null; }
function apm2Kind(x){ return !!x && s(x.kind) === 'lead_first_contact' && x.channel !== 'sms'; }
function apm2Ok(r){ if (!r || r.src !== 'queue' || PEND[r.key] || DONE[r.key]) return false; var x = apmItem(r); return !!(x && x.status === 'waiting' && apm2Kind(x) && apmCan()); }
function apm2Cur(x){ var p = x && x.meta && x.meta.pm; return p && s(p.email) && s(p.name) ? p : null; }
function apm2Ppl(){ return arr(APM.ppl).filter(function(p){ return p && p.role === 'pm' && s(p.email); }); }   /* by ROLE (pm), never by name */
function apm2Dflt(x){   /* the CRM's lead-routing default (⚙ Lead settings → Default PM), read once */
  if (A2.dflt || A2.dfltBusy || !x) return;
  A2.dfltBusy = true;
  Promise.resolve(W.fetch('/.netlify/functions/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'approval', op: 'pmdefault', id: s(x.id) }) }))
    .then(function(r){ return r && r.json ? r.json() : {}; }).then(function(j){ A2.dflt = { pm: j && j.ok && j.pm && s(j.pm.email) ? j.pm : null }; paintBox(); }, function(){ A2.dflt = { pm: null }; })
    .then(function(){ A2.dfltBusy = false; }, function(){ A2.dfltBusy = false; });
}
function apm2Pre(x){   /* not saved yet: the lead's own PM (a PM by role), else the default */
  var l = apmLead(x), P = apm2Ppl();
  if (l) { var e = low(l.pmEmail), n = low(l.pm), hit = P.filter(function(p){ return (e && low(p.email) === e) || (!e && n && low(p.name) === n); })[0];
    if (hit) return { name: s(hit.name), email: low(hit.email), why: 'the lead’s PM' };
    if (!P.length && s(l.pm) && /@/.test(e)) return { name: s(l.pm), email: e, why: 'the lead’s PM' }; }
  var d = A2.dflt && A2.dflt.pm; if (d && (!P.length || P.some(function(p){ return low(p.email) === low(d.email); }))) return { name: s(d.name), email: low(d.email), why: 'the default PM for leads' };
  return null;
}
function apm2Pick(x){ var c = apm2Cur(x); return c ? { name: s(c.name), email: low(c.email), saved: true } : apm2Pre(x); }
function apm2What(r){
  var w = s(r && r.approve && r.approve.what) || 'Approve this?', x = r && r.src === 'queue' ? apmItem(r) : null;
  if (!x || !apm2Kind(x) || !/^This sends it to/.test(w) || !apmCan()) return w;
  var p = apm2Pick(x); return p ? w.replace(/\.\s*$/, '') + ' — ' + p.name + ' will call them.' : w;
}
/* ── the one approval door: a PM picked on the card goes on the e-mail before it is approved, and gets the lead after ── */
function apm2Wrap(){
  var f = W._gcApprovalAct; if (typeof f !== 'function' || f.__apm2) return;
  var w = function(id, op, extra){
    var x = null; try { x = op === 'approve' ? apm2ById(id) : null; } catch (e) {}
    if (!x || !apm2Kind(x) || x.status !== 'waiting' || !apmCan()) return f.apply(W, arguments);
    var pk = apm2Pick(x); if (!pk || (!pk.saved && A2.shown[s(id)] !== pk.email)) return f.apply(W, arguments);   /* a preselected PM only when the card showed it */
    var noSend = !!(extra && extra.noSend);
    var first = pk.saved ? Promise.resolve({ ok: true }) : Promise.resolve(f.call(W, id, 'setpm', { to: pk.email }));
    return first.then(function(a){
      if (!a || !a.ok) return { ok: false, error: 'Could not put ' + pk.name + ' on the e-mail — ' + (s(a && a.error) || 'try again') + '.' };
      return Promise.resolve(f.call(W, id, op, extra)).then(function(j){ if (j && j.ok) apm2Assign(apm2ById(id) || x, pk, noSend); return j; });
    });
  };
  Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} });   /* other wrappers' marks stay (they do not wrap twice) */
  w.__apm2 = true; W._gcApprovalAct = w;
}
function apm2Assign(x, pk, noSend){
  var l = apmLead(x), id = s(x && x.id);
  if (!l) { toast('👷 ' + pk.name + ' is on the e-mail — the lead is not on Leads yet: send it to them from the lead (📤 Send to PM).'); return; }
  if (A2.sent[id] || (x.sentToPm && low(x.sentToPm.email) === low(pk.email))) return;   /* sent to them from here already (👷 Send to a PM) */
  if (!W._gcSendPm || typeof W._gcSendPm.send !== 'function') return;
  A2.sent[id] = 1;
  var note = noSend ? 'Approved in ✅ Approvals without the e-mail — please call them.' : 'Their first e-mail is approved: it says you will call them. Please call them.';
  Promise.resolve(W._gcSendPm.send(l.id, pk.email, note, { deep: true })).then(function(res){
    res = res || {}; var j = res.j || {};
    if (!res.sent) { delete A2.sent[id]; toast('⚠ ' + pk.name + ' did not get the lead — ' + (s(res.error) || 'try 📤 Send to PM on the lead') + '.'); return; }
    toast('👷 ' + (s(j.to) || pk.name) + ' has the lead (' + (j.noCell ? '📵 no cell — they see it in the CRM' : (s(j.say) || 'told')) + ') with the link to it in the CRM.');
  }, function(e){ warn(e); delete A2.sent[id]; toast('⚠ No signal — send the lead to ' + pk.name + ' from the lead (📤 Send to PM).'); });
}
function apm2Set(r, p){
  var x = apmItem(r), k = r.key; if (!x || A2.busy[k]) return;
  A2.busy[k] = 1; A2.msg[k] = { t: p ? 'Putting ' + s(p.name) + ' on the e-mail…' : 'Taking the PM off the e-mail…' }; paintBox();
  Promise.resolve(typeof W._gcApprovalAct === 'function' ? W._gcApprovalAct(s(x.id), 'setpm', { to: p ? low(p.email) : '' }) : null).then(function(a){
    a = a || {}; delete A2.busy[k];
    if (a.ok) { delete A2.open[k]; A2.msg[k] = { t: p ? '✓ ' + s(p.name) + ' is on the e-mail — ✉️ The e-mail shows the line.' : '✓ No PM on the e-mail.' }; }
    else A2.msg[k] = { t: '⚠ ' + (s(a.error) || 'Not saved — try again.'), bad: 1 };
    fresh(); paintBox(); paintSoon();
  }, function(e){ warn(e); delete A2.busy[k]; A2.msg[k] = { t: '⚠ No signal — try again.', bad: 1 }; paintBox(); });
}
function apm2Box(r, where){
  if (!apm2Ok(r)) return '';
  apm2Wrap();
  var x = apmItem(r), k = r.key, cur = apm2Cur(x), pk = apm2Pick(x), conf = !!CONF[k], open = !!A2.open[k] || (conf && !pk), m = A2.msg[k];
  if (!APM.ppl && !APM.loading && !APM.err) apmPeople();
  if (!cur) apm2Dflt(x);
  if (pk && !cur) A2.shown[s(x.id)] = pk.email; else delete A2.shown[s(x.id)];
  var h = '<div class="apx-pm2" data-apx-pm2="' + esc(k) + '"><span class="apx-pm2h">👷 PM for this lead:</span> '
    + (cur ? '<b data-apx-pm2-cur="' + esc(low(cur.email)) + '">' + esc(cur.name) + '</b>'
      : pk ? '<b data-apx-pm2-pre="' + esc(pk.email) + '">' + esc(pk.name) + '</b> <span class="apx-pm2n">(' + esc(pk.why) + ' — approving puts them on the e-mail)</span>'
      : '<span class="apx-pm2n">none picked — pick who will call them</span>')
    + ' ' + apmB(where, r, 'pm2tog', open ? 'close ▴' : (pk ? 'change ▾' : 'pick ▾'), 'op apx-pm2t', function(){ if (A2.open[k]) delete A2.open[k]; else { A2.open[k] = 1; delete A2.msg[k]; } paintBox(); });
  if (cur && s(cur.line)) h += '<div class="apx-pm2line" data-apx-pm2line="' + esc(k) + '">✉️ The e-mail says: “' + esc(cur.line) + '”</div>';
  if (open) {
    h += '<div class="apx-pm2l">';
    if (A2.busy[k]) h += '<span class="apx-pm2n">Working…</span>';
    else if (APM.loading) h += '<span class="apx-pm2n">Loading the PMs…</span>';
    else if (APM.err) h += '<span class="apx-pm2n">' + esc(APM.err) + '</span>' + apmB(where, r, 'pm2retry', '↻ Try again', 'op', function(){ APM.err = ''; apmPeople(); paintBox(); });
    else if (!apm2Ppl().length) h += '<span class="apx-pm2n">No one on staff has the Project Manager role.</span>';
    else apm2Ppl().forEach(function(p, i){ var on = pk && low(pk.email) === low(p.email);
      h += apmB(where, r, 'pm2_' + i, s(p.name) + (on ? ' ✓' : '') + (p.hasCell ? '' : ' 📵'), (on ? 'go' : 'op') + ' apx-pm2p', function(){ apm2Set(r, p); }, ' data-apx-pm2p="' + esc(low(p.email)) + '" title="' + esc(p.hasCell ? 'Gets the GrayCo text when this is approved' : 'No cell on file — they get the e-mail and see it in the CRM') + '"'); });
    if (cur && !A2.busy[k]) h += apmB(where, r, 'pm2none', 'No PM on the e-mail', 'op', function(){ apm2Set(r, null); });
    h += '<span class="apx-pm2n apx-pm2w">When it is approved (sent or not) the lead goes to that PM: their GrayCo text / e-mail with the link to the lead in the CRM. Nothing else goes to the customer.</span></div>';
  }
  if (m) h += '<div class="apx-pm2msg' + (m.bad ? ' bad' : '') + '" data-apx-pm2msg="' + esc(k) + '">' + esc(m.t) + '</div>';
  return h + '</div>';
}
try { var apm2Css = D.createElement('style'); apm2Css.id = 'apx-apprpm2-css';
  apm2Css.textContent = '.apx-pm2{margin-top:6px;padding:7px 8px;border:1px solid #d9f99d;border-radius:9px;background:#f7fee7;font-size:13px;color:#1f2937;box-sizing:border-box;max-width:100%;overflow-wrap:anywhere}'
    + '.apx-pm2h{font-weight:700;color:#3f6212}.apx-pm2n{font-size:12px;color:#4b5563}.apx-pm2t{min-height:32px;padding:4px 10px}'
    + '.apx-pm2l{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px}.apx-pm2l .apx-b{min-height:40px}.apx-pm2w{display:block;width:100%}'
    + '.apx-pm2line{margin-top:5px;font-size:12.5px;color:#14532d;background:#fff;border:1px dashed #bbf7d0;border-radius:7px;padding:4px 7px}'
    + '.apx-pm2msg{margin-top:5px;font-size:13px;color:#166534}.apx-pm2msg.bad{color:#b45309}';
  (D.head || D.documentElement).appendChild(apm2Css); } catch (e) {}
try { apm2Wrap(); } catch (e) {}
"""
rep("""function btns(r, where){""", BLOCK + """function btns(r, where){""")

open(path, 'w', encoding='utf-8').write(src)
print('APPRPM2: patched', path)
