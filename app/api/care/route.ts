import { getChatGPTUser } from "@/app/chatgpt-auth";
import { medicationOutcomes, staffRequestKinds, visitUpdateKinds, type StaffRequest, type VisitUpdate } from "@/lib/staff-work";
import { accountFor, all, db } from "@/lib/agency-server";
import { services, type AccountRow } from "@/lib/agency";
import { karachiInput, paymentMethods, rateUnits, toMinor, visitAmount, visitLength, workedMinutes, type LineItem } from "@/lib/care";
import { attendanceRows, careInvoiceFor, careInvoices, carePlanFor, careRates, employmentStartFor, nurseShifts } from "@/lib/care-server";
import { maxEquipmentQuantity } from "@/lib/equipment";
import type { ClientCollection } from "@/lib/monthly-finance";

export const dynamic = "force-dynamic";
type Form = Record<string, unknown>;

class CareError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

function respond(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function fail(error: unknown) {
  if (error instanceof CareError) return respond({ error: error.message }, error.status);
  console.error("Care workflow failed", error instanceof Error ? error.name : "Unknown error");
  return respond({ error: "This part of the care portal is temporarily unavailable. Please try again." }, 503);
}

function object(value: unknown): Form {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new CareError("Invalid form data.");
  return value as Form;
}

function text(form: Form, key: string, label: string, max: number, optional = false) {
  const value = typeof form[key] === "string" ? form[key].trim() : "";
  if ((!optional && !value) || value.length > max) throw new CareError(`Check the ${label} field.`);
  return value;
}

function choice(form: Form, key: string, label: string, options: readonly string[]) {
  const value = text(form, key, label, 100);
  if (!options.includes(value)) throw new CareError(`Choose a valid ${label}.`);
  return value;
}

function integer(value: unknown, minimum = 1, max = Number.MAX_SAFE_INTEGER) {
  const parsed = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof parsed !== "number" || !Number.isSafeInteger(parsed) || parsed < minimum || parsed > max) throw new CareError("Enter a valid number.");
  return parsed;
}

function money(form: Form, key: string, label: string, minimum = 1) {
  const amount = toMinor(text(form, key, label, 12));
  if (amount === null || amount < minimum) throw new CareError(`Enter a valid ${label} in PKR.`);
  return amount;
}

function billingItems(value: unknown, document: string): LineItem[] {
  if (!Array.isArray(value) || !value.length || value.length > 20) {
    throw new CareError(`Add between 1 and 20 ${document} items.`);
  }
  return value.map(raw => {
    const item = object(raw);
    return {
      description: text(item,"description","item description",180),
      quantity: integer(item.quantity,1,1000),
      unit: text(item,"unit","billing unit",35),
      amount_minor: money(item,"amount","unit fee",0),
    };
  });
}

function safeDate(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value) return value;
  throw new CareError("Enter a valid date.");
}

function today() {
  return karachiInput(new Date().toISOString()).slice(0, 10);
}

function localTime(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new CareError("Enter a valid date and time.");
  const ms = Date.parse(value + ":00+05:00");
  if (!Number.isFinite(ms) || karachiInput(new Date(ms).toISOString()) !== value) throw new CareError("Enter a valid Karachi date and time.");
  return new Date(ms).toISOString();
}

function changed(result: D1Result, message: string) {
  if (!result.meta.changes) throw new CareError(message, 409);
}

async function signedIn() {
  const user = await getChatGPTUser();
  const account = user && await accountFor(user);
  if (!account) throw new CareError("Sign in to use the care portal.", 401);
  return account;
}

function administrator(account: AccountRow) {
  if (account.role !== "admin") throw new CareError("This action is available to agency administrators.", 403);
}

export async function GET(request: Request) {
  try {
    const account = await signedIn();
    const params = new URL(request.url).searchParams;
    const section = params.get("section");
    if (section === "visit-updates") {
      const id = params.get("id") ?? "";
      if (account.role !== "admin" && account.role !== "staff") throw new CareError("Visit updates are private.",403);
      const visit = await db.prepare("SELECT staff_id FROM care_shifts WHERE id=?").bind(id).first<string>("staff_id");
      if (!visit || (account.role === "staff" && visit !== account.id)) throw new CareError("Visit not found.",404);
      return respond({ rows: await all<VisitUpdate>(`
        SELECT u.id,u.kind,u.occurred_at,u.medicine,u.dose,u.route,u.outcome,u.note,u.created_at,u.corrects,
          COALESCE(n.name,a.name) AS staff_name, EXISTS(SELECT 1 FROM visit_updates c WHERE c.corrects=u.id) AS corrected
        FROM visit_updates u JOIN accounts a ON a.id=u.staff_id LEFT JOIN nurse_applications n ON n.account_id=a.id
        WHERE u.shift_id=? ORDER BY u.occurred_at DESC,u.created_at DESC,u.id
      `,id) });
    }
    if (section === "staff-requests") {
      if (account.role !== "admin" && account.role !== "staff") throw new CareError("Staff requests are private.",403);
      return respond({ rows: await all<StaffRequest>(`
        SELECT r.*,COALESCE(n.name,a.name) AS name,a.email
        FROM staff_requests r JOIN accounts a ON a.id=r.staff_id LEFT JOIN nurse_applications n ON n.account_id=a.id
        WHERE ?=1 OR r.staff_id=? ORDER BY (r.status='Pending') DESC,r.created_at DESC
      `,account.role === "admin" ? 1 : 0,account.id) });
    }
    if (section === "client-collections") {
      if (account.role !== "admin" && account.role !== "accountant") throw new CareError("Collections require finance access.",403);
      return respond({ rows:await all<ClientCollection>(`
        SELECT i.number,i.invoice_date,i.due_date,i.total_minor,
          COALESCE((SELECT SUM(p.amount_minor) FROM care_payments p WHERE p.invoice_number=i.number AND p.reversed_at IS NULL),0) AS paid_minor
        FROM care_invoices i WHERE i.voided_at IS NULL AND paid_minor<i.total_minor
        ORDER BY i.due_date,i.number
      `) });
    }
    if (section === "plan") {
      const plan = await carePlanFor(account, params.get("id") ?? "");
      if (!plan) throw new CareError("Care request not found.", 404);
      return respond(plan);
    }
    if (section === "my-shifts" && account.role === "staff") {
      const [rows, employmentStart] = await Promise.all([nurseShifts(account.id), employmentStartFor(account.email)]);
      return respond({ rows, employmentStart });
    }
    if (section === "invoices" && (account.role === "admin" || account.role === "client")) return respond({ rows: await careInvoices(account) });
    if (section === "invoice" && (account.role === "admin" || account.role === "client")) {
      const invoice = await careInvoiceFor(account, integer(params.get("number")));
      if (!invoice) throw new CareError("Invoice not found.", 404);
      return respond(invoice);
    }
    administrator(account);
    if (section === "rates") return respond({ rows: await careRates() });
    if (section === "attendance") return respond({ rows: await attendanceRows() });
    throw new CareError("Choose a valid portal section.", 404);
  } catch (error) { return fail(error); }
}

