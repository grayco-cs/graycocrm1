#!/usr/bin/env python3
"""Patch SUBJOBS (server side): netlify/functions/portal-access.js, portal.js, sub-photos.js, subportal.js, _lib/subinv.js.
- A sub's job list: a row archived on the job (status "Removed" / removedAt) no longer lists the job, even when the sub has a
  published / signed scope there (the papers stay in records). One rule: portal-access.js subOnJob() / rowLive().
- s-sub-preview {subId}: staff (admin, office, PM / APM: by role, never by name) get a 15-minute read-only preview session
  (gc_portal_session kind 'preview'). sessionOf() never accepts it; the p- door runs only the READ actions with it.
- s-cust-preview {projectId}: the same for the CUSTOMER portal (admin, office, PM / APM, the job's estimator). Kind
  'cpreview': only c-jobs / c-msgs (preview: never marks read) run; no sub data is in the customer view.
- s-job-added {projectId, subId}: "You've been added to <job>": once per sub per job, only to a sub who already signed in to
  the portal, never on a Saturday / Sunday (Central), with a line in the sub's own thread. Subs only, never a customer.
Idempotent; each anchor asserted once."""
import sys, os
ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'
MARK = 'patch SUBJOBS'
def patch(rel, pairs):
    p = os.path.join(ROOT, rel); t = open(p, encoding='utf-8').read()
    if MARK in t: print('SUBJOBS:', rel, 'already patched'); return
    for old, new in pairs:
        n = t.count(old); assert n == 1, ('SUBJOBS anchor', rel, n, old[:100]); t = t.replace(old, new)
    open(p, 'w', encoding='utf-8').write(t); print('SUBJOBS:', rel, 'patched')

HELPERS = r"""
/* patch SUBJOBS (owner 12/3: add / remove a sub from a job on the sub's profile): a job's sub row that was taken off ("Remove from
   job") is archived, never deleted: status 'Removed' + removedAt / removedBy. Such a row (or a rejected / declined bid) does not put
   the job in the sub's portal; a scope sent on the job does, unless the sub's only rows on the job are Removed (the signed papers
   stay in records; GrayCo still sees them). */
function rowLive(r){ return !!r && !/reject|declin|^removed/i.test(s(r.status)) && !s(r.removedAt) && r.deleted !== true; }
function rowGone(r){ return !!r && (/^removed/i.test(s(r.status)) || !!s(r.removedAt)); }
function subOnJob(p, sub, scopePids){
  const mine = arr(p && p.subs).filter(function(r){ return rowIsSub(r, sub); });
  if (mine.some(rowLive)) return true;
  if (mine.length && mine.every(rowGone)) return false;
  return !!(scopePids && scopePids.has(s(p && p.id)));
}
/* the read-only previews a staff member opens from the CRM: only these actions run (nothing is signed, sent, uploaded, paid,
   marked read or logged as the sub / customer) */
const PREVIEW_READ = ['p-home', 'p-job', 'p-msgs', 'p-photos', 'p-photo-state', 'p-bidjobs', 'p-score', 'p-avail', 'p-sched', 'p-paper-file', 'p-invoice-pdf'];
const CPREVIEW_READ = ['c-jobs', 'c-msgs'];
const PREVIEW_MIN = 15;
function previewAllowed(action, body){
  if (PREVIEW_READ.indexOf(action) < 0) return false;
  if (action === 'p-sched' && s(body && body.op) && s(body && body.op) !== 'list') return false;
  return true;
}
function cPreviewAllowed(action){ return CPREVIEW_READ.indexOf(action) > -1; }
async function previewOf(token, kind){
  if (!TOKEN_RE.test(s(token))) return null;
  const row = (await dbGet('gc_portal_session', 'select=*&kind=eq.' + (kind || 'preview') + '&id=' + eq(sha(token))))[0];
  if (!row || row.revoked === true || Date.parse(row.expires_at) < Date.now()) return null;
  if ((kind || 'preview') === 'preview') return s(row.sub_id) ? { kind: 'preview', sub_id: s(row.sub_id), id: row.id, preview: true } : null;
  const pids = (Array.isArray(row.links) ? row.links : []).map(String).filter(okId);
  return pids.length ? { kind: 'cpreview', pids: pids, id: row.id, preview: true } : null;
}
/* who may open them: admins, the office, PMs / APMs (and, for a customer, the job's estimator): by role, never by a name in code */
function staffUser(data, who){ return arr(data && data.users).find(function(x){ return x && low(x.email) === low(who && who.email); }) || null; }
function previewRole(data, who){
  if (!who || who.ok === false) return false;
  if (SR().isOfficeOrAdmin(who) || officeUser(data, who)) return true;
  const PE = require('./_lib/people.js');
  if (PE.isPm({ role: who.role, profile: who.profile }) || PE.isApm({ role: who.role, profile: who.profile })) return true;
  const u = staffUser(data, who);
  return !!(u && PE.isActive(u) && (PE.isPm(u) || PE.isApm(u)));
}
function custPreviewRole(data, who, p){
  if (previewRole(data, who)) return true;
  const u = staffUser(data, who); if (!u || !p) return false;
  const PE = require('./_lib/people.js'); if (!PE.isActive(u)) return false;
  const est = /estimat/i.test([u.role, u.profile, u.title].map(s).join(' ')) || /estimat/i.test(s(who.role) + ' ' + s(who.profile));
  const mine = [p.estimator, p.estimatorName, p.salesRep, p.createdBy].map(low).filter(Boolean);
  return est && mine.some(function(n){ return n === low(u.name) || n === low(u.email); });
}
function weekendCT(now){ const d = new Date(now || Date.now()).toLocaleDateString('en-US', { timeZone: 'America/Chicago', weekday: 'short' }); return d === 'Sat' || d === 'Sun'; }
"""

