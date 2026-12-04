#!/usr/bin/env python3
"""Idempotent patch BIDINVITE.
Part 1 (owner 11/20): "📨 Send sign-up link" in the CRM (Admin → 🔐 Sub portal accounts, Subs → Sub portal).
  tools/bidinvite_block.html becomes a script right after SUBACCT. Server: bid-hub op signuplink (_lib/bidinvite.js); the bid-job invites
  (bid-hub op invite, subportal invite-send) e-mail at once, tagged 'trade' so data-entry mode lets them go (_lib/pause.js).
Part 2 — BIDINVITE2 (owner 12/4: "when i click private here i want to be able to invite who i want, also on public jobs when i create i
  want to invite who i want too — my starred group and others"; a permit office and dumpster vendors were invited to an HVAC / plumbing job):
  - tools/bidinvite2_block.html (window._gcBidInvite) right after the NEWBIDJOB script; /invite-fit.js (the shared invitee / trade rules)
    loaded next to /sub-match.js;
  - 📢 Put on bid portal (BIDPOST) and ＋ New bid job (NEWBIDJOB): the inline ✉️ Invite subs section; the ticked subs are invited through
    bid-hub op invite once the job is posted / saved;
  - the Site address no longer repeats the city / state, the scope no longer ends in " — City, ST" (a public bid lead);
  - the 🏗 Bid portal tab's ✉️ Invite subs: no permit office / rental vendor offered; no "Invite all subs" with no trades picked.
Every anchor is asserted to occur exactly once before it is changed.
Usage: python3 tools/patch_BIDINVITE.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
changed = False

# ── part 1 ──
if '__GC_PATCH_BIDINVITE__' in src:
    print('part 1: already patched')
else:
    BLOCK = open(os.path.join(HERE, 'bidinvite_block.html'), encoding='utf-8').read().rstrip('\n')
    a = src.index('<script id="gc-patch-subacct">'); b = src.index('</script>', a) + len('</script>')
    src = src[:b] + '\n' + BLOCK + src[b:]
    changed = True
    print('part 1: patched')

# ── part 2 ──
def once(old, new):
    global src
    n = src.count(old)
    assert n == 1, 'anchor found %d times: %r' % (n, old[:120])
    src = src.replace(old, new)

if '<script id="gc-patch-bidinvite2">' in src:
    print('part 2: already patched')
else:
    BLOCK2 = open(os.path.join(HERE, 'bidinvite2_block.html'), encoding='utf-8').read().rstrip('\n')
    # the shared rules file, next to the shared sub matcher
    once('<script src="sub-match.js"></script>',
         '<script src="sub-match.js"></script>\n<script src="invite-fit.js"></script>   <!-- patch BIDINVITE2: who may be offered as a bid invitee, whole-trade matching (the server and the bid site use the same file) -->')
    # the block, right after NEWBIDJOB
    tag = '<script id="gc-patch-newbidjob">'
    assert src.count(tag) == 1, 'NEWBIDJOB script not found once'
    a = src.index(tag); b = src.index('</script>', a) + len('</script>')
    src = src[:b] + '\n' + BLOCK2 + src[b:]

    # ── BIDPOST: the Site address / scope from a lead (no "England, AR, England, AR", no " — England, AR") ──
    once("""function scopeText(c){
  var e = c.e, l = c.l, p = c.p, sc = e && e.scope || {};""",
"""/* patch BIDINVITE2 (owner 12/4: a public bid lead filled the Site address "England, AR, England, AR" and the scope "… — England, AR"):
   the address takes the city / state only when they are not in it already; a scope copied from a bid listing loses its trailing
   " — City, ST" (the location lives in the Site address). window._gcAddrJoin(rec) / window._gcScopeTidy(text, rec) — ＋ New bid job too */
function addrJoin(o){
  o = o || {}; var a = s(o.address), out = a ? [a] : [];
  var has = function(v){ var t = low(out.join(', ')), w = low(v).replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&'); return !!w && new RegExp('(^|[^a-z0-9])' + w + '([^a-z0-9]|$)').test(t); };
  [s(o.city), s(o.state)].forEach(function(v){ if (v && !has(v)) out.push(v); });
  return out.join(', ');
}
function scopeTidy(t, o){
  t = s(t); o = o || {}; var m = /\\s*[\\u2014\\u2013]\\s*([^\\u2014\\u2013\\n]{2,80})$/.exec(t); if (!m) return t;
  var n = function(v){ return low(v).replace(/[^a-z0-9]+/g, ' ').trim(); }, tail = n(m[1]);
  var locs = [addrJoin(o), [s(o.city), s(o.state)].filter(Boolean).join(', '), s(o.city), s(o.address)].map(n).filter(Boolean);
  if (locs.indexOf(tail) > -1 || /^[A-Za-z .'-]{2,40},\\s*[A-Z]{2}\\s*$/.test(s(m[1]))) return t.slice(0, m.index).trim();
  return t;
}
W._gcAddrJoin = addrJoin; W._gcScopeTidy = scopeTidy;
function scopeText(c){
  var e = c.e, l = c.l, p = c.p, sc = e && e.scope || {};""")
    once("""  if (!parts.length && l) parts.push(s(l.scope || l.desc || l.description || l.notes || l.message));
  if (!parts.length && p) parts.push(s(p.scope || p.description || p.desc || p.notes));""",
"""  if (!parts.length && l) parts.push(scopeTidy(s(l.scope || l.desc || l.description || l.notes || l.message), l));   /* patch BIDINVITE2 */
  if (!parts.length && p) parts.push(scopeTidy(s(p.scope || p.description || p.desc || p.notes), p));""")
    once("""  var addr = (J && J.address) || [s((p || l || {}).address), s((p || l || {}).city), s((p || l || {}).state)].filter(Boolean).join(', ') || s(e && e.address);""",
"""  var addr = (J && J.address) || addrJoin(p || l || {}) || s(e && e.address);   /* patch BIDINVITE2: never "England, AR, England, AR" */""")

    # ── BIDPOST: the inline ✉️ Invite subs section ──
    once("Only subs you invite (✉️ Invite subs on the 🏗 Bid portal tab).", "Only the subs you invite below.")
    once("""Every approved sub on bids.grayco-cs.com can see it and bid. Needs a due date.</div></label></div>'""",
         """Every approved sub on bids.grayco-cs.com can see it and bid. Needs a due date.</div></label></div>'
    + '<div data-bp-inv></div>'   /* patch BIDINVITE2: ✉️ Invite subs — private AND public */""")
    once("""r.addEventListener('change', function(){ UI.vis = r.value;""", """r.addEventListener('change', function(){ UI.vis = r.value; if (UI.inv) UI.inv.refresh();""")
    once("""  try { UI.base = JSON.stringify(snap()); restore(box); } catch (e2) { warn(e2); }   /* patch UPDSAFE */""",
"""  try { UI.base = JSON.stringify(snap()); restore(box); } catch (e2) { warn(e2); }   /* patch UPDSAFE */
  /* patch BIDINVITE2: ✉️ Invite subs (a posted job: who is invited already, and more; a new post: ⭐ Preferred in the picked trades come ticked) */
  try { UI.inv = W._gcBidInvite ? W._gcBidInvite.create({ jobId: J && J.id ? J.id : '', fresh: !on, trades: function(){ return Object.keys(UI.trades).filter(function(t){ return UI.trades[t]; }); }, vis: function(){ return UI.vis; } }) : null;
    if (UI.inv) UI.inv.mount(box.querySelector('[data-bp-inv]')); } catch (e3) { warn(e3); }""")
    once("""if (a === 'trade') { var k = t.getAttribute('data-t'); UI.trades[k] = !UI.trades[k]; t.classList.toggle('on', !!UI.trades[k]); return; }""",
         """if (a === 'trade') { var k = t.getAttribute('data-t'); UI.trades[k] = !UI.trades[k]; t.classList.toggle('on', !!UI.trades[k]); if (UI.inv) UI.inv.refresh(); return; }""")
    once("""D.querySelector('#gcbp-modal [data-bp-trades]').appendChild(b); inp.value = ''; return; }""",
         """D.querySelector('#gcbp-modal [data-bp-trades]').appendChild(b); inp.value = ''; if (UI.inv) UI.inv.refresh(); return; }""")
    once("""  return fn('bid-hub', body).then(function(r){
    close(); W._gcSheetDraft(dkey(c)).clear();""",
"""  var ivEm = UI.inv ? UI.inv.picked() : [];   /* patch BIDINVITE2: the ticked subs — invited (op invite) once the job is saved */
  return fn('bid-hub', body).then(function(r){ return W._gcBidInvite ? W._gcBidInvite.send(r, ivEm) : r; }).then(function(r){
    close(); W._gcSheetDraft(dkey(c)).clear();""")
    once("""(r.visibility === 'public' ? '🌐 public' : '🔒 private (invite subs on the 🏗 Bid portal tab)')""",
         """(r.visibility === 'public' ? '🌐 public' : '🔒 private') + (W._gcBidInvite ? W._gcBidInvite.said(r) : '')""")

    # ── NEWBIDJOB: the same section; the address / scope from a linked lead ──
    once("""function addrOf(x){ return [s(x.address), s(x.city), s(x.state)].filter(Boolean).join(', '); }""",
         """function addrOf(x){ return W._gcAddrJoin ? W._gcAddrJoin(x) : [s(x.address), s(x.city), s(x.state)].filter(Boolean).join(', '); }   /* patch BIDINVITE2 */""")
    once("""fill('scope', s(x.scope || x.desc || x.description).slice(0, 8000));""",
         """fill('scope', (W._gcScopeTidy ? W._gcScopeTidy(s(x.scope || x.desc || x.description), x) : s(x.scope || x.desc || x.description)).slice(0, 8000));""")
    once("""Every approved sub can see it and bid. Needs a due date.</div></label></div>'""",
         """Every approved sub can see it and bid. Needs a due date.</div></label></div>'
    + '<div data-nb-inv></div>'   /* patch BIDINVITE2 */""")
    once("""data-nb-a="save"' + (ex || F.busy ? ' disabled' : '') + '>📢 Put on bid portal</button><button type="button" class="b" data-nb-a="cancel">Cancel</button></div>';
}""", """data-nb-a="save"' + (ex || F.busy ? ' disabled' : '') + '>📢 Put on bid portal</button><button type="button" class="b" data-nb-a="cancel">Cancel</button></div>';
  try { if (F.inv) F.inv.mount(b.querySelector('[data-nb-inv]')); } catch (e) { warn(e); }   /* patch BIDINVITE2 */
}""")
    once("""  var b = box(); if (!b) { fresh(); b = D.createElement('div'); b.id = 'gcnb';""",
         """  var b = box(); if (!b) { fresh(); F.inv = W._gcBidInvite ? W._gcBidInvite.create({ jobId: '', fresh: true, trades: function(){ return Object.keys(F.trades).filter(function(t){ return F.trades[t]; }); }, vis: function(){ return F.vis; } }) : null;   /* patch BIDINVITE2 */
    b = D.createElement('div'); b.id = 'gcnb';""")
    once("""  if (t.name === 'gcnb-vis') { F.vis = t.value === 'public' ? 'public' : 'private';""",
         """  if (t.name === 'gcnb-vis') { F.vis = t.value === 'public' ? 'public' : 'private'; if (F.inv) F.inv.refresh();""")
    once("""if (a === 'trade') { var k = t.getAttribute('data-t'); F.trades[k] = !F.trades[k]; t.classList.toggle('on', !!F.trades[k]); return; }""",
         """if (a === 'trade') { var k = t.getAttribute('data-t'); F.trades[k] = !F.trades[k]; t.classList.toggle('on', !!F.trades[k]); if (F.inv) F.inv.refresh(); return; }""")
    once("""  return fn('bid-hub', body).then(function(r){
    F.busy = false;""", """  var ivEm = F.inv ? F.inv.picked() : [];   /* patch BIDINVITE2 */
  return fn('bid-hub', body).then(function(r){ return W._gcBidInvite && r && r.jobId ? W._gcBidInvite.send(r, ivEm) : r; }).then(function(r){
    F.busy = false;""")
    once("""' — invite subs in 📂 Manage');""", """(W._gcBidInvite ? W._gcBidInvite.said(r) : '') + (r.inv ? '' : ' — invite subs in 📂 Manage'));""")

    # ── the 🏗 Bid portal tab's ✉️ Invite subs: no permit office / rental vendor; no "Invite all subs" without trades ──
    once("""INV.subs = INV.all.filter(function(x){ return !x.dupOf; });""", """INV.subs = INV.all.filter(function(x){ return !x.dupOf && !x.noInvite; });   /* patch BIDINVITE2 */""")
    once("""+ '<button type="button" class="b" data-sys="sendall">Invite all subs (' + INV.subs.filter(function(x){ return !x.invited; }).length + ')</button></div>';""",
         """+ (Object.keys(INV.trades).length ? '' : '<span class="mut" data-sys-needtrades>Pick the trades first — "Invite all" only invites the subs in the trades you pick.</span>') + '</div>';   /* patch BIDINVITE2: never everybody */""")
    changed = True
    print('part 2: patched')

if changed:
    open(path, 'w', encoding='utf-8').write(src)
