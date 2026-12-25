#!/usr/bin/env python3
"""patch APMCO2 (on top of APMCO): a change order that waits for its price is on no signing list.
 1. "Sign on phone", the job's Signatures card and every signature request leave it out until it has a price; its paper is not made either.
 2. a price is written only while one is still needed: two people with the form open, the second reads that it has its price.
 3. "Make a change order" from a customer's portal request opens the Assistant PM's form filled in, and what he sends stays linked to the request.
 4. the words that hide amounts in notes use nothing an older iPhone (before iOS 16.4) refuses; 1.2M, USD 900 and "change order 1200" read a dash too.
index.html, tools/fieldsimple.js, tools/pmfield2_tail.js, tools/pmpostall.js, tools/portalreq_tail.js. Idempotent."""
import os, sys
T = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(T)
IDX, FS, PF, PP, PR = [os.path.join(R, 'index.html')] + [os.path.join(T, x) for x in ('fieldsimple.js', 'pmfield2_tail.js', 'pmpostall.js', 'portalreq_tail.js')]
E = []
def ed(tail, a, b): E.append((tail, a, b))
# one rule: it asked for a price and has none
ed(FS, "function coNoMoney(){ return INSV().length < INS.length; }\n", "function coNoMoney(){ return INSV().length < INS.length; }\nfunction coUnpriced(c){ return !!c && c.needPrice === true && !(+c.amt); }   /* patch APMCO2: on no signing list */\nW._gcCoNoPrice = coUnpriced;\n")
ed(None, "return c && c.pid === p.id && !/approved|void|declined/i.test(s(c.status)); });", "return c && c.pid === p.id && !/approved|void|declined/i.test(s(c.status)) && !(c.needPrice && !(+c.amt)); });   /* patch APMCO2: not before it has a price */")
ed(None, "function request(o){\n  if (!o || !o.pid) return Promise.resolve({ ok: false, error: 'No job.' });\n", "function coUnpriced(c){ return !!c && c.needPrice === true && !(+c.amt); }   /* patch APMCO2 */\nfunction request(o){\n  if (!o || !o.pid) return Promise.resolve({ ok: false, error: 'No job.' });\n  if (o.kind === 'change_order' && coList().some(function(c){ return c && String(c.id) === String(o.refId) && coUnpriced(c); })) return Promise.resolve({ ok: false, needPrice: true, error: 'This change order has no price yet. Put in the price first.' });\n")
ed(None, "return !!(co && co.id && co.pid && coOpen(co) &&", "return !!(co && co.id && co.pid && coOpen(co) && !coUnpriced(co) &&")
ed(None, "return c && c.id && c.pid && coOpen(c) &&", "return c && c.id && c.pid && coOpen(c) && !coUnpriced(c) &&")
ed(None, "r && r.status !== 'declined' ? reqPill(r) : !coProofOk(c) ?", "r && r.status !== 'declined' ? reqPill(r) : coUnpriced(c) ? '<button type=\"button\" data-coprice=\"' + esc(c.id) + '\" style=\"' + I.BTN + '\">💲 Price needed</button>' : !coProofOk(c) ?")
ed(None, "    var pf = b.getAttribute('data-coproof');", "    var pn = b.getAttribute('data-coprice'); if (pn) { if (W._gcCoPrice) W._gcCoPrice(pn, function(){ paint(''); }); return; }   /* patch APMCO2 */\n    var pf = b.getAttribute('data-coproof');")
ed(FS, "  if (!c || !W.gcDocLib) {", "  if (coUnpriced(c)) { toast('Put in the price first.'); return; }   /* patch APMCO2 */\n  if (!c || !W.gcDocLib) {")
ed(FS, "  if (!c.needPrice) { coTodoDone(s(c.id));", "  if (!coUnpriced(c)) { coTodoDone(s(c.id));")
# the price only while it is needed
ed(FS, """  return coStorePut(function(l){ return l.map(function(c){ return c && s(c.id) === id ? Object.assign({}, c, f) : c; }); }).then(function(){
    o.__co = Object.assign""", """  var same = function(c){ return c && s(c.id) === id; }, late = function(){ coTodoDone(id); coSavedForm(o); stat(o, 'This change order has its price already. Nothing was changed.', 'warn'); };   /* patch APMCO2: somebody else was first */
  return Promise.resolve(W.idbGet ? W.idbGet('cos') : null).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
    if (arr(v).concat(arr(C2().changeOrders), arr(C2().cos)).filter(same).some(function(c){ return !coUnpriced(c); })) return false;
    return coStorePut(function(l){ return l.map(function(c){ return same(c) && coUnpriced(c) ? Object.assign({}, c, f) : c; }); }).then(function(){ return true; });
  }).then(function(put){
    if (!put) return late();
    o.__co = Object.assign""")