async function shareQuote(body: Form) {
  const id = text(body, "id", "care reference", 100);
  const revision = integer(body.revision, 0);
  const note = text(body, "note", "quote note", 1400, true);
  const items = billingItems(body.items,"quote");
  const total = items.reduce((sum, item) => sum + item.quantity * item.amount_minor, 0);
  if (total <= 0) throw new CareError("The quote total must be greater than zero.");
  const encoded = JSON.stringify(items);
  const result = revision === 0
    ? await db.prepare(`
      INSERT INTO care_quotes(request_id,items,total_minor,note,status)
      SELECT id,?,?,?,'Shared' FROM care_requests WHERE id=? AND status<>'Closed' AND trim(care_address)<>''
      ON CONFLICT(request_id) DO NOTHING
    `).bind(encoded,total,note,id).run()
    : await db.prepare(`
      UPDATE care_quotes SET items=?,total_minor=?,note=?,status='Shared',revision=revision+1,hourly_visit_id=NULL,
        shared_at=CURRENT_TIMESTAMP,response_method=NULL,responded_at=NULL,response_token=NULL
      WHERE request_id=? AND revision=?
        AND EXISTS(SELECT 1 FROM care_requests r WHERE r.id=care_quotes.request_id AND r.status<>'Closed' AND trim(r.care_address)<>'')
        AND NOT EXISTS(SELECT 1 FROM care_shifts s WHERE s.id=care_quotes.hourly_visit_id AND s.status<>'Cancelled')
        AND NOT EXISTS(SELECT 1 FROM care_invoices i WHERE i.request_id=care_quotes.request_id AND i.voided_at IS NULL)
    `).bind(encoded,total,note,id,revision).run();
  changed(result, "Confirm the visit address and reload the care plan. An active invoice or a closed request can prevent changes.");
}

async function completeVisitAddress(body: Form) {
  const id = text(body,"id","care reference",100);
  const address = text(body,"address","street address including the house or flat",320);
  const city = text(body,"city","city or district",100);
  const landmark = text(body,"landmark","landmark or access directions",220,true);
  const result = await db.prepare(`
    UPDATE care_requests SET care_address=?,city=?,care_landmark=?
    WHERE id=? AND status<>'Closed' AND trim(care_address)=''
  `).bind(address,city,landmark,id).run();
  changed(result,"The request is closed or its address has already been entered.");
}

async function updateEquipmentFulfillment(body: Form, returning: boolean) {
  const id = text(body,"id","care reference",100);
  const key = text(body,"key","equipment request reference",95);
  if (returning) {
    const result = await db.prepare(`
      UPDATE care_equipment_requests SET returned_at=CURRENT_TIMESTAMP
      WHERE request_id=? AND item_key=? AND issued_mode='Rent' AND issued_at IS NOT NULL AND returned_at IS NULL
    `).bind(id,key).run();
    changed(result,"This item has already been returned or is not an issued rental.");
    return;
  }
  const inventory = text(body,"inventory","inventory item",100);
  const mode = choice(body,"mode","fulfillment option",["Rent","Buy"]);
  const quantity = integer(body.quantity,1,maxEquipmentQuantity);
  const revision = integer(body.revision);
  const result = await db.prepare(`
    UPDATE care_equipment_requests SET inventory_id=?1,issued_mode=?2,issued_quantity=?3,issued_at=CURRENT_TIMESTAMP,
      issued_name=(SELECT substr(json_extract(detail,'$.name') || COALESCE(' · ' || NULLIF(json_extract(detail,'$.model'),''),''),1,180)
        FROM agency_records WHERE id=?1 AND module='inventory')
    WHERE request_id=?4 AND item_key=?5 AND issued_at IS NULL
      AND EXISTS(SELECT 1 FROM care_quotes q JOIN care_requests r ON r.id=q.request_id
        WHERE q.request_id=?4 AND q.status='Accepted' AND q.revision=?6 AND r.status<>'Closed')
      AND EXISTS(SELECT 1 FROM agency_records a WHERE a.id=?1 AND a.module='inventory' AND a.status='Available'
        AND CAST(json_extract(a.detail,'$.quantity') AS INTEGER)>=?3)
  `).bind(inventory,mode,quantity,id,key,revision).run();
  changed(result,"Check the stock and accepted quote. This equipment line can be issued once.");
}

