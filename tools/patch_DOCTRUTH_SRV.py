#!/usr/bin/env python3
"""patch DOCTRUTH, part 2: the reader (netlify/functions/doc-post.js, _lib/docpost.js). Who signed (only our own signature is not the customer's), the date on the
paper, does it name this job, the original contract sum of an AIA paper, a sub's own agreement / change order. One reading per paper; a typed contract, change
order or PO from the office whose words show no signature gets one look for a drawn one. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); n = 0; W = {}
def once(f, a, b, what):
    global n
    p = os.path.join(R, f); t = W.get(p) or open(p, encoding='utf-8', newline='').read(); W[p] = t
    if b in t: return
    if t.count(a) != 1: sys.exit('DOCTRUTH_SRV: %s found %d times' % (what, t.count(a)))
    n += 1; W[p] = t.replace(a, b)
L = 'netlify/functions/_lib/docpost.js'; D = 'netlify/functions/doc-post.js'

once(L, """  if ((kind === 'invoice' || kind === 'pay_app') && P.fromUs) audience = 'customer';   /* patch DOCUNIFY""", """  /* patch DOCTRUTH: a change order that names the job's own customer and none of our subs is the customer's */
  if (kind === 'change_order' && !audience && p && custOn(p, s(opts.text)) && !subsOnJob(p).some(function(x){ const k = coKey(x.name); return k.length > 3 && coKey(s(opts.text)).indexOf(k) > -1; })) audience = 'customer';
  if ((kind === 'invoice' || kind === 'pay_app') && P.fromUs) audience = 'customer';   /* patch DOCUNIFY""", 'co audience')
once(L, """  if (c != null && c > 0) out.contract = c;
""", """  /* patch DOCTRUTH: a paper that states the original sum and a changed one: the original is the contract, its change orders count on their own */
  const og = labelled(lines, /\\boriginal\\s+contract\\s+(?:sum|amount|price|value|total)\\b\\s*:?/i), td = labelled(lines, /\\b(?:contract\\s+(?:sum|amount|price|total)\\s+to\\s+date|(?:revised|new|adjusted)\\s+contract\\s+(?:sum|amount|price|value|total))\\b\\s*:?/i);
  if (td > 0) out.toDate = td;
  if (og > 0) c = og; else if (td > 0 && c != null && Math.abs(c - td) < 0.01) c = null;
  if (c != null && c > 0) out.contract = c;
