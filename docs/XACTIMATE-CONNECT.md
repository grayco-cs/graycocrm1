# Xactimate and the CRM

## What works today, without any contract
- **Save a PDF, Excel or ESX file and drop it** on the Insurance tab, on a claim, or on the claim part of a job.
- **E-mail it to the claims address.** In Xactimate: Documents, Reports, "Email PDF file". It goes to its claim by itself. The same works from a phone: open the PDF, Share, Mail.
- **My Xactimate folder.** Chrome or Edge on a computer: pick the folder once (Insurance, Integrations). A new estimate saved there comes in by itself while the CRM is open.
- The CRM reads the file itself. The first file of a new report style is shown beside its page once, with "Looks right".

An estimate comes out of Xactimate Online this way: Projects, Export: "Save project" (.esx) or "Export to Excel". PDF: Documents, Reports, "Export PDF File".

## What does not exist yet
There is no open connection to Xactimate that anybody can simply switch on. We found no public one. Estimates and statuses only come "by themselves" through XactAnalysis, and that needs an agreement with Verisk. The place for it is ready in the CRM and switched off. Nothing in the CRM says it is connected.

## The message to send
To: your Verisk / Xactware account contact, or their support.

> Subject: Sending our Xactimate estimates to our own CRM automatically
>
> Hello,
>
> we are a restoration contractor and use Xactimate. We have our own CRM and want our estimates and their status to arrive there without anybody saving and uploading files. Please tell us:
>
> 1. Does our account have XactAnalysis, or do we need the contractor version? What does it cost?
> 2. What are our XactNet address and our XactAnalysis account ID (XASP)?
> 3. Can you switch on the automatic export for us (XactAnalysis, Administration, Company Setup, Exports, type "Automatic")? Which formats can it send (PDF, XML, ESX), and to where: a web address of ours, or a secure file folder?
> 4. Can we get status changes too (assigned, estimate returned, approved, revision asked for)?
> 5. Can estimates that an insurance company sends us through XactAnalysis be exported the same way?
> 6. Do we have to join a partner program, sign an agreement or pass a test for this? What are the fees and how long does it take?
> 7. Who is the technical contact, and is there a test account and a description of the format?
>
> Thank you.

## What we need back from them
| What | Where it goes |
|---|---|
| XactNet address | Insurance, Integrations |
| XactAnalysis account ID | Insurance, Integrations |
| The format description and a sample with made-up data | the developer |
| Web address and key, or the login for the file folder | Netlify settings, by an admin. Never in a chat, an e-mail or a file |

## For the next developer
**One reader.** `xactread-core.js` is the only code that reads an estimate. It runs in the page, in the plan builder and in the Netlify functions. Its contract is at the top of the file: `GCXactRead.read(bytes, { name })` gives `R` (header, rooms, lines, totals, coverages, checks, verified). Do not write a second reader; add a layout there and a file for it in `tools/tests/fixtures/xactin/make.py`.

**The way of a file**
1. Page: `_gcXactIn.take(files, { A, claimId, side, quiet })` in `xactin-ui.js`. Drop, picker, folder and mail all end here.
2. Mail: `netlify/functions/claim-inbox.js` reads the attachments through `_lib/claimest.js` and files the version on the claim, with nobody's CRM open.
3. A version is an entry in `claim.estimates[]`: `side` is `grayco` or `carrier`, `version` counts up. From the mail its id is `EST-<mail item>-<n>`, the same in the page and on the server, so it never appears twice.
4. A file that is not clear waits in `claim.estIn[]` (status `wait`). Its numbers are not used until a person looks.
5. `xactcmp-core.js` compares our newest version with the adjuster's newest.

**Where an automatic feed goes in.** Write one function that receives the file and hands its bytes to the same path as an e-mail: `_lib/claimest.js` `file(item, …)` with an item id made from their assignment number, so a repeat changes nothing. Statuses: map them to the claim's steps, never move a step backwards by itself.
Sending has its slot: `sendXa` in `netlify/functions/integrations.js`. It answers "needs access" until `XA_API_BASE`, `XA_API_KEY` and the account ID are set.

**Rules that stay**
- Sending goes through `_lib/claimsend.js`: who may send, to whom, which files, an admin's OK of exactly that file.
- A total that does not agree with its lines is shown, never used by itself.
- Prices are for staff only. Nothing of an estimate goes to the customer portal or to a sub by this path.

**Tests**: `test_XACTREAD_fn`, `test_XACTCMP_fn`, `test_XACTMAIL_fn`, `test_CLAIMSEND_fn`, `test_XACTIN`, `test_CLAIMBOX`. All with made-up estimates.