async function quoteResponse(body: Form, account: AccountRow) {
  if (account.role !== "client" && account.role !== "admin") throw new CareError("Use a client account to respond to a quote.", 403);
  if (account.role === "admin" && body.confirmed !== true) throw new CareError("Confirm that the client agreed to this response before recording it.");
  const id = text(body,"id","care reference",100);
  const status = choice(body,"status","quote response",["Accepted","Declined"]);
  const revision = integer(body.revision);
  const responseMethod = account.role === "admin" ? "Recorded by agency" : "Client portal";
  const token = crypto.randomUUID();
  const [result] = await db.batch([db.prepare(`
    UPDATE care_quotes SET status=?1,response_method=?2,responded_at=CURRENT_TIMESTAMP,revision=revision+1,response_token=?7
    WHERE request_id=?3 AND revision=?4 AND status='Shared'
      AND EXISTS(SELECT 1 FROM care_requests r WHERE r.id=?3 AND r.status<>'Closed' AND (?5=1 OR r.account_id=?6))
      AND (hourly_visit_id IS NULL OR EXISTS(
        SELECT 1 FROM care_shifts s WHERE s.id=care_quotes.hourly_visit_id AND s.status='Scheduled' AND s.booking_phase='Awaiting quote'
      ))
  `).bind(status,responseMethod,id,revision,account.role === "admin" ? 1 : 0,account.id,token),db.prepare(`
    UPDATE care_shifts SET booking_phase=CASE WHEN ?1='Accepted' THEN 'Confirmed' ELSE 'Cancelled' END,
      status=CASE WHEN ?1='Accepted' THEN 'Scheduled' ELSE 'Cancelled' END,
      visit_confirmed_at=CASE WHEN ?1='Accepted' THEN CURRENT_TIMESTAMP END
    WHERE request_id=?2 AND booking_phase='Awaiting quote' AND id=(
      SELECT hourly_visit_id FROM care_quotes WHERE request_id=?2 AND response_token=?3
    )
  `).bind(status,id,token),db.prepare(`
    UPDATE care_requests SET status='Scheduled' WHERE id=?1 AND status IN ('New','Contacted')
      AND EXISTS(SELECT 1 FROM care_quotes q JOIN care_shifts s ON s.id=q.hourly_visit_id
        WHERE q.request_id=?1 AND q.response_token=?2 AND q.status='Accepted' AND s.booking_phase='Confirmed')
  `).bind(id,token)]);
  changed(result,"This quote is unavailable or has changed. Reload the care plan.");
}

async function saveRate(body: Form) {
  const service = choice(body,"service","service",services.map(service => service.name));
  const unit = choice(body,"unit","billing unit",rateUnits);
  const amount = money(body,"amount","starting fee");
  const note = text(body,"note","pricing note",200,true);
  await db.prepare(`
    INSERT INTO care_rates(service,unit,amount_minor,note,published) VALUES(?,?,?,?,?)
    ON CONFLICT(service) DO UPDATE SET unit=excluded.unit,amount_minor=excluded.amount_minor,note=excluded.note,published=excluded.published
  `).bind(service,unit,amount,note,body.published === true ? 1 : 0).run();
}

async function linkClient(body: Form) {
  const id = text(body,"id","care reference",100);
  const email = text(body,"email","client sign-in email",180).toLowerCase();
  if (body.confirmed !== true) throw new CareError("Confirm that you have verified the requester before linking their account.");
  const result = await db.prepare(`
    UPDATE care_requests SET account_id=(SELECT a.id FROM accounts a WHERE a.email=?1)
    WHERE id=?2 AND billing_only=0 AND account_id IS NULL AND EXISTS(
      SELECT 1 FROM accounts a WHERE a.email=?1 AND a.role='client'
        AND NOT EXISTS(SELECT 1 FROM owner_access WHERE account_id=a.id)
    )
  `).bind(email,id).run();
  changed(result,"The request is already linked or the email has no client portal account.");
}

const nurseAvailableForDates = `
  NOT EXISTS(SELECT 1 FROM agency_privileged_roles WHERE account_id=a.id)
  AND NOT EXISTS(
    SELECT 1 FROM staff_requests r CROSS JOIN dates x
    WHERE r.staff_id=a.id AND r.status='Approved'
      AND datetime(x.ends)>datetime(r.start_date,'-5 hours')
      AND (r.kind='Resignation' OR datetime(x.starts)<datetime(r.end_date,'+19 hours'))
  )
  AND
  NOT EXISTS(
    SELECT 1 FROM care_shifts s CROSS JOIN dates x
    WHERE s.staff_id=a.id AND s.status<>'Cancelled' AND s.starts_at<x.ends AND s.ends_at>x.starts
  )
  AND NOT EXISTS(
    SELECT 1 FROM agency_records m CROSS JOIN dates x
    WHERE m.module='assignments' AND m.staff_email=a.email AND m.status<>'Cancelled'
      AND strftime('%Y-%m-%dT%H:%M:%fZ',json_extract(m.detail,'$.date')||'T'||json_extract(m.detail,'$.start')||':00+05:00')<x.ends
      AND strftime('%Y-%m-%dT%H:%M:%fZ',json_extract(m.detail,'$.date')||'T'||json_extract(m.detail,'$.end')||':00+05:00',
        CASE WHEN json_extract(m.detail,'$.end')<json_extract(m.detail,'$.start') THEN '+1 day' ELSE '+0 days' END)>x.starts
  )
`;

