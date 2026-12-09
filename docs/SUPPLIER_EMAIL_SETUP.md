# Supplier accounts: send every invoice to invoices@ (patch SUPPLIERS)

The owner asked (12/9): *"Make Home Depot, Lowe's, Farrell-Calhoun, Ferguson, Sherwin-Williams and all our supplier accounts start
e-mailing to the invoices e-mail, so balances are current and everything double-checks."*

The CRM can only check what reaches it. Once each supplier sends **invoices and statements to `invoices@grayco-cs.com`** and
**order confirmations to `orders@grayco-cs.com`**, the CRM reads them by itself (the existing money mailbox: `bid-inbox.js` →
`_lib/money-mail.js`, `_lib/fa-orders.js`). Then **Accounting → 🏪 Supplier accounts** shows each account's balance and
how old it is, and the **⚠ Needs a look** list shows anything that does not match.

The statement is the safety net. If an invoice e-mail is ever missed, the next monthly statement still lists it, and the CRM shows
**"📨 Missing invoice: ask <supplier> to resend it or forward it to invoices@"**.

Tick each supplier off on the page (🏪 Supplier accounts → **Setup** → ✓ Done) as you finish it.

> Supplier websites change their menus often. Where these steps say **"Call the rep / Pro desk and ask for: …"**, we are not sure the
> setting is on the website. Ask for exactly what is written and the rep can set it up.

---

## 1. For every supplier: what to ask for

1. **Invoices and monthly statements** e-mailed to **invoices@grayco-cs.com**. Keep a second address (office@) as well if they allow two.
2. **Order / delivery confirmations** e-mailed to **orders@grayco-cs.com**.
3. **A PO / job name REQUIRED on every charge** ("no PO, no charge"). Staff write the CRM job's PO (e.g. `T601`) or the job name.
   This is the one thing that lets the CRM put a ticket on the right job by itself. Without it, the office has to ask.
4. **Who may charge**: a list of authorized buyers on the account. The ticket's "Recv'd by" name then tells the office whom to ask.
5. Write down for the CRM card: account # (**last 4 only**, the CRM never stores the whole number), terms (Net 30 / 10th prox),
   credit limit, and the rep's name and phone. Enter these on 🏪 Supplier accounts → the supplier → **Edit**.

## 2. Per supplier

### Home Depot (Pro Xtra / commercial charge account)
- homedepot.com → sign in with the **Pro Xtra admin** login → **Account** → **Profile & preferences**: set the e-mail for
  e-receipts to `invoices@grayco-cs.com`, or add `invoices@grayco-cs.com` as a user on the account.
- **Pro Xtra → Purchase Tracking**: turn on **"Job name / PO required"**. Pro Xtra Purchase Tracking lets you require a job
  name at checkout.
- **Commercial / Pro credit account statements**: *call the Pro desk or the credit line on the statement and ask for:* "monthly
  statements and invoices by e-mail to invoices@grayco-cs.com, and PO required on every charge".

### Lowe's (Lowe's Pro / Business Account / LAR)
- lowes.com → **MyLowe's Pro** → **Account** → e-mail / receipt preferences: `invoices@grayco-cs.com`.
- *Call the Lowe's Pro desk / Business Account service and ask for:* "**PO required** on our Business Account (LAR) and monthly
  statements e-mailed to invoices@grayco-cs.com".

### Farrell-Calhoun Paint (house charge)
The ticket the owner shared is a **HOUSE CHARGE** (Net 30). Its **Cust PO#** and **Cust Job** were **blank**, and the bill-to and
ship-to were GrayCo's own office. So the CRM cannot tell the job and must ask.
- *Call the store / the Farrell-Calhoun credit office (the "Remit to" on the ticket) and ask for:*
  1. "**Require Cust PO# on every house charge**, no PO = no charge."
  2. "E-mail every house-charge ticket / invoice and the monthly statement to **invoices@grayco-cs.com**."
  3. "Our authorized buyers are: …" (the people allowed to charge).
- Staff: say the job's **PO** (e.g. `T601`) at the counter and make sure it is printed in **Cust PO#**.

### Ferguson
- ferguson.com → sign in → **My Account** → **Account settings / Notifications**: invoice and statement e-mail =
  `invoices@grayco-cs.com`; order confirmations = `orders@grayco-cs.com`.
- *Call your Ferguson rep and ask for:* "a **PO / job name required** on every order on our account."
- (Do not mix up the supplier with GrayCo's new office on **5792 Ferguson Rd**. The CRM treats that address as our office, never
  as a supplier or a job.)

### Sherwin-Williams (PRO+ / commercial account)
- sherwin-williams.com → sign in to the **PRO+ / commercial account** → **Account** → e-mail for receipts and invoices =
  `invoices@grayco-cs.com`.
- *Call the store manager / your SW rep and ask for:* "**PO / job name required** on our commercial account, and the monthly statement
  e-mailed to invoices@grayco-cs.com."

### ABC Supply, SRS Distribution, Beacon, 84 Lumber, Gulfeagle (roofing / lumber)
- **ABC Supply**: myABCsupply → account settings: invoices and statements by e-mail → `invoices@grayco-cs.com`; orders →
  `orders@grayco-cs.com`. *Ask the branch:* PO required.
- **Beacon**: Beacon PRO+ → account / notification settings: invoices and statements → `invoices@grayco-cs.com`, order
  notifications → `orders@grayco-cs.com`. *Ask the branch:* PO required.
