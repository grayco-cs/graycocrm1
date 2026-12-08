# Accounting plan: the CRM as the company's books (audit + plan, no code yet)

*Written 12/8/2026 for the owners, the office and the company's CPA. Plan only: nothing in the CRM changes from this file.*

## Summary (for the owners)

1. **Today the CRM tracks money well for running jobs** (invoices, payments, job costs, sub bills, card charges, aging, job profit, a 941 worksheet, the ADP hand-off), but it is **not a set of books**: there is no double-entry ledger, no balance sheet, no trial balance, no closed periods and no tamper-proof history. QuickBooks stays the official books.
2. **The office's biggest problem is matching**: there are about a dozen different lists to work ("To Match", "Needs a match", "Needs a job", "Needs a look", "Match this invoice", "QuickBooks needs a home", "Auto-matched (review)", card Transactions, Payment match, Expense inbox, Supplier statements, Duplicates), and some screens still place items on a job by a *guess* (job name, the customer's only job, a vendor's usual job, a one-letter name match).
3. **Phase 1 fixes that first**: one "Match & approve" screen. The CRM files an item by itself only on an exact job/invoice number, an exact PO, or a rule the office approved; everything else is a plain-words question with evidence and the top jobs, answered with one tap. No guessing.
4. Under it, Phase 1 also lays the **foundation: a real double-entry ledger in the database** that only the server writes, never a browser. Every approval posts to it and shows the effect on the job's and the company's P&L.
5. A **"P&L check" panel** lists everything that makes this month's P&L uncertain (unmatched, uncategorized, missing bills, duplicates, differences from QuickBooks), so the office knows when the numbers are right.
6. **Phase 2 is payroll**: hourly crew sign in to the CRM on their phone (company e-mail + password, or cell number + text code); signing in for the day clocks in and a deliberate log-out clocks out (or a text to the GrayCo line: "clocking out for the day"); a forgotten clock-out becomes a question, never a guessed time; PM approves the week; office clears questions; Thursday approval; the CRM makes the ADP file (RUN or Workforce Now layout is a setting); ADP's register comes back in and posts wages to jobs and the ledger.
7. Phases 3 to 8 add the rest of what QuickBooks does: real financial statements by company and job, bills/checks/vendor credits, bank & card feeds with reconciliation, sales tax and 1099s, construction WIP / over-under billing, budgets, recurring entries, closing, and cut-over tooling.
8. **Accuracy is proven, not assumed**: the trial balance must balance every night; every week the CRM is compared with QuickBooks (read-only connector) line by line; at least one full tax year runs in parallel; the CPA signs off; then the CRM takes over at a year-end with opening balances from QuickBooks.
9. Gap count against QuickBooks Online and contractor needs (64 features): **15 have, 32 partial, 17 missing** (inventory not needed).
10. **Decisions needed from the owners** are listed at the end (QuickBooks plan, cash vs accrual, bank-feed provider, payroll tax filing, CPA involvement, one set of books or three, ADP product, crew sign-in). Two are already answered: ADP product is "not sure yet" (make it a setting) and crew sign-in is "either".

---

## Contents

1. Audit: what the CRM has for money today
2. Audit: matching today, and what is confusing for the office
3. Audit: time clock, sign-in and payroll today
4. QuickBooks Online feature list
5. Gap table (QuickBooks feature → CRM status → what to build)
6. Architecture: the ledger
7. P1 design: the office's "Match & approve" screen
8. P2 design: crew sign-in, time clock and payroll to ADP
9. How accuracy is proven, and cut-over
10. Phased plan
11. Owner decisions

---

## 1. Audit: what the CRM has for money today