""", 'original sum')
once(L, """module.exports = { """, """/* ── patch DOCTRUTH (owner 12/28: "any real document with signatures is real and what is fact"): signers = did the other side sign, or only GrayCo;
   paperDate = the date the paper carries (never a start, completion or due date); named = does it name THIS job by its PO, street address or project name (the
   customer's name alone never names a job); subFill = what a sub's signed agreement / change order states. ── */
function signers(text){
  const L = s(text).replace(/\\r/g, '').split('\\n').map(function(l){ return l.replace(/\\s+/g, ' ').trim(); }).filter(Boolean), o = { us: false, them: false }, RX = /\\/s\\/\\s*\\S|\\b(?:[Ss]igned|[Aa]ccepted|[Aa]pproved|[Ee]xecuted)\\s+(?:[Aa]nd\\s+\\w+\\s+)?[Bb]y\\s*:?\\s*[A-Z][a-z]|\\b(?:[Dd]igitally|[Ee]lectronically)\\s+signed\\b|\\b[Dd]ocu[Ss]igned\\s+by\\b/;
  L.forEach(function(l, i){ if (!RX.test(l)) return; const pv = i && !RX.test(L[i - 1]) && L[i - 1].length < 60 ? L[i - 1] : '', w = (/^(?:gray\\s?co|(?:general\\s+)?contractor|for\\s+gray\\s?co)\\b/i.test(pv) ? pv + ' ' : '') + l; if (US.test(w) || /(?:^|\\b(?:general|prime)\\s)contractor\\b/i.test(w)) o.us = true; else o.them = true; });
  return o;
}
function paperDate(text){
  const lab = /(?:\\b(?:contract|agreement|change\\s*order|sign(?:ed|ature)?|execut(?:ed|ion)|effective|invoice|application|order|issue)\\s+date|\\bdate\\s+of\\s+(?:the\\s+)?(?:contract|agreement|signature|signing|invoice|application)|\\b(?:dated|signed\\s+on|executed\\s+on)|^date(?:\\s+signed)?)\\b/i;
  let best = '';
  s(text).replace(/\\r/g, '').split('\\n').forEach(function(l){ l = l.replace(/\\s+/g, ' ').trim(); const m = lab.exec(l); if (!m) return; const rest = l.slice(m.index + m[0].length, m.index + m[0].length + 40), d = DATE_RE.exec(rest); if (!d || !/^[\\s:,.\\-–—]*(on\\s+|is\\s+|as\\s+of\\s+|of\\s+)?$/i.test(rest.slice(0, d.index))) return; const v = isoOf(d); if (v > best) best = v; });
  return best;
}
function nameKey(v){ return ' ' + low(v).replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
function named(P, text, projects, pid){
  const L = arr(projects).filter(function(p){ return p && p.id != null && p.deleted !== true; }), T = nameKey(text), out = { by: '', other: '' };
  const pos = P.po ? L.filter(function(p){ return jobPo(p) && poNorm(jobPo(p)) === poNorm(P.po); }) : [], ads = P.addrKey ? L.filter(function(p){ return addrKey(jobAddr(p)) === P.addrKey; }) : [];
  const nms = L.filter(function(p){ const k = nameKey(p.name); return k.trim().length > 7 && k.trim().indexOf(' ') > 0 && T.indexOf(k) > -1; });
  const longest = nms.filter(function(p){ return !nms.some(function(q){ return q !== p && nameKey(q.name).length > nameKey(p.name).length && nameKey(q.name).indexOf(nameKey(p.name).trim()) > -1; }); });
  [['po', pos], ['address', ads], ['name', longest]].forEach(function(x){ if (x[1].length !== 1) return; const id = s(x[1][0].id); if (id === s(pid)) { if (!out.by) out.by = x[0]; } else if (!out.other && x[0] !== 'name') out.other = id; });
  if (out.by) out.other = '';   /* one clear sign of this job is enough */
  return out;
}
function subFill(text, fileName, kind){
  if (!/^(sub_agreement|change_order|scope)$/.test(kind)) return null;
  const lines = s(text).replace(/\\r/g, '').split('\\n').map(function(l){ return l.replace(/\\s+/g, ' ').trim(); }).filter(Boolean); if (!lines.length) return null;
  if (kind === 'change_order') { const x = extract(text, fileName, Object.assign(parse(text, fileName), { kind: 'change_order' })); return x && x.co ? { co: true, num: x.co.num, amount: x.co.amount } : null; }
  const a = labelled(lines, /\\b(?:(?:sub-?\\s?contract|contract|agreement)\\s+(?:sum|amount|price|value|total)|total\\s+(?:sub-?\\s?contract|agreement|contract)(?:\\s+(?:sum|amount|price))?|agreed\\s+(?:sum|amount|price))\\b\\s*:?/i, /\\bchange|\\brevised|\\boriginal|to\\s+date|retain|deposit|\\bpaid\\b/i);
  return { co: false, amount: a };
}
module.exports = { signers, paperDate, named, subFill, """, 'exports')

once(D, """A printed or typed name is not a signature.' } }, required: ['text'] } };   /* + patch SIGNBOTH: signature */
""", """A printed or typed name is not a signature.' },
  customer_signature: { type: 'string', enum: ['yes', 'no', 'unclear'], description: 'the same, only for the line of the OTHER side (the customer / owner / client, or the subcontractor on its own agreement), not the contractor GrayCo: yes = that side signed; no = that line is blank or only GrayCo signed; unclear = you cannot tell. Leave it out when the paper has no such line.' } }, required: ['text'] } };   /* + patch SIGNBOTH: signature · patch DOCTRUTH: customer_signature */
