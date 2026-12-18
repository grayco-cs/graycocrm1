/* askai-core.js — patch ASKAI (owner 12/18): the pure rules behind "✨ Ask AI" (no I/O, no timers; the same file runs in the CRM page and in
   tools/tests/test_ASKAI.mjs).
   Owner: "Make ChatGPT in the CRM too" → "The ask ai button can be our Claude account link or a link to our chat gpt account".
   The CRM sends nothing to any AI: the button only LINKS to the company's own ChatGPT / Claude accounts, and "📋 Copy this job for AI" puts a
   compact, role-scoped summary on the clipboard for the person to paste.
   • normCfg(v)            the admin setting (gc_kv "gc_askai_cfg"): { links: { chatgpt: { on, url }, claude: { on, url } }, roles: 'all' | [keys] }
                           default: both links, all staff. Only https:// links are kept (else the default address).
   • roleKey(user, admin)  admin | office | apm | pm | estimator | field | marketing | crew | staff — from the ROLE words, never a name.
   • canSee(cfg, key)      the button shows for this role (an admin always sees it, to set it up).
   • summary({ kind: 'job'|'lead', rec, schedule, cos, punch, money })
                           the text that is copied: name, area, type, stage, scope / notes, open items, schedule, change orders. Prices and
                           amounts only when money is true (the CRM's own _gcCanSeeMoney rule). Never a phone number, an e-mail, a tax id,
                           a bank or card number; nothing from another job.
   API: window.GCAskAICore / module.exports = { DEFAULTS, ROLES, normCfg, safeUrl, roleKey, canSee, summary, scrub, shareLine } */
(function(root, factory){
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GCAskAICore = api;
})(typeof window !== 'undefined' ? window : null, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }

var LINKS = { chatgpt: { label: 'ChatGPT', url: 'https://chatgpt.com' }, claude: { label: 'Claude', url: 'https://claude.ai' } };
var ROLES = [['admin', 'Admin'], ['office', 'Office'], ['pm', 'PM'], ['apm', 'APM'], ['estimator', 'Estimator'], ['field', 'Field / Super'], ['marketing', 'Marketing'], ['crew', 'Crew'], ['staff', 'Other staff']];
var DEFAULTS = { links: { chatgpt: { on: true, url: LINKS.chatgpt.url }, claude: { on: true, url: LINKS.claude.url } }, roles: 'all' };

function safeUrl(u, dflt){
  var x = s(u);
  if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s"'<>]*)?$/i.test(x) || x.length > 300) return dflt;
  return x;
}
function normCfg(v){
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
  v = v && typeof v === 'object' ? v : {};
  var L = v.links && typeof v.links === 'object' ? v.links : {}, out = { links: {}, roles: 'all' };
  Object.keys(LINKS).forEach(function(k){
    var x = L[k] && typeof L[k] === 'object' ? L[k] : {};
    out.links[k] = { on: x.on !== false, url: safeUrl(x.url, LINKS[k].url) };
  });
  if (Array.isArray(v.roles)) { var keys = ROLES.map(function(r){ return r[0]; }); out.roles = v.roles.map(low).filter(function(k, i, a){ return keys.indexOf(k) >= 0 && a.indexOf(k) === i; }); }
  if (v.updatedAt) out.updatedAt = s(v.updatedAt);
  if (v.updatedBy) out.updatedBy = s(v.updatedBy);
  return out;
}
function roleKey(u, isAdmin){
  if (isAdmin) return 'admin';
  var r = low(u && (u.role || u.title));
  if (!r) return '';   /* not known yet (the people list is still loading): no button until it is */
  if (/^(admin|administrator|owner)\b/.test(r)) return 'admin';
  if (/office|book|account|receptionist|admin assistant/.test(r)) return 'office';
  if (/assistant project manager|\bapm\b/.test(r)) return 'apm';
  if (/project manager|\bpm\b/.test(r)) return 'pm';
  if (/estimat/.test(r)) return 'estimator';
  if (/super|field|foreman/.test(r)) return 'field';
  if (/marketing/.test(r)) return 'marketing';
  if (/crew|labor|helper|tech|install/.test(r)) return 'crew';
  return 'staff';
}
function canSee(cfg, key){
  cfg = normCfg(cfg);
  if (key === 'admin') return true;
  if (!key) return false;
  if (!cfg.links.chatgpt.on && !cfg.links.claude.on) return false;
  return cfg.roles === 'all' || cfg.roles.indexOf(key) >= 0;
}

