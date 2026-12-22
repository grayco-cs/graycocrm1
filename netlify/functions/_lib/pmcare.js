/* ── GrayCo — 🏢 PROPERTY CARE: 🎨 colors & options per complex, 🧰 who maintains it, 🚨 emergencies (patch PMCARE) ──────────
   Owner 12/22: "apartment portal … roof colors, paint colors and specific options for each apartment complex … easy to use.
   Everything in the portal is automatically entered into the system: work = a lead; an emergency = we get an emergency text and the
   person we need to reach is e-mailed; HVAC, plumbing or roofing … auto assign emergency texts to the subs that are doing these
   projects as maintenance tech, or if it's our own maintenance techs then it will alert them."

   1. 🎨 SPECS — on the property in the manager's profile (gc_kv gc_pm_profiles → properties[].specs): lines { id, label, value, photo }.
      The manager fills them in the portal, staff on the CRM's 🏢 card. They ride along on every request (the ✅ card + the lead's notes).
   2. 🧰 CONTACTS — STAFF ONLY, never in any portal answer: profile.maint = { '*': { hvac: {kind:'sub'|'staff', id}, … }, <propId>: … }.
      '*' = every property of this manager; a property's own pick wins. Set by an admin, the office or a PM (by role). A licensed trade
      (HVAC, Electrical) needs the sub's license on file first — the AWARD rule (LICAWARD).
   3. 🚨 EMERGENCY — the manager's own 🚨 button (pm.type 'emergency'; never words in a form): the lead (emergency), GrayCo's emergency
      chain (emergladder: emergPortal is a vetted source, owner 12/22) AND the property's contact for that trade gets a text + an e-mail
      at once, any hour, with a link to one page (pm-emerg.js): ✅ On my way / ❌ Can't go. "On my way" stops GrayCo's chain; the office
      and the PM hear it either way. Off with ⚡ "Emergency line".
      A SUB sees the address, building, unit and what is wrong — never the customer's / manager's / complex's name, phone or e-mail.
      The MANAGER sees "GrayCo is alerted" / "Help is on the way" — never who.
   Store: gc_kv gc_pm_emerg — one row per emergency { id (= the request's), tok, leadId, cid, propId, trade, to, sent, answer, … }.
   ────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
'use strict';
const crypto = require('crypto');
const KEY = 'gc_pm_emerg', KEEP = 2000, LINK_DAYS = 7, MAX_SPECS = 40, REPEAT_MS = 10 * 60e3;
const EMERGENCY_LINE = '(901) 582-8255';
const TRADES = {
  /* patch ASAPONLY (owner 12/22): asap = GrayCo is texted / called any hour; the rest = 24–48 hours: a lead + the property's own person, no emergency texts to us.
     use = whose contact is used when this one has none of its own */
  water: { label: 'Water damage or big leak', icon: '💧', es: 'Daño por agua o fuga grande', trade: '', work: 'restoration', asap: true, use: 'plumbing' },
  tarp: { label: 'Roof leak, needs a tarp', icon: '🏠', es: 'Gotera, necesita lona', trade: '', work: 'roofing', asap: true, use: 'roof' },
  tree: { label: 'Tree damage', icon: '🌳', es: 'Daño por árbol', trade: '', work: 'roofing', asap: true, use: 'roof' },
  fire: { label: 'Fire damage', icon: '🔥', es: 'Daño por fuego', trade: '', work: 'restoration', asap: true, use: 'water' },
  hvac: { label: 'Heating & air', icon: '❄️', es: 'Aire / calefacción', trade: 'HVAC', work: 'commaint' },
  plumbing: { label: 'Plumbing', icon: '🚰', es: 'Plomería', trade: 'Plumbing', work: 'commaint' },
  roof: { label: 'Roof repair', icon: '🔨', es: 'Reparación de techo', trade: 'Roofing', work: 'roofing' },
  electrical: { label: 'Electrical', icon: '⚡', es: 'Electricidad', trade: 'Electrical', work: 'commaint' },
  /* patch SVCCALL (owner 12/22: "we should do more for a service call of all kinds"): every repair a complex calls about */
  paint: { label: 'Drywall & paint', icon: '🎨', es: 'Tablaroca y pintura', trade: '', work: 'commaint', use: 'other' },
  doors: { label: 'Doors, windows & locks', icon: '🚪', es: 'Puertas, ventanas y cerraduras', trade: '', work: 'commaint', use: 'other' },
  floor: { label: 'Flooring', icon: '🧱', es: 'Pisos', trade: '', work: 'commaint', use: 'other' },
  carpentry: { label: 'Carpentry, stairs & decks', icon: '🪚', es: 'Carpintería, escaleras y terrazas', trade: '', work: 'commaint', use: 'other' },
  gutter: { label: 'Gutters & siding', icon: '🌧', es: 'Canaletas y revestimiento', trade: '', work: 'commaint', use: 'roof' },
  appliance: { label: 'Appliances', icon: '🧊', es: 'Electrodomésticos', trade: '', work: 'commaint', use: 'other' },
  fence: { label: 'Fence & gates', icon: '🚧', es: 'Cercas y portones', trade: '', work: 'commaint', use: 'other' },
  concrete: { label: 'Concrete & parking lot', icon: '🅿️', es: 'Concreto y estacionamiento', trade: '', work: 'commaint', use: 'other' },
  cleanup: { label: 'Cleanup & haul-off', icon: '🗑', es: 'Limpieza y retiro de basura', trade: '', work: 'commaint', use: 'other' },
  other: { label: 'Something else', icon: '🛠', es: 'Otra cosa', trade: '', work: 'commaint' }
};
/* how soon, for a service call (their pick; none = 24–48 hours) */
const WHEN = { '': { t: 'Within 24 to 48 hours', sms: '24-48 hours', es: '24-48 horas' }, week: { t: 'This week', sms: 'this week', es: 'esta semana' }, any: { t: 'When we can schedule it', sms: 'to schedule', es: 'para programar' } };
function whenOf(v){ return WHEN[s(v)] ? s(v) : ''; }
/* the lines every complex starts with (empty until filled); anything else = "＋ Add another" */
const SPECS = { roof: 'Roof color & brand', ext_body: 'Outside paint: walls', ext_trim: 'Outside paint: trim', ext_door: 'Front doors', int_wall: 'Inside paint: walls', int_trim: 'Inside paint: trim & doors',
  floor: 'Flooring', carpet: 'Carpet', counter: 'Countertops & cabinets', fixture: 'Faucets, lights & hardware', appliance: 'Appliances', blinds: 'Blinds' };

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ const t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function line(v, n){ return clip(s(v).replace(/[\u0000-\u001F\u007F<>]/g, ' ').replace(/\s+/g, ' '), n); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function d10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d.length === 10 ? d : ''; }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function okId(v){ return /^[A-Za-z0-9_-]{1,40}$/.test(s(v)); }
function nowIso(){ return new Date(Date.now()).toISOString(); }
function hex(n){ return crypto.randomBytes(n).toString('hex'); }
function core(){ return require('../portal.js')._core; }
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }

