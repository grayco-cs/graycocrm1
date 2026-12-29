# Payroll → ADP hand-off (patch ADPPAY)

ADP runs GrayCo's payroll: it works out taxes and withholding and pays everyone by direct deposit, every 2 weeks.
The CRM gathers each period's hours and pay inputs, the office checks them, and they go to ADP.

## The owner's rules (12/14, patch PAYREVIEW)

1. **Every 2 weeks.** The CRM and ADP use the same schedule: 14-day periods made of two work weeks (Thursday–Wednesday by
   default, the Wednesday 11:59 PM cut-off), paid that Friday (the business day before, on a weekend or bank holiday).
   Overtime is 1.5× over 40 hours **in each work week** — never over the 14 days. The **first period start date** is an
   Admin setting: **💵 Payroll → Settings → Pay period — first period start date**. Until an admin sets it, the CRM uses
   **Thu 2026-12-10** (the period that was current when this was built) and shows "confirm with ADP". **Confirm the date
   with ADP, then tick "Confirmed with ADP".**
2. **ADP gets gross pay and hours only** — regular / overtime hours (per work week), salary, commission, bonus, day rate.
   ADP does all taxes and deductions; the CRM's own withholding / net columns are hidden on Run Payroll.
3. **The ADP numbers come from the approved run** — a frozen snapshot taken the moment the office or an owner approves it.
   The hand-off never recalculates. If an admin reopens and edits a run, approve it again to refresh the snapshot.
4. **One ADP file per company code.** In **ADP file settings → Companies**, enter the ADP company code of each LLC
   (Construction, Mitigation, Environmental) and pick each employee's company. Anyone not mapped (or a company without a
   code) blocks the download, with the list of names.
5. **The server builds the draft** at 6 AM Central the day after each cut-off, even with nobody logged in, and puts one
   **💵 Payroll draft** card on ✅ Approvals (office or owner). The lines are under **🏦 ADP hand-off → Server payroll drafts**.
   Approving the card makes it the approved run. (⚡ Automations: "Payroll draft by the server".)
6. **Forgotten clock-out:** an hourly person still clocked in after 5 PM with no CRM activity after 5 PM is clocked out at
   **5:00 PM** and the office gets a **⏱ Check clock-out** card. Someone who clocked in after 5 PM is never clocked out —
   flagged only.
7. **Commission: one calculator.** A confirmed contract's terms when there are any, otherwise the job pay structure
   (15% overhead, 40% split by default). It is **payable when the customer pays**, even if a contract says "earned when
   completed" — such contracts show a note.

**Check with ADP / your CPA:** class / training hours in an overtime week may need a blended overtime rate; the draft flags
anyone with class hours and no class rate.

## How to upload a period to ADP (one page)

1. **Payroll → 🏦 ADP hand-off → Open** the period. Each row is one employee, taken from the **approved payroll run**
   (regular hours and overtime, day-rate days, salary, commission, bonus) — the numbers are not typed over here. Write
   notes; anything missing shows as a **flag**. Fix it in the run (and approve again), or write a note on the row.
2. Click **Mark Ready**. The sheet is locked from then on. **Back to Draft** unlocks it.
3. Click **Download ADP file** — one file per company code. Each file is a CSV in ADP's pay-data import layout:
   `Co Code, Batch ID, File #, Reg Hours, O/T Hours, Earnings 3 Code, Earnings 3 Amount, Earnings 4 …, Earnings 5 …`.
   An employee with more than three kinds of extra pay gets a second line with the same File #.
4. Upload it to ADP:
   - **Workforce Now:** Process → Payroll → Payroll Cycle → Pay Data → Import, then pick the file.
   - **RUN:** Payroll → Import payroll data, then pick the file. The first time, match each column to ADP's field.
5. Check ADP's totals against the sheet, then submit payroll in ADP.
6. Back in the CRM, click **Mark sent to ADP**. When the deposits land, click **Mark paid (confirmed)**.
7. Delete the downloaded file from the computer.

Before the first upload, confirm these with the ADP rep and enter them under **ADP file settings** (admin):

- the **company code** of each of the three companies, and which company each employee is on;
- the **earnings codes** for day rate, commission, bonus and reimbursement;
- each employee's **ADP file number**;
- the file name ADP expects (the default is `PR{co}EPI.csv`);
- the batch ID format.