async function offerHourlyVisit(body:Form) {
  const requestId = text(body,"id","care reference",100);
  const staff = text(body,"staff","assigned nurse",150);
  const operation = text(body,"operation","submission reference",100);
  const starts = localTime(text(body,"starts","visit start",16));
  const minutes = integer(body.minutes,1,1440);
  const ends = new Date(Date.parse(starts)+minutes*60_000).toISOString();
  const clientRate = money(body,"clientRate","client hourly fee");
  const nurseRate = money(body,"nurseRate","nurse hourly pay",0);
  const clientTotal = visitAmount(clientRate,minutes);
  if (!clientTotal) throw new CareError("Enter a client rate and duration that give a positive visit total.");
  const nursePay = visitAmount(nurseRate,minutes);
  const revision = integer(body.revision,0);
  const address = text(body,"address","visit address",320);
  const instructions = text(body,"instructions","nurse instructions",1500,true);
  const note = text(body,"note","client quote note",1400,true);
  const [shift,quote] = await db.batch([db.prepare(`
    WITH dates(starts,ends) AS (VALUES (?4,?5))
    INSERT INTO care_shifts(id,request_id,staff_id,nurse_name,qualification,starts_at,ends_at,pay_minor,instructions,
      booking_phase,visit_minutes,client_rate_minor,nurse_rate_minor,visit_address)
    SELECT ?1,?2,a.id,
      SUBSTR(COALESCE(n.name,a.name)||' ',1,INSTR(COALESCE(n.name,a.name)||' ',' ')-1),
      COALESCE(n.qualification,'Nursing staff'),?4,?5,?6,?7,'Awaiting quote',?8,?9,?10,?12
    FROM accounts a LEFT JOIN nurse_applications n ON n.account_id=a.id AND n.status='Approved'
    WHERE a.id=?3 AND a.role='staff' AND NOT EXISTS(SELECT 1 FROM owner_access WHERE account_id=a.id)
      AND EXISTS(SELECT 1 FROM care_requests WHERE id=?2 AND status IN ('New','Contacted','Scheduled') AND trim(care_address)<>'')
      AND COALESCE((SELECT revision FROM care_quotes WHERE request_id=?2),0)=?11
      AND NOT EXISTS(SELECT 1 FROM care_quotes WHERE request_id=?2 AND status='Accepted')
      AND NOT EXISTS(SELECT 1 FROM care_shifts WHERE request_id=?2 AND status<>'Cancelled')
      AND NOT EXISTS(SELECT 1 FROM care_invoices WHERE request_id=?2 AND voided_at IS NULL)
      AND ${nurseAvailableForDates}
    ON CONFLICT(id) DO NOTHING
  `).bind(operation,requestId,staff,starts,ends,nursePay,instructions,minutes,clientRate,nurseRate,revision,address),db.prepare(`
    INSERT INTO care_quotes(request_id,items,total_minor,note,status,hourly_visit_id)
    SELECT r.id,json_array(json_object('description',r.service,'quantity',1,'unit',?1,'amount_minor',?2)),
      ?2,?3,'Shared',?4
    FROM care_requests r JOIN care_shifts s ON s.id=?4 AND s.request_id=r.id
    WHERE r.id=?5 AND s.booking_phase='Awaiting quote'
      AND COALESCE((SELECT revision FROM care_quotes WHERE request_id=?5),0)=?6
      AND NOT EXISTS(SELECT 1 FROM care_quotes WHERE hourly_visit_id=?4)
    ON CONFLICT(request_id) DO UPDATE SET items=excluded.items,total_minor=excluded.total_minor,note=excluded.note,
      status='Shared',hourly_visit_id=excluded.hourly_visit_id,revision=care_quotes.revision+1,
      shared_at=CURRENT_TIMESTAMP,response_method=NULL,responded_at=NULL,response_token=NULL
  `).bind(visitLength(minutes),clientTotal,note,operation,requestId,revision),db.prepare(`
    UPDATE care_requests SET status='Contacted' WHERE id=?1 AND status='New'
      AND EXISTS(SELECT 1 FROM care_quotes WHERE request_id=?1 AND hourly_visit_id=?2)
  `).bind(requestId,operation)]);
  if (shift.meta.changes && quote.meta.changes) return;
  const previous = await db.prepare(`
    SELECT s.id FROM care_shifts s JOIN care_quotes q ON q.hourly_visit_id=s.id
    WHERE s.id=?1 AND s.request_id=?2 AND s.staff_id=?3 AND s.starts_at=?4 AND s.ends_at=?5
      AND s.client_rate_minor=?6 AND s.nurse_rate_minor=?7 AND s.instructions=?8 AND q.note=?9 AND s.visit_address=?10
  `).bind(operation,requestId,staff,starts,ends,clientRate,nurseRate,instructions,note,address).first();
  if (!previous) throw new CareError("This visit conflicts with an existing booking or the quote has changed. Reload the plan and check the nurse’s availability.",409);
}

