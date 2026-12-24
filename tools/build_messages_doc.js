// tools/build_messages_doc.js — patch QUIETTEXT step B: docs/MESSAGES.md from the one list (netlify/functions/_lib/stafftext.js ROWS).
// Usage: node tools/build_messages_doc.js
'use strict';
const fs = require('fs'), path = require('path');
const ST = require(path.join(__dirname, '..', 'netlify', 'functions', '_lib', 'stafftext.js'));
const AUD = [['employee', 'Employees'], ['sub', 'Subs'], ['supplier', 'Suppliers'], ['customer', 'Customers']];
const B = { required: '1 REQUIRED (locked)', useful: '2 USEFUL (keep, cool down)', not: '3 NOT NEEDED (Off)' };
const cell = v => String(v == null ? '' : v).replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
const ML = { auto: 'As today', text: 'Text', email: 'E-mail', bell: 'Bell only', off: 'Off' };
let o = `# Every automated message: texts, e-mails, push and bell (patch QUIETTEXT)

Owner 12/11: "I don't want to over-text and over-email subs, customers or employees — what isn't needed, what can I cool down,
what is needed and can't change."

Made from the list in netlify/functions/_lib/msgcatalog.js plus the staff-text kinds in _lib/stafftext.js (tools/build_messages_doc.js).
Switches: ⚙ Admin → Admin settings → 📱 Texts & e-mails (Owners / admins). Every row has one of three buckets:
**1 REQUIRED**: locked, cannot be turned off (legal, money, safety or security; the reason is given).
**2 USEFUL**: keep it, but cooled down (a digest, once only, or bell instead of a text).
**3 NOT NEEDED**: default Off.
"Wired" = the switch and the limits are enforced in the send path today. "Listed" = inventory only; its own ⚡ Automations switch
or settings card decides today.

## Owner text rules (12/11, patch TEXTRULES — _lib/textrules.js; these are the defaults)

1. **New-lead texts to the Owners** (Owner 1 / Owner 2, by role): only when that Owner is the lead's assigned person. Otherwise no
   text — the Owners see new leads in the CRM (Leads list / bell). Emergency leads still text (safety, locked).
2. **Auto-assign after 48 h**: a new lead nobody has 48 hours after it came in goes to the head estimator (the Senior Estimator, else
   the highest Estimator by the saved role order; no estimator → Owner 1, else an Admin), once, from the 10-minute server sweep.
   Logged on the lead ("Auto-assigned after 48 h — nobody had it"); the assignee gets a 🔔 and the normal assign notice.
3. **Approval pings**: 🔔 / ✅ Approvals only. Only an urgent approval with a time crunch (marked urgent / asap, an emergency kind,
   or a send-by / due / bid-due / customer-appointment deadline within 4 hours) reaches the phone, once. No 8 AM "still waiting" text.
4. **Bid reminders**: one text the morning (7 AM on) a Priority 10 bid is due, to the person assigned on it. Every other bid
   reminder (7 / 3 / 1 days, due tomorrow, due in 1 hour, pre-bid meetings, sub bids missing, below Priority 10) → 🔔 only.
5. **Job notices** (bid wins over the estimate pick, subs taken off a lost job, order materials): 🔔 Bell only (the owner is deciding).

Admin can still change every row that is not locked; "Text" on the bid-reminder row still means the Priority 10 due-day text only.

## Limits (server-side, required kinds never count)

| Audience | Limit (default) | Over the limit | Where |
|---|---|---|---|
| Employees | 6 automated texts / person / day; the same text once in 24 h | 🔔 bell | _lib/smsalert.js notify / staffDirect |
| Subs | 2 automated e-mails + texts / sub / day (what a person sends — invites, messages — does not count) | their portal only | _lib/subnotify.js send |
| Customers | 1 a day and 3 a week | a portal post | _lib/custreach.js deliver |

Quiet hours stay: employees 6 PM – 7 AM, Owners until 9 PM, weekends quiet (staff); subs 6 PM – 7 AM; customers 7 PM – 7 AM.
**Staff daily digest** (off by default): the notice kinds marked "digest" go into ONE summary text or e-mail a day (default 4 PM)
instead of one text each.

**Data-entry mode**: every customer send is held until **2027-01-04** (_lib/pause.js), except a reply the customer asked for
(sign-in code / reset, STOP / HELP), an emergency reply and the first-appointment welcome. On 2027-01-04 a customer kind starts
only if its ⚡ Automations switch is ON. ON by default today, so these start then: lead texts (qualify / "a PM will reach out"),
missed-call text-back, the 7 AM release of held items and approved scheduled posts. Everything else listed below for customers is OFF
in ⚡ Automations and stays off until someone turns it on.

**New customers only** (owner 12/24, _lib/newcust.js): from 2027-01-04, 9 AM, automatic texts and e-mails go only to people first added on
or after that day (by phone, e-mail or address, not by job; unknown = from before). Customers from before see things on their portal page only.
Nothing that was waiting, held or approved before then is sent; it is archived and the office gets one list. What a person sends by hand,
codes a customer asks for, STOP / HELP and emergencies always go.

`;
for (const [aud, name] of AUD) {
  const rows = ST.ROWS.filter(r => r.aud === aud); if (!rows.length) continue;
  o += `## ${name}\n\n| Message | Channel | Trigger | How often | Who approves | Today | Bucket | Recommendation | Setting now | Wired |\n|---|---|---|---|---|---|---|---|---|---|\n`;
  rows.forEach(r => { o += '| ' + [r.label, r.ch, r.trigger, r.often, r.approves, r.today + (r.paused ? ' (waits for 2027-01-04)' : ''), B[r.bucket], r.locked ? 'Locked: ' + r.why : r.rec,
    r.locked ? 'Locked' : (r.modes && r.modes.length ? ML[r.def] : '-'), r.wired === 'yes' ? 'yes' : 'listed'].map(cell).join(' | ') + ' |\n'; });
  o += '\n';
}
o += '## Bucket lists (short)\n\n';
for (const b of ['required', 'useful', 'not']) {
  o += `### ${B[b]}\n\n`;
  for (const [aud, name] of AUD) { const l = ST.ROWS.filter(r => r.aud === aud && r.bucket === b); if (l.length) o += `- **${name}:** ` + l.map(r => r.label + (b === 'useful' && r.rec ? ' (' + r.rec.replace(/\.$/, '') + ')' : '')).join('; ') + '\n'; }
  o += '\n';
}
fs.writeFileSync(path.join(__dirname, '..', 'docs', 'MESSAGES.md'), o);
console.log('docs/MESSAGES.md', ST.ROWS.length, 'rows');