const SIGN_TOOL = { name: 'paper_signed', description: 'Whether this construction paper is signed.', input_schema: { type: 'object', properties: { signature: TEXT_TOOL.input_schema.properties.signature, customer_signature: TEXT_TOOL.input_schema.properties.customer_signature }, required: ['signature'] } };
const YN = /^(yes|no|unclear)$/;
""", 'tool')
once(D, """  let hand = '';   /* patch SIGNBOTH */""", """  let hand = '', cust = '', err = '';   /* patch SIGNBOTH · patch DOCTRUTH: cust, err (why a scan has no words) */""", 'vars')
once(D, """      if (AI.ready() && buf.length < 15 * 1048576) {
""", """      if (!AI.ready()) err = 'off'; else if (buf.length >= 15 * 1048576) err = 'big';
      else {
""", 'ready')
once(D, """ hand = s(r.out.signature);   /* patch SIGNBOTH: the ink signature the words cannot show */
      }
    } catch (e) {}
  }
  return { text: t, via: via, hand: hand };
}
""", """ hand = s(r.out.signature);   /* patch SIGNBOTH: the ink signature the words cannot show */
        if (r.ok && r.out && YN.test(s(r.out.customer_signature))) cust = s(r.out.customer_signature);
        if (!r.ok) err = 'busy'; else if (!t) err = 'empty';
      }
    } catch (e) { err = 'busy'; }
  }
  return { text: t, via: via, hand: hand, cust: cust, err: err };
}
/* patch DOCTRUTH: a typed PDF signed with a pen or a picture of a signature has no word for it: one look, no words asked back */
async function signOf(buf){
  try {
    const AI = require('./_lib/ai.js'); if (!AI.ready() || buf.length >= 15 * 1048576) return null;
    const r = await AI.ask({ tool: SIGN_TOOL, maxTokens: 300, effort: 'low', timeoutMs: 25000, content: [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: buf.toString('base64') } }, { type: 'text', text: 'Is this paper signed? Answer with the paper_signed tool (yes / no / unclear; a printed or typed name is not a signature).' }] });
    return r.ok && r.out && YN.test(s(r.out.signature)) ? { hand: s(r.out.signature), cust: YN.test(s(r.out.customer_signature)) ? s(r.out.customer_signature) : '' } : null;
  } catch (e) { return null; }
}
""", 'textOf end')
once(D, """  let M = DP.match(P, data, { pid: b.pid, subId: b.subId, text: tx.text""", """  /* patch DOCTRUTH: signed = the other side's words or hand; only our own signature is not signed */
  const signK = /^(contract|proposal|change_order|purchase_order|sub_agreement|scope)$/.test(P.kind), nm = s(it.name).replace(/_+/g, ' '), nameSig = /\\b(?:signed|executed|counter\\s?-?signed)\\b/i.test(nm) && !/\\b(?:un-?\\s?signed|not signed|to (?:be )?signe?d?|for signature|unexecuted)\\b/i.test(nm), WS = signK ? DP.signers(tx.text) : {};
  if (b.sig === true && signK && !/^(proposal|scope)$/.test(P.kind) && tx.via === 'pdf' && !WS.them) { const g = await signOf(f.buf); if (g) { tx.hand = g.hand; tx.cust = g.cust; } }
  const hand = signK && tx.cust ? tx.cust : s(tx.hand), one = signK && !WS.them && hand !== 'yes' && (WS.us || tx.hand === 'yes');
  const sig = !signK ? '' : WS.them || hand === 'yes' ? 'yes' : one ? 'no' : hand === 'unclear' || (nameSig && hand === 'no') ? 'unclear' : P.signed || nameSig ? 'yes' : 'no';
  if (signK) P.signed = sig === 'yes';
  let M = DP.match(P, data, { pid: b.pid, subId: b.subId, text: tx.text""", 'sig')
once(D, """signed: P.signed, handSig: tx.hand || '', lien:""", """signed: P.signed, handSig: hand, sig: sig, oneSide: one, unread: tx.text ? '' : (tx.err || (tx.via ? '' : 'empty')), nameSig: nameSig, paperDate: DP.paperDate(tx.text), named: s(b.pid) ? DP.named(P, tx.text + '\\n' + s(it.name), data.projects, b.pid) : null, subFill: M.audience === 'sub' && sig ? DP.subFill(tx.text, it.name, P.kind) : null, lien:""", 'out')
once(D, """  return { ref: s(it.ref), name: clip(it.name, 140), ok: true, via: tx.via, read:""", """  if (one && fill) { fill.signed = false; if (fill.co) fill.co.signed = false; }   /* patch DOCTRUTH: only GrayCo signed it */
  return { ref: s(it.ref), name: clip(it.name, 140), ok: true, via: tx.via, read:""", 'one side')
once(L, """    const desc = scopeOf(lines);
    out.co = { num:""", """    if (amt > 0 && lines.some(function(l){ return l.indexOf('$') > -1 && /change|amount|total/i.test(l) && /\\b(?:deduct(?:ion|ive)?|credit|decrease)\\b/i.test(l); })) amt = -amt;   /* patch DOCTRUTH: "Change order amount: $1,200.00 (deduct)" */
    const desc = scopeOf(lines);
    out.co = { num:""", 'deduct')
once(L, """    const amt = labelled(lines, /\\b(?:change\\s*order\\s+(?:amount""", """    let amt = labelled(lines, /\\b(?:change\\s*order\\s+(?:amount""", 'let')
for p, t in W.items(): open(p, 'w', encoding='utf-8', newline='').write(t)
print('DOCTRUTH_SRV: %d changes' % n if n else 'DOCTRUTH_SRV: already patched')
