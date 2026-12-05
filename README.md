# Health Care Station

A Karachi home-care website with a request form, agency operations dashboard, client review form and staff shift portal.

## Local development

Use Node.js 22.13 or later. Install dependencies with `npm ci` and run `npm run build` to create the local Worker configuration. Apply the database migration before starting the development server.

```powershell
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_agency.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_nurse_applications.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_care_delivery.sql
npm run dev
```

Open **Portal** on the local server to choose **Test administrator**, **Test nurse**, or **Test family**. For local administrator setup, add `HCS_OWNER_SETUP_CODE=local-preview-only` to the ignored `.dev.vars` file before starting development. This code is for your local preview.

1. Sign in as **Test administrator** and enter the code under **Administrator setup**. If the overview opens, administrator setup is already complete.
2. Sign out and sign in as **Test nurse** to create the account. Submit **My nurse application**. Sign back in as **Test administrator**, then choose **Nurse applications → View application → Approve and assign Staff role**.
3. Use **Assignments & roster** to add an assignment for `nurse@sites.test`. Sign in again as **Test nurse** to see it under **My shifts**.
4. Sign in as **Test family**, then submit a care request from the homepage. It appears under **My requests** for that family and under **Care requests** for the administrator.

## Care booking, attendance and billing

1. Open **Care requests → View care plan**. If the request was sent as a guest, verify the client and link their signed-in portal email.
2. Share an itemized PKR quote. The client accepts in the portal, or the administrator records their confirmed answer. A revised quote requires fresh acceptance. Publish public starting fees separately in **Finance → Service fees**.
3. Assign a nurse from the care plan and enter the agreed private pay per shift. Schedule one shift or repeat it on consecutive days. The client sees the assigned nurse’s first name, qualification, and scheduled time.
4. Send attendance from the care plan or **Care attendance**. You can send all unsent shifts on a care plan together. The nurse clocks in and out in **My shifts**, or submits actual times with an explanation. Review the submission, return it for correction or approve it, then record the nurse’s payment once made.
5. Issue the invoice from the accepted quote. The client can print or save it as PDF from **My invoices**. Record partial or full payments against the invoice, reverse incorrect payment entries, and void an invoice when its active payments have been resolved.

The portal records payments already made and shares quotes, attendance, and invoices inside the application. Off-platform payment collection and staff transfers are handled by the agency. The amount billed to the client and the amount owed to the nurse are separate records.

### Research behind the workflow

- Karachi service schedules use different units and prices for visits, shifts, and specialist care. The site publishes only Health Care Station's own approved starting fees and confirms each booking with a written quote. [Fatima Home Nursing Care prices](https://www.fatimanursingcare.com/home-nurse-charges-karachi/) · [Shifa Home Health Care prices](https://shifahomehealthcare.org/our-prices/)
- Home-care timekeeping needs a way to resolve missed clock events and review adjusted times before finalizing the shift. The app records times and correction reasons for coordinator review. [AlayaCare workforce management guide](https://alayacare.com/wp-content/uploads/2025/10/Smarter-scheduling-and-workforce-management-for-better-outcomes.pdf#page=24)
- The client invoice lists the supplier, client, unique number, service items, dates, total, and remaining balance. The agency needs to confirm its tax registration and invoicing obligations before configuring a tax invoice or statutory integration. [Invoice field guidance](https://www.gov.uk/invoicing-and-taking-payment-from-customers/invoices-what-they-must-include) · [Sindh Revenue Board rules and amendments](https://www.srb.gos.pk/srb/acts-rules-amendments/)

## Hosted owner setup

The owner signs in through ChatGPT, opens the care portal and enters the one-time setup code under **Administrator setup**. Set the code through the Sites runtime secret `HCS_OWNER_SETUP_CODE`. Once owner access is claimed, the code cannot be reused.

Nurses apply through **Apply as a nurse** on the home page or from **My nurse application** in the portal. The administrator sees searchable application cards under **Nurse applications** and can approve an application to grant Staff access. Applications are visible only to the applicant and the administrator. Internal review notes are visible only to the administrator. Schedule approved nurses using their verified portal email.

Clients can see care requests they submitted while signed in and their own reviews. Administrators handle guest requests from the Care requests register. Staff can see their own shift summaries. The server checks access for each protected operation and export. The finance workspace provides manual registers and CSV exports for agency records.

The branding and service information come from the supplied Health Care Station material. The homepage uses an illustrative nurse photograph generated with the built-in image tool.