STAFF = r"""  if (action === 's-sub-preview') {   /* patch SUBJOBS: 👁 View their portal (read-only, 15 minutes, staff roles only) */
    if (!previewRole(data, who)) throw Fail(403, 'Only an admin, the office or a PM can view a sub\'s portal.');
    const sid = s(body.subId); if (!okId(sid)) throw Fail(400, 'Pick a sub.');
    const sub = subById(data, sid); if (!sub) throw Fail(404, 'That sub is not in the CRM.');
    const token = newToken(), now = Date.now();
    await dbPost('gc_portal_session', { id: sha(token), kind: 'preview', ident: 'staff preview', sub_id: s(sub.id), links: [], created_at: new Date(now).toISOString(), expires_at: new Date(now + PREVIEW_MIN * 60e3).toISOString(), revoked: false });
    return { ok: true, url: portalBase() + '/#sp=' + token, minutes: PREVIEW_MIN, sub: s(sub.name) };
  }
  if (action === 's-cust-preview') {   /* patch SUBJOBS: 🏠 Customer portal → 👁 View their portal (read-only, 15 minutes) */
    const pid = s(body.projectId); if (!okId(pid)) throw Fail(400, 'Open a job first.');
    const p = liveProjects(data).find(function(x){ return s(x.id) === pid; }); if (!p) throw Fail(404, 'That job is not in the CRM.');
    if (!custPreviewRole(data, who, p)) throw Fail(403, 'Only an admin, the office, a PM or the job\'s estimator can view the customer\'s portal.');
    const token = newToken(), now = Date.now();
    await dbPost('gc_portal_session', { id: sha(token), kind: 'cpreview', ident: 'staff preview', sub_id: null, links: [pid], created_at: new Date(now).toISOString(), expires_at: new Date(now + PREVIEW_MIN * 60e3).toISOString(), revoked: false });
    return { ok: true, url: portalBase() + '/#cp=' + token + '&job=' + encodeURIComponent(pid), minutes: PREVIEW_MIN };
  }
  if (action === 's-job-added') {   /* patch SUBJOBS: one short "You've been added to <job>": subs only, never a customer */
    const sid = s(body.subId), pid = s(body.projectId); if (!okId(sid) || !okId(pid)) throw Fail(400, 'Pick the job and the sub.');
    const sub = subById(data, sid); if (!sub) throw Fail(404, 'That sub is not in the CRM.');
    const p = liveProjects(data).find(function(x){ return s(x.id) === pid; });
    if (!p || !arr(p.subs).some(function(r){ return rowIsSub(r, sub) && rowLive(r); })) return { ok: true, sent: false, skipped: 'not on the job' };
    const to = low(sub.email);
    if (!okEmail(to)) return { ok: true, sent: false, skipped: 'no e-mail' };
    if (weekendCT()) return { ok: true, sent: false, skipped: 'weekend' };
    const l = await subLinkActive(sid);
    const sess = (await dbGet('gc_portal_session', 'select=id&kind=eq.partner&revoked=eq.false&sub_id=' + eq(sid) + '&limit=1'))[0];
    if (!(l && l.last_viewed_at) && !sess) return { ok: true, sent: false, skipped: 'no portal login yet' };
    const TAG = '👷 You were added to this job';
    const had = await dbGet('gc_portal_msg', 'select=id,text&project_id=' + eq(pid) + '&party=eq.' + encodeURIComponent('s:' + sid) + '&side=eq.gc&limit=200');
    if (had.some(function(m){ return s(m.text).indexOf(TAG) === 0; })) return { ok: true, sent: false, skipped: 'already told' };
    const tag = jobTagOf(data, pid) || s(SS().job(p).name);
    await msgInsert(pid, 's:' + sid, 'gc', me, TAG + (tag ? ' — ' + clip(tag, 120) : '') + '.', [], { notify: false });
    const link = await subLinkCreate(sid, sub.name, me);
    const es = lang(sub.lang) === 'es';
    const subj = (es ? 'Lo agregaron a ' : 'You\'ve been added to ') + clip(tag || 'a GrayCo job', 90);
    const res = await require('./_lib/custquiet.js').run('trade', () => sendMail(to, subj, mailHtml(subj, es ? 'GrayCo lo agregó a este trabajo. Ábralo en su portal para ver el alcance, las fechas y los mensajes.' : 'GrayCo added you to this job. Open it in your portal for the scope, dates and messages.', '', { href: linkFor(link.token) + '&job=' + encodeURIComponent(pid), label: es ? 'Abrir el trabajo' : 'Open the job' })));
    return { ok: true, sent: !!(res && res.ok) };
  }
  if (action === 's-link-send') {"""