**How money data is stored today.** Almost every money record is a whole JSON list in the `gc_kv` key/value table
(also mirrored in `app_data`), written by staff browsers and merged between computers:
`invs` (invoices, client + sub + supplier), `expenses`, `projectPayments`, `gcAcctRegister` (the "accounting register",
a single-entry list), `ccTrans` / `ccCards` (company cards), `cos` / `changeOrders`, `payrollRuns`, `payrollProfiles`,
`payrollW4`, `payrollSettings`, `payrollTaxPayments`, `timesheets`, `gc_check_queue`, `subs`, `vendors`, `customers`.
Approvals and matching keep their own keys (`gc_invoice_approvals`, `gc_expense_approvals`, `gc_payroll_approvals`,
`gc_payroll_week_approvals`, `gc_pay_matches`, `gc_money_rules`, `gc_acct_needs`, `gc_acct_auto`, `gc_acct_rules`,
`gc_decisions`). Owner-only cash figures (`gc_cash_anchor`, `gc_accounts_cfg`, `gc_accounts_ledger`) live in `gc_admin_kv`.
Employee bank info lives encrypted in the server-only table `gc_payroll_bank`. Online payments land in `gc_portal_payments`
(marked paid only by the processor's signed webhook). Money arriving through the intake door waits in `gc_pending_money`.

**What this means for the books.** Records are editable lists that browsers rewrite. The CRM already needed a "decisions
ledger" (patch ACCTSTICK, `gc_decisions`) because older copies from another computer kept undoing approvals. That patch
works, but it is the clearest sign that a browser-written list cannot be the official books. The plan keeps these lists
as the *working* records and adds a server-only ledger beside them (section 6).

| Area | Where (patches / functions) | Data | What it does | Complete / reliable? |
|---|---|---|---|---|
| Client invoices | React bundle ▥ Invoices; patches INVLINK, INVALL, INVJOB, GCINVFIX, DRAW1040, CONTRACTAMT; `_lib/invoice-pdf.js`, `invoice-view.js`, `invoice-track.js` | `invs` | Draw schedules (10/40/40/10 default), progress billing, G702/G703 pay apps with retainage, e-mail + tracking, approval before send (`gc_invoice_approvals`) | Good for billing. Status is a field anyone with access can edit; no posting |
| QuickBooks Bcc intake | `_lib/money-mail.js`, `money-box.js`, `subinv.js` (`ownInvoice`, `clientDup`); patch MONEY; docs/MONEY-SETUP.md | `gc_mail_money` → `invs` | QuickBooks' copy of an invoice e-mailed to the invoices mailbox becomes a sent client invoice on the job (never twice) | Works once the QuickBooks "Bcc" setting is on. Job placement by address / customer |
| QuickBooks CSV import | patches QBCSV, QBMULTI, QBFACT, ACCTSIMPLE, ACCTFIX, SWEEPQB; docs/QUICKBOOKS-CSV.md, ACCOUNTING-CHECK.md | `invs`, `expenses`, `gc_qbcsv_batches`, `gc_qb_memo_jobs` | Invoice List, Transaction List, P&L Detail, Bill List, A/R aging, contact lists; idempotent; history mode never mails | Thoroughly tested (10/23 check). "QuickBooks is fact" (QBFACT) means imported rows skip approval; invoices before a cut-off date *count as paid at read time* (not stored) |
| QuickBooks API | `qb-callback.js` (OAuth), `qb-proxy.js` (auth URL + refresh), `qb-files.js`, `money-intake.js?qb=1` (webhook) | `gc_qb_tokens` | Connect button and token refresh exist; webhook needs `QB_WEBHOOK_VERIFIER` + `CRM_DRAIN_TOKEN` | Not in use; no read/write sync |
| Customer payments | patches PAYMATCH, PASTPAY*, PORTALPAY; `portal-pay.js`, `_lib/portalpay.js` | `projectPayments`, invoice `invoicePayments`, `gc_pay_matches`, `gc_portal_payments` | Record payments, partials; bank-statement deposit → invoice suggestions; portal card/ACH checkout | Portal pay is built, waiting on processor keys (Stripe). "Direct deposit, no cards yet" wording (PAYDD, PAYCARD) |
| Estimates / contracts / change orders | ESTFLOW, ESTMATH*, CONTRACTAMT, CONTRACTREAD*, portal signatures | `estimates`, `cos`, `changeOrders`, `gc_changeorder_approvals` | Contract comes only from a signed paper; COs signed or declined in the portal raise the contract | Good |
| Job costing | Job Profit tab, Est vs Actual, JOBPO, POAUTO, ACCTJOB (account work orders) | `expenses`, `invs` (sub/supplier), payroll labor | Billed vs cost vs margin goal per job; PO spend by sub; small work orders under one account job | Good operational view; costs are counted from lists, not from posted entries |
| Sub bills / sub pay | SUBINV, SUBPAYWED, SUPPLIERPAY, LUMPACCT, ADPPAY "Sub check run", BILLPORTAL; `_lib/subinv.js`, `subinvmake.js` | `invs` (type sub), `gc_check_queue`, `gc_sub_pay_terms`, `gc_lump_payments` | E-mailed sub invoices read and booked; PM then office approval; pay Friday rule; check run CSV; COI / W-9 / agreement holds | Good workflow; no A/P account, a "bill" and an "expense" are different lists |
| Supplier bills / statements | SUPPLIERINV, SUPSTMT, STMTPDF, BILLMATCH; `_lib/stmt-read.js`, `shipto.js` | `expenses`, `gc_stmt_senders`, `gc_acct_notstmt` | Supplier statement → each line matched to its bill and job; pay the statement at once | Good; statement matching is one more separate screen |
| Purchase / material orders | MATORDER, JOBPO, POAUTO, PO guard (`po-guard.js`, `_lib/poguard.js`), `gc_orders`, `gc_supplier_pos` | job PO tokens, `gc_orders` | Every job has a PO token; materials from the signed estimate → quote request / PO e-mail | No PO document with amounts that a bill is matched against (no 3-way match) |
| Company cards + statements | Credit Card Entry, Expenses → CC Statement, MONEY "Import card statement", STMTPDF (PDF/CSV), Transactions tab | `ccTrans`, `ccCards`, `gc_card_charges`, `gc_card_holders`, `gc_money_rules` | Statement import with balance check and duplicate check; vendor → category/job rules | Works; manual import monthly (no live feed) |
| Bank statements | STMTPDF "Import bank statement", Monthly Bank Check, Bank Accounts | `expenses`, `gc_accounts_ledger` (admin) | Checks / withdrawals become paid expenses; deposits listed, matched to invoices | No reconciliation (statement vs book balance with cleared items) |
| Money intake door | `money-intake.js`, docs/money-intake.sql (MONEYINTAKE) | `gc_pending_money` | Queue for QuickBooks webhooks and partner companies' money records | Built; not switched on |
| Payroll | Run Payroll engine (PAY, PAYCHECK, PAYEDIT2, LINEAPPR, PAYREPLACE…), ADPPAY "ADP hand-off", PASTPAY (enter from paystubs), `paystubs.js`, `adp.js` | `payrollRuns`, `payrollProfiles`, `payrollW4`, `timesheets`, `payrollStubs_<year>`, `gc_payroll_approvals`, `gc_payroll_week_approvals`, `gc_payroll_bank` | Hours → pay inputs → ADP CSV (Workforce Now EPI layout); also a full withholding engine (Pub 15-T) that reproduces ADP stubs | Two engines: ADP is the real payroll, the CRM also computes it. Settings (company code, earnings codes, file numbers) not entered yet |
| Payroll taxes | F941, F941ACK, F941L7, TAXALERTS (`_lib/taxcal.js`), MSCONTAX | `payrollTaxPayments`, `gc_tax_paid`, `gc_tax_calendar` | 941 worksheet + filled PDF, FUTA/SUTA estimates, tax calendar alerts | Worksheet only; ADP files the returns. W-2/W-3 are ADP's |
| ACH / NACHA | Sub check run CSV "for printing checks, sending ACH or QuickBooks bill-pay" | none | No NACHA file is produced; sub bank info is deliberately not stored | Missing (by design so far) |
| W-9 / 1099 | W9AUTO (`w9-dated.js`, `_lib/w9auto.js`, `w9pdf.js`), SUP1099, AUTAI W-9 reading | `gc_tax_ids` (admin), sub records (masked) | Our own W-9 dated today; subs' W-9s read; 1099-NEC "subs we paid" and "1099s we receive" lists | Data exists; no 1099 totals by box, no e-file |
| Lien waivers | `lien.js`, `_lib/lien.js`, `lien-deadlines.js`; docs/LIEN-DEADLINES.md | lien records | Request / sign / upload sub waivers; close-out hold; lien deadline reminders | Good |
| Retainage | G702/G703 pay apps (10% unless contract says otherwise), sub invoice retainage fields | on invoices | Retainage shown on pay apps | No retainage receivable / payable balances or release tracking |
| Reports | Accounting Home: Money In (AR aging), Money Out, Next 8 Weeks, Job Profit, Profit & Loss (accrual / cash revenue, drill-down, PM view); Classic P&L; Reports; Tax Center; Expense Center; Marketing P&L | computed at read time | All numbers tie to the Dashboard (checked 10/23) | P&L is built from lists, not a ledger; costs only on one basis; no balance sheet, trial balance, GL |
| Access | positions engine (docs/POSITIONS-PLAN.md, `_lib/positions-core.js`), `gc_staff.payroll`, `gc_admin_kv` | | Caps `money.accounting`, `money.bank` (owner-only), `payroll.prepare`, `payroll.view.owner` (owner-only) | Good base for "who sees what" |

---

## 2. Audit: matching today, and what is confusing for the office

### 2.1 Every place that puts money on a job

| Finder | What it matches | How it decides today |
|---|---|---|
| Sub-invoice router (`_gcMatchSubInvoice`, every 90 s) and server `_lib/subinv.js` | E-mailed / dropped sub invoices and supplier bills | PO, then job address, then "the sub's only open job" (the last is a suggestion since BILLMATCH) |
| BILLMATCH (`_lib/billmatch.js`, also inlined as `window._gcBillMatch`) | The rule every bill finder calls | Auto only by **PO**, **street address** or **customer name** (customer-name match allows a one-letter spelling difference) |
| POAUTO | Expenses / receipts with an open job's PO | Filed with **no approval** ("Auto-filed by PO") |
| FINDJOB / INVLINK "sure" | Client invoices and bills | Score-based; customer name alone never links |
| QBCSV + ACCTSIMPLE "Upload from QuickBooks" | Every QuickBooks row | Auto-applied when "HIGH confidence": QuickBooks number, payment fits invoice, **job name**, **the customer's only job**, a learned rule; shown in "Auto-matched (review)" |
| Card statement import (MONEY) | Card charges | PO in memo → vendor rule → address in memo → **the vendor's usual job in the last 60 days**; "Use the suggestions" places all of them |
| Supplier statement (SUPSTMT) | Statement lines | Invoice #, then amount + date; job by PO / ship-to address |
| Bank import / PAYMATCH | Deposits → invoices | "Certain" deposit → invoice match written to `gc_pay_matches`, office confirms |
| CompanyCam (CCMATCH) | Photo projects (not money) | sure / likely / none, with Undo: the best pattern in the CRM today |

### 2.2 What is confusing (concretely)

1. **Too many lists for one job.** The office answers "which job is this?" in at least twelve places: Accounting → To Match;
   Accounting → Needs a match; To-Do → Needs a job; ⚠ Needs a look (ACCTAUTO); ✅ Approvals → "Match this invoice";
   Office To-Do → "QuickBooks import — needs a home"; "QuickBooks invoices to confirm"; ✓ Auto-matched (review);
   Transactions (unmatched card charges); Payment match; Expense inbox; Supplier statements; Duplicate check. Some count
   each other ("plus the counts waiting in the other review lists one tap away"), so the totals on the menu and on the
   screen do not always agree.
2. **Too many doors for the same import.** A card statement can go in through the To-Do, the 💎 hub, Accounting → More tools,
   Credit Card Entry, Expenses → CC Statement, the Expense Center or Bank Accounts. Seven buttons, one action.
3. **Rules disagree with each other.** BILLMATCH says a job name is only a suggestion, but the QuickBooks upload still
   auto-applies on a job name or "the customer's only job", and the card import suggests "the vendor's usual job". The
   office cannot tell which items the CRM placed by fact and which by a guess.
4. **Reasons are missing or technical.** Many rows say "not sure (score 72)" or "remembered" instead of a question in plain
   words with the evidence beside it.
5. **Buttons differ per list**: Confirm / Pick another / Link / Link to job / Use this job / Book it on this job / Match /
   Approve… / Review / Open / Not real / Mark not needed. Undo exists in some lists and not others.
6. **Popups and full-screen overlays** in older paths (Approve panel, Classic screens); newer patches moved to inline rows.
7. **No "am I done?" signal.** Nothing tells the office "this month's P&L is now correct"; checking it means comparing
   with QuickBooks by hand (ACCOUNTING-CHECK step 8).
8. **QuickBooks "fact" skips review.** QBFACT means a QuickBooks row never asks anything, even when its job is uncertain;
   invoices before a cut-off "count as paid" only when read, which a ledger could not reproduce later.

---

## 3. Audit: time clock, sign-in and payroll today

- **Time clock.** Field app (GrayCo Field, FIELDPORTAL / FIELDSIMPLE) has Clock in / Clock out on Home, asks which job when
  there are several, records location (browser geolocation) under a signed Clock-In & Location policy, has an emergency
  call-out clock, a meal-break notice and an end-of-day best-effort clock-out on tab close. No automatic missed-punch
  detection.
- **Where punches live.** Each person writes only their own `gc_timeclock_<their e-mail>` key (docs/timeclock-access.sql,
  FIELDFIX7); admins / payroll people merge them into `timesheets` (payroll-only since SEC2). **The key and its security rule
  are built from the sign-in e-mail**, so a person without an e-mail cannot have punches today.
- **Approval.** Thursday payroll review (`gc_payroll_week_approvals`, AUTO-PAY arms the Friday draft), line-by-line
  approve / deny / edit (LINEAPPR, DRAFTEDIT). Pay Friday.
- **Pay inputs.** Day rate, commission from collected payments, PM bonus, per diem, mileage, tool allowance, reimbursements
  (pay extras). **PTO**: the handbook's PTO policy is still blank; the time clock records on-site hours only.
- **Labor job cost.** Approved runs are posted to the accounting register with their job (WAGESBOOKS); runs entered from
  paystubs are not (wages already in QuickBooks).
- **ADP.** ADPPAY's hand-off builds a Workforce Now pay-data (EPI) CSV per period; company code, earnings codes, file
  numbers and batch ID are settings not filled in yet. The `adp.js` API path waits for an ADP Marketplace connection.
- **Staff sign-in.** E-mail + password (Supabase password grant) for people on `gc_staff`, "Forgot password" by e-mail
  (`password-reset.js`). Text codes exist only for subs / suppliers / customers (`_lib/codetext.js`, `portal-access.js`).
  **An hourly worker without an e-mail address cannot sign in today.** A worker with a personal e-mail can, if the office
  adds it to `gc_staff`.

---

## 4. QuickBooks Online feature list (Plus / Advanced, as a contractor uses it)

- **Books core:** chart of accounts (types: bank, A/R, other current asset, fixed asset, A/P, credit card, other current
  liability, long-term liability, equity, income, COGS, expense, other income / expense); double-entry general ledger;
  journal entries; closing date with password; audit log; opening balances.
- **Sales:** customers (with sub-customers / projects), estimates, invoices (progress invoicing), sales receipts, credit
  memos, refund receipts, delayed charges, receive payment, undeposited funds → bank deposit, statements, online payments.
- **Expenses:** vendors, bills, pay bills, checks, expenses (card / debit), vendor credits, purchase orders, 1099 contractor
  tracking + 1099 e-file, mileage.
- **Banking:** bank and card feeds, bank rules, match / add / exclude, receipts capture, reconciliation with reconciliation
  reports, transfers, credit card payments.
- **Taxes:** sales tax (rates, agencies, returns, payments), payroll taxes (941, 940, state withholding and unemployment,
  W-2 / W-3) when QuickBooks Payroll is used.
- **Payroll and time:** payroll runs, time tracking (QuickBooks Time), job costing of labor.
- **Projects / job costing:** projects with income, costs, labor, profitability; classes and locations as dimensions
  (here: one per company); budgets (by account, class, customer).
- **Automation:** recurring transactions, products and services (items), inventory (not needed), attachments.
- **Reports:** P&L (by class / customer / month), balance sheet, statement of cash flows, A/R and A/P aging, trial balance,
  general ledger, transaction detail, job (project) profitability, sales by customer, expenses by vendor, 1099 summary,
  payroll summary; for construction (Advanced or the CPA's workpapers) WIP schedule with over / under billing.
- **Company:** multi-user roles, accountant user, fixed assets and depreciation (usually the CPA's entries), loans, owner's
  equity and draws, multi-company consolidation (Advanced, or outside tools).

---

## 5. Gap table

Status: **Have** = the CRM does it well enough to keep; **Partial** = pieces exist; **Missing** = not there.
Size: **S** ≈ days, **M** ≈ 1–3 weeks, **L** ≈ a month or more. "Needs" = an owner or outside party is required.

| # | QuickBooks feature | CRM today | Status | What to build | Size | Needs |
|---|---|---|---|---|---|---|
| 1 | Chart of accounts | ~15 expense categories in the Expense Center | Partial | `gl_accounts` table imported from QuickBooks' list, with types; categories map to accounts | S | QuickBooks Account List export |
| 2 | Double-entry general ledger | none (`gcAcctRegister` is single-entry) | Missing | Ledger tables + one posting function (section 6) | L | — |
| 3 | Journal entries | none | Missing | Owner/accountant screen for manual entries, reversing entries | M | — |
| 4 | Opening balances | documented, owner-only cash anchor | Partial | Import QuickBooks trial balance as an opening entry at cut-over | S | CPA confirms |
| 5 | Customers / projects | customers + jobs | Have | Link to ledger dimension | S | — |
| 6 | Vendors / subs | subs + vendors | Have | Link to ledger dimension; 1099 flag | S | — |
| 7 | Estimates | full estimating | Have | — | — | — |
| 8 | Invoices / progress invoicing | draws, G702/G703, approvals | Have | Post to ledger (A/R, income, retainage receivable) | M | — |
| 9 | Sales receipts | none | Missing | Paid-at-sale document (maintenance, small jobs) | S | — |
| 10 | Credit memos | read from QuickBooks imports only | Partial | Credit memo document + apply to invoice | S | — |
| 11 | Refund receipts | refunds lower costs; no customer refund | Partial | Customer refund document | S | — |
| 12 | Receive payment | payments, partials, portal webhook | Have | Post to Undeposited Funds / bank | S | — |
| 13 | Undeposited funds / deposits | deposit → invoice suggestions | Partial | Deposit batches that match the bank line | M | — |
| 14 | Online payments | Stripe checkout + webhook built | Partial | Turn on; post fees | S | Owner: processor sign-up + keys |
| 15 | Customer statements | monthly statements exist | Have | — | — | — |
| 16 | Bills (A/P) | sub invoices + supplier bills (as expenses) | Partial | One "bill" record with A/P posting; expenses = paid-now only | M | — |
| 17 | Pay bills | check run, lump-sum, supplier statements, check # | Partial | Bill payment record → posts A/P → bank | M | — |
| 18 | Checks | check queue + check CSV | Partial | Check register with numbers, voids, print | S | — |
| 19 | Expenses (card / debit) | expenses, card charges, receipts | Have | Post to card / bank account | S | — |
| 20 | Vendor credits | none as a workflow | Missing | Vendor credit + apply to bill | S | — |
| 21 | Purchase orders | job PO tokens, material order e-mails | Partial | PO with lines and amounts; bill matched to PO | M | — |
| 22 | 1099 tracking | W-9s read, tax ids, 1099-NEC lists | Partial | 1099 box mapping by account, totals per vendor, $600 rule, paid-by-card excluded | M | — |
| 23 | 1099 e-file | none | Missing | Export for an e-file service (or IRS IRIS) | S | Owner: e-file provider or CPA |
| 24 | Mileage | mileage pay extra, estimate mileage | Partial | Mileage log → expense / reimbursement | S | — |
| 25 | Bank feeds | PDF / CSV statement import | Partial | Live feed through an aggregator | L | Owner: aggregator sign-up (e.g. Plaid), bank logins |
| 26 | Card feeds | PDF / CSV statement import | Partial | Same aggregator | (in 25) | same |
| 27 | Bank rules | vendor → category / job rules | Partial | Rules only from office-approved answers, with conditions | S | — |
| 28 | Match / add / exclude | many separate lists | Partial | P1 Match & approve | M | — |
| 29 | Bank reconciliation | Monthly Bank Check, statement balance check | Partial | Reconcile screen: statement ending balance, cleared items, report, lock | M | — |
| 30 | Transfers | none | Missing | Transfer entry (bank ↔ bank, bank → card payment) | S | — |
| 31 | Sales tax | estimate tax lines (Mississippi) | Partial | Tax codes, liability account, return worksheet | M | Owner/CPA: where sales tax applies |
| 32 | Payroll | ADP hand-off + CRM withholding engine | Partial | P2: crew sign-in, approvals, ADP file, register import | L | ADP settings |
| 33 | Payroll tax filings | 941 worksheet + PDF; ADP files | Partial | Reconcile ADP's filings to the ledger each quarter | S | ADP files |
| 34 | W-2 / W-3 | none (ADP) | Missing | Import ADP year-end totals; tie to ledger | S | ADP |
| 35 | Time tracking | Field time clock with GPS | Partial | P2: sign-in without e-mail, missed-punch questions | M | — |
| 36 | Projects / job costing | Job Profit, Est vs Actual | Have | Read from ledger (same numbers) | M | — |
| 37 | Classes / locations (per company) | company derived from job type | Partial | `company` dimension required on every ledger line | S | Owner: one set of books or three |
| 38 | Budgets | overhead budget, estimate as job budget | Partial | Budget by account / company / month vs actual | M | — |
| 39 | Recurring transactions | maintenance-plan invoices only | Partial | Recurring bills / journal entries / invoices | S | — |
| 40 | Products and services | price book, products table | Have | Map items to income / cost accounts | S | — |
| 41 | Inventory | not used | Not needed | — | — | — |
| 42 | Attachments | files on every record | Have | Link to ledger entries | S | — |
| 43 | P&L | operational P&L, drill-down, PM view | Partial | P&L from the ledger, by company / job / month, cash and accrual | M | — |
| 44 | Balance sheet | none | Missing | From the ledger | M | — |
| 45 | Statement of cash flows | 8-week forecast only | Partial | Indirect-method statement from the ledger | M | — |
| 46 | A/R aging | Money In | Have | From the ledger, ties to A/R account | S | — |
| 47 | A/P aging | Money Out by pay Friday | Partial | Aging buckets from A/P | S | — |
| 48 | Trial balance | none | Missing | From the ledger; nightly check | S | — |
| 49 | General ledger / transaction detail | none | Missing | From the ledger with drill-down to source | S | — |
| 50 | Job profitability | Job Profit with goals | Have | — | — | — |
| 51 | WIP / over-under billing | none | Missing | % complete (cost-to-cost) vs billed per job; WIP schedule | M | CPA: method |
| 52 | Sales by customer / expenses by vendor | data there, no standard report | Partial | Two reports | S | — |
| 53 | 1099 summary | lists only | Partial | Report from 22 | S | — |
| 54 | Payroll summary | 941 worksheet register | Partial | From imported ADP register | S | — |
| 55 | Closing date / period lock | none | Missing | Period table; DB refuses posting into a closed period | S | — |
| 56 | Audit log | decisions ledger, approval histories | Partial | Ledger is insert-only; who / when / source on every line; change log on records | M | — |
| 57 | Multi-user roles | positions engine | Have | Accounting caps (section 6.5) | S | — |
| 58 | Accountant access | none | Missing | Read-only "Accountant" position + exports | S | CPA |
| 59 | Fixed assets / depreciation | none (the word appears only for insurance depreciation) | Missing | Asset list + monthly depreciation entries | M | CPA: schedule |
| 60 | Loans | none | Missing | Loan accounts + payment split (principal / interest) | S | — |
| 61 | Owner's equity / draws | none | Missing | Equity accounts, draws (owner-only) | S | — |
| 62 | Multi-company consolidation | none | Missing | Per-company statements + combined, with inter-company eliminations | M | Owner/CPA |
| — | Contractor extras: retainage | on pay apps only | Partial | Retainage receivable / payable accounts and release | S | — |
| — | Lien waivers | full | Have | — | — | — |
| — | Change orders | full | Have | — | — | — |

**Counts (65 rows, inventory excluded = 64): Have 15, Partial 32, Missing 17.**
Have: 5, 6, 7, 8, 12, 15, 19, 36, 40, 42, 46, 50, 57, lien waivers, change orders.
Missing: 2, 3, 9, 20, 23, 30, 34, 44, 48, 49, 51, 55, 58, 59, 60, 61, 62. Everything else is Partial (retainage included).

---

## 6. Architecture: the ledger

### 6.1 Principles

1. **One source of truth for the books: a double-entry ledger in Supabase.** The existing lists stay as the working
   documents (invoice, bill, card charge). The ledger records their *financial effect*.
2. **Only the server posts.** One Netlify function (`gl-post`, using the service key) and one database function
   (`gl_post_entry`) write the ledger. Browsers never insert, update or delete ledger rows (RLS: no write policy).
3. **Never delete, never edit.** A wrong entry is corrected by a reversing entry plus a new one. Rows are insert-only
   (a trigger refuses UPDATE / DELETE).
4. **Every entry balances**, enforced by the database, not by code.
5. **Every entry points to its source document** (invoice id, bill id, card charge id, payroll run, deposit) and is
   **idempotent**: the same document + event posts once (unique key), so retries and two computers cannot double-post.
6. **Closed periods are closed in the database**: posting into a locked period is refused; a correction goes in the open
   period.

### 6.2 Tables (sketch)

```
gl_companies   (id, name, kind)                         -- construction, mitigation, environmental (+ 'combined' for reports)
gl_accounts    (id, company_id null=all, number, name, type, subtype, parent_id, qb_id, active,
                normal_side 'D'|'C', is_owner_only bool)
gl_periods     (company_id, period 'YYYY-MM', status 'open'|'closed', closed_by, closed_at)
gl_entries     (id, company_id, entry_date, period, source_type, source_id, event, memo,
                posted_by, posted_at, reverses_id null, idempotency_key unique, basis 'both'|'cash'|'accrual')
gl_lines       (id, entry_id, account_id, debit numeric(14,2) default 0, credit numeric(14,2) default 0,
                job_id null, customer_id null, vendor_id null, employee_id null, class null, memo,
                check (debit >= 0 and credit >= 0 and (debit = 0) <> (credit = 0)))
gl_match       (id, item_type, item_id, decision 'auto'|'approved'|'split'|'not_job', job_ids, reason,
                rule_id null, decided_by, decided_at, entry_id)  -- the office's answers (P1)
gl_rules       (id, conditions jsonb, result jsonb, created_from_match_id, approved_by, active)
gl_recon       (id, account_id, statement_date, ending_balance, cleared_line_ids, done_by, done_at)
```

- **Balance constraint:** a deferred constraint trigger on `gl_lines` checks at commit that
  `sum(debit) = sum(credit)` per `entry_id`, and that every line's account belongs to the entry's company.
- **Period lock:** a trigger on `gl_entries` refuses an insert when `gl_periods.status = 'closed'`.
- **Insert-only:** triggers refuse UPDATE / DELETE on `gl_entries` and `gl_lines`.
- **Dimensions:** `company_id` on every entry (QuickBooks "class" per company); `job_id` on job lines (QuickBooks "project");
  customer / vendor / employee for subledgers (A/R, A/P, 1099, payroll).
- **Reports are SQL views / functions:** trial balance, P&L, balance sheet, GL detail, A/R and A/P aging (from subledger
  lines), job profitability, WIP. Cash basis is computed from the accrual entries plus payment links (QuickBooks does it the
  same way), so one ledger serves both.

### 6.3 Posting rules (examples)

| Event (source) | Debit | Credit |
|---|---|---|
| Client invoice sent | A/R (customer, job) | Income (job); Retainage receivable for withheld retainage |
| Customer payment received | Undeposited funds | A/R |
| Bank deposit | Bank | Undeposited funds |
| Portal card payment | Undeposited funds + processor fees expense | A/R |
| Sub / supplier bill approved | Job cost: subcontractor / materials (job) | A/P (vendor); Retainage payable |
| Bill paid by check / ACH | A/P | Bank |
| Card charge approved | Job cost or overhead expense (job / company) | Credit card liability |
| Card payment | Credit card liability | Bank |
| Payroll (from ADP register) | Wages (job by approved hours), employer taxes | Bank (net pay), payroll tax liabilities |
| Payroll tax deposit | Payroll tax liabilities | Bank |
| Change of job on an approved item | Reversal of the old entry + new entry | |

### 6.4 How events reach the ledger

- Every money action in the CRM (approve, send, pay, import, match) calls `gl-post` with `{source_type, source_id, event}`.
  The **server reads the source record itself** (from `gc_kv` / tables), builds the lines from the posting rules, and posts.
  The browser never sends amounts or accounts.
- A **nightly sweep** (scheduled function) re-derives what every source document *should* have posted and lists any
  difference on the P&L check panel (missed post, changed document after posting). It never edits the ledger by itself;
  a difference becomes a question for the office or a reversing entry the office approves.
- The 2025–2026 history from QuickBooks is loaded as opening balances at cut-over, not re-posted line by line (the
  QuickBooks connector is used for comparison, below).

### 6.5 Who sees what (positions engine)

- **Owner:** everything, including bank balances, owner pay, draws, equity, loans (`money.bank`, `payroll.view.owner`,
  new `books.full`).
- **Office / Office Manager:** Match & approve for **all three companies**, A/R, A/P, job P&L, company P&L, payroll
  preparation. Not shown: owner pay lines, owner draws, bank account numbers and balances, secrets. Lines on accounts marked
  `is_owner_only` are summarised as "Owner-only items: $X" in reports the office sees, so totals still add up.
- **PM:** their jobs' P&L (no company overhead), as today.
- **Accountant (new, read-only):** statements, GL, trial balance, exports; no editing except journal entries if the owner
  grants `books.journal`.
- New caps: `books.match`, `books.post` (server-side check), `books.full`, `books.journal`, `books.close`, `books.reconcile`,
  `payroll.crew_approve`. `books.close` and `books.full` are owner-only.

---

## 7. P1 design: the office's "Match & approve" screen

One screen on desktop: **Accounting → Match & approve**. Tabs, no popups, no navy (light header, the CRM's light palette).
It replaces the twelve lists in section 2.2; the old lists stay reachable under "More tools" until the office stops using
them, then they are removed from the menu.

### 7.1 Tabs

1. **Questions (N)**: everything the CRM is not sure of, oldest first, filter by company / kind / amount.
2. **Done by the CRM (today / this week)**: items the CRM filed by itself, each with its reason, and Undo.
3. **P&L check**: what makes the P&L uncertain right now (7.5).
4. **Rules**: rules the office approved ("always this vendor + this address → this job"), with how often each was used,
   on / off.
5. **History**: every answer, who, when, the ledger entry it made; Undo (reversing entry).

### 7.2 When the CRM files by itself (and only then)

- An **exact job number or invoice number** on the document that matches one record.
- An **exact PO** that belongs to one **open** job.
- A **rule the office approved before**, with all of its conditions met.
- For payments: an exact invoice number and an amount not more than the open balance.

Everything else is a question, including: job name words, the customer's only job, a vendor's usual job, a fuzzy spelling
match, a street address alone (an address becomes a rule only after the office approves it once for that vendor), an
amount-only match. The rules in BILLMATCH, ACCTSIMPLE `tier()`, MONEY's card suggestions and QBFACT are changed to
this one rule (one shared module on server and page, as billmatch.js is today). QuickBooks rows stay "fact" for
amounts, never for jobs.

### 7.3 A question row

- **The question in plain words:** "Which job is this $214.37 Home Depot charge for?", "Is this $1,800 check from the
  customer for invoice 1043 or 1051?", "This bill has no job. Is it a job cost or company overhead?"
- **Evidence:** vendor, date, amount, card / account, memo, address on the receipt, PO written on it, the attachment
  (preview in the row), where it came from (e-mail, upload, statement, QuickBooks).
- **Top 3 candidate jobs, each with why:** "Job at the street address printed on the receipt", "Open job with this vendor
  this week", "Same amount as the materials line on the estimate". Candidates are shown; none is pre-selected.
- **Actions (one tap each):** **Approve** (a candidate) · **Pick another job** (search box) · **Split across jobs** (by
  amount or %) · **Not a job cost** (pick an overhead category) · **Not ours / duplicate** · **Ask the PM** (sends the
  question to the job's PM on their To-Do; the row waits).
- **Remember** checkbox, unticked by default: "Always file *this vendor* with *this address / memo word* to *this job*".
  A rule is only made when ticked; the conditions are shown so the office sees exactly what was learned.
- **The effect, shown before and after Approve:** "Job 'Kitchen at ...' cost +$214.37 → margin 31% → 29% (goal 30%).
  GrayCo Construction December P&L: materials +$214.37."

### 7.4 What an approval does

- Writes the decision to `gl_match` (who, when, why) and calls `gl-post`; the ledger entry id is shown on the row.
- Changing a decision later posts a reversal and a new entry; the History tab shows both.
- Works for every kind: card charge, receipt, sub invoice, supplier bill, supplier statement line, customer payment,
  deposit, QuickBooks import row, duplicate.

### 7.5 P&L check panel

Per company and month, a short list with counts and dollar totals, each line one click to the rows behind it:

- Items waiting for a job (Questions tab) and their total.
- Costs with no category / account.
- Jobs billed this month with **no costs** posted, or with costs far below the estimate's cost to date ("missing bills
  for billed work").
- Possible duplicates (same vendor, amount, date; same bill number).
- Documents changed after they were posted (nightly sweep).
- Card / bank statements not imported for the month; accounts not reconciled.
- **Differences from QuickBooks** (weekly comparison, section 9): account totals and transactions that differ.
- A green "December P&L: nothing open" line when the list is empty.

### 7.6 Sizes for P1

| Piece | Size |
|---|---|
| One shared "certain match" rule module (server + page), used by every finder; QBFACT / ACCTSIMPLE / MONEY changed to it | M |
| Ledger core: tables, constraints, `gl-post`, posting rules for invoices, payments, bills, card charges, expenses | L |
| Chart of accounts import from QuickBooks + category → account map | S |
| Match & approve screen (5 tabs, question rows, split, remember, effect preview) | L |
| Migrate the twelve lists into the Questions feed (adapters), keep old screens under More tools | M |
| P&L check panel (without the QuickBooks comparison line until P8 tooling; the comparison itself starts in P1 by hand with the connector) | M |
| Office caps + owner-only filtering | S |
| Tests (offline, like the existing tools/tests) | M |

---

## 8. P2 design: crew sign-in, time clock and payroll to ADP

### 8.1 Sign-in for hourly employees (owner: "either")

- **Has a company e-mail:** e-mail + password, as today.
- **No e-mail:** **cell number + a one-time 6-digit text code**. The office adds the person on Payroll → Employees with
  their cell; the code goes from the company text number (same Twilio account and rules as `_lib/codetext.js`:
  only when asked, rate-limited, never logged).
- **Stays signed in on their own phone** (long refresh session on that device; "Sign out" on the page; the office can
  sign a phone out remotely).
- Implementation: a server function `crew-sign-in` checks the code against `gc_staff.phone`, then issues a Supabase session
  for that staff record (a phone-based auth user). The time-clock key and its security rule move from the e-mail
  (`gc_timeclock_<e-mail>`) to the **staff id** (`gc_timeclock_<staff id>`), keeping old keys readable.
- **Position "Hourly crew"** (new preset in the positions engine): caps `timeclock.self`, `payroll.own`; nothing else.

### 8.2 What the crew sees (phone, same page either way)

- **Clock in / Clock out**, job picker (their scheduled jobs first, then "Shop" and "Other: tell us"), **Start break /
  End break**, location check (the existing geolocation and signed location policy; outside the job area → the punch is
  kept and flagged, never blocked).
- **My hours this week** (each day, job, breaks, overtime so far), **Fix a punch** (asks for a short note; goes to the
  PM).
- **My pay stubs** (existing `paystubs.js`, own only).
- Nothing else: no jobs list, no customers, no money.

### 8.2a Clock in / clock out: what counts (owner 12/8)

The owner's rule: *signing in for the day is clocking in; logging out is clocking out; from the road, a text does the same.*

| Punch | Counts when | Source recorded |
|---|---|---|
| Clock in | First **deliberate sign-in** of the day on the crew page (the page shows "Clocked in 7:02 AM at <job>"), or a tap on **Clock in** | `signin` / `button` |
| Clock out | A deliberate **Log out** (the button says "Log out and clock out"), or a tap on **Clock out** | `logout` / `button` |
| Break | **Start break / End break** buttons, or a text "lunch" / "back from lunch" | `button` / `text` |
| Text in / out | A text from the employee's **own cell** to the GrayCo text line (8.2b) | `text` |
| Late report | "I clocked in at 8 AM" (text) or "Fix a punch" (page): accepted automatically if a little late and under the monthly limit; otherwise a request the PM / office approves | `self_report` / `correction` (with who approved) |
| Office entry | The office answers a missed-punch question | `office` (with who and why) |

**Never a clock-out:** a session that expires, closing the app or browser, the phone going to sleep, losing signal, a
staying-signed-in refresh, signing in again on another device. The existing "best-effort clock-out on tab close" is
removed for hourly crew. Re-opening the app later the same day does not make a new clock-in while a shift is open.

**Missed punch, never a guessed time:** a shift still open after a limit (setting: 12 hours, or 2 hours after the person's
usual end time, whichever comes first) is **not closed by the CRM**. It becomes a question for the PM, then the office:
"Clock-out missing for Tuesday (in 7:02 AM at <job>). What time did they finish?" with the evidence (last location,
last app activity, schedule end, crew mates' clock-outs) shown as hints, not filled in. The employee also gets one text:
"You are still clocked in since 7:02 AM. Reply OUT if you are done, or OUT 4:30 if you finished earlier." A reply with a
time becomes a correction request, not a punch.

**Times:** a punch's time is always the **server's received time** (sign-in, button, or the moment the text arrived), never
a time the person types. A typed time only ever creates a correction request.

**Late self-reported punches (owner 12/8):** "People that forget to clock in and text late can say 'I clocked in at 8 AM' and
it will count if they do it a little late or forget — it happens. Once they do that too many times, flag it."
- A late report ("I clocked in at 8", "started at 7:30", "clocked out at 4", or "Fix a punch" on the page) is **accepted
  automatically** when all of these hold (each a setting): it is for **today** (or last night's open shift); the reported
  time is **no more than 3 hours** before the report arrives; it is **not earlier than the person's scheduled start**
  (minus 15 min) and does not overlap another shift; and the person is **under the limit** below. The punch is saved with
  source `self_report`, the typed time, and the arrival time, and the reply confirms it: "Got it — clocked in 8:00 AM at
  <job>. (Late report 2 of 3 this month.)"
- Anything outside those rules (another day, earlier than the schedule, too long ago, overlaps) is a **correction request**
  the PM / office approves — never a guessed time.
- **Flag:** late reports are counted per person over a rolling 30 days (setting, default **3**). From the 4th the report is
  still recorded but goes to the PM / office as a question instead of auto-accepting, and a **⚑ Late punches** flag shows on
  the person's timesheet, the weekly PM approval and the office payroll questions ("4 late clock-in reports in 30 days").
  The Owners see the flag count in the payroll summary. Nothing is texted to the person about the flag automatically.
- Every self-report stays in the punch history (typed time, arrival time, who approved), and the ADP export marks nothing
  differently — only approved times are paid.

### 8.2b Clocking by text

- **Path:** inbound texts already reach `missed-call.js` → `_lib/smsalert.js` `staffInbound()` (where job notes,
  appointments, estimates, LSA replies and LOCK / TERMINATE are handled). A new `clockText()` step goes into that chain
  (a small `_lib/clocktext.js`, pure parser + punch writer through the server), before the job-note step.
- **Who:** only a number on an **active hourly staff record** (matched by cell, as staffInbound does). Texts from unknown
  numbers do nothing (no reply, no punch, no lead). A staff phone that texted STOP gets no replies but can still clock
  (the punch is recorded; the confirmation is shown in the app instead).
- **Parsing (simple keywords, free wording):**
  - IN: "clocking in", "clock in", "on the clock", "starting", "here", "IN".
  - OUT: "clocking out", "clock out", "done for the day", "heading home", "off the clock", "OUT".
  - Break: "lunch", "break" → start; "back", "back from lunch" → end.
  - Correction: "forgot", or a time with "at" ("I forgot, clocked out at 4", "out at 4:30") → a correction request with the
    stated time; the punch is not changed until the PM / office approves.
  - Job: "at the Smith job", a job number ("S251") or PO → used **only on a clear, single match** among the person's jobs
    for today / this week. Otherwise the CRM uses their **assigned job for today** if there is exactly one, else asks:
    "Which job? Reply 1 for <job A>, 2 for <job B>, 3 for Shop." The punch time stays the time of the first text.
  - Unclear text ("ok", "running late"): reply asking, e.g. "Did you mean clock out? Reply OUT." Nothing is recorded until
    a clear answer. Two opposite keywords in one text ("in and out") → ask.
  - Already in the state asked for ("clocking in" while clocked in) → reply with the current state, no new punch.
- **Replies (direct answers, allowed at any hour, staff-tagged):** "Clocked in 7:02 AM at <job>.", "Clocked out 4:32 PM,
  8.5 h today.", "Break started 12:01 PM.", "Got it: correction 'out at 4:00 PM' sent to your PM for approval."
- **Audit:** every punch stores source (`signin`, `logout`, `button`, `text`, `correction`, `office`), the server time, the
  device or phone it came from, location if the page had it, the original text for text punches, and who approved a
  correction. The ADP file and the payroll register import carry the totals; the punch list with sources is kept as the
  backing record.

### 8.3 Weekly flow

1. Punches → timesheet lines (by job).
2. **PM / foreman approves the crew's week** on their phone (Mon–Wed), line by line or all.
3. **Office clears exceptions** in Match & approve (same style, plain questions, no guessing):
   "Missed clock-out on Tuesday: what time did they finish?", "11.5 hours on one day: is this right?", "4 hours with no job:
   which job?", "Overtime this week: 6.5 hours, approve?", "Punch 2 miles from the job: OK?".
   The CRM never fills a missing punch by itself.
4. **Thursday: owner / office approve** the payroll week (existing `gc_payroll_week_approvals`).
5. **The CRM makes the ADP import file** (8.4); the office downloads it and uploads it to ADP; marks "Sent to ADP".
6. **After ADP runs payroll:** the office uploads ADP's **payroll register** export (CSV) → the CRM matches each
   employee / check, posts wages, employer taxes, withholdings and net pay to the ledger, and spreads gross wages and
   employer taxes to **jobs by approved hours**. Differences (ADP's gross ≠ CRM's hours × rate) become questions.
7. The CRM's own withholding engine (PAYCHECK) becomes a **check only** (warns if ADP's numbers look off); ADP is the
   payroll of record.

### 8.4 ADP file (layout is a setting: ADP RUN or Workforce Now, chosen later)

- **ADP Workforce Now:** Payroll Data Input / "EPI" pay-data CSV: Co Code, Batch ID, File #, Reg Hours, O/T Hours, then
  Hours 3 / 4 Code + Amount (e.g. PTO, holiday) and Earnings 3 / 4 / 5 Code + Amount (bonus, commission, per diem,
  reimbursement). File name pattern like `EPI<co code><batch>.csv`. The CRM already builds this layout (ADPPAY).
- **ADP RUN:** RUN accepts payroll / time imports in its own CSV layout (employee ID, regular hours, overtime hours, other
  hours and earnings by code); the exact template depends on the account and is downloaded from RUN or given by the ADP
  rep. The CRM stores the layout as a column map setting.
- **Setting screen:** product (RUN / Workforce Now / not chosen), company code, batch ID rule, file-name pattern, earnings
  and hours codes (REG, OT, PTO, HOL, bonus, commission, per diem, mileage, reimbursement), column names.
  **"Download a sample file"** with two made-up employees so the office can test-import in ADP before the first real run.
- **Per employee:** ADP file number / employee ID (required), pay type (hourly / salary / day rate), and which earnings
  apply. **Pay rates:** ADP stays the record for pay rates and taxes; the CRM keeps a copy of the hourly rate only for job
  costing estimates until the ADP register arrives (then actuals replace the estimate).
- **Later, not first:** ADP API (Marketplace / API Central "Payroll Data Input") needs an ADP partner connection,
  client id / secret and a signed certificate (docs/ADP-PAYROLL.md). Only after the file route works for a few months.

### 8.5 PTO, per diem, mileage

- PTO: a PTO request on the crew page → PM approves → PTO hours code in the ADP file. Needs the owner's PTO policy
  (still blank in the handbook).
- Per diem and mileage: stay as pay extras (existing list), approved with the week, exported as earnings codes, posted to
  the job.

### 8.6 Sizes for P2

| Piece | Size |
|---|---|
| Cell + text-code sign-in (`crew-sign-in`, phone auth user, device session, remote sign-out) | M |
| Time-clock key by staff id + RLS update (docs SQL, idempotent) | S |
| "Hourly crew" position + clock-only phone page (reuse Field app pieces) | M |
| PM weekly approval on phone | S |
| Payroll exceptions as Match & approve questions | M |
| ADP layout setting (RUN / WFN column map) + sample file | S |
| ADP payroll register import → ledger + job labor posting | M |
| PTO request + approval | S |
| Sign-in = clock-in / log-out = clock-out (deliberate only), missed-punch questions after the limit, punch sources | M |
| Clock by text: `clockText()` in the staff text path, keyword parser, job resolution, replies, correction requests | M |

---

## 9. How accuracy is proven, and cut-over

1. **Every night:** trial balance per company must balance (debits = credits overall and per entry; the constraint makes
   imbalance impossible, the check proves it); A/R subledger = A/R account; A/P subledger = A/P account; card and bank
   accounts match the last imported statement balance. A failure is an alert to the owner and a red line on the P&L check.
2. **Every week:** a comparison with QuickBooks through the read-only QuickBooks connector, run by the CRM's assistant:
   account balances, P&L by month and by company (class), A/R and A/P aging per customer / vendor, and transaction-level
   differences for the week. Differences go to the P&L check panel as questions.
3. **Parallel run of at least one full tax year:** QuickBooks stays the official books. Both are kept; the weekly
   comparisons are saved as a record.
4. **Month-end close in the CRM** during the parallel run (reconcile, review questions, lock the period), so the
   process is practised before it counts.
5. **CPA review and sign-off** on the parallel year's statements and the posting rules.
6. **Cut-over at a year-end:** import QuickBooks' closing trial balance as opening balances, open A/R and A/P item by item,
   lock everything before the cut-over date, keep QuickBooks read-only for history. Due-diligence package: statements on
   both bases, GL, audit trail of postings and approvals, reconciliation reports, closed-period list.

---

## 10. Phased plan

Each phase ships on its own, behind an owner switch, with offline tests like the existing `tools/tests`. Smallest risk
first: the ledger runs in "shadow" (posted, compared, not shown as official) until the parallel run says it is right.

| Phase | What | Size | Owner / third-party actions |
|---|---|---|---|
| **P1 Match & approve + ledger core** | One certain-match rule everywhere (no guessing); Match & approve screen (Questions, Done by the CRM, P&L check, Rules, History); ledger tables, constraints, period lock, `gl-post`; chart of accounts imported from QuickBooks; posting of invoices, payments, bills, card charges and expenses; office vs owner-only views | **L** (≈ 6–8 weeks) | Export QuickBooks Account List; connect the QuickBooks connector (read-only) for comparisons; confirm the three companies are one QuickBooks file with classes or separate files |
| **P2 Crew sign-in + payroll to ADP** | Cell + text-code sign-in, Hourly crew position, clock-only phone page, sign-in = clock-in / log-out = clock-out, clocking by text, missed-punch questions, PM weekly approval, exceptions as questions, Thursday approval, ADP file with layout setting + sample, ADP register import → ledger and job labor, PTO requests | **L** (≈ 4–6 weeks) | Pick ADP product (or confirm with the ADP rep); fill ADP company code, earnings codes, each employee's file number; add crew cell numbers; PTO policy |
| **P3 Financial statements** | Trial balance, GL detail, P&L, balance sheet, cash-flow statement, A/R and A/P aging from the ledger, by company, job and month, cash and accrual; accountant read-only position | **M** | Choose accrual vs cash for management reports |
| **P4 Bills, checks, expenses, vendor credits** | One bill record with A/P; bill payments, check register, voids, vendor credits, transfers, credit memos, refunds, sales receipts, POs with amounts matched to bills, retainage receivable / payable | **M–L** | — |
| **P5 Bank & card feeds + reconciliation** | Aggregator feed (balances owner-only), rules from approved answers only, deposit batches, reconciliation screen and report | **L** | Approve a bank-feed provider; owner signs up and links bank / card logins; keys stored as Netlify variables |
| **P6 Sales tax + 1099** | Tax codes and liability, return worksheet; 1099 account mapping, totals per vendor, 1099 summary, e-file export | **M** | CPA: where sales tax applies (state(s), materials vs labor); choose 1099 e-file route |
| **P7 Payroll taxes tie-out, WIP, budgets, recurring, closing** | Quarterly 941 / state tie-out against ADP; W-2 totals import; WIP schedule with over / under billing; budgets vs actual; recurring entries; month-end close checklist and period lock; fixed assets, loans, equity / draws (owner-only); consolidation | **L** | CPA: WIP method and depreciation schedule |
| **P8 QuickBooks sync and cut-over tooling** | Automated weekly comparison report; opening-balance import; optional QuickBooks write sync during the parallel run; cut-over checklist; due-diligence export package | **M–L** | Intuit developer app (for any write sync); CPA sign-off; owner picks the cut-over year-end |

---

## 11. Owner decisions

Already answered (12/8):

- **ADP product:** not sure yet → the export layout is a setting (RUN or Workforce Now), with a sample file to test.
- **Crew sign-in:** either → company e-mail + password if they have one, otherwise cell number + text code; same clock-in
  page.

Still needed:

1. **QuickBooks plan** (Simple Start / Essentials / Plus / Advanced) and whether the three companies are **one QuickBooks
   file with classes** or **separate files** (decides whether the ledger is one set of books with a company dimension or
   three sets with consolidation).
2. **Accrual or cash** for the management reports the office sees (the ledger supports both; the CPA decides the tax basis).
3. **Bank-feed provider OK?** (e.g. Plaid or similar; monthly cost; owner links the bank and card logins). Until then,
   statement import stays.
4. **Payroll tax filing:** ADP keeps filing 941 / 940 / state / W-2 (recommended); the CRM only ties out.
5. **CPA involvement:** who reviews the chart of accounts and posting rules, the WIP method, and signs off after the
   parallel year (role only; no names here).
6. **1099 e-filing route:** CPA, an e-file service, or the IRS's own portal.
7. **Customer card payments:** whether and when to turn on the payment processor (keys pending).
8. **PTO policy** for hourly crew (eligibility, accrual) so PTO can go to ADP.
