#!/usr/bin/env python3
"""Idempotent patch COIREAD (owner 12/9: a new sub's "TRIPLE G.pdf" general liability certificate — "What's that mean, shouldn't it
read his pdf. Workman's comp takes workman's comp exemption papers too if that's what it is.").

    python3 tools/patch_COIREAD.py [index.html]        (default: ./index.html)

The bid site now reads a COI / workers' comp exemption the moment it is picked on the sign-up (netlify/functions/_lib/coiread.js,
subportal.js action signup-doc-read) and keeps what it read on the paper (sealed: "read automatically" vs "typed by sub").
In the CRM (staff):
  1. the sub's 📂 Papers table (gc-patch-submerge papersHtml) shows, under each paper, what was read on it — insurer, policy number,
     effective → expiration, limits, the insured name; an exemption's state / kind / number — and where its expiration date came
     from: "📄 read automatically" or "✍ typed by sub"; a paper whose date could not be read says "⚠ expiration not found on the
     paper — check it";
  2. papersOnto (the bid-site papers filed on the CRM sub at approval) keeps the read on the file and fills the sub's empty
     insurer / policy fields (GL: insCarrier / insPolicy; WC: wcCarrier / wcPolicy) — the expiration dates were already filled
     (insExp / wcExp), so the existing 30-day COI expiry tracking keeps working as it did. Never overwrites a value a person typed.
No timers, no popups. Every find-string must occur exactly once.
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_COIREAD__'
if MARK in src:
    print('COIREAD: already patched'); sys.exit(0)

def rep(text, old, new):
    n = text.count(old)
    assert n == 1, ('COIREAD find-string count != 1', n, old[:100])
    return text.replace(old, new)

# 2. papersOnto: the read goes on the file; empty insurer / policy fields are filled
src = rep(src, """    v.files = arr(v.files).concat([{ id: p.id, ref: p.ref, name: s(p.name) || 'paper.pdf', type: s(p.type), kind: p.kind === 'wc' ? 'coi' : p.kind, sub: p.kind, exp: s(p.exp), date: s(p.at).slice(0, 10), source: 'bid portal sign-up',""",
"""    var rd = p.read && typeof p.read === 'object' ? p.read : null;   /* patch COIREAD __GC_PATCH_COIREAD__: what was read on the paper */
    if (rd && p.kind === 'coi') { if (!s(v.insCarrier) && s(rd.insurer)) v.insCarrier = s(rd.insurer); if (!s(v.insPolicy) && s(rd.policy)) v.insPolicy = s(rd.policy); }
    if (rd && p.kind === 'wc' && !p.exempt) { if (!s(v.wcCarrier) && s(rd.insurer)) v.wcCarrier = s(rd.insurer); if (!s(v.wcPolicy) && s(rd.policy)) v.wcPolicy = s(rd.policy); }
    v.files = arr(v.files).concat([{ id: p.id, ref: p.ref, name: s(p.name) || 'paper.pdf', type: s(p.type), kind: p.kind === 'wc' ? 'coi' : p.kind, sub: p.kind, exp: s(p.exp), date: s(p.at).slice(0, 10), source: 'bid portal sign-up', read: rd || undefined, expUnknown: p.expUnknown === true || undefined,""")

# 1. the 📂 Papers table: the read, under each paper
src = rep(src, """function papersHtml(w){
  var M = SM(); if (!M) return '';""",
"""/* patch COIREAD: what was read on a paper (bid-site sign-up) — "read automatically" vs "typed by sub" */
function money0(n){ n = Number(n); return n > 0 ? '$' + n.toLocaleString('en-US') : ''; }
var EXK = { tn_csp: 'Construction Services Provider exemption', sole_prop: 'sole-proprietor exemption', non_coverage: 'certificate of non-coverage', exempt: 'exemption' };
function readHtml(p){
  var r = p && p.read && typeof p.read === 'object' ? p.read : null, out = [];
  if (r && (r.insurer || r.policy || r.exp || r.state || r.insured)) {
    var bits = [];
    if (r.exemptKind || r.state) bits.push(esc([r.state, EXK[r.exemptKind] || 'exemption'].filter(Boolean).join(' ')) + (r.policy ? ' #' + esc(r.policy) : ''));
    else { if (r.insurer) bits.push(esc(r.insurer)); if (r.policy) bits.push('policy ' + esc(r.policy)); }
    if (r.eff || r.exp) bits.push(esc([r.eff ? day(r.eff) : '', r.exp ? day(r.exp) : ''].filter(Boolean).join(' → ')));
    [['each occurrence', r.eachOcc], ['aggregate', r.aggregate], ['E.L. each accident', r.wcEach]].forEach(function(x){ if (x[1]) bits.push(x[0] + ' ' + money0(x[1])); });
    if (r.insured) bits.push('insured: ' + esc(r.insured));
    out.push('<div class="gcsm-m" data-gcsm-read="1">' + (r.auto ? '📄 Read automatically' : '📄 Read from the file (not sealed — check it)') + ': ' + bits.join(' · ') + '</div>');
    arr(r.also).forEach(function(a){ if (a && (a.policy || a.exp)) out.push('<div class="gcsm-m">Also on it: ' + esc({ gl: 'General liability', wc: 'Workers\\' comp', auto: 'Auto', umbrella: 'Umbrella' }[a.kind] || 'Other') + (a.insurer ? ' · ' + esc(a.insurer) : '') + (a.policy ? ' · ' + esc(a.policy) : '') + (a.exp ? ' · expires ' + esc(day(a.exp)) : '') + '</div>'); });
  }
  var from = r ? s(r.expFrom) : '';
  if (p.exp && from === 'read') out.push('<div class="gcsm-m" data-gcsm-expfrom="read"><span class="gcsm-c v">expiration read automatically</span></div>');
  else if (p.exp && from === 'typed') out.push('<div class="gcsm-m" data-gcsm-expfrom="typed"><span class="gcsm-c n">expiration typed by sub</span></div>');
  if (!p.exp && (p.expUnknown || (r && !r.exp && (p.kind === 'coi' || (p.kind === 'wc' && !r.exemptKind))))) out.push('<div class="gcsm-m" data-gcsm-expfrom="none" style="color:#92400e">⚠ Expiration not found on the paper — check it</div>');
  return out.join('');
}
function papersHtml(w){
  var M = SM(); if (!M) return '';""")
src = rep(src, """'<div class="gcsm-m">' + esc(from) + (p.at ? ' · ' + esc(day(p.at)) : '') + '</div></td><td>' + esc(p.name || '—') + '</td>""",
"""'<div class="gcsm-m">' + esc(from) + (p.at ? ' · ' + esc(day(p.at)) : '') + '</div>' + readHtml(p) + '</td><td>' + esc(p.name || '—') + '</td>""")

open(path, 'w', encoding='utf-8').write(src)
print('COIREAD: patched')
