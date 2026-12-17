# Lien notices for past-due invoices (patch LIENNOTICE)

> **These are questions to ask your attorney, not legal advice.** The CRM does not decide what the law requires. It drafts a notice from a template, and your attorney decides what that template says, who gets it, how it is delivered and when it is due.

## What the owner asked for

> "Ranking of dates — anyone over 30 days [past due] does draft a lien notice for the PM to possibly use, because that's law. If MS or Arkansas have different lien notices, we have to follow the law. We want it to be approved though and not automatic … If not, we have to do the notice at the least in the portal and texted."

## What the CRM does

1. **💸 Past-due ranking** (▥ Invoices page; a PM whose tab list has no Invoices page sees it at the top of ✅ Approvals). Every unpaid customer invoice that is past due, ranked by days past due in four groups: 0–30, 31–60, 61–90 and 90+. Each row shows the customer and job, the PM, the state (TN, MS or AR, taken from the job address) and the amount.
   - Admins and the office see every job. A PM sees only their own jobs. Nobody else sees it. Supers see no money.
   - The ranking is built from the invoices the page already has, so opening it does not read the cloud.
2. **📜 Lien notice draft at 31+ days past due.** Each morning (7 AM to 5 PM, once a day), the server sweep drafts one notice for each customer invoice that is **more than 30 days** past due. A notice is drafted on day 31, not day 30. The sweep runs in `auto-wins.js` under the ⚡ switch **"📜 Lien notice drafts (31+ days past due)"**.
   - Each invoice gets only one draft.
   - The job's PM gets a To-Do, a 🔔 and a ✅ Approvals card: "📜 Lien notice draft ready — *customer* · $X · N days". If the job has no PM, the admins get them instead.
   - The draft is filled in from the state template, the job and the company settings.
