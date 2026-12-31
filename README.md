# Health Care Station

A Karachi home-care website with a request form, agency operations dashboard, client review form and staff shift portal.

## Vercel deployment

The Vercel project builds the native Next.js app, signs users in through Auth0, stores agency records in Turso SQLite, and stores nursing documents in a private Vercel Blob store. Vercel production uses its own database and user accounts. Use sample identities and documents in a client trial.

Connect the Vercel Marketplace integrations for Auth0 and Turso, and connect a private Blob store. Auth0 needs `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`, `AUTH0_SECRET` and `APP_BASE_URL`. Use the public Vercel origin for `APP_BASE_URL` and register its `/auth/callback` URL and logout origin with Auth0. Sign-in requires a verified email. Turso supplies `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`. The private Blob connection provides its runtime credentials to the project.

Set `HCS_ADMIN_PASSWORD` as a production secret for password-only access at `/portal/admin`. The password opens the owner workspace. Use **Users & access** to grant additional individual accounts the administrator or accountant role. Administrators granted access by email can sign in through `/auth/login?returnTo=%2Fportal%2Fadmin`. Nurse, family and accountant accounts use verified email sign-in.

Run the database migrations before the first deployment or after adding a migration. Use an ignored environment file for the linked production project's credentials.

```powershell
npx vercel env pull .env.vercel.local --environment production
node --env-file=.env.vercel.local scripts/migrate-vercel.mjs
npm run build:vercel
```