/* what never leaves: phone numbers, e-mails, tax ids, bank / card / long account numbers; prices unless money */
function scrub(t, money){
  var x = s(t);
  x = x.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '(e-mail left out)');
  x = x.replace(/\b\d{3}-\d{2}-\d{4}\b/g, '(number left out)').replace(/\b\d{2}-\d{7}\b/g, '(number left out)');
  x = x.replace(/\b(?:\d[ -]?){12,19}\b/g, '(number left out)').replace(/\b\d{9,}\b/g, '(number left out)');
  x = x.replace(/(\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '(phone left out)');
  x = x.replace(/\b(EIN|SSN|TIN|tax ?id|routing|acct|account)\s*#?:?\s*\(number left out\)/gi, '(number left out)');
  if (!money) x = x.replace(/\$\s?\d[\d,]*(\.\d+)?\s?[kKmM]?/g, '(amount left out)').replace(/\b\d[\d,]*(\.\d+)?\s?(dollars|USD)\b/gi, '(amount left out)');
  return x.replace(/\s+/g, ' ').trim();
}
function cut(t, n){ t = s(t); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function money$(v){ var n = +String(v == null ? '' : v).replace(/[^0-9.-]/g, ''); return isFinite(n) && n ? '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : ''; }
function area(a){ a = s(a); if (!a) return ''; var p = a.split(','); return p.length >= 2 ? s(p.slice(1).join(',')) + (p[0] ? ' (' + s(p[0]) + ')' : '') : a; }
function pidOf(x){ return s(x && (x.pid || x.projectId || x.project_id || x.jobId)); }
function firstOf(o, keys){ for (var i = 0; i < keys.length; i++) { var v = o && o[keys[i]]; if (s(v)) return s(v); } return ''; }
function isDone(x){ var st = low(x && x.status); return x && (x.done === true || x.completed === true || x.closed === true || x.deleted === true || x.archived === true || /^(done|complete|completed|closed|fixed|void)$/.test(st)); }

function shareLine(kind){ return kind === 'lead' ? 'Sharing: this lead\'s notes and next steps' : 'Sharing: this job\'s notes and schedule'; }

function summary(o){
  o = o || {}; var r = o.rec || {}, kind = o.kind === 'lead' ? 'lead' : 'job', money = o.money === true, L = [];
  var sc = function(t, n){ return cut(scrub(t, money), n || 600); };
  var add = function(k, v){ v = s(v); if (v) L.push(k + ': ' + v); };
  L.push('GrayCo CRM — ' + (kind === 'lead' ? 'lead' : 'job') + ' summary (copied by a GrayCo team member; customer contact details left out)');
  add(kind === 'lead' ? 'Lead' : 'Job', sc(firstOf(r, ['name', 'title', 'jobName']), 120));
  add('Area', sc(area(firstOf(r, ['address', 'addr', 'siteAddress', 'city'])), 160));
  add('Job type', sc([firstOf(r, ['jobType', 'job_type', 'trade', 'workType']), firstOf(r, ['type', 'kind'])].filter(Boolean).filter(function(v, i, a){ return a.indexOf(v) === i; }).join(' · '), 120));
  add('Stage', sc(firstOf(r, ['stage', 'status', 'phase']), 80));
  if (money && kind === 'job') add('Contract', money$(firstOf(r, ['contract', 'contractAmount', 'contract_amount', 'total'])));
  add('Scope', sc(firstOf(r, ['scope', 'scopeNotes', 'scope_notes', 'description', 'workDescription']), 900));
  add('Notes', sc(firstOf(r, ['notes', 'note', 'jobNotes', 'details', 'message', 'comments']), 900));
  if (kind === 'lead') add('Next appointment', sc(firstOf(r, ['apptDate', 'appointment', 'nextAppt', 'followUp', 'followUpDate']), 80));
  var pid = s(r.id);
  if (kind === 'job' && pid) {
    var open = arr(o.punch).filter(function(x){ return pidOf(x) === pid && !isDone(x); }).slice(0, 12)
      .map(function(x){ return '- ' + sc(firstOf(x, ['text', 'title', 'item', 'desc', 'description', 'name']), 160); }).filter(function(t){ return t.length > 2; });
    if (open.length) L.push('Open items:\n' + open.join('\n'));
    var sched = arr(o.schedule).filter(function(x){ return pidOf(x) === pid && x.deleted !== true; })
      .sort(function(a, b){ return s(a.date || a.start).localeCompare(s(b.date || b.start)); }).slice(0, 12)
      .map(function(x){ return '- ' + s(x.date || x.start).slice(0, 10) + (x.time ? ' ' + s(x.time) : '') + ' — ' + sc(firstOf(x, ['title', 'task', 'name', 'trade', 'type']), 120); });
    if (sched.length) L.push('Schedule:\n' + sched.join('\n'));
    var cos = arr(o.cos).filter(function(x){ return pidOf(x) === pid && x.deleted !== true && !x._filed; }).slice(0, 12)
      .map(function(x){ var a = money ? money$(firstOf(x, ['amount', 'amt', 'total', 'price'])) : ''; return '- ' + sc(firstOf(x, ['desc', 'description', 'title', 'name']), 160) + (s(x.status) ? ' (' + s(x.status) + ')' : '') + (a ? ' — ' + a : ''); });
    if (cos.length) L.push('Change orders:\n' + cos.join('\n'));
  }
  L.push('Rules for the AI: never state prices, labor hours or quantities unless they are given above; say "check the estimate" instead. Nothing here was sent by the CRM — this was pasted by a person.');
  return L.join('\n');
}
return { DEFAULTS: DEFAULTS, LINKS: LINKS, ROLES: ROLES, normCfg: normCfg, safeUrl: safeUrl, roleKey: roleKey, canSee: canSee, summary: summary, scrub: scrub, shareLine: shareLine };
});