ed(None, "r:G=>G.needPrice?e.jsx(\"button\"", "r:G=>G.needPrice&&!+G.amt?e.jsx(\"button\"")
ed(PF, "!CO_DONE.test(s(c.status)) && !c.needPrice; }\nfunction coPriceless(c){ return !!c.needPrice && !CO_DONE", "!CO_DONE.test(s(c.status)) && !(c.needPrice && !(+c.amt)); }\nfunction coPriceless(c){ return !!c.needPrice && !(+c.amt) && !CO_DONE")
# from a customer's request
ed(FS, "W._gcCoAsk = function(pid){ if (!coNoMoney()) return false; var p = proj(s(pid)); if (!p) return false; coSheet(p); return true; };", "W._gcCoAsk = function(pid, pre){ if (!coNoMoney()) return false; var p = proj(s(pid)); if (!p) return false; coSheet(p, null, pre); return true; };   /* pre (patch APMCO2): what a customer's request says already */")
ed(FS, "function coSheet(p, ed){", "function coSheet(p, ed, pre){")
ed(FS, "  if (ed) {   /* patch APMCO: what he wrote, to price */\n    o.__ed = ed; ['desc'", "  if (pre) { o.__pre = pre; ['desc', 'notes', 'reason'].forEach(function(k){ var e = o.querySelector('[data-fs-co=\"' + k + '\"]'); if (e && s(pre[k])) e.value = s(pre[k]); }); }   /* patch APMCO2 */\n  if (ed) {   /* patch APMCO: what he wrote, to price */\n    o.__ed = ed; ['desc'")
ed(FS, "date: V('date'), photos: noUrl(o.__ph) }).then(function(r){\n", "date: V('date'), photos: noUrl(o.__ph), portalRequestId: o.__pre && s(o.__pre.requestId) }).then(function(r){\n    if (o.__pre && o.__pre.done) { try { o.__pre.done(r.co); } catch (e) { warn(e); } }   /* patch APMCO2 */\n")
ed(FS, "  if (r.proofReason && r.proofPhotos.length) { r.proofBy = me; r.proofAt = at; }\n", "  if (r.proofReason && r.proofPhotos.length) { r.proofBy = me; r.proofAt = at; }\n  if (f.portalRequestId) r.portalRequestId = s(f.portalRequestId);   /* patch APMCO2 */\n")
ed(PR, "  W.gcAddCO.open(j.id, j.name, j.po, j.client, j.pm);\n  var first = s(r.text).split('\\n')[0], who = r.portal === 'gc' ? 'GC' : r.portal === 'pm' ? 'Property manager' : 'Customer';\n",
 "  var first = s(r.text).split('\\n')[0], who = r.portal === 'gc' ? 'GC' : r.portal === 'pm' ? 'Property manager' : 'Customer';\n"
 "  if (W._gcCoAsk && W._gcCoAsk.on()) {   /* patch APMCO2: who sees no money: his own form, filled in, and what he sends stays linked */\n"
 "    if (W._gcCoAsk(j.id, { requestId: id, desc: first.length > 200 ? first.slice(0, 199) + '…' : first, reason: who + ' request (portal)', notes: s(r.text) + (r.where ? '\\nWhere: ' + r.where : ''), done: function(co){ linkLater({ id: id, pid: s(j.id), before: before, co: co, at: Date.now() }, 0); } })) toast('🔁 The change order is filled in from the request. Check it and send it to the PM.');\n"
 "    else toast('This job is not on this device yet. Open the job first.', true);\n"
 "    return;\n  }\n"
 "  W.gcAddCO.open(j.id, j.name, j.po, j.client, j.pm);\n")
ed(PR, "  var co = pick(coList(P.pid));\n", "  var co = P.co || pick(coList(P.pid));   /* patch APMCO2 */\n")
# the notes
src0 = open(PP, encoding='utf-8', newline='').read()
if 'patch APMCO2' not in src0:
    i = src0.index(", NOTE_K = /"); j = src0.index(", NOTE_PCT = /", i); old = src0[i:j]
    ed(PP, old, r""", NOTE_K = /(^|[^\d.,])(?:\d[\d,]*(?:\.\d+)?\s?(?:dollars?|bucks|usd)\b|\d+(?:\.\d+)?k\b(?!\s*(?:gal|gallons?|btu|lbs?|sf)\b)|\d+\.\d+m\b|usd\s?\d[\d,]*(?:\.\d+)?)/gi, NOTE_PRE = /(^|[^\d.,\/-])(?!20[23]\d\b)\d[\d,]{2,}(?:\.\d+)?(?=\s+(?:(?:is|was|as)\s+)?(?:(?:the|a|our)\s+)?(?:contract|price|bid|estimate|budget|total|deposit|balance)\b)/gi, NOTE_UNIT = /\b(?:unit|apt|suite|lot|code|po|no)\W{0,3}$/i, NOTE_PP = /\d+(?:\.\d+)?\s?%(?=\s+(?:margin|profit|commission|markup|retainage)\b)/gi""")
    ed(PP, "replace(NOTE_K, '—').replace(NOTE_PRE, '—').replace(NOTE_BARE,", "replace(NOTE_K, '$1—').replace(NOTE_PRE, function(m, a, at, all){ return NOTE_UNIT.test(all.slice(0, at + a.length)) ? m : a + '—'; }).replace(NOTE_PP, '—').replace(NOTE_BARE,")
    ed(PP, "var NOTE_BARE = /\\b(contract|", "/* patch APMCO2: no look-behind in here: an iPhone before iOS 16.4 would drop this whole block, and with it what hides money */\nvar NOTE_BARE = /\\b(change order|contract|")
P = [IDX, FS, PF, PP, PR]
src = {p: open(p, encoding='utf-8', newline='').read() for p in P}
if 'patch APMCO2' in src[IDX] and 'patch APMCO2' in src[PP]: print('APMCO2 already patched'); sys.exit(0)
done = 0
for tail, a, b in E:
    for p in ([IDX, tail] if tail else [IDX]):
        t = src[p]
        if t.count(a) != 1: sys.exit('APMCO2: %d times in %s: %s' % (t.count(a), os.path.basename(p), a[:110]))
        src[p] = t.replace(a, b); done += 1
for p, t in src.items(): open(p, 'w', encoding='utf-8', newline='').write(t)
print('APMCO2 patched (%d)' % done)
