/* ── patch TODOMINE (tools/todomine_block.js; owner 12/28: "i should only have my jobs, pms have their own jobs") ──
   Worked out when the list is drawn, nothing saved is changed, nothing is sent. A To-Do on a job is its PM's: on his list, not on another
   PM's and not on an Admin's (👥 Team shows it to the Admin, by PM with the number). It stays with the office / Admins when the job has no PM, or
   the PM is gone, switched off or has no sign-in; when an Admin must decide it; when it came up to them because the PM did not answer; when a
   person wrote it or gave it by hand. Money on a job (invoice it, overdue, draft) is the office's work: on the office's list, and on an Admin's only
   for his own jobs — or for every job when nobody works in the office. */
var OWN = {}, OWNAT = 0;
function pmOf(pid){   /* the key of the job's PM who can sign in, else '' */
  if (Date.now() - OWNAT > 1500) { OWN = {}; OWNAT = Date.now(); } if (OWN[pid] != null) return OWN[pid];
  var p = proj(pid), n = p && low(p.pm || p.projectManager), u = n ? users().filter(function(x){ return x && (low(x.email) === n || low(x.name) === n); })[0] : null;
  var ok = u && s(u.email) && u.active !== false && !u.departed && !u.tombstoned && u.noLogin !== true && !/disabled|inactive|terminated|offboarded|former/i.test(s(u.status));
  return OWN[pid] = ok ? low(u.email) : '';
}
function officeThere(){ return users().some(function(u){ return u && s(u.email) && u.active !== false && !u.departed && !u.tombstoned && !/disabled|inactive|terminated/i.test(s(u.status)) && /office/i.test(s(u.role)); }); }
var STAY_ID = /^EPAHUD_ESC_|_esc_|^appr_|^portal_wait|^DENY|^maint_|^lsa|^LSA|^mkt_|^portalpay|^autopay|^bankstmt|^supstmt/i, STAY_KIND = /^(no_pm|job_contact|job_done|sub_confirm|paid_before|partner_job|lsa_check|lsa_dispute|datacheck|onesource|qb_home|payopts_reported|portal_signup_match|portal_wait|mention|nudge|given|quick|admin_seed|daily_plan)$/;
function ownerOf(g){   /* 'pm:<key>' · 'office' · '' = as it is */
  if (!g || g.reassigned || g.waiting || !g.pid || g.children || g.src === 'wait' || g.src === 'rt' || g.src === 'ext' || g.src === 'lead' || !/^(company|both)$/.test(s(g.vis)) || arr(g.who).length) return '';
  var t = g.rec, k = pmOf(g.pid); if (!k) return '';
  if (g.cat === 'appr' || g.cat === 'setup' || g.cat === 'personal') return '';
  if (t) {
    if (g.store && g.store.n === AT) return '';
    if (t._deny || t.self || t.reassignedBy || STAY_ID.test(s(t.id)) || STAY_KIND.test(s(t.kind)) || /office|owner|admin/i.test(s(t.assignee))) return '';
    if (t.addedBy && person(t.addedBy) && users().some(function(u){ return u && (low(u.name) === low(t.addedBy) || low(u.email) === low(t.addedBy)); })) return '';   /* a person wrote it for the office */
  }
  if (g.cat === 'money' || (g.src === 'otd' && g.roll === 'prop') || (!t && g.roll === 'prop')) return 'office';
  if (!t && !/^(contract|info)\|/.test(s(g.thing))) return 'office';   /* the CRM works these out for the office only: a PM's computer does not have them */
  return 'pm:' + k;
}
function ownIt(g, me){
  var o = ownerOf(g); if (!o) return;
  if (o === 'office') { if (!isOffice() && pmOf(g.pid) !== me && isCompany() && officeThere()) { g.vis = 'office'; g.own = 'office'; } return; }
  g.own = o.slice(3); g.vis = 'who'; g.who = [g.own]; g.personal = false;
}
/* what the company's computers work out for every job, for the person's own jobs: a missing signed contract, no phone and e-mail */
function srcMine(out){
  if (isCompany()) return; var me = myKey(), docs = arr(crm().projectDocs);
  projects().forEach(function(p){
    if (!p || !p.id || pmOf(p.id) !== me) return; var L = W._gcTodoLess; if (L && !L.isActive(p)) return;
    var st = low(p.status), live = ['active', 'approved', 'completed', 'on_hold'].indexOf(st) >= 0, over = false; try { over = !!(W._gcContractOverridden && W._gcContractOverridden(p.id)); } catch (e) {}
    var has = docs.some(function(d){ return d && d.pid === p.id && low(d.cat || d.type) === 'contract'; });
    if ((live && low(p.contractStatus) !== 'signed') || (!has && !over)) out.push(item({ key: 'mine:contract:' + p.id, src: 'tab', thing: 'contract|' + p.id, cat: 'jobs', pid: s(p.id), title: 'Upload the signed contract', sub: '', act: { l: '📄 Upload', f: function(){ if (!call('_navToJobDocs', p.id)) call('_navToJob', p.id); } } }));
    if (!(p.clientPhone || p.customerPhone || p.phone) && !(p.clientEmail || p.customerEmail)) { var a = actJob(p.id); a.l = 'Fill in'; out.push(item({ key: 'mine:info:' + p.id, src: 'tab', thing: 'info|' + p.id, cat: 'cust', pid: s(p.id), title: 'Missing customer phone / email: ' + s(p.name), prio: 'low', act: a })); }
  });
}
/* ── /TODOMINE ── */
