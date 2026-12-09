// netlify/functions/positions.js — patch POSTEAM: ⚙ Admin → 🧩 Team & positions (docs/POSITIONS-PLAN.md, Phases 4–5).
// Owner (12/9): "We are hiring new people soon … Make sure when we add people we can give them roles — what they get, what texts
// etc. We are growing fast, make sure my CRM has room for us to grow."
//
//   GET  ?action=list      (Owners, Executives; the office reads)  → { ready, me, positions: [...with holders + preview], people, routing, picker, kinds, levels }
//   GET  ?action=history   (Owners, Executives)                     → { audit: [...] }
//   POST { action:'add-person', name, email, cell, title, position, startDate, pay:'hourly'|'salary', extras:{ add:[] } }
//        (Owners; an Executive with the 👥 Team access switch; Owner / Executive positions and per-person extras: Owners only)
//        → { ok, email, tempPassword (shown ONCE), person (the people-list record the page writes), note }
//   POST { action:'assign', email, position, extras }            → give someone a position (the same guards)
//   POST { action:'save', id, title?, caps?, scope?, alerts?, version? } · { action:'reset', id } · { action:'create', title, base, … }
//        · { action:'archive', id, on }                           (Owners; an Executive an Owner gave positions.manage)
//   POST { action:'routing', slot:'bid'|'insurance'|'roofing', mode:'seat'|'spread' }   (Owners)
// Every change is written to gc_position_audit (append-only). Titles only — the data decides, never a name in code.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: every outbound send is checked first */
const ST = () => require('./_lib/positions-store.js');
const T = () => require('./_lib/positions-team.js');
const GC_DEFAULT_ORIGINS = 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com';
function hdr(event, name){ const h = (event && event.headers) || {}; const k = Object.keys(h).find(x => x.toLowerCase() === name); return k ? String(h[k] == null ? '' : h[k]) : ''; }
function cors(event){
  const allowed = (process.env.SITE_ORIGIN || GC_DEFAULT_ORIGINS).split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const origin = hdr(event, 'origin').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
}
function low(v){ return String(v == null ? '' : v).trim().toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }

exports._auth = event => require('./_lib/access.js').staff(event);

async function listOut(actor, who){
  const S = ST(), TT = T(), st = await S.load({ fresh: true }), pp = await S._D.people();
  const staff = arr(pp.staff), users = arr(pp.users);
  const people = staff.filter(r => r && r.email && (r.active !== false || r.mkt_active === true)).map(r => {
    const u = users.find(x => low(x.email) === low(r.email)) || {}, p = S.positionOf(r, users, st);
    return { email: low(r.email), name: String(u.name || r.name || ''), title: String(u.title || u.jobTitle || ''), position: p ? p.id : '', positionTitle: p ? p.title : 'Staff', explicit: !!(p && p.explicit),
      extras: { add: arr(r.cap_add), remove: arr(r.cap_remove) }, startDate: r.start_date || u.hireDate || '', pay: r.pay_kind || u.payType || '' };
  });
  const count = {}; people.forEach(p => { count[p.position] = (count[p.position] || 0) + 1; });
  const positions = TT.list(st.cfg).map(p => Object.assign({}, p, { holders: count[p.id] || 0, version: st.versions[p.id] || 0, preview: TT.preview(p) }));
  return { ok: true, ready: st.ready, routing: st.routing, positions, people, picker: TT.PICKER, kinds: TT.ALERT_KINDS, levels: TT.LEVELS, routingInfo: TT.ROUTING,
    me: { email: actor.email, owner: actor.owner, exec: actor.exec, canManage: TT.mayManage(actor), canAdd: actor.owner || (actor.exec && !!(actor.grants && actor.grants.team)), office: !!(who && who.office), positionId: actor.positionId, caps: actor.caps } };
}

exports.handler = async function(event){
  const headers = Object.assign(cors(event), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  const J = (code, body) => ({ statusCode: code, headers, body: JSON.stringify(body) });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  const who = await exports._auth(event);
  if (!who || !who.ok) return J((who && who.statusCode) || 401, { ok: false, error: (who && who.error) || 'Sign in first.' });
  const S = ST(), actor = await S.actorOf(who);
  if (!actor) return J(401, { ok: false, error: 'Sign in first.' });
  const officeRead = !!who.office;
  const q = event.queryStringParameters || {};
  try {
    if (event.httpMethod === 'GET') {
      if (!(actor.owner || actor.exec || officeRead)) return J(403, { ok: false, error: 'Team & positions is for the Owners and Executives.' });
      if ((q.action || 'list') === 'list') return J(200, await listOut(actor, who));
      if (q.action === 'history') { if (!(actor.owner || actor.exec)) return J(403, { ok: false, error: 'Owners and Executives only.' }); return J(200, { ok: true, audit: await S.history(q.n) }); }
      return J(400, { ok: false, error: 'Unknown action.' });
    }
    if (event.httpMethod !== 'POST') return J(405, { ok: false, error: 'Method not allowed' });
    let b; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Invalid JSON' }); }
    let r;
    if (b.action === 'add-person') r = await S.addPerson(actor, b);
    else if (b.action === 'assign') r = await S.assign(actor, b.email, b.position, b.extras);
    else if (b.action === 'save') r = await S.save(actor, b.id, b);
    else if (b.action === 'reset') r = await S.reset(actor, b.id);
    else if (b.action === 'create') r = await S.create(actor, b);
    else if (b.action === 'archive') r = await S.archive(actor, b.id, b.on);
    else if (b.action === 'routing') r = await S.setRouting(actor, b.slot, b.mode);
    else return J(400, { ok: false, error: 'Unknown action.' });
    return J(r.ok ? 200 : (r.status || 400), r);
  } catch (e) {
    return J(500, { ok: false, error: String(e && e.message || e).slice(0, 200) });
  }
};