3. **Approval is required.** Nothing is sent automatically. The PM or an admin opens the card, can edit the text, and then chooses one of two options:
   - **✋ Not now (customer says they'll pay).** Enter a note and a recheck date (the default is 7 days later). On the recheck date the card comes back with a new To-Do.
   - **✅ Approve and send.** One tap sends it, with no second step. It:
     - **(a)** posts the notice to the customer portal as a PDF document under **Notice**;
     - **(b)** sends **one** text: "GrayCo: a notice about your past-due balance of $X is in your portal: *link*". Quiet hours, STOP, "declined" and 🔕 all apply. A commercial or GC job, or a phone number that came in on a commercial bid, is **never** texted. Data-entry mode can hold the text too;
     - **(c)** makes a print-ready PDF. If the state template has "Office mails it by certified mail" or "Office records it" ticked, the office also gets a To-Do to mail or record the paper copy. That To-Do is a job to do, not an approval.
   - Approval is blocked while any `[[blank]]` remains in the text.
   - Everything is logged on the job.
   - **The CRM never files or records anything itself.**
   - **After a person sends, nothing waits on anyone** (owner rule, 12/17: "a person sending a document never needs a second approval"). There is no further ✅ Approvals card, To-Do or 🔔 for anyone. The only exception is the paper-copy To-Do in (c), and only when the template asks for it.
4. **📜 By hand.** On the ranking, the job's PM or an admin can tap **📜 Lien notice** on any past-due row, at any number of days. The same sheet opens, with a **📜 Send now** button that sends at once (portal, one text, PDF).
   - It never makes an Approvals card, a To-Do or a 🔔.
   - The job log records who sent it.
   - If the invoice already has the system's draft, the button opens that draft. It never makes a second notice.
   - If a notice opened by hand is closed without sending, it becomes the system's single card once the invoice reaches day 31.
   - Once a notice is sent, the row shows "✅ notice sent" and the button is gone.
5. **When an invoice is paid**, its draft closes as "paid". The record is archived and kept, not deleted, and the invoice drops off the ranking.
6. **⏳ Deadline watch.** If an admin enters a state deadline (N days after the last day of work), the card shows a countdown and rings a 🔔 7 days before the deadline, once. If no deadline is entered, the card says **"deadline not set — confirm with attorney"**. The separate per-job tracker in 🧰 Job tools → ⚖️ Liens & waivers (`docs/LIEN-DEADLINES.md`) is unchanged.

## The templates (⚙ Admin → 📜 Lien templates)

| State | What the CRM has now | Status |
|---|---|---|
| Tennessee | "Notice of Intent to Lien — Tennessee" from 📚 Company Documents (`tools/legal3_docs.py`) | DRAFT. Never attorney-reviewed. Has `[[blanks]]` for counsel. |
| Mississippi | "Notice of Intent to Lien — Mississippi" from 📚 Company Documents | DRAFT. Never attorney-reviewed. Has `[[blanks]]` for counsel. |
| Arkansas | "Notice of Intent to Lien — Arkansas" from 📚 Company Documents | DRAFT. Never attorney-reviewed. Has `[[blanks]]` for counsel. |
| Any other state | "ATTORNEY REVIEW REQUIRED — template text needed for *State*" plus the job fields only | Placeholder. |

The built-in wording is copied from the existing company documents. Only the merge fields were changed. **No legal language, deadline or citation was added.** A test checks the wording against `tools/legal3_docs.py`.

If an admin presses **"Clear the text"**, that state also uses the placeholder.

An admin can paste or upload (.txt) the attorney's wording for each state, then:

- tick **Attorney approved**;
- tick **Office mails it by certified mail** and/or **Office records it**;
- enter the **deadline** in days after the last day of work, with a short description.

Fields in `{{double braces}}` are filled from the job. Anything in `[[double brackets]]` must be filled in before the notice can be approved.

| Field | What it fills |
|---|---|
| `{{notice_date}}` | Today's date |
| `{{owner_name}}` | The customer on the job |
| `{{owner_mailing_address}}` | The customer's mailing address, or the job address if there is none |
| `{{property_address}}` | The job address |
| `{{job_name}}` | The job name |
| `{{invoice_number}}` | The invoice number |
| `{{invoice_date}}` / `{{due_date}}` | The invoice dates |
| `{{days_past_due}}` | Days past due |
| `{{amount_due}}` | The unpaid balance |
| `{{first_work_date}}` / `{{last_work_date}}` | Dates from the job |
| `{{pm_name}}` | The job's PM |
| `{{company_legal_name}}` / `{{company_address}}` / `{{company_phone}}` / `{{company_licenses}}` | The company settings (🏢 Company info) |
| `{{state_name}}` | Tennessee, Mississippi or Arkansas |

The full list is under "Fields you can use" on the templates screen.

## Owner setup (🔧 Owner setup → "📜 Have your attorney provide / approve the TN, MS and AR lien notice templates and deadlines")

1. Send this page and the three DRAFT notices (📚 Company Documents → Notice of Intent to Lien — TN / MS / AR) to your attorney.
2. Ask the questions below for each state.
3. Paste or upload the attorney's wording in ⚙ Admin → 📜 Lien templates. Tick **Attorney approved** and the mail/record boxes, and enter the deadline.
4. Decide whether the one text may go out while data-entry mode is on (it pauses customer messages until 2027-01-01). Until then the text may be held, but the portal notice and the PDF still work.
5. Leave the ⚡ switch "📜 Lien notice drafts" on. It only drafts. Turn it off to stop new drafts.

## Questions to ask your attorney, for each state (TN, MS, AR)

*These are questions, not answers. The CRM does not assume any of them.*

**Who to notify**

- Who must receive a notice: the property owner only, or also the lender, the general contractor or others?
- If the owner of record differs from the customer on the job, who gets it?
- Does the answer change when GrayCo is the prime contractor versus a subcontractor, or on residential versus commercial jobs?

**A notice before the lien (pre-lien or intent-to-lien)**

- Is a notice required **before** a lien can be filed? If so, what must it say, word for word?
- Is a notice required at the **start** of the job (a contract-time or "notice to owner") for the lien to be valid? Does our contract already include it?
- Is the 30-days-past-due point the right time to send a notice, or should it go earlier or later?
- Should the text message and portal notice say anything differently, or stay as short as they are now?

**Timing from the last work**

- How many days after the last day of work (or the last materials delivered) must the notice be sent?
- How many days after that must a lien be recorded? How many days after recording must a lawsuit be filed to keep it?
- What counts as the "last day of work"? Does warranty or punch-list work count?
- What number of days should go in the deadline box for each state, and what should the description say?

**Recording**

- Where is a lien recorded (which county office)?
- Does it need to be notarized or sworn, and are there filing fees?
- Must a copy be served or mailed to the owner after recording?
- Who at GrayCo may sign it?

**Delivery method**

- How must the notice be delivered: certified mail with return receipt, personal service, regular mail?
- Is posting it to the customer portal plus a text acceptable as an **extra** notice, or does it create any problem?
- Do we need proof of delivery kept on the job (green card, tracking number)?
- Is email acceptable for anything?

**Wording and amounts**

- What must the notice include: a legal description of the property, the amount, a dates-of-work statement, the contractor's license number, a statutory warning?
- Can late fees or interest be included in the amount?
- Is there language we must **not** use?

**When the customer pays or disputes**

- If the customer pays after the notice, do we need to send a release or a lien waiver?
- If the customer disputes the amount, what should the PM do before approving a notice?

## Where it lives

- `liennotice-core.js`: the rules, shared by the page and the server (ranking, buckets, state from the address, templates, fill, deadline).
- `netlify/functions/_lib/liennotice.js`: the morning sweep, Not now, approve, and template saving.
- `netlify/functions/_lib/liennotice-pdf.js`: the print-ready PDF.
- `netlify/functions/lien-notice.js`: the staff endpoint (gated by role).
- `tools/liennotice_ui.js`: the page part, patched into index.html by `tools/patch_LIENNOTICE.py`.
- Records:
  - `gc_lien_notices`: the drafts. They are archived, never deleted.
  - `gc_lien_templates`: the admin's templates.
- Tests:
  - `tools/tests/test_LIENNOTICE_fn.mjs`: server and rules.
  - `tools/tests/test_LIENNOTICE.mjs`: in the browser.