The column names can also be edited there.

**Bank info in the file:** this is OFF by default, because ADP normally keeps direct deposit info on its own side.
An admin can turn it on. The file then holds full account numbers, so never e-mail it, and delete it after
uploading.

**Subs are never on the ADP file.** They are 1099 vendors, paid in **Payroll → 🧾 Sub check run**.

## What to ask ADP for

**Today (no connection needed):**

- "Which pay-data import file do you accept for our account: Workforce Now EPI/paydata CSV, or RUN payroll data
  import?"
- "What are our company code and batch ID rules?"
- "What earnings codes should we use for commission, bonus, reimbursement and day rate?"
- "What is each employee's file number?"

**Later (sending straight from the CRM):** ADP does not issue a simple API key. Ask for:

- "An ADP Marketplace / API Central connection for Payroll Data Input (pay data input) for our account,
  so our own system can submit pay data."
- In return ADP (or the rep) provides a **client ID**, a **client secret**, and a **mutual-TLS certificate**.
  You make a certificate signing request (CSR), and ADP signs it. You keep the **private key** that goes with it.
- Ask whether ADP charges for API Central / the connection, and which endpoint and payload they want for your
  product (Workforce Now vs RUN).

## Netlify settings (Site configuration → Environment variables)

| Variable | What | Needed for |
|---|---|---|
| `PAYROLL_ENC_KEY` | The encryption key for bank info. Use 32 random bytes (base64 or hex), or a random pass-phrase of 32+ characters. **Never change or lose it**: bank info saved with it cannot be read without it. | Direct deposit |
| `SUPABASE_SERVICE_KEY` | Already set (the server's database key). | Direct deposit |
| `ADP_CLIENT_ID` | From ADP. | ADP API |
| `ADP_CLIENT_SECRET` | From ADP. | ADP API |
| `ADP_CERT` | The certificate ADP signed (PEM text, or the PEM in base64). | ADP API |
| `ADP_KEY` | The private key for that certificate (PEM text, or base64). | ADP API |

Also run **docs/adp-direct-deposit.sql** once in Supabase. It creates the server-only bank table.

Until `PAYROLL_ENC_KEY` is set and that SQL file has run, the CRM says "the server isn't set up for bank info yet"
and saves nothing. Until all four `ADP_*` variables are set, the CRM says "ADP not connected yet — use the export
file". Netlify limits how large function variables can be. If it refuses the certificate or key because of size,
stop there and ask for another way to store them. Do not paste them into any file.

## Subs: Payroll → 🧾 Sub check run

Subs are 1099 vendors. They are paid by check, ACH or QuickBooks bill-pay, never through ADP. The check run uses the
sub invoices and check-run settings the CRM already keeps; nothing new is stored on the side.

**Pay schedule per sub.** This is the sub's existing pay terms on the sub record, set in the run's
"Pay schedule per sub" table or on the sub itself:

- **Payroll Fridays** (pay terms "Paid Friday (sub rule)", the default for new subs; "Same as payroll" is the same): In by Wednesday of a payroll week and approved by your project manager by Thursday: paid that Friday. Otherwise: the next payroll Friday.
  The Fridays come from the payroll calendar (Payroll > Settings), with the same bank holiday rule. Only an admin can move one
  invoice up (logged). An admin can change the cut-off day.
  On the approval day of a payroll week the job's project manager gets one app notice, in the morning, with the subs whose bills wait
  for his yes. The rule is one file: `netlify/functions/_lib/subpay.js` (`/subpay-core.js` is its copy for the page).
- **Per invoice / manual** (new pay terms "Per invoice / manual"): the sub is never in a run. Use **Pay now**.
- Any other terms a sub already has (Net 30 and so on) keep their own due date.

The Friday "Checks to write" list follows the same schedules.

**Paying a run:** each run shows its invoices, a total, and a CSV for printing checks, sending ACH or QuickBooks
bill-pay. Mark each line paid with a check number or reference.

**Pay now:** an admin or the office can pay one invoice outside the run. A reason is required, and it is logged
with who paid and when.

**Bank info for subs:** not added. If it is added later, it must use the same encrypted, server-only, admin-only
storage as employees.
