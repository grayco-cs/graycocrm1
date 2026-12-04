#!/usr/bin/env python3
"""Idempotent patch APPRPM: send a lead to a PM from its ✅ Approvals card (owner 12/3: "what sends, i want to be able to send the lead
to a pm too").

On an approval tied to a lead (the first e-mail to a new lead, or any item that carries a lead id) the office / an admin (by role, the
same people who may 📤 Send to PM; nobody while "View as") get "👷 Send to a PM": an inline picker (no popup) of the staff whose ROLE is
PM (the 📤 Send to PM people list, _lib/sendpm.js people(), role pm). One tap:
  1. the lead goes to that PM through the existing 📤 Send to PM path (window._gcSendPm.send → texts.js ?sendpm: the lead is theirs,
     their GrayCo text / e-mail per their settings, the 🧭 trail, the lead's own "📤 Sent to …" entry) — nothing to the customer;
  2. the approval waits on that PM (portal approval op 'topm': its steps start over at the PM; the PM may approve / approve-don't-send /
     deny it, admins and the office still may too) and the card says "👷 Sent to <PM> · by <who> · <time>", "Waits on: PM <PM> — or the office / Wesley / Nick";
  3. the lead's Notes & activity: "👷 Sent to <PM> from Approvals".
The confirm row says what each button does: "✅ Yes, approve — sends this e-mail to <addr> now" / "✅ Approve — don't send — marks it
done, nothing is e-mailed (do this if you'll reach out yourself)" / "Cancel — closes this, nothing changes"; while ⏸ data-entry mode is
on an outside address gets "⏸ won't actually be sent — data-entry mode" next to Yes, approve (the server skips it: _lib/pause.js).
No popups, no timers. Every find-string must occur exactly once. Usage: python3 tools/patch_APPRPM.py [index.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch APPRPM'
if MARK in src:
    print('APPRPM: already patched'); sys.exit(0)

def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('APPRPM find-string count != 1', n, old[:90])
    src = src.replace(old, new)

# 1. the row: waits on the PM it was sent to; the sent-to record rides along
rep("""if (step === 'admin' && ap4Kind(x)) waits = 'Wesley, Nick or the office';   /* patch APOFFICE4 */""",
    """if (step === 'admin' && ap4Kind(x)) waits = 'Wesley, Nick or the office';   /* patch APOFFICE4 */
  if (step === 'pm' && x.sentToPm && s(x.pm)) waits = 'PM ' + s(x.pm) + ' — or the office / Wesley / Nick';   """ + MARK + """: sent to a PM from here */""")

# 2. the card: "👷 Sent to <PM> · by <who> · <time>"
rep("""    + adStrip(r, where)   /* patch APPRDOC: the document on the card */""",
    """    + apmLine(r)   """ + MARK + """ */
    + adStrip(r, where)   /* patch APPRDOC: the document on the card */""")

# 3. the confirm row: what each button does, and data-entry mode
rep("""'<div class="apx-conf"><span>' + esc(r.approve.what || 'Approve this?') + '</span><button type="button" class="apx-b go" data-apx-conf="yes" data-k="' + esc(r.key) + '">✅ Yes, approve</button><button type="button" class="apx-b op" data-apx-conf="no" data-k="' + esc(r.key) + '">Cancel</button>' + (r.doc ? '' : '') + '</div>'""",
    """apmConf(r) /* patch APPRPM */""")

# 4. the button + the inline picker
rep("""  h += b('doc', r.doc, 'dc');
  return '<div class="apx-bs">' + h + '</div>';""",
    """  h += b('doc', r.doc, 'dc');
  h += apmBtn(r, b);   """ + MARK + """ */
  return '<div class="apx-bs">' + h + '</div>' + apmBox(r, where);""")

# 5. the 📤 Send to PM people list, for the picker
rep("""W._gcSendPm = { canSend: canSend, rowBtn: rowBtn, openPick: openPick, send: send,""",
    """W._gcSendPm = { canSend: canSend, rowBtn: rowBtn, openPick: openPick, send: send, people: loadPeople,   """ + MARK + """ */""")

BLOCK = MARK + r""" (owner 12/3): 👷 Send to a PM from an approval tied to a lead ── */
var APM = { open: {}, busy: {}, msg: {}, ppl: null, loading: false, err: '' };
function apmItem(r){ if (!r || r.src !== 'queue') return null; var id = s(r.id); return queue().filter(function(y){ return y && s(y.id) === id; })[0] || null; }
function apmLeadKind(x){ var m = (x && x.meta) || {}; return !!x && (s(x.kind) === 'lead_first_contact' || !!s(m.leadId) || /^(LEADIN-|LI-)/.test(s(x.jobId))); }
function apmLead(x){
  if (!x) return null; var m = x.meta || {}, L = arr((W._crm || {}).leads), ids = [];
  [s(m.leadId), s(x.jobId), s(x.pid)].filter(Boolean).forEach(function(i){ ids.push(i); if (/^LI-/.test(i)) ids.push('LEADIN-' + i.slice(3)); if (/^LEADIN-/.test(i)) ids.push('LI-' + i.slice(7)); });
  var l = L.filter(function(z){ return z && !z.deleted && (ids.indexOf(s(z.id)) >= 0 || (!!s(z.inboxId) && ids.indexOf(s(z.inboxId)) >= 0)); })[0] || null;
  if (!l && s(x.kind) === 'lead_first_contact' && s(x.to)) l = L.filter(function(z){ return z && !z.deleted && (low(z.email) === low(x.to) || low((z.contact || {}).email) === low(x.to)); })[0] || null;
  return l;
}
function apmCan(){ try { return !!(W._gcSendPm && W._gcSendPm.canSend && W._gcSendPm.canSend()); } catch (e) { return false; } }   /* the office / admins, by role; nobody while "View as" */
function apmOk(r){ if (!r || PEND[r.key] || DONE[r.key]) return false; var x = apmItem(r); return !!(x && x.status === 'waiting' && apmLeadKind(x) && apmCan() && apmLead(x)); }
function apmWhen(v){ var t = Date.parse(s(v)); if (!t) return ''; try { return new Date(t).toLocaleString('en-US', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } }
function apmLine(r){
  var x = r && r.src === 'queue' ? apmItem(r) : null, sp = x && x.sentToPm; if (!sp || !s(sp.name)) return '';
  return '<div class="apx-spm" data-apx-spm="' + esc(r.key) + '">👷 Sent to <b>' + esc(sp.name) + '</b> · by ' + esc(sp.by) + (apmWhen(sp.at) ? ' · ' + esc(apmWhen(sp.at)) : '') + '</div>';
}
function apmPeople(){
  if (APM.ppl || APM.loading) return;
  APM.loading = true; APM.err = '';
  var p = null; try { p = W._gcSendPm && W._gcSendPm.people ? W._gcSendPm.people() : null; } catch (e) { warn(e); }
  Promise.resolve(p).then(function(l){ APM.loading = false; l = arr(l);
    if (!l.length) APM.err = 'Could not load the PMs — try again.'; else APM.ppl = l.filter(function(z){ return z && z.role === 'pm' && s(z.email); });   /* by ROLE (pm), never by name */
    paintBox(); }, function(){ APM.loading = false; APM.err = 'Could not load the PMs — try again.'; paintBox(); });
}
function apmLog(id, text){   /* the lead's Notes & activity */
  var at = new Date().toISOString(), me = myName(), fn = function(x){ x.activity = arr(x.activity).concat([{ id: 'APPRPM_' + at, type: 'assign', text: s(text).slice(0, 500), at: at, by: me }]).slice(-200); };
  try { var H = W._gcLeadsHub; if (H && typeof H.patchLead === 'function') return Promise.resolve(H.patchLead(id, fn)).catch(function(){ return false; }); } catch (e) { warn(e); }
  try { if (typeof W._setLeads === 'function') W._setLeads(function(prev){ return arr(prev).map(function(l){ if (!l || s(l.id) !== s(id)) return l; var c = Object.assign({}, l); fn(c); c.updatedAt = at; return c; }); }); } catch (e) { warn(e); }
  return Promise.resolve(true);
}
function apmSend(r, p){
  var x = apmItem(r), l = apmLead(x), k = r.key;
  if (!x || !l || APM.busy[k] || !W._gcSendPm || typeof W._gcSendPm.send !== 'function') return;
  APM.busy[k] = 1; APM.msg[k] = { t: 'Sending the lead to ' + s(p.name) + '…' }; paintBox();
  var note = 'An approval for this lead waits on you in ✅ Approvals (' + kindLabel(x.kind) + ') — approve it, or approve without sending if you reach out yourself.';
  Promise.resolve(W._gcSendPm.send(l.id, s(p.email), note)).then(function(res){
    res = res || {};
    if (!res.sent) { delete APM.busy[k]; APM.msg[k] = { t: '⚠ ' + (s(res.error) || 'Could not send the lead — try again.'), bad: 1 }; paintBox(); return; }
    var j = res.j || {}, to = s(j.to) || s(p.name);
    apmLog(l.id, '👷 Sent to ' + to + ' from Approvals — “' + (s(x.title) || kindLabel(x.kind)).slice(0, 90) + '” waits on them');
    return Promise.resolve(typeof W._gcApprovalAct === 'function' ? W._gcApprovalAct(s(x.id), 'topm', { to: s(p.email) }) : null).then(function(a){
      a = a || {}; delete APM.busy[k]; delete APM.open[k];
      APM.msg[k] = a.ok ? { t: '✓ Sent to ' + to + ' — the lead is theirs (' + (j.noCell ? '📵 no cell — they see it in the CRM' : (s(j.say) || 'told')) + ') and this approval waits on them now. Nothing went to the customer.' }
        : { t: '✓ The lead is ' + to + '’s now (PM). This approval still waits where it was — ' + (s(a.error) || 'it could not be moved') + '.', bad: 1 };
      fresh(); paintBox(); paintSoon();
    });
  }).catch(function(e){ warn(e); delete APM.busy[k]; APM.msg[k] = { t: '⚠ No signal — try again.', bad: 1 }; paintBox(); });
}
function apmBtn(r, b){
  if (!apmOk(r)) return '';
  return b('topm', { l: APM.open[r.key] ? '👷 Send to a PM ▴' : '👷 Send to a PM', f: function(){ if (APM.open[r.key]) delete APM.open[r.key]; else { APM.open[r.key] = 1; delete APM.msg[r.key]; apmPeople(); } paintBox(); } }, 'op apx-pmbtn');
}
function apmB(where, r, kind, label, cls, f, attr){ var k = where + '|' + r.key + '|' + kind; ACTS[k] = f; return '<button type="button" class="apx-b ' + cls + '" data-apx-act="' + esc(k) + '"' + (attr || '') + '>' + esc(label) + '</button>'; }
function apmBox(r, where){
  var k = r.key, m = APM.msg[k], h = '';
  if (m && !PEND[k] && !DONE[k]) h += '<div class="apx-spm-msg' + (m.bad ? ' bad' : '') + '" data-apx-spm-msg="' + esc(k) + '">' + esc(m.t) + '</div>';
  if (!APM.open[k] || !apmOk(r)) return h;
  var x = apmItem(r);
  h += '<div class="apx-pmbox" data-apx-pmbox="' + esc(k) + '"><b class="apx-pmh">👷 Send this lead to a PM</b>'
    + '<div class="apx-pmn">The lead becomes theirs (their usual GrayCo text / e-mail) and this approval waits on them — they can approve it, approve without sending, or deny it. Nothing goes to the customer.</div><div class="apx-pml">';
  if (APM.busy[k]) h += '<span class="apx-pmn">Working…</span>';
  else if (APM.loading) h += '<span class="apx-pmn">Loading the PMs…</span>';
  else if (APM.err) h += '<span class="apx-pmn">' + esc(APM.err) + '</span>' + apmB(where, r, 'topmretry', '↻ Try again', 'op', function(){ APM.err = ''; apmPeople(); paintBox(); });
  else if (!arr(APM.ppl).length) h += '<span class="apx-pmn">No one on staff has the Project Manager role.</span>';
  else arr(APM.ppl).forEach(function(p, i){ var cur = x && s(x.pmEmail) && low(x.pmEmail) === low(p.email);
    h += apmB(where, r, 'topm' + i, s(p.name) + (p.hasCell ? '' : ' 📵') + (cur ? ' (has it)' : ''), 'go apx-pmp', function(){ apmSend(r, p); }, ' data-apx-pm="' + esc(low(p.email)) + '" title="' + esc(p.hasCell ? 'Gets the GrayCo text' : 'No cell on file — they see it in the CRM / their e-mail') + '"'); });
  h += apmB(where, r, 'topmx', 'Cancel', 'op', function(){ delete APM.open[k]; paintBox(); }) + '</div></div>';
  return h;
}
/* the confirm row: what each button does (and ⏸ data-entry mode: the server skips an outside address while it is on) */
function apmPaused(x){ var p = false; try { p = !!(W._gcPause && W._gcPause.state().paused); } catch (e) {} return p && !/@([a-z0-9-]+\.)*grayco-cs\.com$/i.test(s(x && x.to)); }
function apmConf(r){
  var x = apmItem(r), sends = !!x && /^This sends it to/.test(s(r.approve.what)), sms = !!x && x.channel === 'sms', paused = sends && apmPaused(x), addr = s(x && x.to) || 'the customer';
  var PZ = '⏸ won’t actually be sent — data-entry mode';
  var h = '<div class="apx-conf"><span>' + esc(r.approve.what || 'Approve this?') + '</span><button type="button" class="apx-b go" data-apx-conf="yes" data-k="' + esc(r.key) + '">✅ Yes, approve</button>'
    + (paused ? '<span class="apx-paused" data-apx-paused="1">' + PZ + '</span>' : '')
    + '<button type="button" class="apx-b op" data-apx-conf="no" data-k="' + esc(r.key) + '">Cancel</button></div>';
  if (!sends) return h;
  var ns = false; try { ns = !!(W._gcApprNoSend && W._gcApprNoSend.ok(x)); } catch (e) {}
  return h + '<ul class="apx-legend" data-apx-legend="' + esc(r.key) + '">'
    + '<li><b>✅ Yes, approve</b> — sends this ' + (sms ? 'text' : 'e-mail') + ' to ' + esc(addr) + ' now' + (paused ? ' <span class="apx-paused">' + PZ + '</span>' : '') + '</li>'
    + (ns ? '<li><b>✅ Approve — don’t send</b> — marks it done, nothing is ' + (sms ? 'texted' : 'e-mailed') + ' (do this if you’ll reach out yourself)</li>' : '')
    + '<li><b>Cancel</b> — closes this, nothing changes</li></ul>';
}
try { var apmCss = D.createElement('style'); apmCss.id = 'apx-apprpm-css';
  apmCss.textContent = '.apx-spm{font-size:13px;color:#14532d;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:5px 8px;margin:4px 0;overflow-wrap:anywhere}'
    + '.apx-pmbox{margin-top:6px;padding:8px;border:1px solid #fcd34d;border-radius:9px;background:#fffbeb;box-sizing:border-box;max-width:100%}.apx-pmh{display:block;font-size:13px;color:#92400e}'
    + '.apx-pmn{display:block;font-size:12px;color:#4b5563;margin:2px 0 6px}.apx-pml{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.apx-pml .apx-b{min-height:40px}'
    + '.apx-spm-msg{font-size:13px;color:#166534;margin-top:6px;overflow-wrap:anywhere}.apx-spm-msg.bad{color:#b45309}'
    + '.apx-legend{margin:4px 0 0;padding:0 0 0 18px;font-size:12.5px;color:#374151;line-height:1.45;overflow-wrap:anywhere}'
    + '.apx-paused{display:inline-block;font-size:12px;font-weight:700;color:#92400e;background:#fef3c7;border-radius:6px;padding:3px 6px}';
  (D.head || D.documentElement).appendChild(apmCss); } catch (e) {}
"""
rep("""function btns(r, where){""", BLOCK + """function btns(r, where){""")

open(path, 'w', encoding='utf-8').write(src)
print('APPRPM: patched', path)