async function assignShift(body: Form) {
  const requestId = text(body,"id","care reference",100);
  const staff = text(body,"staff","assigned nurse",150);
  const starts = localTime(text(body,"starts","shift start",16));
  const ends = localTime(text(body,"ends","shift end",16));
  if (starts >= ends) throw new CareError("Shift end must be after shift start.");
  const days = body.days === undefined ? 1 : integer(body.days,1,31);
  if (days > 1 && Date.parse(ends) - Date.parse(starts) > 86_400_000) {
    throw new CareError("A shift repeated daily must finish within 24 hours.");
  }
  const pay = money(body,"pay","nurse shift pay",0);
  const instructions = text(body,"instructions","nurse instructions",1500,true);
  const address = text(body,"address","visit address",320,true);
  const operation = text(body,"operation","submission reference",100);
  const [insert] = await db.batch([
    db.prepare(`
      WITH RECURSIVE dates(offset, starts, ends) AS (
        SELECT 0,?4,?5
        UNION ALL
        SELECT offset+1,strftime('%Y-%m-%dT%H:%M:%fZ',starts,'+1 day'),
          strftime('%Y-%m-%dT%H:%M:%fZ',ends,'+1 day')
        FROM dates WHERE offset+1<?8
      )
      INSERT INTO care_shifts(id,request_id,staff_id,nurse_name,qualification,starts_at,ends_at,pay_minor,instructions,visit_address)
      SELECT CASE WHEN d.offset=0 THEN ?1 ELSE ?1||'-'||d.offset END,?2,a.id,
        SUBSTR(COALESCE(n.name,a.name)||' ',1,INSTR(COALESCE(n.name,a.name)||' ',' ')-1),
        COALESCE(n.qualification,'Nursing staff'),d.starts,d.ends,?6,?7,COALESCE(NULLIF(?9,''),r.care_address)
      FROM accounts a CROSS JOIN dates d JOIN care_requests r ON r.id=?2
      LEFT JOIN nurse_applications n ON n.account_id=a.id AND n.status='Approved'
      WHERE a.id=?3 AND a.role='staff' AND NOT EXISTS(SELECT 1 FROM owner_access WHERE account_id=a.id)
        AND r.status<>'Closed' AND trim(COALESCE(NULLIF(?9,''),r.care_address))<>''
        AND NOT EXISTS(SELECT 1 FROM care_shifts prior WHERE prior.id=?1 OR substr(prior.id,1,length(?1)+1)=?1||'-')
        AND NOT EXISTS(SELECT 1 FROM care_shifts WHERE request_id=?2 AND booking_phase IN ('Awaiting quote','Confirmed') AND status<>'Cancelled')
        AND ${nurseAvailableForDates}
      ON CONFLICT(id) DO NOTHING
    `).bind(operation,requestId,staff,starts,ends,pay,instructions,days,address),
    db.prepare(`
      UPDATE care_requests SET status='Scheduled' WHERE id=?1 AND status NOT IN ('Closed','Scheduled')
        AND EXISTS(SELECT 1 FROM care_shifts WHERE id=?2 AND request_id=?1 AND status='Scheduled')
    `).bind(requestId,operation),
  ]);
  if (!insert.meta.changes) {
    const previous = await db.prepare(`
      SELECT id FROM care_shifts WHERE id=?1 AND request_id=?2 AND staff_id=?3 AND starts_at=?4 AND ends_at=?5 AND pay_minor=?6 AND instructions=?7
        AND (SELECT COUNT(*) FROM care_shifts p WHERE p.request_id=?2 AND (p.id=?1 OR substr(p.id,1,length(?1)+1)=?1||'-'))=?8
        AND (?9='' OR COALESCE(visit_address,'')=?9)
    `).bind(operation,requestId,staff,starts,ends,pay,instructions,days,address).first();
    if (!previous) throw new CareError("The nurse has an overlapping shift, the account is unavailable, or the request is closed.",409);
  }
}

async function changeAttendance(body: Form, account: AccountRow, action: string) {
  const id = text(body,"id","shift reference",100);
  if (account.role !== "staff" && account.role !== "admin" && !(account.role === "accountant" && action === "record-payout")) {
    throw new CareError("Access denied for this attendance action.",403);
  }
  let result: D1Result;
  if (action === "clock-in" && account.role === "staff") {
    result = await db.prepare(`
      UPDATE care_shifts SET attendance_status='Checked in',check_in_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),attendance_method='Portal clock'
      WHERE id=?1 AND staff_id=?2 AND status='Scheduled' AND attendance_status='Sent'
        AND NOT EXISTS(SELECT 1 FROM care_shifts WHERE staff_id=?2 AND attendance_status='Checked in')
    `).bind(id,account.id).run();
    changed(result,"This shift is unavailable, or you already have a visit in progress.");
    return;
  } else if (action === "clock-out" && account.role === "staff") {
    const reference = text(body,"reference","nurse invoice reference",100,true);
    const summary = text(body,"summary","visit summary",1500,true);
    result = await db.prepare(`
      UPDATE care_shifts SET attendance_status='Submitted',check_out_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
        nurse_invoice_reference=?,visit_summary=?,nurse_invoice_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE id=? AND staff_id=? AND status='Scheduled' AND attendance_status='Checked in'
    `).bind(reference,summary,id,account.id).run();
  } else if (action === "actual-times" && account.role === "staff") {
    const starts = localTime(text(body,"starts","actual start",16));
    const ends = localTime(text(body,"ends","actual end",16));
    const note = text(body,"note","attendance explanation",1000);
    const reference = text(body,"reference","nurse invoice reference",100,true);
    const summary = text(body,"summary","visit summary",1500,true);
    if (ends <= starts || ends > new Date().toISOString()) throw new CareError("Enter completed work times with the end after the start.");
    result = await db.prepare(`
      UPDATE care_shifts SET attendance_status='Submitted',check_in_at=?,check_out_at=?,staff_note=?,attendance_method='Staff supplied times',review_note='',
        nurse_invoice_reference=?,visit_summary=?,nurse_invoice_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE id=? AND staff_id=? AND status='Scheduled' AND attendance_status IN ('Sent','Checked in','Returned')
    `).bind(starts,ends,note,reference,summary,id,account.id).run();
  } else {
    if (action !== "record-payout" || account.role !== "accountant") administrator(account);
    if (action === "send-attendance") {
      result = await db.prepare(`
        UPDATE care_shifts SET attendance_status='Sent' WHERE id=? AND status='Scheduled' AND attendance_status='Not sent'
          AND (booking_phase IS NULL OR booking_phase='Confirmed')
      `).bind(id).run();
    } else if (action === "cancel-shift") {
      const [cancelled] = await db.batch([db.prepare(`
        UPDATE care_shifts SET status='Cancelled',booking_phase=CASE WHEN booking_phase IS NOT NULL THEN 'Cancelled' END
        WHERE id=? AND status='Scheduled' AND attendance_status IN ('Not sent','Sent')
          AND (booking_phase IS NULL OR NOT EXISTS(
            SELECT 1 FROM care_invoices i WHERE i.request_id=care_shifts.request_id AND i.voided_at IS NULL
          ))
      `).bind(id),db.prepare(`
        UPDATE care_quotes SET status='Declined',response_method='Cancelled by agency',
          revision=revision+1,responded_at=CURRENT_TIMESTAMP
        WHERE hourly_visit_id=?1 AND response_method IS NOT 'Cancelled by agency'
          AND EXISTS(SELECT 1 FROM care_shifts WHERE id=?1 AND booking_phase='Cancelled')
      `).bind(id),db.prepare(`
        UPDATE care_requests SET status='Contacted' WHERE status='Scheduled'
          AND id=(SELECT request_id FROM care_shifts WHERE id=?1 AND booking_phase='Cancelled')
          AND NOT EXISTS(SELECT 1 FROM care_shifts WHERE request_id=care_requests.id AND status<>'Cancelled')
      `).bind(id)]);
      changed(cancelled,"This visit can only be cancelled before attendance starts and after any active invoice is resolved.");
      return;
    } else if (action === "approve-attendance" || action === "return-attendance") {
      const approve = action === "approve-attendance";
      const note = text(body,"note","review note",1000,approve);
      const start = text(body,"observedStart","submitted start",35);
      const end = text(body,"observedEnd","submitted end",35);
      const invoiceAt = text(body,"observedInvoice","invoice submission date",35,true);
      const minutes = workedMinutes(start,end);
      if (minutes === null) throw new CareError("The submitted work times must be corrected before approval.");
      result = await db.prepare(`
        UPDATE care_shifts SET attendance_status=?1,status=?2,review_note=?3,
          approved_at=CASE WHEN ?1='Approved' THEN CURRENT_TIMESTAMP ELSE NULL END,
          pay_minor=CASE WHEN ?1='Approved' AND nurse_rate_minor IS NOT NULL
            THEN CAST(round(nurse_rate_minor * ?8 / 60.0) AS INTEGER) ELSE pay_minor END
        WHERE id=?4 AND status='Scheduled' AND attendance_status='Submitted' AND check_in_at=?5 AND check_out_at=?6
          AND COALESCE(nurse_invoice_at,'')=?7
      `).bind(approve ? "Approved" : "Returned",approve ? "Completed" : "Scheduled",note,id,start,end,invoiceAt,minutes).run();
    } else if (action === "record-payout") {
      const paid = safeDate(text(body,"date","payment date",10));
      if (paid > today()) throw new CareError("Choose a payment date on or before today.");
      const reference = text(body,"reference","payment reference",120,true);
      result = await db.prepare(`
        UPDATE care_shifts SET paid_at=?,pay_reference=?
        WHERE id=? AND attendance_status='Approved' AND paid_at IS NULL AND pay_minor>0
      `).bind(paid,reference,id).run();
    } else {
      throw new CareError("Choose a valid attendance action.");
    }
  }
  changed(result,"This shift is unavailable or its attendance status has changed. Reload to see its latest status.");
}

