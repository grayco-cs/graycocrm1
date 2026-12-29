// netlify/functions/appr-inbox.js — patch APPRINBOX: the ONE Approvals inbox (owner 12/13: "Everything automated; people only review
// and approve"). POST { op } from the CRM with the person's sign-in (staff only). Who sees what is decided here by ROLE, never by name.
//   list {all?}                 my cards (+ every card for an Owner / Admin with all: true), risk Low / Medium / High, newest first per risk
//   act {key, decision: approve | reject | hold | nosend, reason?, device?}   one card (the router: ✅ Approvals items here, the rest open in their own screen)
//   batch {keys?, confirm?}     "Approve all low-risk (N)": without confirm → the summary list; with confirm: true → each approved under my name.
//                               Medium / High are refused (High is always opened one at a time)
//   report {items}              the CRM page's own approvals (contract overrides, checks to sign, COs, cost reviews …) — KEPT on the server
//   add {card}                  (staff) add a card from the CRM page (server code calls _lib/apprinbox.js addCard directly)
//   rules                       the opt-in auto-approve rules + the kinds they may cover + the last log lines
//   rules_set {kind?, on?, cap?, waitH?, customerOk?, rulePaused?, paused?}   (Owner / Admin) never a High kind
//   notices                     📣 Company notices history (admins + the Office Manager; patch COMPNOTICE)
//   card_status {keys}          (staff) the status of these generic cards ('' none, waiting, approved, rejected, held, done, stale) — patch ESTLOOP
require('./_lib/pause').install();   /* data-entry mode — every outbound send is checked first */
const portal = require('./portal.js');
const IB = () => require('./_lib/apprinbox.js');
function s(v){ return v == null ? '' : String(v).trim(); }

async function act(body, who){
  const op = s(body.op) || 'list';
  if (op === 'list') return { status: 200, out: await IB().inbox(who, { all: body.all === true }) };
  if (op === 'act') return IB().act(who, Object.assign({}, body, { op: s(body.decision) }));   /* decision: approve | reject | hold | nosend */
  if (op === 'batch') return IB().batch(who, body);
  if (op === 'report') return { status: 200, out: await IB().report(who, body.items) };
  if (op === 'add') { const c = Object.assign({}, body.card || {}, { src: 'server', handler: s(body.card && body.card.kind) === 'sched_sub_move' ? 'jobboard-appr.js' : '' }); return { status: 200, out: await IB().addCard(c) }; }   /* the page may not name a server handler (patch JOBBOARD: a Job board sub date change gets its own — it re-checks the role and applies only the change saved on the rows) */
  if (op === 'rules') {
    const r = await IB().rulesGet();
    let log = []; try { const v = (await IB().D.kvRead([IB().RLOG]))[IB().RLOG]; log = (typeof v === 'string' ? JSON.parse(v) : v) || []; } catch (e) { log = []; }
    /* patch APPRSAFE: the log names cards: an admin and the office read it all, everybody else the lines of their own cards */
    if (!who.admin && log.length) { let V = null, q = null; try { V = await require('./_lib/apprsee.js').viewer(who, await portal._core.crmData(false)); q = V.office ? null : await IB().D.kvListRead(portal._core.AQ_KEY); } catch (e) { V = null; }
      if (!V || !V.office) { const by = {}; (q && q.list || []).forEach(function(x){ if (x && x.id != null) by[s(x.id)] = x; }); log = !V ? [] : log.filter(function(l){ return l && (!l.id || (by[s(l.id)] && require('./_lib/apprsee.js').sees(by[s(l.id)], V))); }).map(function(l){ return V.price ? l : Object.assign({}, l, { title: require('./_lib/apprsee.js').say(l.title, V) }); }); } }
    let seen = []; try { const q = await IB().D.kvListRead(portal._core.AQ_KEY); seen = (q ? q.list : []).map(function(x){ return x && x.kind; }); } catch (e) {}
    return { status: 200, out: { ok: true, admin: !!who.admin, rules: r, kinds: IB().ruleKinds(seen), log: Array.isArray(log) ? log.slice(-40).reverse() : [] } };
  }
  if (op === 'rules_set') return IB().rulesSet(who, body);
  if (op === 'notices') return require('./_lib/compnotice.js').history(who);   /* patch COMPNOTICE: 📣 Company notices history (admins + the Office Manager) */
  if (op === 'card_status') {   /* patch ESTLOOP: the decisions on these generic cards (the page acts on its own approved / not approved cards) */
    const keys = (Array.isArray(body.keys) ? body.keys : []).slice(0, 100).map(s).filter(function(k){ return /^card:[A-Za-z0-9_.:|@-]{1,160}$/.test(k); });
    const cur = keys.length ? await IB().D.kvListRead(IB().CARDS) : { list: [] };
    if (!cur) return { status: 502, out: { ok: false, error: 'Could not read the approvals — try again.' } };
    const by = {}; (cur.list || []).forEach(function(c){ if (c && c.key) by[c.key] = s(c.status); });
    const statuses = {}; keys.forEach(function(k){ statuses[k] = by[k] || ''; });
    return { status: 200, out: { ok: true, statuses: statuses } };
  }
  return { status: 400, out: { ok: false, error: 'Bad request' } };
}
exports._act = act;
exports.handler = async function(event){
  event = event || {};
  const C = portal._core, cors = C.gcCors(event, 'POST, OPTIONS');
  const headers = Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors);
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: cors, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: 'POST only' }) };
  const who = await C.gcStaffAuth(event);
  if (!who.ok) return { statusCode: who.statusCode || 401, headers, body: JSON.stringify({ ok: false, error: who.error }) };
  let body = {}; try { body = JSON.parse(event.body || '{}'); } catch (e) { return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'Bad request' }) }; }
  try { const a = await act(body, who); return { statusCode: a.status, headers, body: JSON.stringify(a.out) }; }
  catch (e) { return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: 'Something went wrong: ' + s(e && e.message).slice(0, 120) }) }; }
};
exports.handler = require('./_lib/mailguard.js').seen(exports.handler);   /* patch PERSONWALL: a signed-in staff member's own click is not an automatic message */
