# crm@grayco-cs.com: send anything into the CRM (patch CRMINBOX)

Owner: *"Make a crm@grayco-cs.com for us to send anything we want into the CRM to catch it wherever it may be needed, whether
it's invoices, messages, opportunities, resumes etc. If we forward to that email it should go into CRM for review by admin and
office."*

## What the CRM does

Everything e-mailed or forwarded to **crm@grayco-cs.com** lands in **✅ Approvals → 📥 Sent to CRM (crm@)**. Only the **Admin**
and **Office** roles see it. **Nothing is filed by itself.**

- **The forward is unwrapped**, the way invoices@ does it: the card shows who forwarded it, the original sender, the original
  subject, a short preview and the original attachments (tap one to open it).
- **The CRM suggests what it is**, with the same detectors the other addresses use: invoice / bill, receipt, lead / opportunity /
  bid invitation, insurance / claim, supplier order, estimate / takeoff, résumé / applicant, a customer's or sub's message, or
  other. It also shows the job, customer or sub it matched (by e-mail, phone, PO or the job-site address).
- **One tap on the card:**
  - **📥 File as <the suggestion>**: the same intake as that address. An invoice becomes the invoice record (invoices@), a
    receipt goes to 📧 Receipts e-mailed in (receipts@), a lead goes to Leads → 📥 Lead Inbox (leads@), a claim goes to the
    claim (claims@), an order goes to the job's deliveries (orders@), an estimate is stored for the office (estimates@), and a
    résumé goes on Admin → Hiring at **Applied**. A customer's or sub's message goes on its job's e-mail history.
  - **File as…**: the same, as one of the other kinds.
  - **🏗 Attach to job…**: the e-mail goes on the job's e-mail history and its files go on the job's documents (staff only,
    never the customer portal).
  - **Archive (not needed)**: archived and kept. Nothing is ever deleted.
- **Kept once**: the same e-mail (Message-ID) or the same attachment (SHA-256) sent to crm@ twice is one card. An e-mail sent to
  crm@ **and** another CRM address (invoices@, leads@ …) is filed by that address and not asked about again.
- **Alerts**: the count shows on the ✅ Approvals badge. No texts or e-mails are sent, and customers never get anything.

## Setup: the Google Group (about 5 minutes, a Google Workspace admin)

The `in.grayco-cs.com` receiving domain must already show **Verified** in Resend (docs/LEAD-INBOX-SETUP.md, step 2). Nothing to
add on Netlify or Resend: crm@ uses the same webhook as leads@ and invoices@.

1. Go to **admin.google.com** and open **Directory → Groups**. Click **Create group**.
2. Name it **CRM**, with the group e-mail **crm@grayco-cs.com**. Add yourself as owner. Click **Next**.
3. Under **Who can post**, choose **Anyone on the web** (or **External** — anyone in the organization and outside it). Click
   **Create group**.
   - Without this, mail forwarded from outside GrayCo, and suppliers' or customers' e-mails sent straight to crm@, bounce.
4. Open the new group. Click **Members → Add members**.
5. Type `crm@in.grayco-cs.com`. Turn on **Add directly** (no invitation), then click **Add to group**.
6. Optional: add the office and the admins as members too, if they want a copy in their own inbox.

**Test:** from your own e-mail, forward any invoice PDF to **crm@grayco-cs.com**. Within a minute or two it shows in
**✅ Approvals → 📥 Sent to CRM (crm@)** as "Looks like: Invoice / bill". Tap **Archive (not needed)** afterwards.
Every e-mail that reached crm@ is also listed in **📬 Mail received** (with what the CRM did with it).

## Tell the team

- Forward anything for the CRM to **crm@grayco-cs.com**: invoices, receipts, leads, bid invitations, insurance mail, order
  confirmations, takeoffs, résumés, customer or sub e-mails.
- The specific addresses still work and still file by themselves: invoices@, receipts@, leads@, claims@, orders@, estimates@.
  Use crm@ when you are not sure, or for anything else.

## Files

- `netlify/functions/_lib/crminbox.js`: the unwrapping, the suggestion, the queue (gc_kv `gc_crm_inbox` in the lead inbox's
  private table), File / Attach / Archive.
- `netlify/functions/bid-inbox.js`: crm@in mail is handed to crminbox.js; `?crminbox=1` (admins and the office) for the page.
- `index.html` `gc-patch-crminbox` (tools/patch_CRMINBOX.py, tools/crminbox_tail.js): the cards in ✅ Approvals and the count.
- Tests: `node tools/tests/test_CRMINBOX.mjs .`