async function issueInvoice(body: Form) {
  const id = text(body,"id","care reference",100);
  const revision = integer(body.revision);
  const due = safeDate(text(body,"dueDate","due date",10));
  if (due < today()) throw new CareError("Choose a due date on or after today.");
  const billedTo = text(body,"billedTo","billing name",180,true);
  const address = text(body,"billingAddress","billing address",420,true);
  const reference = text(body,"billingReference","billing reference",120,true);
  const note = body.invoiceNote === undefined ? null : text(body,"invoiceNote","invoice note",1400,true);
  const result = await db.prepare(`
    INSERT INTO care_invoices(request_id,quote_revision,billed_to,billing_area,items,total_minor,note,due_date,visit_details,
      billing_address,billing_phone,billing_reference)
    SELECT r.id,q.revision,COALESCE(NULLIF(?4,''),r.name),r.area,q.items,q.total_minor,COALESCE(?7,q.note),?1,
      CASE WHEN s.id IS NOT NULL THEN json_object('nurse_name',s.nurse_name,'qualification',s.qualification,
        'starts_at',s.starts_at,'ends_at',s.ends_at,'minutes',s.visit_minutes,'hourly_minor',s.client_rate_minor) END,
      COALESCE(NULLIF(?5,''),r.care_address || ', ' || r.area || CASE WHEN r.city='' THEN '' ELSE ', ' || r.city END),r.phone,?6
    FROM care_requests r JOIN care_quotes q ON q.request_id=r.id
    LEFT JOIN care_shifts s ON s.id=q.hourly_visit_id AND s.booking_phase='Confirmed'
    WHERE r.id=?2 AND q.revision=?3 AND q.status='Accepted' AND trim(r.care_address)<>''
      AND (q.hourly_visit_id IS NULL OR s.id IS NOT NULL)
      AND NOT EXISTS(SELECT 1 FROM care_invoices i WHERE i.request_id=r.id AND i.voided_at IS NULL)
  `).bind(due,id,revision,billedTo,address,reference,note).run();
  changed(result,"Confirm the visit address and accepted quote. This care request can have one active invoice.");
}

