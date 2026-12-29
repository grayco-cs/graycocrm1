/* ── patch TODOLESS (tools/todotoday_block.js): "Today" = at most 10 rows, the most urgent first (a person waiting, money, a date that
   is today or late, a missing signature on a job in work, then the rest); several things of one job are one row; the rest is in one
   closed "Later (n)". More than 10 urgent ones: "10 of n" with Show all. The menu number counts Today. ── */
var TODAYN = 10;
var PERSON_ID = /^(portal_(?!sign_|link_|final_|docs_)|portal_docs_|cust_|textin_|appt_|LSACALLBACK|leadmail|stafflead|SMSWHICH|welcome_failed|matreq_|insp_|co_|COPRICE_|LQOFF_|teamjoin_|supq_|DENY|_deny)/i;
var PERSON_T = /fix and resend|\bcall(ed)?\b.*\bback\b|^(☎|📞)|^call\b|missed call|asked|waiting (for|on) (an answer|a reply|you)|wants\b|\breply\b/i;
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
/* → { rows (shown), n (rows of Today), urgent, later, sug, badge } */
function todayOf(items){
  var by = {}, unit = [], sug = [];
  arr(items).forEach(function(g){
    if (!g || g.waiting) return; if (g.sug && !g.ring) { sug.push(g); return; }
    if (!g.pid || g.children) { unit.push(g); return; }
    (by[g.pid] = by[g.pid] || []).push(g);
  });
  Object.keys(by).forEach(function(pid){
    var l = by[pid].sort(byUrg); if (l.length < 2) { unit.push(l[0]); return; }
    var due = l.map(function(x){ return x.due || ''; }).filter(Boolean).sort()[0] || '';
    unit.push({ key: 'grp:' + pid, src: 'grp', pid: pid, children: l, title: l.length + ' things', urg: Math.min.apply(null, l.map(urg)), prio: l.reduce(function(a, x){ return prioMax(a, x.prio); }, 'low'), due: due,
      dueCls: l.some(function(x){ return x.dueCls === 'over'; }) ? 'over' : l.some(function(x){ return x.dueCls === 'today'; }) ? 'today' : due ? l.filter(function(x){ return x.due === due; })[0].dueCls : '', who: [], members: [], cat: l[0].cat, sub: '' });
  });
  unit.sort(byUrg);
  var urgent = unit.filter(function(g){ return urg(g) < 4; }), n = Math.max(urgent.length, Math.min(TODAYN, unit.length));
  var own = function(g){ var l = g.src === 'grp' ? g.children : [g]; return l.some(function(x){ return !leadItem(x) && !msgItem(x) && !(x.vis !== 'company' && x.who && x.who.length && !x.mine) && x.cat !== 'appr'; }); };
  return { today: unit.slice(0, n), n: n, urgent: urgent.length, later: unit.slice(n), sug: sug, badge: unit.slice(0, n).filter(own).length };
}
function grpHtml(g){
  ITEMS[g.key] = g; var open = !!UI.open[g.key], over = g.children.filter(function(x){ return x.dueCls === 'over'; }).length;
  return '<div class="td2-row td2-grp p-' + g.prio + '" data-k="' + esc(g.key) + '"><span class="td2-car" aria-hidden="true">' + (open ? '▾' : '▸') + '</span><div class="td2-tt" data-td2="subs" role="button" aria-expanded="' + open + '"><span class="td2-ti">' + esc((jobName(g.pid) || 'Job') + ': ' + g.title) + '</span>'
    + '<span class="td2-sub">' + esc(g.children.slice(0, 3).map(function(x){ return x.title; }).join(' · ')) + '</span></div>' + (over ? '<span class="td2-due over">' + over + ' late</span>' : g.due ? '<span class="td2-due ' + g.dueCls + '">' + esc(dueLabel(g.due)) + '</span>' : '')
    + '<button type="button" class="td2-act lt" data-td2="subs">' + (open ? 'Close' : 'Open') + '</button>' + rowBtns(g) + '</div>'
    + (open ? '<div class="td2-kids">' + g.children.map(function(x){ return rowHtml(x, 0); }).join('') + '</div>' : '');
}
function rowBtns(g){ return '<button type="button" class="td2-cl" data-td2="clr" title="Clear: comes back in 24 hours">Clear' + many(g) + '</button><button type="button" class="td2-rm" data-td2="rm" title="' + esc(rmLabel(g)) + '">Delete' + many(g) + '</button>'; }
function rowsAsIs(l, id, max){
  var all = !!UI.open['more:' + id], h = (all ? l : l.slice(0, max)).map(function(g){ return g.src === 'grp' ? grpHtml(g) : rowHtml(g, 0); }).join('');
  return h + (l.length > max && !all ? '<button type="button" class="td2-moreRows" data-td2="morerows" data-s="' + esc(id) + '">Show all ' + l.length + ' ›</button>' : '');
}
function todayHtml(st, tail){
  var T = todayOf(st.items), all = !!UI.open['more:t:today'], more = T.n > TODAYN && !all;
  if (!T.n && !T.sug.length) return '<div class="td2-empty">🎉 All caught up.</div>' + tail;
  var h = section('t:today', '🔥 Today', more ? TODAYN + ' of ' + T.n : T.n, T.n ? rowsAsIs(T.today, 't:today', TODAYN) : '<div class="td2-empty sm">Nothing for today.</div>', false);
  if (T.later.length) h += section('t:later', 'Later', things(T.later), rowsAsIs(T.later, 't:later', 25), true);
  if (T.sug.length) h += section('t:sug', 'Papers you can send (your choice)', T.sug.length, rows(T.sug, 't:sug'), true);
  return h + tail;
}
/* ── /TODOTODAY ── */