- **SRS, 84 Lumber, Gulfeagle**: *call the branch / rep and ask for:* "invoices and statements e-mailed to invoices@grayco-cs.com,
  order and delivery confirmations to orders@grayco-cs.com, and a PO required on every order."

### Any other supplier
On the page: 🏪 Supplier accounts → **+ Add account** (name). Then **Edit** → "Their e-mail domains" (e.g. `acmesupply.com`), so their
mail is recognized. Ask them for the same three things as in section 1.

---

## 3. Google Admin (Wesley, once, as a super admin)

### 3a. The three groups reach the CRM
admin.google.com → **Directory → Groups**. For each of **invoices@**, **receipts@** and **orders@** grayco-cs.com:
1. The group exists. (orders@ may be an alias on office@; see docs/ORDERS-SETUP.md.)
2. **Members** include the CRM copy: `invoices@in.grayco-cs.com`, `receipts@in.grayco-cs.com`, `orders@in.grayco-cs.com`
   (Member type: *Member*, delivery: *Each email*).
3. **Group settings → Who can post**: *Anyone on the web* (external senders like homedepot.com must be able to post).
4. Test: send an e-mail from a personal address to invoices@grayco-cs.com with a PDF called `invoice-test.pdf`. It should show up in the
   CRM within a few minutes (📥 Needs a job, or 🏪 Supplier accounts if the sender is a supplier).

### 3b. Supplier mail that still lands in office@ or a personal inbox is ALSO copied to the CRM
Some suppliers will keep e-mailing office@ or a person. A content-compliance rule copies their mail to the CRM as well. Nothing is
removed from the inbox.

1. admin.google.com → **Apps → Google Workspace → Gmail → Compliance** → **Content compliance** → **Configure** (or **Add another rule**).
2. **Description:** `Supplier mail copy to CRM invoices`.
3. **1. Email messages to affect:** ✔ **Inbound**.
4. **2. Add expressions:** **If ANY of the following match** → **Add** → **Advanced content match** → Location **Sender header** →
   **Matches regex** →
   ```
   (?i)@([a-z0-9-]+\.)*(homedepot\.com|lowes\.com|farrell-calhoun\.com|farrellcalhoun\.com|ferguson\.com|sherwin\.com|sherwin-williams\.com|abcsupply\.com|srsdistribution\.com|becn\.com|beaconroofing\.com|84lumber\.com|gulfeagle\.com)
   ```
   (Add any other supplier domain you add on the page, inside the brackets, separated by `|`.)
5. **3. If the above expressions match:** **Modify message** → **Also deliver to** → ✔ **Add more recipients** → **Add** →
   `invoices@in.grayco-cs.com` → **Save**.
6. Leave **Envelope filter** off, so the rule covers office@, billing@ and everyone's inbox.
7. **Save**. Order confirmations from these domains are already copied to orders@in by the rule in docs/ORDERS-SETUP.md. Both rules can
   run. The CRM keeps one copy of each e-mail (Message-ID and file fingerprint) and sorts invoice / statement / order / receipt by itself.

---

## 4. What the CRM does with it (nothing is paid, nothing is sent)

- **Reads** each supplier e-mail: invoice / statement / order / receipt, invoice or ticket #, amount, date, PO, job name, ship-to,
  terms, who picked it up, and **how it was paid**:
  - **charge account** (house charge, on account, Pro / commercial account, LAR, Pro Xtra Credit) means **owed**. It must come back on
    that supplier's invoice / statement, and it counts in the supplier balance.
  - **card** (type + last 4 only, e.g. "Visa …1234") means paid. It should match a line on the company card statement and is never
    expected on the supplier's statement.
  - **cash** means paid. If an employee paid, the office sees "Reimburse <person>?" and decides.
  - **check** means paid.
  - **unknown**: never guessed. Marked "needs a look".
  A field it cannot read is left blank and flagged **needs a look**. GrayCo's own office address (4007 Broadway Rd, 5792 Ferguson Rd)
  is never used as a job address.
- **Every ticket goes on a job** (charge or paid) and counts as that job's material cost once, as soon as it is on the job. Paid / owed
  is a separate status and never moves it. When the supplier's invoice or statement line for a ticket arrives, it **links** to the
  ticket (📄 Billed). The cost is never added a second time. An invoice with no ticket becomes the job cost itself (job by its PO, or
  the office is asked).
- **Links by itself only when certain**: the same invoice / ticket #, PO + amount + date, or the same supplier + date + exact total.
  Everything else is a **proposal** the office ✓ applies or ✗ dismisses.
- **⚠ Needs a look**: missing invoice (on the statement, not in the CRM), ticket with no job, invoice with no cost on its job,
  duplicates, amount differences, statement balance ≠ CRM open total, credits not applied, charge not on the statement, card receipt with
  no card-statement line, one purchase counted as both a charge and a card payment, cash to reimburse, a cost on a closed job.

Files: `netlify/functions/_lib/suppliers.js` (rules, shared with the page), `tools/suppliers_tail.js` (the page),
`tools/patch_SUPPLIERS.py`. Records: gc_kv `gc_supplier_accounts`, `gc_supplier_checks`.
Tests: `node tools/tests/test_SUPPLIERS_fn.mjs`, `node tools/tests/test_SUPPLIERS.mjs <build-dir>`.
