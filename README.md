# Health Care Station

A Karachi home-care website with a request form, agency operations dashboard, client review form and staff shift portal.

## Local development

Use Node.js 22.13 or later. Install dependencies with `npm ci` and run `npm run build` to create the local Worker configuration. Apply the database migration before starting the development server.

```powershell
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_agency.sql
npm run dev
```

Loopback sign-in uses the Sites test account. For local owner setup, set `HCS_OWNER_SETUP_CODE` in the ignored `.dev.vars` file before starting development.

## Hosted owner setup

The owner signs in through ChatGPT, opens the care portal and enters the one-time setup code under **Administrator setup**. Set the code through the Sites runtime secret `HCS_OWNER_SETUP_CODE`. Once owner access is claimed, the code cannot be reused. The owner can assign the Staff role to accounts that have signed in and match assignments to their verified portal email.

Clients can see care requests they submitted while signed in and their own reviews. Administrators handle guest requests from the Care requests register. Staff can see their own shift summaries. The server checks access for each protected operation and export. The finance workspace provides manual registers and CSV exports for agency records.

The branding and service information come from the supplied Health Care Station material. The homepage uses an illustrative nurse photograph generated with the built-in image tool.
