#!/usr/bin/env python3
"""patch VISITPORTAL (owner 12/04: "make sure all photos, info etc. from the initial visit auto into customer portals — everything in
there as soon as they open it up").

The server (netlify/functions/portal.js + _lib/visitportal.js) puts the first visit in the customer's portal by itself. This patch
does the two page sides:

  index.html (the CRM)
    1. GrayCo Photos: a job shows the photos of the LEAD it came from (the first visit — filed under the lead's id) and the lead's
       CompanyCam project(s), so the PM sees there exactly what the customer's portal shows and can 🔒 hide one
       ("Hide from customer" on the photo, as before);
    2. 📝 Visit notes: "🔒 Staff only" on the review form — ticked, what we found / the scope lines stay off the customer portal
       (unticked, the default, they show there; the raw note, access notes, materials and prices never do).
  portal.html (the customer's page)
    3. 🏠 Your first visit: the visit date(s), who came (first name + role), what we found and the recommended work — read only.

Nothing here e-mails or texts anyone. Idempotent: each anchor must be found exactly once; run it again and nothing changes.
Usage: python3 tools/patch_VISITPORTAL.py [index.html] [portal.html]"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
INDEX = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
PORTAL = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '..', 'portal.html')
MARK = 'patch VISITPORTAL'


def apply(path, pairs, tag):
    t = open(path, encoding='utf-8').read()
    if MARK in t:
        print('VISITPORTAL (%s): already applied' % tag)
        return
    for old, new in pairs:
        n = t.count(old)
        if n != 1:
            print('VISITPORTAL (%s): anchor found %d times (must be once): %s' % (tag, n, old[:90]))
            sys.exit(1)
    for old, new in pairs:
        t = t.replace(old, new)
    open(path, 'w', encoding='utf-8').write(t)
    print('VISITPORTAL (%s): applied' % tag)


# ── index.html ──
I1 = "var itemsMemo = null, memoKeyP = null, memoKeyL = null, memoSig = '', memoAt = 0;\n"
I1N = ("/* patch VISITPORTAL (owner 12/04): a job's leads — the first visit. Their GrayCo Photos (filed under the lead's id) and CompanyCam\n"
       "   projects show on the job, the same as on the customer's portal (portal.js / _lib/visitportal.js), so a PM can 🔒 hide one there. */\n"
       "function vpIndex(L){ var byId = {}, byP = {}; arr(L).forEach(function(l){ if (!l || !l.id || l.deleted === true) return; byId[String(l.id)] = l; ['projectId', 'pid', 'fromProjectId', 'convertedTo', 'jobId'].forEach(function(k){ var v = s(l[k]); if (v) (byP[v] = byP[v] || []).push(String(l.id)); }); }); return { byId: byId, byP: byP }; }\n"
       "function vpLeadIds(p, ix){ var pid = String(p.id), out = []; ['leadId', 'fromLeadId', 'fromLead', 'convertedFrom'].forEach(function(k){ var v = p[k]; if ((typeof v === 'string' || typeof v === 'number') && s(v) && s(v) !== pid && out.indexOf(s(v)) < 0) out.push(s(v)); }); (ix.byP[pid] || []).forEach(function(id){ if (id !== pid && out.indexOf(id) < 0) out.push(id); }); return out.slice(0, 10); }\n"
       + I1)
I2 = "  var out = [], have = {}, ccHave = {}, fromLead = {};\n"
I2N = "  var out = [], have = {}, ccHave = {}, fromLead = {}, vpIx = vpIndex(Lds);   /* patch VISITPORTAL */\n"
I3 = "    var ccs = ccIdsOf(p), cc = ccs[0] || ''; ccs.forEach(function(x){ ccHave[x] = 1; });\n"
I3N = ("    var vlid = vpLeadIds(p, vpIx), ccs = ccIdsOf(p); vlid.forEach(function(lid){ var vl = vpIx.byId[lid]; if (vl) ccIdsOf(Object.assign({}, vl, { id: '' })).forEach(function(x){ if (ccs.indexOf(x) < 0) ccs.push(x); }); });   /* patch VISITPORTAL: + the lead's CompanyCam projects */\n"
       "    var cc = ccs[0] || ''; ccs.forEach(function(x){ ccHave[x] = 1; });\n")
I4 = "      po: s(p.po || p.autoPO), section: sectionOf(p), status: s(p.status), ccId: cc, ccIds: ccs, created: s(p.createdAt || p.created), raw: p });\n"
I4N = "      po: s(p.po || p.autoPO), section: sectionOf(p), status: s(p.status), ccId: cc, ccIds: ccs, leadIds: vlid, created: s(p.createdAt || p.created), raw: p });   /* patch VISITPORTAL: leadIds */\n"
I5 = "  PH.all().filter(function(r){ return r && r.deleted !== true && r.source !== 'ccflag' && (jobId == null || String(r.jobId) === String(jobId)); })\n"
I5N = ("  var vIds = null; if (jobId != null) { vIds = {}; vIds[String(jobId)] = 1; try { var vit = itemById(jobId); if (vit && vit.kind === 'job') arr(vit.leadIds).forEach(function(x){ vIds[String(x)] = 1; }); } catch (e) {} }   /* patch VISITPORTAL: + the lead's photos (the first visit) */\n"
       "  PH.all().filter(function(r){ return r && r.deleted !== true && r.source !== 'ccflag' && (vIds == null || vIds[String(r.jobId)] === 1); })\n")
I6 = "customerRequests: val('[data-req]') };"
I6N = "customerRequests: val('[data-req]'), staffOnly: !!(box.querySelector('[data-staffonly]') && box.querySelector('[data-staffonly]').checked) };   /* patch VISITPORTAL: 🔒 Staff only */"
I7 = "    '<div class=\"gcx12-row\"><button class=\"gcx12-b g\" data-save>"
I7N = ("    '<div class=\"gcx12-row\"><label><input type=\"checkbox\" data-staffonly> 🔒 Staff only</label><span class=\"gcx12-mut\">Not ticked: “Damage” (what we found) and the scope lines show in the customer’s portal. Your note, access, materials and prices never do.</span></div>' +   /* patch VISITPORTAL */\n"
       + I7)

# ── portal.html ──
P1 = "function home(){\n"
P1N = r"""/* patch VISITPORTAL (owner 12/04: "all photos, info etc. from the initial visit auto into customer portals"): 🏠 Your first visit —
   the visit date(s), who came (first name + role, as the portal shows staff), what we found and the recommended work. Read only;
   the server sends only that (portal.js view.visit — never the raw note, access notes, prices, a sub, an e-mail or a phone). */
