// netlify/functions/price-check.js — patch PRICEUPD: 💲 Price check (owner 12/17: "Monthly price update can be made for us and we will
// go through it and approve what we want … just stuff we use the most … consumables once a year"). Work: _lib/pricecheck.js; rules:
// /pricecheck-core.js. The monthly / yearly build is price-check-scheduled.js (netlify.toml: the 2nd of each month).
//   POST (signed-in staff, by ROLE — never by name):
//     { op: 'state' }                                   admins, estimators, PMs, the office
//     { op: 'decide', cycle, lines: { lid: 'use'|'keep' } | all: 'use'|'keep' }   same people; only accepted lines change the price book
//     { op: 'track', what: 'add'|'remove'|'cadence'|'lib', … }                     admins and estimators
//     { op: 'build', kind: 'monthly'|'yearly' }          admins: build a check now (same real-price rule)
'use strict';
require('./_lib/pause').install();   /* data-entry mode: every outbound send is checked here first */
const L = require('./_lib/pricecheck.js');
const PC = require('../../pricecheck-core.js');
function reply(code, body){ return { statusCode: code, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) }; }
function whoOf(w){ return { ok: w.ok, admin: w.admin === true, office: w.office === true, preset: w.preset, role: w.role, marketing: w.marketing === true, peopleRole: w.position && w.position.acts_as, title: w.position && w.position.title, name: w.name, email: w.email }; }
async function handle(event, deps){
  deps = deps || {};
  const w = deps.staff ? await deps.staff(event) : await require('./_lib/access.js').staff(event);
  if (!w || !w.ok) return reply((w && w.statusCode) || 401, { ok: false, error: (w && w.error) || 'Sign in to the CRM.' });
  const who = whoOf(w);
  if (!PC.canCheck(who)) return reply(403, { ok: false, error: 'The price check is for admins, estimators, PMs and the office.' });
  let body = {}; try { body = JSON.parse(event.body || '{}'); } catch (e) { return reply(400, { ok: false, error: 'Bad request' }); }
  const op = String(body.op || ''), o = { kv: deps.kv, todo: deps.todo, base: deps.base, now: deps.now ? deps.now() : undefined };
  try {
    if (op === 'state') return reply(200, Object.assign(await L.state(o), { canTrack: PC.canTrack(who), canBuild: PC.isAdminWho(who) }));
    if (op === 'decide') return reply(200, await L.decide(body, who, o));
    if (op === 'track') { if (!PC.canTrack(who)) return reply(403, { ok: false, error: 'Admins and estimators change the tracked list.' }); return reply(200, await L.track(body, who, o)); }
    if (op === 'build') { if (!PC.isAdminWho(who)) return reply(403, { ok: false, error: 'Admins only.' }); return reply(200, await L.build(Object.assign({}, o, { force: body.kind === 'yearly' ? 'yearly' : 'monthly', by: who.name || who.email }))); }
    return reply(400, { ok: false, error: 'Unknown action.' });
  } catch (e) { return reply(400, { ok: false, error: String((e && e.message) || e).slice(0, 200) }); }
}
exports.handler = function(event){ return handle(event || {}); };
exports._t = { handle: handle };