DOOR = r"""      if (!sess) {   /* patch SUBJOBS: a staff preview (👁 View their portal): read only */
        const pv = await previewOf(gcHeader(event, 'x-portal-session'), 'preview');
        if (pv) {
          if (!previewAllowed(action, body)) return reply(403, { ok: false, preview: true, error: 'This is a preview — only the sub can do this from their own portal.' });
          const ctx = await partnerCtx(pv); ctx.sess = pv; ctx.preview = true; ctx.ip = ipOf(event); ctx.ua = clip(gcHeader(event, 'user-agent'), 200);
          return reply(200, await partnerAction(action, body, ctx));
        }
      }
      if (!sess || sess.kind !== 'partner') { noteBad(ip, 'app'); return notActive(headers, t0); }"""

CDOOR = r"""    if (/^c-/.test(action)) {
      { const cpv = TOKEN_RE.test(s(gcHeader(event, 'x-portal-token'))) ? null : await previewOf(gcHeader(event, 'x-portal-session'), 'cpreview');   /* patch SUBJOBS: the customer preview: read only */
        if (cpv) {
          if (!cPreviewAllowed(action)) return reply(403, { ok: false, preview: true, error: 'This is a preview — only the customer can do this from their own portal.' });
          return reply(200, await customerAction(action, Object.assign({}, body, { preview: true }), cpv.pids, null));
        } }"""

PA = 'netlify/functions/portal-access.js'
patch(PA, [
 ("""    return arr(p.subs).some(function(r){ return rowIsSub(r, sub) && !/reject|declin/i.test(s(r.status)); }) || scopePids.has(s(p.id)) || staffJob(p, sub);   /* patch SUP1099 */""",
  """    return subOnJob(p, sub, scopePids) || staffJob(p, sub);   /* patch SUP1099 · patch SUBJOBS: subOnJob (a Removed row takes the job off) */"""),
 ("""function rowFor(p, sub){ return arr(p.subs).find(function(r){ return rowIsSub(r, sub); }) || {}; }""",
  """function rowFor(p, sub){ return arr(p.subs).find(function(r){ return rowIsSub(r, sub) && rowLive(r); }) || arr(p.subs).find(function(r){ return rowIsSub(r, sub); }) || {}; }   /* patch SUBJOBS: the live row first */""" + HELPERS),
 ("""  if (action === 's-link-send') {""", STAFF),
 ("""      if (!sess || sess.kind !== 'partner') { noteBad(ip, 'app'); return notActive(headers, t0); }""", DOOR),
 ("""    if (/^c-/.test(action)) {\n""", CDOOR + "\n"),
 ("""    return threadOut(p.id, 's:' + sub.id, 'them');""",
  """    return threadOut(p.id, 's:' + sub.id, 'them', ctx.preview === true);   /* patch SUBJOBS: a preview marks nothing read */"""),
 ("""exports._docver = { subDocPick: subDocPick };""",
  """exports._docver = { subDocPick: subDocPick };
exports._subjobs = { rowLive: rowLive, subOnJob: subOnJob, previewAllowed: previewAllowed, cPreviewAllowed: cPreviewAllowed, previewRole: previewRole, custPreviewRole: custPreviewRole, previewOf: function(t, k){ return previewOf(t, k); }, weekendCT: weekendCT, PREVIEW_READ: PREVIEW_READ, CPREVIEW_READ: CPREVIEW_READ };   /* patch SUBJOBS: tests */"""),
])

