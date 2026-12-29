/* ── patch TODOLESS (tools/todotoday_block.js): "important to-dos get shown, routines don't, they are a different little section" (owner 12/28).
   Today = the important rows, at most 10 on screen, the most urgent first (a person waiting, money, a date that is today or late, a missing
   signature, then the rest); several things of one job are one row; more than 10: "10 of n" with Show all. Routine = one closed section by type
   with the counts; it is never in the menu number and never moves up because it got old. ── */
var TODAYN = 10;
var PERSON_ID = /^(portal_(?!sign_|link_|final_|docs_)|portal_docs_|cust_|textin_|appt_|LSACALLBACK|leadmail|stafflead|SMSWHICH|welcome_failed|matreq_|insp_|co_|COPRICE_|LQOFF_|teamjoin_|supq_|DENY|_deny)/i;
var PERSON_T = /fix and resend|\bcall(ed)?\b.*\bback\b|^(☎|📞)|^call\b|missed call|asked|waiting (for|on) (an answer|a reply|you)|wants\b|\breply\b/i;
var RT_ID = /^(ENVDOCS_[RW]_|SUPPLIERBILLS_|AUTOCHECKS_|bankstmt_|supstmt_|mkt_|soc_|maint_month|maint_ref|ccphotos-cap|refpartner_|x10_|heldmail_|mailguard)/i, RT_KIND = /^(datacheck|onesource|qb_home|admin_seed|job_contact|sub_confirm|paid_before|scope_review|daily_plan)$/, RT_ROLL = /^(confirm|cctxn|match-exp|cc-assign|brain|qbconfirm|costreview|lead-miss|prop|info|contract-done|verify|closeout|maint|ar-old-x)$/;
/* routine = the steady work of the office and the CRM's own checks; never something a person wrote, gave or waits for */
function routineOf(g){
  if (!g || g.src === 'grp') return false; if (g.sug) return true; var t = g.rec, r = s(g.roll) || (/^roll\|/.test(s(g.thing)) ? s(g.thing).slice(5) : '');
  if (t && t.supplierAccount) return true;   /* "Supplier accounts to set up: …", made by the CRM */
  if (t) { if (t.self || t._deny || t.reassignedBy || /^(quick|mention|nudge|given)$/.test(s(t.kind)) || g.reassigned) return false; return RT_KIND.test(s(t.kind)) || RT_ID.test(s(t.id)) || (g.store && g.store.n === AT && !g.due && !(g.who || []).length); }
  if (g.src === 'rt' || g.routine || RT_ROLL.test(r)) return true;
  return (g.src === 'otd' || g.src === 'om') && g.cat !== 'appr' && g.prio !== 'high' && !g.due && !/^(contract|ar|bill|draft|final|sub)\|/.test(s(g.thing)) && !/^(submatch|contract|bill|ar-old|subdocs|subappr)$/.test(r);
}
function urg(g){   /* 0 a person waits · 1 money · 2 today / late · 3 a missing signature · 4 the rest */
  if (g.src === 'grp') return g.urg;
  var t = g.rec || {}, id = s(t.id), k = s(t.kind);
  if (g.waiting || g.sug) return 4;
  if (g.src !== 'lead' && (PERSON_ID.test(id) || /^(portal_wait|mention|nudge|gcp_checkin|co_price|portal_signup_match|lsa_check|partner_job)$/.test(k) || t._deny || PERSON_T.test(g.title) || (g.src === 'st' && leadItem(g)))) return 0;
  if (g.cat === 'money' && (g.prio === 'high' || g.dueCls === 'over' || /^(roll\|)?(ar|bill|draft|final)\b/.test(s(g.thing))) && !g.routine) return 1;
  if (g.dueCls === 'over' || g.dueCls === 'today') return 2;
  if (/^(roll\|)?contract(\||$)/.test(s(g.thing)) || /^portal_sign_/.test(id)) return 3;
  return 4;
}
function byUrg(a, b){ return urg(a) - urg(b) || ((a.dueCls === 'over' ? 0 : 1) - (b.dueCls === 'over' ? 0 : 1)) || ({ high: 0, med: 1, low: 2 }[a.prio] - { high: 0, med: 1, low: 2 }[b.prio]) || (s(a.due || '9999') < s(b.due || '9999') ? -1 : s(a.due || '9999') > s(b.due || '9999') ? 1 : 0) || (a.title < b.title ? -1 : a.title > b.title ? 1 : 0); }
function things(l){ return l.reduce(function(n, g){ return n + (g.src === 'grp' ? g.children.length : 1); }, 0); }
/* a To-Do a person gave, wrote or nudged: always its own row (what it is, from whom, a circle to check it off), never inside a closed job row.
   Three or more given on one job are one row, which names them. */