function visitCard(){
  var X = V && V.visit; if (!X || (!(X.visits || []).length && !(X.notes || []).length)) return null;
  var es = LANG === 'es';
  var KES = { 'Estimate visit': 'Visita para el presupuesto', 'Site visit': 'Visita al sitio', 'Inspection': 'Inspección', 'Walkthrough': 'Recorrido' };
  var RES = { 'Project Manager': 'Gerente de Proyecto', 'Superintendent': 'Superintendente', 'Estimator': 'Estimador', 'Inspector': 'Inspector', 'Sales': 'Ventas', 'Field team': 'Equipo de campo', 'GrayCo team': 'Equipo de GrayCo' };
  var who = function(l){ return (l || []).filter(function(p){ return p && p.name; }).map(function(p){ return p.name + (p.role ? ' (' + (es ? RES[p.role] || p.role : p.role) + ')' : ''); }).join(', '); };
  var kids = [h('h2', { text: es ? '🏠 Su primera visita' : '🏠 Your first visit' })];
  (X.visits || []).forEach(function(v){
    var w = who(v.who);
    kids.push(h('div', { class: 'line gc-visit', 'data-visit': v.date }, [h('span', null, [h('b', { text: es ? KES[v.kind] || v.kind : v.kind }), w ? h('div', { class: 'muted', text: (es ? 'Vino: ' : 'Who came: ') + w }) : null]),
      h('span', { class: 'muted', style: 'white-space:nowrap', text: dt(v.date) })]));
  });
  (X.notes || []).forEach(function(n){
    var by = n.by && n.by.name ? ' · ' + n.by.name : '';
    if (n.found) { kids.push(h('h3', { style: 'margin:12px 0 4px;font-size:14px', text: (es ? 'Lo que encontramos' : 'What we found') + ' — ' + dt(n.date) + by })); kids.push(h('p', { class: 'gc-visit-found', style: 'white-space:pre-wrap;margin:0 0 6px;line-height:1.5', text: n.found })); }
    if ((n.scope || []).length) {
      kids.push(h('h3', { style: 'margin:12px 0 4px;font-size:14px', text: (es ? 'Trabajo recomendado' : 'Recommended work') + (n.found ? '' : ' — ' + dt(n.date) + by) }));
      n.scope.forEach(function(l){ kids.push(h('div', { class: 'line gc-visit-scope' }, [h('span', { text: l.work }), h('span', { class: 'muted', style: 'white-space:nowrap', text: l.qty !== '' && l.qty != null ? String(l.qty) + (l.unit ? ' ' + l.unit : '') : '' })])); });
    }
  });
  if (!(V.show && V.show.photos === false)) kids.push(h('button', { type: 'button', class: 'btn', style: 'margin-top:10px', on: { click: function(){ go('photos'); } }, text: es ? '📷 Ver las fotos de la visita' : '📷 See the photos from the visit' }));
  return h('section', { class: 'card', id: 'gcVisit' }, kids);
}
function home(){
"""
P2 = "  var ed = edCards();   /* patch PORTALED */\n"
P2N = "  var ed = edCards();   /* patch PORTALED */\n  var vcd = visitCard(); if (vcd) ed = [vcd].concat(ed);   /* patch VISITPORTAL: 🏠 Your first visit */\n"

apply(INDEX, [(I1, I1N), (I2, I2N), (I3, I3N), (I4, I4N), (I5, I5N), (I6, I6N), (I7, I7N)], 'index.html')
apply(PORTAL, [(P1, P1N), (P2, P2N)], 'portal.html')