async function createBusinessInvoice(body: Form) {
  const operation = text(body,"operation","submission reference",36);
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(operation)) throw new CareError("Open the invoice form again.");
  const id = `billing-${operation}`;
  const billedTo = text(body,"billedTo","billing name",180);
  const address = text(body,"billingAddress","billing address",420);
  const phone = text(body,"billingPhone","billing phone",45,true);
  const email = text(body,"billingEmail","billing email",180,true);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new CareError("Enter a valid billing email address.");
  const reference = text(body,"billingReference","billing reference",120,true);
  const note = text(body,"invoiceNote","invoice note",1400,true);
  const date = safeDate(text(body,"invoiceDate","invoice date",10));
  const due = safeDate(text(body,"dueDate","due date",10));
  if (date > today() || due < date) throw new CareError("The invoice date must be today or earlier, and the due date must be on or after the invoice date.");
  const items = billingItems(body.items,"invoice");
  const discount = body.discount ? money(body,"discount","discount",0) : 0;
  const total = items.reduce((sum,item) => sum + item.quantity * item.amount_minor,0) - discount;
  if (total <= 0) throw new CareError("The total after discount must be greater than zero.");
  const fields = [id,billedTo,JSON.stringify(items),total,note,due,date,phone,email,reference,discount,address] as const;

  // The shared invoice and payment register uses a request ID. This private billing reference stays outside the care queues.
  const [, , result] = await db.batch<{ number: number }>([
    db.prepare(`
      INSERT INTO care_requests(id,name,phone,area,service,timing,status,billing_only)
      VALUES(?,?,?,'','Business invoice','','Closed',1) ON CONFLICT(id) DO NOTHING
    `).bind(id,billedTo,phone),
    db.prepare(`
      INSERT INTO care_invoices(request_id,quote_revision,billed_to,billing_area,items,total_minor,note,due_date,invoice_date,
        billing_phone,billing_email,billing_reference,discount_minor,billing_address)
      SELECT ?1,0,?2,'',?3,?4,?5,?6,?7,?8,?9,?10,?11,?12
      WHERE NOT EXISTS(SELECT 1 FROM care_invoices WHERE request_id=?1)
    `).bind(...fields),
    db.prepare(`
      SELECT number FROM care_invoices WHERE request_id=?1 AND billed_to=?2 AND items=?3 AND total_minor=?4 AND note=?5
        AND due_date=?6 AND invoice_date=?7 AND billing_phone=?8 AND billing_email=?9 AND billing_reference=?10
        AND discount_minor=?11 AND billing_address=?12
    `).bind(...fields),
  ]);
  const number = result.results[0]?.number;
  if (!number) throw new CareError("This submission already created an invoice with different details. Open a new invoice form.",409);
  return number;
}

async function recordPayment(body: Form) {
  const number = integer(body.number);
  const id = text(body,"operation","submission reference",100);
  const amount = money(body,"amount","payment amount");
  const date = safeDate(text(body,"date","payment date",10));
  if (date > today()) throw new CareError("Choose a payment date on or before today.");
  const method = choice(body,"method","payment method",paymentMethods);
  const reference = text(body,"reference","payment reference",120,true);
  const result = await db.prepare(`
    INSERT INTO care_payments(id,invoice_number,amount_minor,paid_date,method,reference)
    SELECT ?1,i.number,?3,?4,?5,?6 FROM care_invoices i WHERE i.number=?2 AND i.voided_at IS NULL
      AND ?3 <= i.total_minor-COALESCE((SELECT SUM(p.amount_minor) FROM care_payments p WHERE p.invoice_number=i.number AND p.reversed_at IS NULL),0)
    ON CONFLICT(id) DO NOTHING
  `).bind(id,number,amount,date,method,reference).run();
  if (!result.meta.changes) {
    const existing = await db.prepare("SELECT id FROM care_payments WHERE id=? AND invoice_number=? AND amount_minor=? AND paid_date=? AND method=? AND reference=?")
      .bind(id,number,amount,date,method,reference).first();
    if (!existing) throw new CareError("This payment exceeds the remaining balance or the invoice is unavailable.",409);
  }
}

async function correctInvoice(body: Form, action: string) {
  const number = integer(body.number);
  const reason = text(body,"reason","correction reason",300);
  if (action === "reverse-payment") {
    const id = text(body,"id","payment reference",100);
    const result = await db.prepare(`
      UPDATE care_payments SET reversed_at=CURRENT_TIMESTAMP,reversal_reason=? WHERE id=? AND invoice_number=? AND reversed_at IS NULL
    `).bind(reason,id,number).run();
    changed(result,"This payment entry is unavailable or has already been reversed.");
  } else {
    const result = await db.prepare(`
      UPDATE care_invoices SET voided_at=CURRENT_TIMESTAMP,void_reason=? WHERE number=? AND voided_at IS NULL
        AND NOT EXISTS(SELECT 1 FROM care_payments WHERE invoice_number=care_invoices.number AND reversed_at IS NULL)
    `).bind(reason,number).run();
    changed(result,"Resolve any recorded payments before voiding the invoice.");
  }
}

async function saveVisitUpdate(body: Form, account: AccountRow) {
  if (account.role !== "staff") throw new CareError("Only the assigned nurse can add a visit update.",403);
  const shift = text(body,"id","visit reference",100);
  const operation = text(body,"operation","entry reference",100);
  const kind = choice(body,"kind","update type",visitUpdateKinds);
  const at = localTime(text(body,"occurredAt","date and time",16));
  if (at > new Date().toISOString()) throw new CareError("Enter a date and time on or before now.");
  const corrects = text(body,"corrects","entry to correct",100,true);
  const medicine = kind === "Medication" ? text(body,"medicine","medication name",160) : "";
  const dose = kind === "Medication" ? text(body,"dose","dose",100) : "";
  const route = kind === "Medication" ? text(body,"route","route",80) : "";
  const outcome = kind === "Medication" ? choice(body,"outcome","outcome",medicationOutcomes) : "";
  const note = text(body,"note","note or reason",1500,kind === "Medication" && outcome === "Given" && !corrects);
  const result = await db.prepare(`
    INSERT INTO visit_updates(id,shift_id,staff_id,occurred_at,kind,medicine,dose,route,outcome,note,corrects)
    SELECT ?1,s.id,s.staff_id,?2,?3,?4,?5,?6,?7,?8,NULLIF(?9,'')
    FROM care_shifts s
    WHERE s.id=?10 AND s.staff_id=?11 AND s.status<>'Cancelled'
      AND (s.booking_phase IS NULL OR s.booking_phase='Confirmed')
      AND (
        (?9='' AND substr(?2,1,16)>=substr(min(s.starts_at,COALESCE(s.check_in_at,s.starts_at)),1,16)
          AND substr(?2,1,16)<=substr(max(s.ends_at,COALESCE(s.check_out_at,s.ends_at)),1,16))
        OR (?9<>'' AND EXISTS(SELECT 1 FROM visit_updates u WHERE u.id=?9 AND u.shift_id=s.id AND u.kind=?3
          AND (?2=u.occurred_at OR (?2>=min(s.starts_at,COALESCE(s.check_in_at,s.starts_at))
            AND ?2<=max(s.ends_at,COALESCE(s.check_out_at,s.ends_at))))
          AND NOT EXISTS(SELECT 1 FROM visit_updates c WHERE c.corrects=u.id)))
      )
    ON CONFLICT(id) DO NOTHING
  `).bind(operation,at,kind,medicine,dose,route,outcome,note,corrects,shift,account.id).run();
  if (!result.meta.changes) {
    const existing = await db.prepare("SELECT id FROM visit_updates WHERE id=? AND shift_id=? AND staff_id=?")
      .bind(operation,shift,account.id).first();
    if (!existing) throw new CareError("Choose a time within your assigned visit, or reload to see the latest entries.",409);
  }
}

