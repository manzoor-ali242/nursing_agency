# Health Care Station

A Karachi home-care website with a request form, agency operations dashboard, client review form and staff shift portal.

## Local development

Use Node.js 22.13 or later. Install dependencies with `npm ci` and run `npm run build` to create the local Worker configuration. Apply the database migration before starting the development server.

```powershell
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_agency.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_nurse_applications.sql
npm run dev
```

Open **Portal** on the local server to choose **Test administrator**, **Test nurse**, or **Test family**. For local administrator setup, add `HCS_OWNER_SETUP_CODE=local-preview-only` to the ignored `.dev.vars` file before starting development. This code is for your local preview.

1. Sign in as **Test administrator** and enter the code under **Administrator setup**. If the overview opens, administrator setup is already complete.
2. Sign out and sign in as **Test nurse** to create the account. Submit **My nurse application**. Sign back in as **Test administrator**, then choose **Nurse applications → View application → Approve and assign Staff role**.
3. Use **Assignments & roster** to add an assignment for `nurse@sites.test`. Sign in again as **Test nurse** to see it under **My shifts**.
4. Sign in as **Test family**, then submit a care request from the homepage. It appears under **My requests** for that family and under **Care requests** for the administrator.

## Hosted owner setup

The owner signs in through ChatGPT, opens the care portal and enters the one-time setup code under **Administrator setup**. Set the code through the Sites runtime secret `HCS_OWNER_SETUP_CODE`. Once owner access is claimed, the code cannot be reused.

Nurses apply through **Apply as a nurse** on the home page or from **My nurse application** in the portal. The administrator sees searchable application cards under **Nurse applications** and can approve an application to grant Staff access. Applications are visible only to the applicant and the administrator. Internal review notes are visible only to the administrator. Schedule approved nurses using their verified portal email.

Clients can see care requests they submitted while signed in and their own reviews. Administrators handle guest requests from the Care requests register. Staff can see their own shift summaries. The server checks access for each protected operation and export. The finance workspace provides manual registers and CSV exports for agency records.

The branding and service information come from the supplied Health Care Station material. The homepage uses an illustrative nurse photograph generated with the built-in image tool.