function byPerson(g){ var t = g && g.rec; return !!t && g.src === 'st' && !t.setupTo && (!!t.self || !!t._deny || !!t.reassignedBy || !!g.reassigned || /^(quick|mention|nudge|given)$/.test(s(t.kind))); }
/* → { rows (shown), n (rows of Today), urgent, later, sug, badge } */
function todayOf(items){
  var by = {}, unit = [], rt = [], hand = {}, nud = {};
  arr(items).forEach(function(g){ var t = g && !g.waiting && g.rec; if (t && t.kind === 'nudge' && t.nudgeKind === 'lead') nud['lw:' + s(t.nudgeId)] = 1; if (byPerson(g) && g.pid && !g.waiting) hand[g.pid] = (hand[g.pid] || 0) + 1; });
  arr(items).forEach(function(g){
    if (!g || g.waiting) return; if (nud[g.key]) return;   /* somebody already asked for this lead: one row, not "Lead at risk" too */
    if (routineOf(g) && !g.ring) { rt.push(g); return; }
    if (!g.pid || g.children) { unit.push(g); return; }
    if (byPerson(g)) { if (hand[g.pid] < 3) unit.push(g); else (by[g.pid + '|hand'] = by[g.pid + '|hand'] || []).push(g); return; }
    (by[g.pid] = by[g.pid] || []).push(g);
  });
  Object.keys(by).forEach(function(pid){
    var l = by[pid].sort(byUrg); if (l.length < 2) { unit.push(l[0]); return; }
    var due = l.map(function(x){ return x.due || ''; }).filter(Boolean).sort()[0] || '';
    unit.push({ key: 'grp:' + pid, src: 'grp', pid: s(l[0].pid), children: l, title: l.length + ' things', urg: Math.min.apply(null, l.map(urg)), prio: l.reduce(function(a, x){ return prioMax(a, x.prio); }, 'low'), due: due,
      dueCls: l.some(function(x){ return x.dueCls === 'over'; }) ? 'over' : l.some(function(x){ return x.dueCls === 'today'; }) ? 'today' : due ? l.filter(function(x){ return x.due === due; })[0].dueCls : '', who: [], members: [], cat: l[0].cat, sub: '' });
  });
  unit.sort(byUrg);
  return { today: unit, n: unit.length, routine: rt, badge: unit.filter(function(g){ var l = g.src === 'grp' ? g.children : [g]; return l.some(function(x){ return !leadItem(x) && !msgItem(x) && !(x.vis !== 'company' && x.vis !== 'office' && x.who && x.who.length && !x.mine) && x.cat !== 'appr'; }); }).length };
}
/* the routine section: by type, each closed, with one line of buttons for the whole type */
var RTN = {};
function routineHtml(l){
  var by = {}, ord = []; RTN = {};
  l.forEach(function(g){ var k = g.sug ? 'sug' : s(g.cat) || 'setup'; if (!by[k]) { by[k] = []; ord.push(k); } by[k].push(g); });
  ord.sort(function(a, b){ var o = CAT.map(function(c){ return c[0]; }).concat('sug'); return o.indexOf(a) - o.indexOf(b); });
  return ord.map(function(k){
    var L = by[k], c = CATN[k], id = 't:rt:' + k, btn = function(a, w, cl){ return '<button type="button" class="' + cl + '" data-td2="rall" data-a="' + a + '" data-c="' + k + '">' + w + ' all</button>'; }; RTN[k] = L; if (k === 'sug') id = 't:sug';
    return section(id, k === 'sug' ? '📑 Papers you can send (your choice)' : c ? c[1] + ' ' + c[2] : 'Other', L.length, (L.length > 1 && k !== 'sug' ? '<div class="td2-si td2-all">' + btn('done', 'Done', 'td2-cl') + btn('clr', 'Clear', 'td2-cl') + btn('rm', 'Delete', 'td2-rm') + '</div>' : '') + rows(L, id), true);
  }).join('');
}
function routineAll(k, a){
  var l = arr(RTN[k]); if (!l.length || vasRefuse()) return; if (a === 'clr') return clearRows(l); if (a === 'rm') return removeRows(l);
  complete({ key: 'rtall:' + k, title: l.length + ' routine to-dos', personal: true, children: l.reduce(function(o, g){ return o.concat(g.children || [g]); }, []), sig: '' }, true);
}
function grpHtml(g){
  ITEMS[g.key] = g; var open = !!UI.open[g.key], over = g.children.filter(function(x){ return x.dueCls === 'over'; }).length;
  return '<div class="td2-row td2-grp p-' + g.prio + '" data-k="' + esc(g.key) + '"><span class="td2-car" aria-hidden="true">' + (open ? '▾' : '▸') + '</span><div class="td2-tt" data-td2="subs" role="button" aria-expanded="' + open + '"><span class="td2-ti">' + esc((jobName(g.pid) || 'Job') + ': ' + g.title) + '</span>'
    + '<span class="td2-sub">' + esc(g.children.slice(0, 3).map(function(x){ return x.title; }).join(' · ') + (g.children.length > 3 ? ' · + ' + (g.children.length - 3) + ' more' : '')) + '</span></div>' + (over ? '<span class="td2-due over">' + over + ' late</span>' : g.due ? '<span class="td2-due ' + g.dueCls + '">' + esc(dueLabel(g.due)) + '</span>' : '')
    + '<button type="button" class="td2-act lt" data-td2="subs">' + (open ? 'Close' : 'Open') + '</button>' + rowBtns(g) + '</div>'
    + (open ? '<div class="td2-kids">' + g.children.map(function(x){ return rowHtml(x, 0); }).join('') + '</div>' : '');
}
function rowBtns(g){ return '<button type="button" class="td2-cl" data-td2="clr" title="Clear: comes back in 24 hours">Clear' + many(g) + '</button><button type="button" class="td2-rm" data-td2="rm" title="' + esc(rmLabel(g)) + '">Delete' + many(g) + '</button>'; }
function rowsAsIs(l, id, max){
  var all = !!UI.open['more:' + id], h = (all ? l : l.slice(0, max)).map(function(g){ return g.src === 'grp' ? grpHtml(g) : rowHtml(g, 0); }).join('');
  return h + (l.length > max && !all ? '<button type="button" class="td2-moreRows" data-td2="morerows" data-s="' + esc(id) + '">Show all ' + l.length + ' ›</button>' : '');
}
function todayHtml(st, tail){
  var T = todayOf(st.items), more = T.n > TODAYN && !UI.open['more:t:today'];
  if (!T.n && !T.routine.length) return '<div class="td2-empty">🎉 All caught up.</div>' + tail;
  var h = section('t:today', '🔥 Today', more ? TODAYN + ' of ' + T.n : T.n, T.n ? rowsAsIs(T.today, 't:today', TODAYN) : '<div class="td2-empty sm">Nothing important is waiting.</div>', false);
  if (T.routine.length) h += section('t:later', '🔁 Routine', things(T.routine), routineHtml(T.routine), true);
  return h + tail;
}
/* ── /TODOTODAY ── */
