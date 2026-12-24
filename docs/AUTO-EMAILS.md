# ✉️ Auto e-mails, sent from the PM's own Gmail (patch APPRSEND)

Owner, 12/9: "I want these auto emails we are going to do to be put in approvals and directly from the approval when I hit send
it will send the email from PMs or employees email." Then: "Not every auto email. Just make it easy to create an auto email. I do
want things that were originally going out on their own to go out."

**The automatic e-mails the CRM already sends are not changed.** They go out exactly as before. This patch adds a way to make
new automatic e-mails yourself.

## Making one

Open ✅ Approvals and tap **✉️ Auto e-mails**, then **＋ New auto e-mail**:

| Step | Choices |
|---|---|
| **When** | The job's status becomes ··· · N days before or after the job's **start date**, **completion date** or a customer **invoice due date** · An **estimate** was sent and there is still no answer after N days · A **new lead** comes in |
| **To** | The customer · The GC contact · Each sub on the job · Each supplier on the job |
| **Which jobs** | All jobs (a PM: all *their* jobs), some job types, or jobs you pick |
| **Subject / message** | Tap a field to insert it: customer first name, customer name, job name, address, PM name / phone / e-mail, start date, completion date, invoice #, invoice due, balance, their name, portal link, today |
| **Preview** | Shows the e-mail as you type. Pick a real job to see its real details. |

- **Who can make them:** Owners and admins, the office (every job), and PMs (their own jobs only). This is decided by role, never by name.
- **Who can change them:** admins can change any of them, and the person who made one can change that one. The choices are **Edit**, **⏸ Pause**, **▶ Resume** and **🗄 Archive**.
  An archived auto e-mail is kept with its history. Nothing is ever deleted.
- Each auto e-mail shows how many times it **fired** and how many drafts were **sent**.

## What happens when one fires

1. The CRM checks every 15 minutes. It uses the existing approvals sweep, so there is no new timer.
2. Each time an auto e-mail fires, it puts **one draft on ✅ Approvals for each person it goes to**. Nothing goes out by itself.
3. The draft shows **To**, **"✉️ Will send from: <name> <address>"**, the subject, the message and any attachments. You can **Edit** it and **Send** it, or choose **Don't approve**.
   **Change** lets you pick another active staff member's mailbox or office@ instead of the default sender. Only an admin, the office or the job's PM can change it.
4. **Send:** the e-mail goes out from the default sender, or from the person picked with Change. The default sender is:
   - for estimates and bids, the estimator;
   - otherwise the job's PM;
   - if the job has no PM, the employee who made the auto e-mail;
   - if none of those, office@.

   The e-mail goes through **that person's own Gmail**, so it appears in their Sent folder and replies come back to them.
   If Google does not allow this yet, the e-mail goes from **office@ with Reply-To set to that person**, and they get a copy (BCC).
   Afterwards the card says which way it went, for example "Sent from pm@… (their Gmail)" or "Sent from office@ with Reply-To …".
5. **The send is logged on the job.** The job's e-mail history (`gc_email_log`) records who approved it, who it was from, who it went to, when, and which way it went.
   The ✅ Approvals card keeps the same line.

## Safety rules

- **No backfill.** An event dated before you made the auto e-mail never fires it. Events older than a week never fire.
- **Go-live.** Nothing fires before the go-live cutoff (January 4, 2027). A draft about something dated before go-live is never e-mailed.
- **⏸ Data-entry mode.** Drafts are still made, but **Send is held**: nothing goes out and the draft keeps waiting with the note "Data-entry mode is on — not sent".
  When the mode ends (it ends by itself January 4, 2027), press Send again. Turning the mode off never sends anything by itself.
- **From Feb 1,** a draft nobody answers goes out after 24 hours. This is the existing ✅ Approvals rule, and the e-mail still goes from the person's Gmail.
  Because nobody clicked Send, it **waits for the sender's quiet hours** to end: employees from 6 PM, Owners from 9 PM, until 7 AM, and weekends.
  **When a person presses Send, it goes out at once.**
- 🔕 contact switches and the job's ⚙ Automations switches are still checked when it sends.
- A customer e-mail can never contain sub or supplier details: those fields are refused. A sub or supplier e-mail leaves out the customer's name.
- `AUTO_EMAILS_OFF=1` (Netlify) stops auto e-mails from firing. `APPRSEND_OFF=1` stops sending through Gmail, so drafts go from office@ with Reply-To instead.

## Owner setup: one step in Google Admin

The service account that 🌐 All GrayCo e-mail already uses (Gmail reading) needs **one more permission: sending.**

1. Go to **admin.google.com** and open **Security → Access and data control → API controls → Manage Domain Wide Delegation**.
2. Find the GrayCo CRM service account's **client ID**. It is the entry that already lists `https://www.googleapis.com/auth/gmail.readonly`. Click **Edit**.
3. Change the scopes so they read
   `https://www.googleapis.com/auth/gmail.readonly,https://www.googleapis.com/auth/gmail.send`
   and click **Authorize**. Google can take a few minutes, sometimes up to an hour, to apply it.
4. **Netlify needs no change.** The CRM uses the same `GOOGLE_SA_EMAIL`, `GOOGLE_SA_KEY` and `GMAIL_DOMAIN` that are already set. The optional switches are listed above.
5. In the CRM, go to **Admin settings → ✉️ Auto e-mails & send as staff** and press **Check now**.
   The check only asks Google for a sending pass and **never sends an e-mail**. It should say "✓ Working".
   If it says "✗ Not working", e-mails still go out, from office@ with Reply-To set to the person.

Each person must have a real Google Workspace mailbox at @grayco-cs.com. A shared address that is only an alias cannot be impersonated, so mail for that address uses the fallback.

## Where it lives

- Server: `netlify/functions/auto-emails.js` (the screen's calls, checked by role), `netlify/functions/_lib/autoemail.js` (rules, triggers, drafts, Send),
  `netlify/functions/_lib/apprsend.js` (who it is from, Gmail with MIME and attachments, the fallback, the dry check, the job log).
  `_lib/pause.js` sends an approved auto e-mail through `apprsend.deliver` **after** every other guard: data-entry mode, go-live, 🔕 and quiet hours.
  `portal.js` routes kind `autoemail` to the code above and lets the auto-send wait for the sender's quiet hours. `approval-escalate.js` runs the 15-minute check.
- Storage: gc_kv-style keys `gc_auto_emails` (the auto e-mails) and `gc_auto_email_state` (the last status seen on each job and the events already fired).
  They are kept in the service-only key table.
- Page: `tools/patch_APPRSEND.py` (`<script id="gc-patch-apprsend">`, console `_gcApprSend`).
- Tests: `node tools/tests/test_APPRSEND.mjs` (mocked Google token, Gmail and Resend).