/* ── 🎨 specs ─────────────────────────────────────────────────────────────────────────────────────────────── */
/* the photo is kept from what is saved (a page can never name a file) */
function cleanSpecs(list, prev){
  const old = {}; arr(prev).forEach(function(x){ old[s(x.id)] = x; });
  const seen = {};
  return arr(list).slice(0, MAX_SPECS).map(function(x){
    if (!x || typeof x !== 'object') return null;
    const id = okId(x.id) ? s(x.id) : 'c' + hex(4); if (seen[id]) return null; seen[id] = 1;
    const label = SPECS[id] || line(x.label, 60), value = line(x.value, 200), photo = x.noPhoto === true ? null : (old[id] && old[id].photo) || null;
    if (!label || (!value && !photo && x.keep !== true)) return null;
    const o = { id: id, label: label, value: value }; if (photo) o.photo = photo; return o;
  }).filter(Boolean);
}
/* what a page gets: a signed link, never the file's path */
async function specsOut(list){
  const refs = arr(list).map(function(x){ return x.photo && x.photo.ref; }).filter(Boolean);
  const signed = refs.length ? await require('./portalreq.js').signRefs(refs) : {};
  return arr(list).map(function(x){ return { id: s(x.id), label: s(x.label), value: s(x.value), photo: x.photo ? (signed[x.photo.ref] || '') : '', hasPhoto: !!x.photo }; });
}
async function editSpecs(cid, propId, by, fn){
  let out = null;
  const r = await core().kvListUpdate(require('./propmgr.js').PROF_KEY, function(l){
    const rec = l.find(function(x){ return x && s(x.cid) === s(cid) && !x.archived; }), p = rec && arr(rec.properties).find(function(x){ return s(x.id) === s(propId); });
    if (!p) { out = null; return null; }
    const next = fn(arr(p.specs)); if (!next) return null;
    p.specs = next; p.specsAt = nowIso(); p.specsBy = clip(by, 80); out = next; const st = p.specsAt;
    return { list: l, check: function(l2){ return l2.some(function(x){ return x && s(x.cid) === s(cid) && arr(x.properties).some(function(y){ return s(y.id) === s(propId) && y.specsAt === st; }); }); } };
  });
  return r && r.ok ? out : null;
}
async function saveSpecs(cid, propId, specs, by){ return editSpecs(cid, propId, by, function(old){ return cleanSpecs(specs, old); }); }
async function saveSpecPhoto(cid, propId, id, label, file, by){
  const st = await require('./portalreq.js').storeFile(file); if (!st.file) return { error: st.error };
  if (st.file.type === 'application/pdf') return { error: 'Send a photo (JPG, PNG, HEIC).' };
  const l = await editSpecs(cid, propId, by, function(old){
    const next = old.map(function(x){ return Object.assign({}, x); }); let x = next.find(function(y){ return s(y.id) === s(id); });
    if (!x) { const lb = SPECS[id] || line(label, 60); if (!okId(id) || !lb || next.length >= MAX_SPECS) return null; x = { id: s(id), label: lb, value: '' }; next.push(x); }
    x.photo = Object.assign({ at: nowIso() }, st.file); return next;
  });
  return l ? { specs: l } : { error: 'We could not save that photo just now — try again.' };
}
function propOf(profile, propId){ return arr(profile && profile.properties).find(function(p){ return s(p.id) === s(propId); }) || null; }
/* one line for staff: "Roof color & brand: Weathered Wood · Inside paint: walls: …" */
function specLine(profile, propId, n){ const p = propOf(profile, propId); return p ? clip(arr(p.specs).filter(function(x){ return s(x.value); }).map(function(x){ return x.label + ': ' + x.value; }).join(' · '), n || 900) : ''; }

