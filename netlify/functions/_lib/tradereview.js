/* ============================================================================
   patch SUBTRADES — new typed trades / services / service areas wait for the office.   netlify/functions/_lib/tradereview.js
   Owner 12/9: "Other" typed at sign-up or in My Profile is saved on the sub, but it is NOT a button for everyone until staff decide:
     ✅ Approvals → "New trade typed: X — Map to existing ▾ / Add as new trade / Ignore" (the same for a services tag or a service area
     nobody knows yet).
   Who decides (by role, never a name): the office is the main approver; Owners and executives may also decide. When no office person is
   active today (no active office seat, or every one is off / away today), the item goes to the Owners in their Approvals (route 'owners').
   ONE item per typed value (its comparison form), however many subs typed it — with how many did. Never purged: Ignore keeps the text on
   the sub (just not a button); every decision is logged on the item and in the vocab's log (who, when, what).

   Storage (sp_rows): trade-review/<kind>_<hash>  { id, kind: trade|service|area, value, norm, subs: [{ id, company, at }], count, status:
                        open|mapped|added|ignored, note, review, createdAt, decided: { op, to, by, byName, at }, log: [] }
                      trade-vocab/vocab          the vocab /trades-core.js reads ({ added, aliases, ignored, services, areas, … , log })
   queueFrom(profile)   → the profile's unknown values queued (called after a sign-up / a profile save; never throws)
   vocab(fresh)         → the vocab              list(who) → { items, decided, route, officeActive, may }
   decide(who, body)    → { ok, item, vocab }    body { id, op: 'map'|'add'|'ignore', to: [ids] | id, label, labelEs, group }
   may(who)             → office / Owner / executive
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const T = require('./trades.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function Fail(status, message, code){ const e = new Error(message); e.status = status; if (code) e.code = code; return e; }
function SP(){ return require('../subportal.js')._hub; }
const SB_DEFAULT = 'https://ieeonhpfahmwwecizdut.supabase.co';
function sbUrl(){ return (process.env.SUPABASE_URL || SB_DEFAULT).replace(/\/$/, ''); }
function svc(){ return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
function H(){ const k = svc(); return { apikey: k, Authorization: 'Bearer ' + k }; }
function parse(v){ if (typeof v === 'string' && /^\s*[\[{]/.test(v)) { try { return JSON.parse(v); } catch (e) {} } return v; }
const KINDS = { trade: 'New trade typed', service: 'New services tag typed', area: 'New service area typed' };

let VC = null;
async function vocab(fresh){
  if (!fresh && VC && Date.now() - VC.at < 30000) return VC.v;
  let v = {}; try { const r = await SP().getRow('trade-vocab', 'vocab'); v = (r && r.data) || {}; } catch (e) { v = (VC && VC.v) || {}; }
  VC = { at: Date.now(), v: v };
  return v;
}
function reset(){ VC = null; }
function _vc(){ return VC ? VC.v : {}; }
function idOf(kind, norm){ return kind + '_' + crypto.createHash('sha1').update(norm).digest('hex').slice(0, 16); }
function row(collection, rec){ return { collection: collection, id: s(rec.id), data: rec }; }

/* what in a profile nobody knows yet */
function unknownsOf(p, V){
  const out = [];
  T.canon(arr(p && p.trades), V).items.forEach(function(c){
    if (c.status === 'unknown') out.push({ kind: 'trade', value: c.typed, norm: c.norm });
    else if (c.status === 'nontrade' && c.review) out.push({ kind: 'trade', value: c.typed, norm: c.norm, review: true, note: c.note });
  });
  T.serviceCheck(arr(p && p.services), V).unknown.forEach(function(x){ out.push({ kind: 'service', value: x, norm: T.norm(x) }); });
  T.areaCanon(s(p && p.serviceArea), V).unknown.forEach(function(x){ out.push({ kind: 'area', value: x, norm: T.norm(x) }); });
  return out.filter(function(x){ return x.norm; });
}
async function queueFrom(p){
  try {
    if (!p || !s(p.id)) return 0;
    const V = await vocab(true), want = unknownsOf(p, V);
    if (!want.length) return 0;
    const ids = want.map(function(x){ return idOf(x.kind, x.norm); });
    const have = {}; (await SP().listRows([SP().inList('key', ids.map(function(i){ return 'trade-review/' + i; }))])).forEach(function(r){ have[s(r.id)] = r.data || {}; });
    const now = new Date().toISOString(), rows = [];
    want.forEach(function(x, i){
      const id = ids[i], cur = have[id];
      const it = cur ? Object.assign({}, cur) : { id: id, kind: x.kind, value: x.value.slice(0, 80), norm: x.norm, subs: [], status: 'open', review: !!x.review, note: s(x.note), createdAt: now, log: [] };
      if (it.status !== 'open') return;   /* decided already (the vocab knows it now) */
      if (arr(it.subs).some(function(z){ return s(z.id) === s(p.id); })) return;
      it.subs = arr(it.subs).concat([{ id: s(p.id), company: s(p.company || p.name).slice(0, 120), typed: x.value.slice(0, 80), at: now }]);
      it.count = it.subs.length; it.updatedAt = now;
      rows.push(row('trade-review', it));
    });
    if (rows.length) await SP().upsertRows(rows, 'trade-review');
    return rows.length;
  } catch (e) { console.warn('[tradereview] queue', e && e.message); return 0; }
}

