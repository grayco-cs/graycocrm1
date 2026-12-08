/* bidform-vis.js — patch BIDFORM (owner 12/8): "We need the bid forms where subs can't see — only admin and estimators can see, and PMs
   can see when assigned. Subs never see bid forms, only scopes, addendums and plans." It applies to every job ALREADY on the portal too:
   the server drops a staff-only file each time a sub's view is built (nothing is migrated, nothing is re-posted).

   ONE rule, used by the server (netlify/functions/_lib/subvis.js → the bid site, the sub portal, the plans ZIP, signed links, e-mails)
   and by the CRM page (index.html loads /bidform-vis.js → window._gcBidFormVis: the 🔒 badges and the per-file toggle).

   Every file on a bid job / lead / posted portal job gets a CATEGORY:
     plans · specs · addendum · scope · bidform · other
   bidform = a bid / proposal form, schedule of values / bid schedule, bid bond, prequalification / bidder qualification, a unit price or
   alternates form, a non-collusion affidavit, the CSI bidding-forms sections (00 41 xx – 00 45 xx) — any "form" to fill in and return.
   A bidform is STAFF ONLY (vis 'staff'). How it is decided, in order:
     1. vis 'staff' on the file (a person's 🔒, or the plan-room download that stored it with category 'bidform') → staff only.
     2. vis 'subs' on the file (an Owner / estimator said "subs may see this" on the toggle — logged on the job) → shown.
     3. the stored category / folder says bid form ('bidform', "Bid Forms") → staff only (sure).
     4. the name / title says it: a bid-form phrase → staff only; sure unless the name also says plans / specs / scope / addendum, then UNSURE.
        A weaker hint ("proposal", "qualifications", "pricing", "bid documents", a bare "form") with no plan word → UNSURE.
        UNSURE is staff only too (the safer side); the CRM shows "🔒 Unsure — show to subs?" to Owners / estimators.
     5. otherwise plans / specs / addendum / scope / other by the stored category, the place it is in, then the name. Shown to subs as before
        (the older solicitation rule in subvis.js still hides an invitation to bid unless ticked).
   A sub's old "Visible to subs" tick (subsVisible true, set before 12/8) never shows a bid form.

   classify(item, kind) → { cat, sure, why }        kind: 'plan' | 'spec' | 'scope' | 'addendum' | 'link' | '' (where the file sits)
   staffOnly(item, kind) → true / false             what a sub's view drops
   state(item, kind)    → { cat, staff, unsure, sure, set, label }   for badges
   staffMaySee(p)       → true / false   p = { admin, exec, office, estimator, assigned } — Owners / executives / office / estimators
                                         always; a PM (or anyone else) only when assigned to that lead / job. By role, never a name.
   canToggle(p)         → Owners / estimators only */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