The Auth0 and Turso settings are described in the provider documentation. [Auth0 Next.js setup](https://auth0.com/docs/quickstart/webapp/nextjs) · [Turso on Vercel](https://vercel.com/marketplace/tursocloud) · [Vercel private Blob](https://vercel.com/docs/vercel-blob#private-and-public-storage)

## Local development

Use Node.js 22.13 or later. Install dependencies with `npm ci` and run `npm run build` to create the local Worker configuration. Apply the database migration before starting the development server.

```powershell
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_agency.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_nurse_applications.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_care_delivery.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0003_nurse_documents.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0004_hourly_visits.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0005_portal_workflows.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0006_role_portals.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0007_equipment_requests.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0008_business_records.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0009_client_trial.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0010_admin_password.sql
npm run dev
```

Open **Portal** on the local server to choose the admin, nurse, family or accountant workspace. Each supports a separate local test sign-in. To test the password-only admin form, set `HCS_ADMIN_PASSWORD` in the ignored `.dev.vars` file. The local account setup flow remains available through `HCS_OWNER_SETUP_CODE` when password-only access is disabled.

1. Sign in through `/portal/admin` and enter the code under **Administrator setup**. If the overview opens, setup is already complete.
2. Sign out, open `/portal/nurse` and submit the application. The saved nursing profile shows the submitted personal and professional details and document statuses. Sign back in through the admin portal, then choose **Nurse applications → View application → Approve and assign Staff role**.
3. Sign in through `/portal/family`. Submit **Request care** with the patient, contact, area, city, and full street address. It appears in **My requests** and in the admin’s **Care requests**.
4. In the care plan, book an hourly visit or assign a fixed-fee shift. Reopen the nurse portal to see the assignment in **Visits & attendance**. Use **Earnings & invoices** for submitted invoices and approved pay.

## Client trial

1. Use **Users & access** in the owner account to grant the administrator or accountant role to the client's verified sign-in email. In local development, the accountant uses `accountant@sites.test`. The extra local administrator uses `second.admin@sites.test` and can sign in at `/signin-with-chatgpt?local_account=second_admin&return_to=%2Fportal%2Fadmin`. The owner can change or remove either role.
2. Submit a sample nurse application with bank details. In the administrator's review dialog, open **Bank details for payroll** and approve the application. The applicant can update payment details from their saved profile. Use sample bank information for the trial.
3. Submit a family care request and compare its reference in the family and administrator portals. **Message on WhatsApp** opens a draft with that reference. The visitor sends it from WhatsApp. Verify the chat opens to the agency's primary number before sharing the website.
4. Assign a sample shift and send attendance. In **Visits & attendance**, the nurse checks in, records a care note or medication in **Daily care & medication**, checks out, and submits the visit. A correction keeps the original entry and shows it as superseded. The administrator can read the private log under the shift and approve the attendance. The nurse can submit and track leave or resignation in **Leave & resignations**. An approval that overlaps scheduled visits requires those visits to be resolved first.
5. In **Salaries & payroll**, log salary, deductions, and the actual payment date. Use the nurse's verified portal email to show the salary in their **Earnings & invoices** and group it with that nurse's visit pay. The accountant can maintain finance records, review changes, and record approved visit payments. Use **Client collections** to look up an issued invoice number and record a partial or full payment. **Monthly accounts** shows total payments per nurse and downloads an editable Excel workbook with transactions, nurse payments and open visit pay. Save agency changes in the portal's finance registers. Excel edits stay in the downloaded file.

The documentation for medication logs, role checks and the Excel format informed these flows. [CQC medicines records](https://www.cqc.org.uk/guidance-providers/adult-social-care/medicines-administration-records-adult-social-care) · [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) · [Microsoft SpreadsheetML format](https://learn.microsoft.com/en-us/office/open-xml/spreadsheet/structure-of-a-spreadsheetml-document)

### Automatic WhatsApp alerts

Every request saves in the admin dashboard. To also alert the agency's WhatsApp inbox, configure the following server-side bindings with the agency's Meta WhatsApp Business Cloud API credentials.

| Setting | Value |
| --- | --- |
| `HCS_WHATSAPP_API_VERSION` | A supported Graph API version such as `v27.0` |
| `HCS_WHATSAPP_PHONE_ID` | Meta phone number ID for the sending business number |
| `HCS_WHATSAPP_TOKEN` | Server secret with WhatsApp messaging permission |
| `HCS_WHATSAPP_NOTIFY_TO` | Opted-in agency inbox, international digits only |
| `HCS_WHATSAPP_TEMPLATE` | Approved template with one body variable for the request reference |
| `HCS_WHATSAPP_LANGUAGE` | Approved template language, defaults to `en_US` |

Use a template such as `New website care request {{1}}. Open the admin portal to review it.` The admin list shows whether the provider accepted the alert. A rejected alert can be retried from the request list. Acceptance confirms receipt by Meta's API. [Meta WhatsApp Cloud API](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/) · [WhatsApp Business Messaging Policy](https://whatsappbusiness.com/policy/) · [WhatsApp click to chat](https://faq.whatsapp.com/5913398998672934)

## Care booking, attendance and billing

For a single timed visit, open a new care request and use **Book an hourly visit**. It starts at 60 minutes. Choose the nurse and visit time, then enter the client fee and nurse pay per hour. The plan calculates both amounts using the booked minutes. An hourly starting fee configured in **Finance → Service fees** can prefill the client rate. Sharing the quote holds the nurse’s time and acceptance confirms the visit in both portals.

Use **Issue client invoice** after acceptance. The invoice includes the assigned nurse’s first name, qualification, scheduled visit time and client rate. The nurse fills out the visit summary and can add an invoice reference at check-out. For new hourly visits and new attendance approvals, the approved nurse payment uses the verified elapsed time, rounded to the nearest minute with a one-minute minimum. Fixed-fee shifts use the agreed shift fee. The client invoice uses the accepted quote. The nurse can print the approved pay statement from **My shifts**.

1. Open **Care requests → View care plan**. If the request was sent as a guest, verify the client and link their signed-in portal email.
2. Share an itemized PKR quote. The client accepts in the portal, or the administrator records their confirmed answer. A revised quote requires fresh acceptance. Publish public starting fees separately in **Finance → Service fees**.
3. Assign a nurse from the care plan and enter the agreed private pay per shift. Schedule one shift or repeat it on consecutive days. The client sees the assigned nurse’s first name, qualification, and scheduled time.
4. Send attendance from the care plan or **Care attendance**. You can send all unsent shifts on a care plan together. In **My shifts**, the nurse checks in and finishes by submitting a visit invoice, or enters actual times with an explanation and submits the invoice. Review the submission, return it for correction or approve it, then record the nurse’s payment once made.
5. Issue the invoice from the accepted quote. The client can print or save it as PDF from **My invoices**. Record partial or full payments against the invoice, reverse incorrect payment entries, and void an invoice when its active payments have been resolved.

The portal records payments already made and shares quotes, attendance, and invoices inside the application. Off-platform payment collection and staff transfers are handled by the agency. The amount billed to the client and the amount owed to the nurse are separate records.

### Research behind the workflow

- AxisCare documents a mobile visit flow that connects scheduled times, clock-in/out and shift notes. AlayaCare covers visit verification and role-based access. CareSmartz360 documents reusable applicant links, applicant review, and time approval before billing and payroll. WellSky documents family visibility into care schedules and invoice history. [AxisCare caregiver guide](https://static.axiscare.com/master/documents/AxisCareMobile_CaregiverGuide.pdf) · [AlayaCare workflow and permissions](https://alayacare.com/faq/) · [CareSmartz360 applicant links](https://www.caresmartz360.com/software-updates/release-march/) · [CareSmartz360 scheduling and time review](https://www.intercom.help/caresmartz/en/articles/4891341-take-a-tour-of-caresmartz360) · [WellSky Family Room](https://info.wellsky.com/rs/596-FKF-634/images/WS-PC006-Family-Room.pdf)
- The nurse’s assigned-visit card brings together the schedule, family contact, address, directions and care instructions. Family intake requires the service address before quoting. House, flat and street details are captured up front, with optional landmarks or access instructions. [CareSmartz360 caregiver app guide](https://www.intercom.help/caresmartz/en/articles/17036669-navigate-and-use-the-caresmartz360-go-caregiver-app) · [Home Centered Care Institute intake guide](https://www.hccinstitute.org/wp-content/uploads/2024/06/Home-Based-Medical-Care_-Practice-Intake-Guide-2024-1.pdf#page=1)
- Karachi service schedules use different units and prices for visits, shifts, and specialist care. The site publishes only Health Care Station's own approved starting fees and confirms each booking with a written quote. [Fatima Home Nursing Care prices](https://www.fatimanursingcare.com/home-nurse-charges-karachi/) · [Shifa Home Health Care prices](https://shifahomehealthcare.org/our-prices/)
- Home-care timekeeping needs a way to resolve missed clock events and review adjusted times before finalizing the shift. The app records times and correction reasons for coordinator review. [AlayaCare workforce management guide](https://alayacare.com/wp-content/uploads/2025/10/Smarter-scheduling-and-workforce-management-for-better-outcomes.pdf#page=24)
- The client invoice lists the supplier, client, unique number, service items, dates, total, and remaining balance. The agency needs to confirm its tax registration and invoicing obligations before configuring a tax invoice or statutory integration. [Invoice field guidance](https://www.gov.uk/invoicing-and-taking-payment-from-customers/invoices-what-they-must-include) · [Sindh Revenue Board rules and amendments](https://www.srb.gos.pk/srb/acts-rules-amendments/)

## Hosted owner setup

The owner signs in through ChatGPT, opens the care portal and enters the one-time setup code under **Administrator setup**. Set the code through the Sites runtime secret `HCS_OWNER_SETUP_CODE`. Once owner access is claimed, the code cannot be reused.

Nurses apply through **For nurses** on the home page or from **My nurse application** in the portal. The application walks through contact details, professional experience, documents and final review. Applicants can add a photo, nursing certificate or diploma, PNMC card, and optional front and back CNIC copies. Each upload can be up to 4 MB. Uploads are stored in the private R2 binding and linked to the application in D1.

The administrator sees searchable application cards under **Nurse applications**, can download and review supporting documents, and can approve an application to grant Staff access. Applications and their files are available to the applicant and the administrator. Internal review notes are visible only to the administrator. Applicants can replace documents marked **Needs replacement**, including after their application has been approved. Schedule approved nurses using their verified portal email.

- **Nurse applications** includes **Copy nurse application link**. Share the same link with multiple applicants. Each signs in and submits a private application.
- **Care requests** includes **Copy family intake link**. The form requires the requester’s phone, the person receiving care, their relationship, city, area and full visit or delivery address. Families can add a landmark or care needs. Signed-in families see their intake, quotes, and invoices in their own portal. For a guest request, the administrator verifies the family and links their portal account. If an earlier request lacks a street address, confirm it with the family and add it to the care plan before issuing a new quote or invoice.
- **Equipment & inventory** lets the owner create items from a template or from scratch. Each record holds its SKU, category, model, warehouse location, stock, public description, and sale and rental pricing in PKR. The public catalogue shows published records with available stock and equipment guides for enquiries.
- **Nursing staff** stores employment dates, contact details, availability and credentials. A saved profile shows visit history, verified time and payment for the matching email. The nurse can see their own agency start date, assignments, attendance and earnings.
- **Users & access** lets the owner grant family, nurse, administrator or accountant access by verified sign-in email, revoke a pending grant, or change an existing role. Share the portal link with the person after adding access.

- The review screen links to PNMC's professional register for checking current registration. An uploaded licence or CNIC copy is supporting evidence for a manual review. [PNMC nursing register](https://online.pnmc.gov.pk/track/nursing-professional) · [NADRA identity verification services](https://www.nadra.gov.pk/verification)
- Files use permitted extensions and signature checks, size limits, generated storage keys and authenticated downloads. Certificate and identity files are delivered as downloads. The test environment should use sample files without real identity information. [OWASP file upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)

Clients can see care requests they submitted while signed in and their own reviews. Administrators handle guest requests from the Care requests register. Staff can see their own shift summaries. The server checks access for each protected operation and export. The finance workspace provides manual registers and CSV exports for agency records.

## Equipment catalogue and stock

1. Open `/equipment` to search by name, use, model or category. Families can select up to twelve kinds of equipment and request a single quote with quantities, rental or purchase preference, rental term when listed, contact details and delivery address.
2. In **Admin portal → Equipment & inventory**, add or edit a record. Choose **Published** to show available stock in the catalogue. Leave a price blank to display **Ask for price**. The guide covers common equipment on enquiry. A guide entry does not add units to agency stock.
3. Open **View equipment requests** from the inventory register. The care plan shows the requested items and their estimates at the time of submission. The quote starts with those items. Confirm current rates and enter any delivery, setup, deposit or pickup costs as agreed quote lines.
4. After the quote is accepted, use **Record equipment delivered** to select the actual stock item and confirm quantity. Stock is reduced when the delivery is recorded. A checked rental return adds those units back once. Sales use the delivery step and have no rental return action.

## Inventory downloads and business billing

- Under **Equipment & inventory**, choose **Add inventory item**, select a template or create a custom item, and enter its unique SKU, opening stock, storage location and PKR prices. The purchase cost, supplier and low-stock threshold are optional. To adjust stock, edit the quantity and give a reason. **Stock history** also records equipment deliveries and rental returns made through a care plan.
- **Inventory CSV** downloads the full admin register. **Published price list CSV** contains in-stock published items and customer-facing prices. **Stock history CSV** contains recorded changes from the business records update onward.
- Under **Finance → Client invoices**, use **New invoice** to enter billing details, add equipment or custom charges, set the dates, and apply an optional discount. Issuing assigns a permanent invoice number. For accepted care quotes, use **Fill and issue client invoice** in the care plan. Open either invoice to download its full PDF, record payments, or make corrections through the payment reversal and invoice void actions.
- Use **Overview → Business records → Download business records** for a ZIP of CSV registers. It includes inventory, stock history, issued invoices, invoice items, payments, existing external invoice entries, purchases, expenses, payroll, and approved nurse pay.

Karachi providers list both purchase and rental, with different billing periods and inclusions. On 6 December 2026, Care Gas Services listed a manual bed at PKR 12,000 per month, while Sehet.pk listed a manual bed package at PKR 18,000 per month. The different listings illustrate why the catalogue uses the agency’s own prices and confirms terms in the quote. [Care Gas Services monthly rentals](https://oxygenpakistan.com/product-category/medical-equipment-monthly-rental/) · [Sehet.pk rental and sale](https://sehet.pk/services/medical-equipments/medical-equipment-rent-sale)

The equipment guide draws on Karachi catalogues that include powered and manual beds, mobility aids, respiratory equipment, monitoring and home-care accessories. [Ansha Healthcare catalogue](https://anshahealthcare.com/medical-equipment) · [Shifa Home Health Care equipment](https://shifahomehealthcare.org/medical-equipment-rent-and-purchase/) · [Aga Khan University Hospital home health services](https://hospitals.aku.edu/pakistan/health-solutions/Documents/AKUH%20Medical%20Tourism%20-%20Brochure%20-%20May%202025.pdf#page=111)

The branding and service information come from the supplied Health Care Station material. The homepage uses an illustrative photograph of two nurses generated with the built-in image tool.