patch('netlify/functions/sub-photos.js', [
 ("""  return arr(p.subs).some(function(e){ return subMatches(e, sub); }) ? p : null;
}
function jobsOf(data, sub){""",
  """  return arr(p.subs).some(function(e){ return subMatches(e, sub) && !rowGoneSJ(e); }) ? p : null;   /* patch SUBJOBS: a Removed row is not on the job */
}
function rowGoneSJ(e){ return !!e && (/^(removed|rejected|declined)/i.test(String(e.status || '')) || !!e.removedAt); }   /* patch SUBJOBS */
function jobsOf(data, sub){"""),
 ("""(extra.indexOf(String(p.id)) >= 0 || arr(p.subs).some(function(e){ return subMatches(e, sub); })); });""",
  """(extra.indexOf(String(p.id)) >= 0 || arr(p.subs).some(function(e){ return subMatches(e, sub) && !rowGoneSJ(e); })); });"""),
])
patch('netlify/functions/subportal.js', [
 ("""    arr(p.subs).filter(function(x){ return isMine(x.name, x.vendorId || x.subId); }).forEach(function(x){""",
  """    arr(p.subs).filter(function(x){ return isMine(x.name, x.vendorId || x.subId) && !/^removed/i.test(s(x.status)) && !s(x.removedAt); }).forEach(function(x){   /* patch SUBJOBS: a Removed row leaves the list */"""),
])
patch('netlify/functions/_lib/subinv.js', [
 ("""if (arr(p.subs).some(function(x){ return (s(x.subId) && s(x.subId) === s(sub.id)) || sameSub(x.name || x.company, sub.name); })) why[s(p.id)] = 'on the job\\'s sub list'; });""",
  """if (arr(p.subs).some(function(x){ return !/^removed/i.test(s(x.status)) && !s(x.removedAt) && ((s(x.subId) && s(x.subId) === s(sub.id)) || sameSub(x.name || x.company, sub.name)); })) why[s(p.id)] = 'on the job\\'s sub list'; });   /* patch SUBJOBS */"""),
])

# portal.html: the staff previews (#sp=<token> a sub's portal · #cp=<token>&job=<id>&p=1 a customer's portal). This tab only: the
# preview session is answered for gc_portal_s from memory (never written to the browser's storage, never replacing a real sign-in),
# a banner says it is a read-only preview, and the server refuses everything but reading.
PREV_EARLY = r"""<script>/* patch SUBJOBS: a staff preview of a sub's / customer's portal (#sp= / #cp=) — read only, this tab only, nothing stored */
(function(){ try {
  var h = location.hash || '', m = /(?:^#|&)(sp|cp)=([A-Za-z0-9_-]{20,80})(?:&|$)/.exec(h); if (!m) return;
  var P = window.__GC_PREVIEW__ = { kind: m[1] === 'sp' ? 'partner' : 'customer', token: m[2] };
  var keep = { gc_portal_s: 1, gc_portal_t: 1, gc_portal_app: 1, gc_portal_dev: 1, gc_portal_g: 1 };
  var g = Storage.prototype.getItem, st = Storage.prototype.setItem, rm = Storage.prototype.removeItem;
  Storage.prototype.getItem = function(k){ if (this === window.localStorage && keep[k]) return k === 'gc_portal_s' ? P.token : null; return g.apply(this, arguments); };
  Storage.prototype.setItem = function(k){ if (this === window.localStorage && keep[k]) return; return st.apply(this, arguments); };
  Storage.prototype.removeItem = function(k){ if (this === window.localStorage && keep[k]) return; return rm.apply(this, arguments); };
  history.replaceState(null, '', location.pathname + location.search + '#' + h.replace(/^#/, '').split('&').filter(function(x){ return !/^(sp|cp)=/.test(x); }).join('&'));
  document.addEventListener('DOMContentLoaded', function(){
    var b = document.createElement('div'); b.id = 'gcPreviewBar'; b.setAttribute('data-gc-preview', P.kind);
    b.style.cssText = 'position:sticky;top:0;z-index:2147483001;background:#FFF4D6;color:#5B3B00;border-bottom:2px solid #D4A017;padding:8px 12px;font:600 14px system-ui,-apple-system,Arial;text-align:center';
    b.textContent = '👁 Staff preview — exactly what this ' + (P.kind === 'partner' ? 'sub' : 'customer') + ' sees. Read only: nothing can be signed, paid, sent or uploaded from here. Ends in 15 minutes.';
    document.body.insertBefore(b, document.body.firstChild);
    var so = document.getElementById('signOut'); if (so) so.style.display = 'none';
  });
} catch (e) {} })();</script>
"""
patch('portal.html', [
 ("""<script src="/gc-address.js"></script>\n""", """<script src="/gc-address.js"></script>\n""" + PREV_EARLY),
 ("""function boot(){\n""", """function boot(){\nif (window.__GC_PREVIEW__) { session = window.__GC_PREVIEW__.token; token = ''; return route(window.__GC_PREVIEW__.kind); }   /* patch SUBJOBS: a staff preview */\n"""),
])