var CATS = ['plans', 'specs', 'addendum', 'scope', 'bidform', 'other'];
/* a bid form for sure (by its words) */
var STRONG = new RegExp([
  '\\b(bid|proposal|quote|quotation|pricing|price|tender|bidder\'?s?)\\s*(proposal\\s*)?(forms?|sheets?)\\b',
  '\\bforms?\\s+(of|for)\\s+(bid|proposal|tender|quotation)s?\\b',
  '\\bbid\\s*proposals?\\b', '\\bbidform\\b',
  '\\bschedules?\\s+of\\s+(values|prices|bid\\s+items|unit\\s+prices|quantities)\\b', '\\bsov\\b', '\\bbid\\s+(schedules?|items?\\s+list)\\b',
  '\\bbid\\s+(bonds?|security)\\b', '\\bpre-?\\s*qual\\w*', '\\bbidders?\'?\\s*(qualifications?|questionnaires?|statements?|checklists?|certifications?|declarations?)\\b',
  '\\bcontractor\'?s?\\s+(qualifications?|questionnaires?)\\b', '\\bqualifications?\\s+(statements?|forms?|questionnaires?)\\b',
  '\\bunit\\s+prices?\\s+(forms?|schedules?|sheets?)\\b', '\\balternates?\\s+(forms?|sheets?|schedules?)\\b', '\\bnon-?\\s*collusion\\b', '\\baffidavits?\\b',
  '\\bbid\\s+(response|submittal|submission)\\s*(forms?|packages?)\\b', '\\bfill-?\\s*able\\b',
  '\\b00\\s?4[1-5]\\s?\\d{2}\\b'   /* CSI MasterFormat 00 41 00 Bid Form … 00 45 00 Representations and Certifications */
].join('|'), 'i');
/* a hint only → unsure */
var WEAK = /\b(forms?|proposals?|qualifications?|questionnaires?|pricing|bid\s+(documents?|docs?|package|packet)|bidding\s+(documents?|requirements)|certifications?|bonds?)\b/i;
var PLANWORD = /\b(plans?|drawings?|blueprints?|sheets?\s*[a-z]{0,2}-?\d|specs?|specifications?|project\s+manual|scopes?|addend\w*|elevations?|details?)\b/i;
var CAT_BF = /^(bid\s*-?_?forms?|bidforms?|forms?|bid\s+(documents?\s+)?forms?|bidding\s+forms?|proposal\s+forms?)$/i;
function textOf(item){ return [item.name, item.fileName, item.label, item.title].map(s).filter(Boolean).join(' ').replace(/[_.]+/g, ' ').replace(/(\D)-+(\D)/g, '$1 $2'); }
function catWord(v){
  var c = low(v).replace(/[_]+/g, ' ');
  if (!c) return '';
  if (c === 'bidform' || CAT_BF.test(c)) return 'bidform';
  if (/^addend|^addenda/.test(c)) return 'addendum';
  if (/^spec|project manual/.test(c)) return 'specs';
  if (/^scope/.test(c)) return 'scope';
  if (/^(plans?|drawings?|sheets?|blueprints?)\b/.test(c)) return 'plans';
  if (/^(other|photos?|misc)/.test(c)) return 'other';
  return '';
}
var KIND = { plan: 'plans', plans: 'plans', spec: 'specs', specs: 'specs', scope: 'scope', addendum: 'addendum', addenda: 'addendum' };
function classify(item, kind){
  item = item && typeof item === 'object' ? item : { name: s(item) };
  var stored = catWord(item.category) || catWord(item.cat) || catWord(item.folder) || catWord(item.kind) || catWord(item.docType);
  if (low(item.category) === 'bidform' || low(item.cat) === 'bidform' || stored === 'bidform') return { cat: 'bidform', sure: true, why: 'filed as a bid form' };
  var folderTxt = [item.category, item.folder].map(s).join(' ');
  if (STRONG.test(folderTxt) && !PLANWORD.test(folderTxt)) return { cat: 'bidform', sure: true, why: 'in a bid-forms folder' };
  var t = textOf(item), plan = PLANWORD.test(t);
  if (STRONG.test(t)) return { cat: 'bidform', sure: !plan, why: plan ? 'the name says bid form and plans / specs' : 'the name says bid form' };
  if (WEAK.test(t) && !plan) return { cat: 'bidform', sure: false, why: 'the name may be a form to fill in' };
  if (stored) return { cat: stored, sure: true, why: 'its category' };
  if (/\baddend/i.test(t)) return { cat: 'addendum', sure: true, why: 'its name' };
  if (/\b(specs?|specifications?|project\s+manual)\b/i.test(t)) return { cat: 'specs', sure: true, why: 'its name' };
  if (/\bscopes?\b/i.test(t)) return { cat: 'scope', sure: true, why: 'its name' };
  if (/\.(jpe?g|png|gif|webp|heic|heif)$/i.test(s(item.name)) && !plan) return { cat: 'other', sure: true, why: 'a picture' };
  if (KIND[low(kind)]) return { cat: KIND[low(kind)], sure: true, why: 'where it is' };
  if (/\b(plans?|drawings?|sheets?|blueprints?)\b/i.test(t) || /\.(pdf|dwg|dxf|tiff?)$/i.test(s(item.name))) return { cat: 'plans', sure: true, why: 'its name' };
  return { cat: 'other', sure: true, why: '' };
}
function staffOnly(item, kind){
  if (!item || typeof item !== 'object') return false;
  var v = low(item.vis);
  if (v === 'staff') return true;
  if (v === 'subs') return false;
  return classify(item, kind).cat === 'bidform';
}
function state(item, kind){
  var c = classify(item, kind), v = low(item && item.vis), staff = staffOnly(item, kind);
  var unsure = c.cat === 'bidform' && !c.sure && v !== 'staff' && v !== 'subs';
  return { cat: c.cat, sure: c.sure, why: c.why, staff: staff, unsure: unsure, set: v === 'staff' || v === 'subs' ? v : '',
    label: staff ? (unsure ? '🔒 Unsure — staff only' : c.cat === 'bidform' ? '🔒 Bid form — staff only' : '🔒 Staff only') : '👁 Subs see' };
}
function staffMaySee(p){ p = p || {}; return !!(p.admin || p.owner || p.exec || p.office || p.estimator || p.assigned); }
function canToggle(p){ p = p || {}; return !!(p.admin || p.owner || p.estimator); }
/* a list as a sub gets it (staff files out) */
function forSubs(list, kind){ return Array.isArray(list) ? list.filter(function(x){ return !staffOnly(x, kind); }) : list; }
var api = { CATS: CATS, classify: classify, staffOnly: staffOnly, state: state, staffMaySee: staffMaySee, canToggle: canToggle, forSubs: forSubs, _re: { STRONG: STRONG, WEAK: WEAK, PLANWORD: PLANWORD } };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (root) root._gcBidFormVis = api;
})(typeof window !== 'undefined' ? window : null);
