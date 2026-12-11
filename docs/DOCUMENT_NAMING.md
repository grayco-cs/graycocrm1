# Document naming standard

Every document the CRM makes, and every document staff or Claude make for GrayCo, is named this way. When a file named like this is
imported (📦 Import files), posted (📄 Post job files) or added to company files, the CRM reads the name **exactly** before it guesses
anything. It lands on the right job, in the right category, with the right portal choice, every time.

The one function that makes these names is `gcDocName()` in `/docname-core.js`. The CRM page and the server both use it, and so can any
branch that makes documents (`window.gcDocName({...})` or `require('docname-core.js').name({...})`).

## The format

```
<PO> <Short job name> - <Type>[ <No.>][ - Customer|Super][ - <Sub / company / person>][ - INV 1043 | PO 55 | G702 G703][ - SIGNED][ - Rev <n>] - <YYYY-MM-DD>.pdf
Company - <Type> - <who> - <YYYY-MM-DD>.pdf
```

- **PO + short job name** comes first: the job's PO (for example `H206`) and the job name up to its first " - ", at most 3 words. The PO is
  what files the document on the right job.
- **Company** takes the place of the PO and job name for GrayCo's own papers (résumés, our W-9, our COIs, licenses, policies). Those go
  to 📁 Company documents and never to a job.
- **Type** is one word or phrase from the list below. Write it exactly as shown. A number follows it when the paper has one (`Pay App 3`,
  `Change Order 2`).
- **Sub / company / person**: put the sub's company name on every sub paper (`ABC Drywall LLC`). A sub name in the file name sends the paper
  to that sub's portal only.
- **SIGNED** goes on every signed copy. A signed copy always wins over an unsigned one.
- **Rev 2** marks a new version of the same paper. The newest version is kept and older ones are archived. Signed copies are never archived.
- **The date** comes last, written `YYYY-MM-DD`. Payroll uses `WE YYYY-MM-DD` (week ending).
- Each part is separated by space, hyphen, space (` - `). File names never contain `/ \ : * ? " < > |` and stay under 120 characters.

## Examples

| File name | Where it lands |
|---|---|
| `H206 Brinkley - Pay App 3 - G702 G703 - 2027-03-01.pdf` | Job H206 · Invoices · CRM only until shared |
| `H206 Brinkley - Change Order 2 - SIGNED - 2027-02-10.pdf` | Job H206 · Change Orders · signed copy |
| `H206 Brinkley - Scope of Work - 2027-01-15.pdf` | Job H206 · customer portal (no sub name) |
| `H206 Brinkley - Sub Scope - ABC Drywall LLC - 2027-01-15.pdf` | Job H206 · ABC Drywall's sub portal only |
| `H206 Brinkley - Sub Invoice - ABC Drywall LLC - INV 1043 - 2027-03-05.pdf` | Job H206 · Sub Docs · never the customer |
| `H206 Brinkley - Certified Payroll - WE 2027-03-05.pdf` | Job H206 · Certified Payroll · customer portal OK |
| `H206 Brinkley - Schedule - Customer - Rev 2 - 2027-02-26.pdf` | Job H206 · customer portal |
| `H206 Brinkley - Schedule - Super - Rev 2 - 2027-02-26.pdf` | Job H206 · CRM only (crew / subs) |
| `Company - Résumé - Firstname Lastname - 2027-01-04.pdf` | 📁 Company documents › Résumé / hiring (admins + office manager) |
| `Company - W-9 - GrayCo - 2026-12-11.pdf` | 📁 Company documents › Tax & W-9 |
| `Company - COI - Sample Builders Inc - 2026-12-11.pdf` | 📁 Company documents › Insurance |

## The types

The portal rules are:

- **Customer**: shown on the customer's portal.
- **Our money**: allowed on the customer's portal, but kept CRM only until someone shares it.
- **Sub portal**: the sub's portal only, never the customer's.
- **Never customer**: CRM only, and the portal server refuses to show it to customers.
- **CRM only**: kept in the CRM by default.
- **Company**: goes to 📁 Company documents.

| Type | Job category | Portal |
|---|---|---|
| Contract | Contracts | Customer |
| Change Order | Change Orders | Our money |
| Pay App | Invoices | Our money |
| Invoice | Invoices | Our money |
| Estimate (or Proposal) | Contracts | Our money |
| Scope of Work | Contracts | Customer |
| Sub Scope | Sub Docs | Sub portal |
| Sub Invoice | Sub Docs | Never customer |
| Sub Pay App | Sub Docs | Never customer |
| Sub Lien Waiver | Lien Waivers | Never customer |
| Lien Waiver (ours) | Lien Waivers | Our money |
| Sub Contract | Sub Docs | Never customer |
| Sub Quote | Bid Responses | Never customer |
| PO | Sub Docs | Never customer |
| Certified Payroll | Certified Payroll | Customer |
| Payroll (internal) | Other | Never customer |
| Permit | Permits | Customer |
| Inspection | Permits | Customer |
| Schedule - Customer | Other | Customer |
| Schedule - Super | Other | CRM only |
| Daily Log | Other | CRM only |
| Photos | Photos | Customer |
| Plans | Plans/Drawings | Customer |
| Specs | Specs | Customer |
| Submittal | Specs | Customer |
| RFI | Other | Customer |
| Warranty | Warranty Docs | Customer |
| Closeout | Warranty Docs | Customer |
| COI | Insurance Certs (a sub's, on a job) / Company › Insurance | Never customer / Company |
| W-9 | Insurance Certs (a sub's, on a job) / Company › Tax & W-9 | Never customer / Company |
| Résumé | Company › Résumé / hiring | Company |
| Company Contract | Company › Overhead | Company |
| License | Company › Licenses | Company |
| Policy | Company › Policies & safety | Company |
| Other | Other | CRM only |

## Rules

- A folder that says "do not show in any portal" still wins over the name.
- Files already stored in the CRM are never renamed. The standard applies to new files only.
- Names that do not follow the standard still work. The CRM falls back to reading the PO, address and job name from the words, as before.