async function changeStaffRequest(body: Form, account: AccountRow, action: string) {
  if (action === "submit-staff-request") {
    if (account.role !== "staff") throw new CareError("Only nurses can submit a staff request.",403);
    const kind = choice(body,"kind","request type",staffRequestKinds);
    const start = safeDate(text(body,"from",kind === "Leave" ? "first day of leave" : "resignation effective date",10));
    const end = kind === "Leave" ? safeDate(text(body,"to","last day of leave",10)) : start;
    if (start < today() || start > end) throw new CareError("Choose a valid date range starting today or later.");
    const reason = text(body,"reason","reason",1500);
    const saved = await db.prepare(`
      INSERT INTO staff_requests(id,staff_id,kind,start_date,end_date,reason)
      SELECT ?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM staff_requests
        WHERE staff_id=? AND status IN ('Pending','Approved') AND
          ((?='Resignation' AND kind='Resignation') OR
           (?='Leave' AND kind='Leave' AND start_date<=? AND end_date>=?)))
    `).bind(crypto.randomUUID(),account.id,kind,start,end,reason,account.id,kind,kind,end,start).run();
    changed(saved,"You already have a pending or approved request for those dates.");
    return;
  }
  const id = text(body,"id","staff request reference",100);
  if (action === "withdraw-staff-request") {
    if (account.role !== "staff") throw new CareError("Only the nurse who submitted this request can withdraw it.",403);
    const saved = await db.prepare("UPDATE staff_requests SET status='Withdrawn' WHERE id=? AND staff_id=? AND status='Pending'").bind(id,account.id).run();
    changed(saved,"This request is unavailable or has already been reviewed.");
    return;
  }
  administrator(account);
  const decision = choice(body,"decision","review decision",["Approved","Declined"]);
  const note = text(body,"note","review note",1000,decision === "Approved");
  const saved = await db.prepare(`
    UPDATE staff_requests AS r SET status=?1,review_note=?2,reviewed_by=?3,reviewed_at=CURRENT_TIMESTAMP
    WHERE id=?4 AND status='Pending' AND (?1='Declined' OR NOT EXISTS(
      SELECT 1 FROM care_shifts s WHERE s.staff_id=r.staff_id AND s.status='Scheduled'
        AND datetime(s.ends_at)>datetime(r.start_date,'-5 hours')
        AND (r.kind='Resignation' OR datetime(s.starts_at)<datetime(r.end_date,'+19 hours'))
    ))
  `).bind(decision,note,account.id,id).run();
  changed(saved,"This request was already reviewed or overlaps a scheduled visit. Resolve any overlapping visits before approving.");
}

const attendanceActions = new Set(["clock-in","clock-out","actual-times","send-attendance","cancel-shift","approve-attendance","return-attendance","record-payout"]);
const staffRequestActions = new Set(["submit-staff-request","withdraw-staff-request","review-staff-request"]);

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if ((origin && origin !== new URL(request.url).origin) || request.headers.get("sec-fetch-site") === "cross-site") throw new CareError("Submit this form from the care portal.",403);
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new CareError("Expected a JSON form.",415);
    const account = await signedIn();
    const raw = await request.text();
    if (raw.length > 24000) throw new CareError("The submitted form is too long.",413);
    let value: unknown;
    try { value = JSON.parse(raw); } catch { throw new CareError("Invalid form data."); }
    const body = object(value);
    const action = text(body,"action","action",60);
    if (action === "quote-response") await quoteResponse(body,account);
    else if (action === "record-payment" && account.role === "accountant") await recordPayment(body);
    else if (attendanceActions.has(action)) await changeAttendance(body,account,action);
    else if (action === "save-visit-update") await saveVisitUpdate(body,account);
    else if (staffRequestActions.has(action)) await changeStaffRequest(body,account,action);
    else {
      administrator(account);
      switch (action) {
        case "share-quote": await shareQuote(body); break;
        case "complete-visit-address": await completeVisitAddress(body); break;
        case "issue-equipment":
        case "return-equipment": await updateEquipmentFulfillment(body,action === "return-equipment"); break;
        case "save-rate": await saveRate(body); break;
        case "link-client": await linkClient(body); break;
        case "offer-hourly-visit": await offerHourlyVisit(body); break;
        case "assign-shift": await assignShift(body); break;
        case "send-request-attendance": {
          const id = text(body,"id","care reference",100);
          const sent = await db.prepare(`
            UPDATE care_shifts SET attendance_status='Sent' WHERE request_id=? AND status='Scheduled' AND attendance_status='Not sent'
              AND (booking_phase IS NULL OR booking_phase='Confirmed')
          `).bind(id).run();
          changed(sent,"There are no unsent attendance checks for this care request.");
          break;
        }
        case "issue-invoice": await issueInvoice(body); break;
        case "create-business-invoice": return respond({ number: await createBusinessInvoice(body) },201);
        case "record-payment": await recordPayment(body); break;
        case "reverse-payment":
        case "void-invoice": await correctInvoice(body,action); break;
        default: throw new CareError("Choose a valid care action.");
      }
    }
    return respond({ ok: true });
  } catch (error) { return fail(error); }
}