/* ── who ── */
async function people(){ try { return arr(parse(await require('./office-access.js').people())); } catch (e) { return []; } }
async function kv(key){
  try { const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=value&key=eq.' + encodeURIComponent(key), { headers: H() }); if (!r.ok) return null; const rows = await r.json(); return parse(Array.isArray(rows) && rows[0] ? rows[0].value : null); } catch (e) { return null; }
}
function ymdC(){ try { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) { return new Date().toISOString().slice(0, 10); } }
/* an office seat that is active today: gc_staff active + the office rule, and not off (🏖 approved time off / 🤒 sick) or away today */
async function officeActive(){
  let rows = [];
  try { const r = await fetch(sbUrl() + '/rest/v1/gc_staff?select=*', { headers: H() }); if (r.ok) rows = arr(await r.json()); } catch (e) { rows = []; }
  const P = await people(), OA = require('./office-access.js');
  const office = rows.filter(function(x){ return x && x.active !== false && OA.isOfficeRow(x, P, x.email); }).map(function(x){ return low(x.email); });
  if (!office.length) return [];
  const day = ymdC(), off = {};
  const to = await kv('gc_timeoff'); arr(to && to.list || to).forEach(function(r){ if (!r || !r.email) return; const a = s(r.from), b = s(r.to || r.from);
    if ((r.kind === 'sick' || (r.kind === 'off' && r.status === 'approved')) && a && a <= day && day <= b) off[low(r.email)] = 1; });
  const aw = await kv('gc_away'); arr(aw).forEach(function(r){ if (!r || !r.email || r.endedAt) return; const a = s(r.from), b = s(r.to);
    if (a && a <= day && (!b || day <= b)) off[low(r.email)] = 1; });
  return office.filter(function(e){ return !off[e]; });
}
async function rolesOf(who){
  const u = (await people()).find(function(x){ return x && low(x.email) === low(who.email); }) || null;
  return require('./bidform.js').rolesOf(s(who.role), u);
}
async function may(who){
  if (!who || who.ok === false) return { ok: false };
  const SR = require('./staff-role.js');
  if (SR.isAdmin(who)) return { ok: true, as: 'owner' };
  if (who.office === true) return { ok: true, as: 'office' };
  const r = await rolesOf(who);
  if (r.admin) return { ok: true, as: 'owner' };
  if (r.office) return { ok: true, as: 'office' };
  if (r.exec) return { ok: true, as: 'exec' };
  return { ok: false };
}

async function list(who){
  const m = await may(who);
  if (!m.ok) throw Fail(403, 'New trades are decided by the office (or an Owner / executive).');
  const all = (await SP().listRows([SP().eq('collection', 'trade-review')])).map(function(r){ return r.data || {}; });
  const act = await officeActive();
  const route = act.length ? 'office' : 'owners';
  const items = all.filter(function(x){ return x.status === 'open'; }).sort(function(a, b){ return (b.count || 0) - (a.count || 0) || s(a.createdAt).localeCompare(s(b.createdAt)); });
  const decided = all.filter(function(x){ return x.status !== 'open'; }).sort(function(a, b){ return s(b.decided && b.decided.at).localeCompare(s(a.decided && a.decided.at)); }).slice(0, 60);
  /* whose Approvals list shows them: the office's; with no active office, the Owners' (fallback) — anyone who may decide can still open them */
  const mine = m.as === 'office' || (route === 'owners' && m.as === 'owner');
  return { ok: true, items: items, decided: decided, route: route, officeActive: act.length, as: m.as, mine: mine, vocab: await vocab(true),
    groups: T.groups(await vocab()), areaGroups: T.areaGroups(await vocab()) };
}

async function decide(who, body){
  const m = await may(who);
  if (!m.ok) throw Fail(403, 'New trades are decided by the office (or an Owner / executive).');
  const id = s(body && body.id), op = s(body && body.op);
  if (!/^(trade|service|area)_[0-9a-f]{16}$/.test(id)) throw Fail(400, 'Pick an item.');
  if (['map', 'add', 'ignore'].indexOf(op) < 0) throw Fail(400, 'Pick Map, Add or Ignore.');
  const r = await SP().getRow('trade-review', id); if (!r || !r.data) throw Fail(404, 'That item is gone.');
  const it = Object.assign({}, r.data);
  if (it.status !== 'open') return { ok: true, already: true, item: it };
  const V = Object.assign({}, await vocab(true)), now = new Date().toISOString(), k = s(it.norm), kind = s(it.kind);
  const by = { by: low(who.email), byName: s(who.name) || low(who.email), as: m.as, at: now };
  let to = [];
  V.ignored = Object.assign({}, V.ignored || {});
  if (op === 'ignore') V.ignored[kind + '|' + k] = by;
  else if (kind === 'trade') {
    V.aliases = Object.assign({}, V.aliases || {}); V.added = arr(V.added).slice();
    if (op === 'map') {
      to = (Array.isArray(body.to) ? body.to : [body.to]).map(s).filter(function(x){ return T.byId(x, V); });
      if (!to.length) throw Fail(400, 'Pick the trade it means.');
      V.aliases[k] = { ids: to, by: by.by, at: now };
    } else {
      const en = s(body.label || it.value).replace(/\s+/g, ' ').slice(0, 60); if (!en) throw Fail(400, 'Type the trade name.');
      const nid = 'x-' + T.norm(en).replace(/\s+/g, '-').slice(0, 40);
      if (T.byId(nid, V) || T.canonOne(en, V).status === 'master') throw Fail(409, '"' + en + '" is on the list already — use Map instead.');
      const grp = s(body.group) || 'added';
      V.added.push({ id: nid, en: en.charAt(0).toUpperCase() + en.slice(1), es: s(body.labelEs).slice(0, 60), group: grp, by: by.by, at: now });
      V.aliases[k] = { ids: [nid], by: by.by, at: now };
      to = [nid];
    }
  } else if (kind === 'service') {
    if (op === 'map') { const t = s(Array.isArray(body.to) ? body.to[0] : body.to); if (!t) throw Fail(400, 'Pick the tag it means.'); V.serviceAliases = Object.assign({}, V.serviceAliases || {}); V.serviceAliases[k] = t; to = [t]; }
    else { const en = s(body.label || it.value).slice(0, 60); V.services = arr(V.services).concat([en]); to = [en]; }
  } else {
    if (op === 'map') { const t = s(Array.isArray(body.to) ? body.to[0] : body.to); if (!T.areaById(t, V)) throw Fail(400, 'Pick the area it means.'); V.areaAliases = Object.assign({}, V.areaAliases || {}); V.areaAliases[k] = t; to = [t]; }
    else { const en = s(body.label || it.value).slice(0, 60); const nid = 'xa-' + T.norm(en).replace(/\s+/g, '-').slice(0, 40);
      V.areas = arr(V.areas).concat([{ id: nid, en: en, es: s(body.labelEs).slice(0, 60) || en, state: s(body.group) || 'tn', places: T.norm(en), by: by.by, at: now }]); to = [nid]; }
  }
  const entry = Object.assign({ op: op, to: to, item: id, kind: kind, value: s(it.value) }, by);
  V.log = arr(V.log).concat([entry]);
  it.status = op === 'map' ? 'mapped' : op === 'add' ? 'added' : 'ignored';
  it.decided = Object.assign({ op: op, to: to }, by);
  it.log = arr(it.log).concat([entry]);
  await SP().upsertRows([row('trade-vocab', Object.assign({ id: 'vocab' }, V)), row('trade-review', it)], by.by);
  reset();
  return { ok: true, item: it, vocab: V };
}
module.exports = { vocab, reset, _vc, queueFrom, unknownsOf, list, decide, may, officeActive, KINDS };