/* ── 🧰 the maintenance contacts (staff only) ─────────────────────────────────────────────────────────────── */
function maySet(who, role){ try { if (require('./staff-role.js').isAdmin(who)) return true; } catch (e) {} const r = low(role) + ' ' + low(who && who.role); return /admin|owner|office|project manager|\bpm\b/.test(r) && !/assistant project manager|\bapm\b/.test(r); }
async function people(){
  const kv = await core().kvRead(['subs', 'vendors', 'users']); const seen = {};
  const subs = arr(kv.subs).concat(arr(kv.vendors)).filter(function(x){ const id = s(x && x.id); if (!id || seen[id]) return false; seen[id] = 1; return x.deleted !== true && !x.archived && !x.archivedAt && x.isCustomer !== true && x.active !== false; });
  let act = function(u){ return u.active !== false; }; try { act = require('./people.js').isActive; } catch (e) {}
  return { subs: subs, users: arr(kv.users).filter(function(u){ return u && u.deleted !== true && okEmail(u.email) && act(u); }) };
}
function tradesOf(x){ return arr(x.trades).concat([x.trade, x.specialty]).map(function(t){ return t && typeof t === 'object' ? s(t.label || t.name) : s(t); }).filter(Boolean); }
function subName(x){ return s(x.company || x.name || x.contact); }
function subPhone(x){ return d10(x.emergencyPhone) || d10(x.cell) || d10(x.mobile) || d10(x.phone); }
function staffPhone(u){ try { return d10(require('./staffphone.js').of(u)); } catch (e) { return d10(u.phone); } }
/* the pick lists: subs (the trade's own first is the page's job) and our own people */
async function options(){
  const P = await people();
  return { subs: P.subs.map(function(x){ return { id: s(x.id), name: subName(x), trades: tradesOf(x).slice(0, 6), phone: !!subPhone(x), email: okEmail(x.email) }; }).filter(function(x){ return x.name; }).sort(function(a, b){ return a.name.localeCompare(b.name); }),
    staff: P.users.map(function(u){ return { id: low(u.email), name: s(u.name) || low(u.email), role: s(u.role || u.title), phone: !!staffPhone(u) }; }).sort(function(a, b){ return a.name.localeCompare(b.name); }) };
}
/* a licensed trade with no license on file → its name ('' = fine) */
async function licMissing(sub, tradeKey){
  const t = TRADES[tradeKey] && TRADES[tradeKey].trade; if (!t || tradeKey === 'plumbing') return '';   /* service & repair plumbing needs none (TRADELIC) */
  try {
    const TC = require('./trades.js'); let V = {}; try { V = await require('./tradereview.js').vocab(); } catch (e) { V = {}; }
    const want = TC.split([t]); if (!TC.licNeed(want, V).length) return '';
    let u = {}, items = [];   /* the papers the sub uploaded on the bid site count too, as at the award */
    try { const SP = require('../subportal.js')._hub; u = arr((await SP.listRows([SP.eq('collection', 'users')])).map(function(r){ return Object.assign({ id: r.id }, r.data || {}); })).find(function(x){ return low(x.email) && low(x.email) === low(sub.email); }) || {};
      if (u.id) { const d = await SP.getRow('subdocs', s(u.id)); items = arr(d && d.data && d.data.items); } } catch (e) {}
    const miss = TC.licMissing(want, { files: arr(sub.files), license: sub.license, licenseNumbers: sub.licenseNumbers, licenseExp: sub.licenseExp, licExpiration: sub.licExpiration, papersCrm: arr(u.papersCrm), items: items }, undefined, V);
    return miss.length ? TC.licLabel(miss, 'en', V) : '';
  } catch (e) { return ''; }
}
/* save one scope's picks: { hvac: 'sub:<id>' | 'staff:<email>' | '' , … } → { ok, maint } | { error } */
async function saveMaint(cid, scope, picks, by, seedRec){
  const P = await people(), clean = {};
  for (const k of Object.keys(TRADES)) {
    const v = s(obj(picks)[k]); if (!v) continue;
    const m = /^(sub|staff):(.+)$/.exec(v); if (!m) return { error: 'Pick from the list.' };
    if (m[1] === 'sub') {
      const x = P.subs.find(function(y){ return s(y.id) === m[2]; }); if (!x) return { error: 'That sub is not on the sub list.' };
      if (!subPhone(x) && !okEmail(x.email)) return { error: subName(x) + ' has no phone or e-mail on file. Add one on the sub first.' };
      let bl = false; try { bl = await require('./subblock.js').isBlocked(x.email); } catch (e) {} if (bl) return { error: subName(x) + ' is blocked.' };
      const lic = await licMissing(x, k); if (lic) return { error: 'No license on file for ' + lic + ' — ' + subName(x) + ' cannot be set until the state license (number + file) is on file.' };
      clean[k] = { kind: 'sub', id: s(x.id) };
    } else {
      const u = P.users.find(function(y){ return low(y.email) === low(m[2]); }); if (!u) return { error: 'That person is not on the team.' };
      if (!staffPhone(u)) return { error: (s(u.name) || 'That person') + ' has no cell number on file. Add it in the team list first.' };
      clean[k] = { kind: 'staff', id: low(u.email) };
    }
  }
  let ok = null;
  const r = await core().kvListUpdate(require('./propmgr.js').PROF_KEY, function(l){
    let rec = l.find(function(x){ return x && s(x.cid) === s(cid) && !x.archived; });
    if (!rec) { rec = Object.assign({}, seedRec, { cid: s(cid), createdAt: nowIso() }); l.push(rec); }
    if (scope !== '*' && !propOf(rec, scope)) { ok = null; return null; }
    rec.maint = Object.assign({}, obj(rec.maint)); rec.maint[scope] = clean; rec.maintAt = nowIso(); rec.maintBy = clip(by, 80); ok = rec.maint; const st = rec.maintAt;
    return { list: l, check: function(l2){ return l2.some(function(x){ return x && s(x.cid) === s(cid) && x.maintAt === st; }); } };
  });
  return r && r.ok && ok ? { ok: true, maint: ok } : { error: 'Could not save — try again.' };
}
function pickOf(profile, propId, trade){ const m = obj(profile && profile.maint); for (let t = trade, i = 0; t && i < 3; t = (TRADES[t] || {}).use, i++) { const p = obj(m[s(propId)])[t] || obj(m['*'])[t]; if (p) return p; } return null; }
/* 24/7, or a 24–48 hour job? their button — or their words (a plumbing request that says the ceiling is pouring) */
function asapOf(trade, text){ if ((TRADES[trade] || {}).asap) return true; try { return !!require('./emergency.js').asapKind(text); } catch (e) { return false; } }
/* → { kind, id, name, first, phone, email, es } | { none } | { bad } (removed since it was set) */
function resolve(P, pick){
  if (!pick) return { none: true };
  if (pick.kind === 'staff') { const u = P.users.find(function(x){ return low(x.email) === low(pick.id); }); return u ? { kind: 'staff', id: low(u.email), name: s(u.name), first: s(u.name).split(/\s+/)[0], phone: staffPhone(u), email: low(u.email) } : { bad: 'the person set for it is no longer on the team' }; }
  const x = P.subs.find(function(y){ return s(y.id) === s(pick.id); }); if (!x) return { bad: 'the sub set for it is no longer on the sub list' };
  return { kind: 'sub', id: s(x.id), name: subName(x), first: s(x.contact).split(/\s+/)[0], phone: subPhone(x), email: okEmail(x.email) ? low(x.email) : '', es: /^es|spanish|español/i.test(s(x.lang || x.language)) };
}

/* ── 🚨 the emergency ─────────────────────────────────────────────────────────────────────────────────────── */
async function all(){ try { const r = await core().kvListRead(KEY); return r ? r.list : []; } catch (e) { return []; } }
async function edit(id, fn){
  let hit = null, res;
  const r = await core().kvListUpdate(KEY, function(l){ const x = l.find(function(y){ return y && s(y.id) === s(id); }); if (!x) { hit = null; return null; } res = fn(x); hit = x; if (res === false) return null; x.updatedAt = nowIso(); const st = x.updatedAt; return { list: l, check: function(l2){ return l2.some(function(y){ return y && s(y.id) === s(id) && y.updatedAt === st; }); } }; });
  return res === false ? { row: hit, same: true } : r && r.ok ? { row: hit } : { row: null };
}
/* a sub never sees who the customer is: their names, the complex's name, any phone / e-mail in the typed words */
function scrub(t, names){
  t = s(t).replace(/[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/gi, '').replace(/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '');
  arr(names).map(s).filter(function(n){ return n.length >= 3; }).sort(function(a, b){ return b.length - a.length; }).forEach(function(n){ t = t.replace(new RegExp('(^|[^A-Za-z0-9])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+') + '(?=$|[^A-Za-z0-9])', 'gi'), '$1the property'); });
  return t.replace(/[ \t]{2,}/g, ' ').trim();
}
function namesOf(profile, req, base, cust){
  const p = obj(profile), b = obj(p.billing), c = obj(cust), out = [p.company, p.name, b.name, req.by, base && base.client, c.name, c.company, c.contact];
  arr(p.properties).forEach(function(x){ out.push(x.name); });
  [p.name, req.by, c.contact].forEach(function(n){ const w = s(n).split(/\s+/); if (w.length > 1) { out.push(w[0]); if (w[w.length - 1].length >= 4) out.push(w[w.length - 1]); } });
  return out.filter(Boolean);
}
function placeOf(row){ return [row.address, row.building && low(row.address).indexOf(low(row.building).replace(/^[^:]{1,60}:\s*/, '')) < 0 ? require('./aptaddr.js').bldgText(row.building).replace(/^Building /, 'Bldg ') : '', require('./aptaddr.js').unitText(row.unit)].filter(Boolean).join(', '); }
function linkOf(row){ return site() + '/.netlify/functions/pm-emerg?t=' + row.tok; }
function smsBody(row, es){
  const T = TRADES[row.trade], tail = (es ? ' Conteste aquí: ' : ' Tap to answer: ') + linkOf(row);
  const head = es ? 'GrayCo ' + (row.asap ? 'EMERGENCIA' : 'SERVICIO (' + WHEN[whenOf(row.when)].es + ')') + ' — ' + T.es + ' en ' + placeOf(row) + '. ' : 'GrayCo ' + (row.asap ? 'EMERGENCY' : 'SERVICE CALL (' + WHEN[whenOf(row.when)].sms + ')') + ' — ' + T.label + ' at ' + placeOf(row) + '. ';
  return head + clip(row.what.replace(/\s+/g, ' '), Math.max(40, 300 - head.length - tail.length)) + tail;
}
function mailHtml(row, es){
  const T = TRADES[row.trade];
  return '<div style="font:16px/1.5 Arial,sans-serif;color:#1f2937;max-width:560px"><p style="background:' + (row.asap ? '#dc2626' : '#b45309') + ';color:#fff;border-radius:10px;padding:12px 14px;font-weight:bold;font-size:18px">' + (row.asap ? '🚨 ' : '⏱ ') + esc(es ? (row.asap ? 'EMERGENCIA — ' : 'SERVICIO, ' + WHEN[whenOf(row.when)].es + ' — ') + T.es : (row.asap ? 'EMERGENCY — ' : 'SERVICE CALL, ' + WHEN[whenOf(row.when)].t.toLowerCase() + ' — ') + T.label) + '</p>'
    + '<p><b>' + esc(placeOf(row)) + '</b></p><p>' + esc(row.what).replace(/\n/g, '<br>') + '</p>' + (row.access ? '<p><b>' + (es ? 'Acceso' : 'Access') + ':</b> ' + esc(row.access) + '</p>' : '')
    + '<p style="margin:22px 0"><a href="' + esc(linkOf(row)) + '" style="background:#D4A017;color:#1f2937;font-weight:bold;text-decoration:none;padding:14px 22px;border-radius:10px;display:inline-block">' + (es ? (row.asap ? 'Contestar: ¿va en camino?' : 'Contestar: ¿puede ir?') : row.asap ? 'Answer: are you on your way?' : 'Answer: can you take it?') + '</a></p>'
    + '<p>' + (es ? 'Línea de emergencia de GrayCo: ' : 'GrayCo emergency line: ') + EMERGENCY_LINE + '</p></div>';
}
/* the same emergency tapped twice → the first one */
async function repeatOf(cid, propKey, trade, unit){
  const cut = Date.now() - REPEAT_MS;
  return (await all()).find(function(x){ return x && s(x.cid) === s(cid) && s(x.propKey) === s(propKey) && x.trade === trade && low(x.unit) === low(unit) && Date.parse(x.at) > cut; }) || null;
}
async function lineOn(){ try { return await require('./automations.js').isOn('emergency_line'); } catch (e) { return true; } }
async function noteLead(leadId, note, fn){
  if (!s(leadId)) return;
  try { const BI = require('../bid-inbox.js')._lib; await BI.kvCas(BI.KV, function(v){ const l = arr(v), x = l.find(function(y){ return y && s(y.id) === s(leadId); }); if (!x) return undefined;
    x.notes = (Array.isArray(x.notes) ? x.notes : s(x.notes) ? [s(x.notes)] : []).concat([note]); if (fn) fn(x); x.updatedAt = nowIso(); return l; }); } catch (e) {}
}
/* o = { req, leadId, base (the job behind it), profile, cust, pm (the account's PM), data } — never throws */
async function dispatch(o){
  const req = o.req, x = req.pmx, trade = TRADES[x.trade] ? x.trade : 'other', T = TRADES[trade];
  const P = await people().catch(function(){ return { subs: [], users: [] }; });
  let to = resolve(P, pickOf(o.profile, x.propId, trade));
  if (to.kind === 'sub') { let bl = false; try { bl = await require('./subblock.js').isBlocked(to.email); } catch (e) {} if (bl) to = { bad: 'the sub set for it is blocked' }; }
  const names = namesOf(o.profile, req, o.base, o.cust), sub = to.kind === 'sub', what0 = s(x.what) || T.label;
  const row = { id: s(req.id), tok: hex(24), leadId: s(o.leadId), cid: s(req.cid), pid: s(req.pid), propId: s(x.propId), propKey: s(req.property && req.property.id), property: s(req.property && req.property.label), trade: trade, asap: x.asap === true, when: whenOf(x.when),
    address: s(req.property && req.property.address), building: s(x.building), unit: s(x.unit), at: nowIso(), pm: { name: s(o.pm && o.pm.name), email: low(o.pm && o.pm.email) },
    what: sub ? scrub(what0, names) || T.label : what0, access: sub ? scrub(x.access, names) : s(x.access), to: to.kind ? { kind: to.kind, id: to.id, name: to.name } : null, why: to.bad || (to.none ? 'nobody is set for ' + T.label + ' at this property' : ''),
    contact: sub || !to.kind ? null : { name: s(req.by), phone: d10(x.phone) }, sent: { text: false, mail: false }, answer: null };
  if (sub && low(row.address) && names.some(function(n){ return low(n) === low(row.address); })) row.address = s(o.base && o.base.address);   /* a property with a name but no address: never the name */
  await core().kvListUpdate(KEY, function(l){ return { list: l.concat([row]).slice(-KEEP), check: function(l2){ return l2.some(function(y){ return y && y.id === row.id; }); } }; });
  const sent = { text: false, mail: false }, errs = [];
  if (to.kind && (!row.asap || await lineOn())) {
    const SA = require('./smsalert.js'), CQ = require('./custquiet.js');
    const jobs = [];
    if (to.phone) jobs.push((async function(){
      let opt = {}; try { opt = await SA._D.optouts(); } catch (e) {}
      if (opt[to.phone]) { errs.push('that phone texted STOP'); return; }
      try { const r = sub ? await SA.sendC(to.phone, smsBody(row, to.es), row.asap ? 'emergency' : 'trade', { kind: 'sub', type: row.asap ? 'emergency' : 'maint_urgent', leadId: row.leadId, who: to.name })
        : await SA.staffDirect(to.phone, smsBody(row, false), { email: to.email, emergency: row.asap, stKind: row.asap ? undefined : 'a_assigned', text: smsBody(row, false), link: linkOf(row), ctx: { type: row.asap ? 'emergency' : 'job_assigned' /* a 24–48 h job given to them */, leadId: row.leadId, who: to.name } });
        if (r && r.ok && r.held) { sent.held = true; return; }   /* a 24–48 h job at night: their text goes out at 7 AM */
        sent.text = !!(r && r.ok && !r.bell && !r.skipped && !r.paused); if (!sent.text) errs.push('the text did not go'); } catch (e) { errs.push('the text did not go'); }
    })()); else errs.push('no phone on file');
    if (to.email) jobs.push((async function(){
      try { const sj = (row.asap ? '🚨 EMERGENCY — ' : '🔧 SERVICE CALL, ' + WHEN[whenOf(row.when)].t.toLowerCase() + ' — ') + (to.es ? T.es : T.label) + ' — ' + placeOf(row);
        const r = await CQ.run(sub ? 'trade' : 'staff', function(){ return core().sendMail(to.email, clip(sj, 200), mailHtml(row, to.es)); }); sent.mail = !!(r && r.ok); if (!sent.mail) errs.push('the e-mail did not go'); } catch (e) { errs.push('the e-mail did not go'); }
    })()); else errs.push('no e-mail on file');
    if (!sub) jobs.push(core().pushTo([to.email], { title: (row.asap ? '🚨 EMERGENCY: ' : '🔧 ' + WHEN[whenOf(row.when)].t + ': ') + T.label, body: clip(placeOf(row) + ' — ' + row.what, 160), tag: 'pmem-' + row.id, url: linkOf(row) }).catch(function(){}));
    await Promise.all(jobs);
  } else if (to.kind) errs.push('⚡ Emergency line is off');
  await edit(row.id, function(y){ y.sent = sent; y.errs = errs; y.sentAt = nowIso(); });
  const how = [sent.text ? 'text' : sent.held ? 'text (goes out at 7 AM)' : '', sent.mail ? 'e-mail' : ''].filter(Boolean).join(' + ');
  await noteLead(row.leadId, (row.asap ? '🚨 ' : '🔧 ' + WHEN[whenOf(row.when)].t + ' · ') + T.label + ': ' + (to.kind ? (how ? how + ' sent to ' : '⚠ could not reach ') + to.name + (to.kind === 'staff' ? ' (our tech)' : ' (maintenance sub)') + (errs.length ? ' — ' + errs.join(', ') : '') : '⚠ ' + row.why + ' — call someone. Set it on the customer’s 🏢 card.'));
  return { row: row, sent: sent, errs: errs };
}
function byTok(list, tok){ if (!/^[0-9a-f]{48}$/.test(s(tok))) return null; const t = Buffer.from(s(tok)); return list.find(function(x){ const b = Buffer.from(s(x && x.tok)); return b.length === t.length && crypto.timingSafeEqual(b, t); }) || null; }
/* the page behind the link: what the person on the way needs (photos signed when it is opened) */
async function pageRow(tok){
  const row = byTok(await all(), tok); if (!row || Date.now() - Date.parse(row.at) > LINK_DAYS * 864e5) return null;
  let photos = []; try { const rq = arr(await require('./portalreq.js').readAll()).find(function(x){ return x && s(x.id) === row.id; }), refs = arr(rq && rq.files).filter(function(f){ return /^image\//.test(f.type); }).map(function(f){ return f.ref; }); if (refs.length) { const sg = await require('./portalreq.js').signRefs(refs); photos = refs.map(function(r){ return sg[r]; }).filter(Boolean); } } catch (e) {}
  return { row: row, photos: photos, place: placeOf(row), T: TRADES[row.trade] };
}
async function answer(tok, a){
  if (a !== 'going' && a !== 'cant') return { ok: false, code: 400 };
  const cur = byTok(await all(), tok); if (!cur || Date.now() - Date.parse(cur.at) > LINK_DAYS * 864e5) return { ok: false, code: 404 };
  const r = await edit(cur.id, function(x){ if (x.answer && x.answer.a === a) return false; x.answer = { a: a, at: nowIso() }; x.answers = arr(x.answers).concat([x.answer]).slice(-10); });
  if (!r.row) return { ok: false, code: 503 };
  if (r.same) return { ok: true, a: a, same: true };
  const T = TRADES[cur.trade], who = s(cur.to && cur.to.name) || 'Maintenance', go = a === 'going';
  await noteLead(cur.leadId, go ? '✅ ' + who + (cur.asap ? ' is on the way (' : ' took it (') + T.label + ').' : '❌ ' + who + ' cannot go (' + T.label + ') — send someone else.', function(x){ if (go) x.emergHandled = { at: nowIso(), by: who, how: 'maintenance on the way' }; else delete x.emergHandled; });
  if (!go && cur.asap) { try { const BI = require('../bid-inbox.js')._lib; await require('./emergladder.js').reopen(BI.elDeps([], []), cur.leadId, 'maintenance can’t go'); await BI.emergLadder([], { only: cur.leadId }); } catch (e) { try { console.log('[pmcare] reopen: ' + (e && e.message || e)); } catch (x) {} } }
  try {
    const C = core(), data = await C.crmData(false), to = C.officeEmails(data).concat([cur.pm && cur.pm.email]).filter(okEmail).map(low).filter(function(v, i, l){ return l.indexOf(v) === i; });
    const title = (go ? cur.asap ? '✅ On the way: ' : '✅ Took it: ' : '❌ Can’t go: ') + who + ' — ' + T.label, link = site() + '/#leads&lead=' + encodeURIComponent('LEADIN-' + s(cur.leadId).replace(/^LI-/, ''));
    await Promise.all([C.pushTo(to, { title: title, body: placeOf(cur), tag: 'pmem-' + cur.id, url: link }).catch(function(){}), require('./stafftext.js').bell(to, { kind: 'a_other', key: 'pmem:' + cur.id + ':' + a, title: title + ' · ' + placeOf(cur), link: link })]);
  } catch (e) {}
  return { ok: true, a: a };
}
/* what the manager's Home says about it: never who */
function stateFor(list, reqId){ const x = arr(list).find(function(y){ return y && s(y.id) === s(reqId); }); const go = x && x.answer && x.answer.a === 'going'; return !x ? '' : x.asap ? (go ? 'onway' : 'alerted') : go ? 'taken' : whenOf(x.when) ? 'service' : 'urgent'; }
/* what staff see on the 🏢 card */
function staffRow(x){ return { id: s(x.id), at: s(x.at), trade: x.trade, label: (TRADES[x.trade] || TRADES.other).label, to: x.to ? s(x.to.name) : '', kind: x.to ? x.to.kind : '', why: s(x.why), asap: x.asap === true, when: WHEN[whenOf(x.when)].t, held: !!obj(x.sent).held, text: !!obj(x.sent).text, mail: !!obj(x.sent).mail, errs: arr(x.errs), answer: x.answer ? x.answer.a : '', answerAt: x.answer ? x.answer.at : '' }; }

module.exports = { KEY, WHEN, whenOf, TRADES, SPECS, EMERGENCY_LINE, cleanSpecs, specsOut, saveSpecs, saveSpecPhoto, specLine, propOf, maySet, options, licMissing, saveMaint, pickOf, asapOf, resolve, all, scrub, repeatOf, dispatch, pageRow, answer, stateFor, staffRow, placeOf, smsBody };
