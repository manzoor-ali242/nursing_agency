import { getChatGPTUser } from "@/app/chatgpt-auth";
import { agencyCounts, accountFor, all, db, equipmentListings, hasOwner, nurseApplicationFor, nurseApplicationList, ownerSetupCode, recordsFor, reviewsFor } from "@/lib/agency-server";
import { financeRegisterIds, modules, patientRelationships, requestStatuses, reviewQuestions, reviewStatuses, roles, services, timingOptions, type AccessGrant, type AccountRow, type Field, type RequestRow } from "@/lib/agency";
import { karachiInput, toMinor } from "@/lib/care";
import { nurseShifts } from "@/lib/care-server";
import { equipmentChoices,equipmentGuide,equipmentModes,equipmentRate,legacyEquipmentFields,maxEquipmentQuantity,maxEquipmentSelections,maxRentalPeriods,type EquipmentMode,type InventoryMovement } from "@/lib/equipment";
import { NurseDocumentError, saveNurseApplication } from "@/lib/nurse-documents-server";
import { notifyCareRequest } from "@/lib/whatsapp-server";
import { validMonth } from "@/lib/monthly-finance";
import { monthlyFinance } from "@/lib/monthly-finance-server";

export const dynamic = "force-dynamic";

class Invalid extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function failure(error: unknown) {
  if (error instanceof Invalid || error instanceof NurseDocumentError) return json({ error: error.message }, error.status);
  console.error("Agency request failed", error instanceof Error ? error.name : "Unknown error");
  return json({ error: "The care portal is temporarily unavailable. Please try again." }, 503);
}

type Input = Record<string, unknown>;

function object(value: unknown): Input {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Invalid("Invalid form data.");
  return value as Input;
}

function field(body: Input, key: string, label: string, max: number, optional = false) {
  const value = typeof body[key] === "string" ? body[key].trim() : "";
  if ((!optional && !value) || value.length > max) throw new Invalid(`Check the ${label.toLowerCase()} field.`);
  return value;
}

function choice(body: Input, key: string, label: string, options: readonly string[]) {
  const value = field(body, key, label, 100);
  if (!options.includes(value)) throw new Invalid(`Select a valid ${label.toLowerCase()}.`);
  return value;
}

function phoneNumber(body: Input) {
  const value = field(body, "phone", "phone number", 22);
  const phone = value.replace(/[\s()-]/g, "").replace(/^0(?=3\d{9}$)/, "+92").replace(/^92(?=3\d{9}$)/, "+92");
  if (!/^\+?\d{7,15}$/.test(phone)) throw new Invalid("Enter a valid phone number.");
  return phone;
}

function integer(body: Input, key: string, label: string, minimum: number, maximum: number) {
  const value = body[key];
  const number = typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : value;
  if (typeof number !== "number" || !Number.isSafeInteger(number) || number < minimum || number > maximum) {
    throw new Invalid(`Enter a valid ${label.toLowerCase()}.`);
  }
  return number;
}

function formField(body: Input, config: Field) {
  const value = field(body, config.key, config.label, config.type === "textarea" ? 2500 : 180, config.optional);
  if (!value) return "";
  if (config.options && !config.options.includes(value)) throw new Invalid(`Choose a valid ${config.label.toLowerCase()}.`);
  if (config.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Invalid("Enter a valid email address.");
  if (config.type === "number" && (!/^\d{1,10}(\.\d{1,2})?$/.test(value) || !Number.isFinite(Number(value)))) throw new Invalid(`Enter a valid ${config.label.toLowerCase()}.`);
  if (config.type === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) throw new Invalid("Enter a valid date.");
  if (config.type === "time" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Invalid("Enter a valid time.");
  return config.type === "email" ? value.toLowerCase() : value;
}

function requireAdmin(account: AccountRow) {
  if (account.role !== "admin") throw new Invalid("This section is available to agency administrators.", 403);
}

async function currentAccount() {
  const user = await getChatGPTUser();
  return user ? accountFor(user) : null;
}

function requireAccount(account: AccountRow | null) {
  if (!account) throw new Invalid("Sign in to use the care portal.", 401);
  return account;
}

export async function GET(request: Request) {
  try {
    const account = requireAccount(await currentAccount());
    const params = new URL(request.url).searchParams;
    const section = params.get("section");
    if (section === "monthly-accounts" && (account.role === "admin" || account.role === "accountant")) {
      const month = params.get("month") ?? "";
      if (!validMonth(month)) throw new Invalid("Choose a valid report month.");
      return json(await monthlyFinance(month));
    }
    if (section === "my-salary" && account.role === "staff") {
      return json({ rows:await all(`
        SELECT id,status,json_extract(detail,'$.date') AS date,json_extract(detail,'$.paidDate') AS paidDate,
          json_extract(detail,'$.gross') AS gross,json_extract(detail,'$.deductions') AS deductions,
          json_extract(detail,'$.reference') AS reference FROM agency_records
        WHERE module='payroll' AND status IN ('Approved','Paid')
          AND json_extract(detail,'$.staffEmail')=? ORDER BY date DESC
      `,account.email) });
    }
    if (section === "self") {
      return json({ account, canSetUp: Boolean(ownerSetupCode) && account.role === "client" && !(await hasOwner()) });
    }
    if (section === "my-requests" && account.role === "client") {
      return json({ rows: await all<RequestRow>(`
        SELECT r.id,r.name,r.phone,r.area,r.city,r.patient_name,r.service,r.timing,r.status,r.created_at,q.status AS quote_status
        FROM care_requests r LEFT JOIN care_quotes q ON q.request_id=r.id WHERE r.account_id=? AND r.billing_only=0 ORDER BY r.created_at DESC
      `, account.id) });
    }
    if (section === "my-reviews" && account.role === "client") return json({ rows: await reviewsFor(account.id) });
    if (section === "my-nurse-profile" && (account.role === "client" || account.role === "staff")) {
      return json({ profile: await nurseApplicationFor(account.id) });
    }
    if (section === "my-shifts" && account.role === "staff") {
      return json({ rows: await all(`
        SELECT id, status,
          json_extract(detail,'$.name') AS name, json_extract(detail,'$.date') AS date,
          json_extract(detail,'$.start') AS start, json_extract(detail,'$.end') AS end,
          json_extract(detail,'$.area') AS area
        FROM agency_records WHERE module='assignments' AND staff_email=? ORDER BY date DESC,start DESC
      `, account.email) });
    }
    if (section && financeRegisterIds.includes(section) && (account.role === "admin" || account.role === "accountant")) {
      return json({ rows: await recordsFor(section) });
    }
    if (section === "finance-history" && (account.role === "admin" || account.role === "accountant")) {
      const rows = await all(`
        SELECT h.number,h.status,h.detail,h.previous_status,h.previous_detail,h.changed_at,COALESCE(a.name,'Agency') AS editor
        FROM finance_record_history h LEFT JOIN accounts a ON a.id=h.edited_by
        WHERE h.record_id=? ORDER BY h.number DESC LIMIT 100
      `,params.get("id") ?? "");
      return json({ rows });
    }
    requireAdmin(account);
    if (section === "nurse-applications") return json(await nurseApplicationList(params));
    if (section === "overview") return json({ counts: await agencyCounts() });
    if (section === "requests") return json({ rows: await all<RequestRow>(`SELECT id,name,phone,area,city,patient_name,service,timing,status,internal_note,created_at,
      CASE WHEN whatsapp_status='Sending' AND whatsapp_attempt_at<datetime('now','-1 minute') THEN 'Unconfirmed' ELSE whatsapp_status END AS whatsapp_status
      FROM care_requests WHERE billing_only=0 ORDER BY created_at DESC`) });
    if (section === "inventory-history") return json({
      rows: await all<InventoryMovement>("SELECT * FROM inventory_movements ORDER BY number DESC LIMIT 100"),
    });
    if (section === "reviews") return json({ rows: await reviewsFor() });
    if (section === "users") {
      if (!account.is_owner) throw new Invalid("Only the site owner can manage portal access.",403);
      const [rows, grants] = await Promise.all([
        all<AccountRow>(`
          SELECT a.id,a.name,a.email,a.created_at,o.account_id IS NOT NULL AS is_owner,
            CASE WHEN o.account_id IS NOT NULL THEN 'admin' ELSE COALESCE(p.role,a.role) END AS role
          FROM accounts a LEFT JOIN owner_access o ON a.id=o.account_id
          LEFT JOIN agency_privileged_roles p ON p.account_id=a.id ORDER BY a.created_at DESC
        `),
        all<AccessGrant>("SELECT email,role,created_at FROM agency_access_grants ORDER BY created_at DESC"),
      ]);
      return json({ rows, grants });
    }
    if (section === "staff-history") {
      const record = await db.prepare(`
        SELECT json_extract(detail,'$.email') AS email FROM agency_records WHERE id=? AND module='staff'
      `).bind(params.get("id") ?? "").first<string>("email");
      if (!record) throw new Invalid("Staff profile not found.", 404);
      const staff = await db.prepare("SELECT id FROM accounts WHERE email=?").bind(record).first<string>("id");
      return json({ rows: staff ? await nurseShifts(staff) : [] });
    }
    if (section && modules.some(module => module.id === section)) return json({ rows: await recordsFor(section) });
    throw new Invalid("Choose a valid portal section.", 404);
  } catch (error) {
    return failure(error);
  }
}

async function requestCare(body: Input, account: AccountRow | null) {
  const id = crypto.randomUUID();
  const name = field(body, "name", "name", 100);
  const phone = phoneNumber(body);
  const area = field(body, "area", "area", 100);
  const city = field(body, "city", "city or district", 100);
  const patient = field(body, "patient", "name of the person receiving care", 110);
  const relationship = choice(body, "relationship", "relationship to the person receiving care", patientRelationships);
  const address = field(body, "address", "street address including the house or flat", 320);
  const landmark = field(body, "landmark", "landmark or access directions", 220, true);
  const needs = field(body, "needs", "care needs", 1200, true);
  const service = choice(body, "service", "service", services.map(option => option.name));
  const timing = choice(body, "timing", "timing", timingOptions);
  if (body.website) throw new Invalid("Please submit the form again.");
  const items = body.equipment ?? [];
  if (!Array.isArray(items) || items.length > maxEquipmentSelections || (items.length > 0 && service !== "Medical Equipment")) {
    throw new Invalid("Check the equipment selected for this request.");
  }
  const listings = items.length ? equipmentChoices(await equipmentListings(),true) : [];
  const seen = new Set<string>();
  const equipment = items.map(raw => {
    const item = object(raw);
    const key = field(item,"key","equipment reference",95);
    const listing = listings.find(entry => entry.key === key);
    if (!listing || seen.has(key)) throw new Invalid("An equipment selection is no longer available. Review your list and try again.",409);
    const mode = choice(item,"mode","purchase or rental option",equipmentModes) as EquipmentMode;
    if (!listing.modes.includes(mode)) throw new Invalid("Choose an offered option for each item.");
    seen.add(key);
    const quantity = integer(item,"quantity","equipment quantity",1,maxEquipmentQuantity);
    const rate = equipmentRate(listing,mode);
    const periods = mode === "Rent" && rate.unit ? integer(item,"periods","rental periods",1,maxRentalPeriods) : 1;
    return { key,mode,quantity,periods,rate,name:[listing.name,listing.model].filter(Boolean).join(" · ").slice(0,180), inventoryId:key.startsWith("stock:") ? key.slice(6) : null };
  });
  const owner = account?.role === "client" ? account.id : null;
  const insert = db.prepare(`
    INSERT INTO care_requests(id,account_id,name,phone,area,service,timing,city,patient_name,relationship,care_address,care_needs,care_landmark)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE (
      SELECT COUNT(*) FROM care_requests WHERE billing_only=0 AND (phone=? OR account_id=?) AND created_at>=datetime('now','-1 hour')
    )<5
  `).bind(id, owner, name, phone, area, service, timing, city, patient, relationship, address, needs, landmark, phone, owner);
  const [result] = await db.batch([insert,...equipment.map(item => db.prepare(`
    INSERT INTO care_equipment_requests(request_id,item_key,inventory_id,name,mode,quantity,periods,rate_minor,billing_unit)
    SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM care_requests WHERE id=?)
  `).bind(id,item.key,item.inventoryId,item.name,item.mode,item.quantity,item.periods,item.rate.amount,item.rate.unit,id))]);
  if (!result.meta.changes) throw new Invalid("You’ve sent several requests recently. Please call the care team for help.", 429);
  try { await notifyCareRequest(id); }
  catch { console.warn("Could not record the WhatsApp alert status for a saved care request."); }
  return json({ reference: id.slice(0, 8).toUpperCase() }, 201);
}

async function saveReview(body: Input, account: AccountRow) {
  if (account.role !== "client") throw new Invalid("Sign in with a client account to submit a review.", 403);
  const reviewer = field(body, "reviewer", "reviewer name", 110);
  const staff = field(body, "staff", "assigned staff name", 110);
  const patient = field(body, "patient", "patient name", 110);
  const address = field(body, "address", "patient address", 260);
  const date = formField(body, { key: "date", label: "Review date", type: "date" });
  const signature = field(body, "signature", "signature", 110);
  const remarks = field(body, "remarks", "remarks", 2000, true);
  if (!Array.isArray(body.checks) || body.checks.length !== reviewQuestions.length) throw new Invalid("Complete every review question.");
  const checks = body.checks.map(raw => {
    const item = object(raw);
    return { answer: choice(item, "answer", "checklist answer", ["Yes", "No"]), note: field(item, "note", "checklist remarks", 250, true) };
  });
  await db.prepare(`
    INSERT INTO client_reviews(id,account_id,reviewer,staff,patient,address,review_date,signature,checks,remarks)
    VALUES(?,?,?,?,?,?,?,?,?,?)
  `).bind(crypto.randomUUID(), account.id, reviewer, staff, patient, address, date, signature, JSON.stringify(checks), remarks).run();
  return json({ ok: true }, 201);
}

async function claimOwner(body: Input, account: AccountRow) {
  const code = field(body, "code", "setup code", 100);
  if (!ownerSetupCode || account.role !== "client" || await hasOwner()) throw new Invalid("Owner setup is unavailable.", 403);
  const attempt = await db.prepare(`
    INSERT INTO owner_claim_attempts(account_id,attempts) VALUES(?,1)
    ON CONFLICT(account_id) DO UPDATE SET
      attempts=CASE WHEN window_start<datetime('now','-15 minutes') THEN 1 ELSE attempts+1 END,
      window_start=CASE WHEN window_start<datetime('now','-15 minutes') THEN CURRENT_TIMESTAMP ELSE window_start END
    WHERE attempts<5 OR window_start<datetime('now','-15 minutes')
  `).bind(account.id).run();
  if (!attempt.meta.changes) throw new Invalid("Too many attempts. Try again in 15 minutes.",429);
  const digest = async (value: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  const [expected, actual] = await Promise.all([digest(ownerSetupCode), digest(code)]);
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) mismatch |= expected[i] ^ actual[i];
  if (mismatch) throw new Invalid("The setup code is incorrect.", 403);
  const result = await db.prepare("INSERT INTO owner_access(slot,account_id) VALUES(1,?) ON CONFLICT(slot) DO NOTHING").bind(account.id).run();
  if (!result.meta.changes) throw new Invalid("Owner setup has already been completed.", 409);
  return json({ ok: true });
}

async function reviewNurseApplication(body: Input) {
  const id = field(body, "id", "account reference", 150);
  const decision = choice(body, "decision", "review decision", ["note", "approve", "decline"]);
  const revision = integer(body, "revision", "application revision", 1, Number.MAX_SAFE_INTEGER);
  const note = field(body, "note", "internal note", 2500, true);
  const status = decision === "approve" ? "Approved" : decision === "decline" ? "Declined" : null;
  const update = db.prepare(`
    UPDATE nurse_applications SET status=COALESCE(?1,status),internal_note=?2,
      revision=revision+1,updated_at=CURRENT_TIMESTAMP
    WHERE account_id=?3 AND revision=?4 AND (status<>'Approved' OR ?1 IS NOT 'Declined')
      AND NOT EXISTS (SELECT 1 FROM owner_access WHERE account_id=?3)
      AND NOT EXISTS (SELECT 1 FROM agency_privileged_roles WHERE account_id=?3)
  `).bind(status, note, id, revision);
  const results = decision === "approve" ? await db.batch([
    db.prepare(`
      UPDATE accounts SET role='staff'
      WHERE id=?1 AND NOT EXISTS (SELECT 1 FROM owner_access WHERE account_id=?1)
        AND NOT EXISTS (SELECT 1 FROM agency_privileged_roles WHERE account_id=?1)
        AND EXISTS (SELECT 1 FROM nurse_applications WHERE account_id=?1 AND revision=?2)
    `).bind(id, revision),
    update,
  ]) : [await update.run()];
  if (!results.at(-1)?.meta.changes) throw new Invalid("This application has changed. Close it and open the latest application.", 409);
  return json({ ok: true });
}

async function saveAdmin(body: Input, account: AccountRow) {
  const action = body.action;
  if (action === "review-nurse-application") return reviewNurseApplication(body);
  if (action === "grant-access" || action === "revoke-access-grant" || action === "role") {
    if (!account.is_owner) throw new Invalid("Only the site owner can manage portal access.",403);
    const email = action === "role"
      ? await db.prepare("SELECT email FROM accounts WHERE id=?").bind(field(body,"id","account",150)).first<string>("email")
      : formField(body, { key:"email", label:"Portal email", type:"email" });
    if (!email) throw new Invalid("Account not found.",404);
    if (action === "revoke-access-grant") {
      await db.prepare("DELETE FROM agency_access_grants WHERE email=?").bind(email).run();
      return json({ ok: true });
    }
    const role = choice(body, "role", "role", roles);
    const privileged = role === "admin" || role === "accountant";
    const [existing, , pending] = await db.batch([
      db.prepare(`
        UPDATE accounts SET role=CASE WHEN ?2 IN ('client','staff') THEN ?2 ELSE role END
        WHERE email=?1 AND NOT EXISTS(SELECT 1 FROM owner_access WHERE account_id=accounts.id)
      `).bind(email, role),
      privileged ? db.prepare(`
        INSERT INTO agency_privileged_roles(account_id,role)
        SELECT id,?2 FROM accounts WHERE email=?1 AND NOT EXISTS(SELECT 1 FROM owner_access WHERE account_id=accounts.id)
        ON CONFLICT(account_id) DO UPDATE SET role=excluded.role
      `).bind(email,role) : db.prepare(`
        DELETE FROM agency_privileged_roles WHERE account_id IN(SELECT id FROM accounts WHERE email=?)
      `).bind(email),
      db.prepare(`
        INSERT INTO agency_access_grants(email,role)
        SELECT ?1,?2 WHERE NOT EXISTS(SELECT 1 FROM accounts WHERE email=?1)
        ON CONFLICT(email) DO UPDATE SET role=excluded.role,created_at=CURRENT_TIMESTAMP
      `).bind(email, role),
    ]);
    if (!existing.meta.changes && !pending.meta.changes) throw new Invalid("The owner’s access is managed through administrator setup.", 409);
    return json({ ok: true, pending: Boolean(pending.meta.changes) });
  }
  const id = field(body, "id", "record reference", 100, action === "record");
  if (action === "retry-whatsapp") {
    const status = await notifyCareRequest(id);
    if (status === "Unavailable") throw new Invalid("Automatic WhatsApp alerts have not been configured.",409);
    if (!status) throw new Invalid("This request is unavailable for a new alert. Reload the request list.",409);
    return json({ status });
  }
  if (action === "request-status" || action === "review-status") {
    const status = choice(body, "status", "status", action === "request-status" ? requestStatuses : reviewStatuses);
    const note = field(body, "note", "internal note", 2500, true);
    const table = action === "request-status" ? "care_requests" : "client_reviews";
    const careFilter = action === "request-status" ? " AND billing_only=0" : "";
    const result = await db.prepare(`UPDATE ${table} SET status=?,internal_note=? WHERE id=?${careFilter}`).bind(status, note, id).run();
    if (!result.meta.changes) throw new Invalid("Record not found.", 404);
    return json({ ok: true });
  }
  if (action !== "record") throw new Invalid("Choose a valid action.");
  const module = modules.find(item => item.id === body.module);
  if (!module) throw new Invalid("Choose a valid module.");
  const financialRecord = financeRegisterIds.includes(module.id);
  if (account.role !== "admin" && !(account.role === "accountant" && financialRecord)) requireAdmin(account);
  let input = object(body.detail);
  if (module.id === "inventory" && !Object.hasOwn(input,"offer") && typeof input.price === "string" && typeof input.priceUnit === "string") {
    input = {...input,...legacyEquipmentFields({ price:input.price,priceUnit:input.priceUnit })};
  }
  if (module.id === "inventory" && typeof input.quantity === "number") input = { ...input,quantity:String(input.quantity) };
  const detail = Object.fromEntries(module.fields.map(config => [config.key, formField(input, config)]));
  const status = choice(body, "status", "status", module.statuses);
  if (module.id === "leave" && detail.from > detail.to) throw new Invalid("The leave end date must be on or after the start date.");
  if (module.id === "payroll" && Number(detail.deductions) > Number(detail.gross)) throw new Invalid("Deductions cannot exceed gross pay.");
  if (financialRecord) {
    const current = id ? await db.prepare("SELECT status,detail FROM agency_records WHERE id=? AND module=?")
      .bind(id,module.id).first<{status:string;detail:string}>() : null;
    const previous = current ? JSON.parse(current.detail) as Record<string,string> : {};
    const today = karachiInput(new Date().toISOString()).slice(0,10);
    if (["payroll","purchases","expenses"].includes(module.id)) {
      if (status === "Paid" && !detail.paidDate && (current?.status !== "Paid" || previous.paidDate)) {
        throw new Invalid("Enter the actual payment date before marking this record paid.");
      }
      if (status === "Paid" && detail.paidDate > today) throw new Invalid("Enter a payment date on or before today.");
      if (status !== "Paid") detail.paidDate = "";
    }
    if (module.id === "payments" && !detail.direction && (!current || previous.direction)) {
      throw new Invalid("Choose whether the payment was money in or money out.");
    }
    if (module.id === "payroll" && detail.staffEmail && detail.staffEmail !== previous.staffEmail) {
      const nurse = await db.prepare(`SELECT a.id FROM accounts a WHERE a.email=? AND a.role='staff'
        AND NOT EXISTS(SELECT 1 FROM agency_privileged_roles p WHERE p.account_id=a.id)
        AND NOT EXISTS(SELECT 1 FROM owner_access o WHERE o.account_id=a.id)`).bind(detail.staffEmail).first();
      if (!nurse) throw new Invalid("Enter the portal email of a registered nurse, or leave it blank for a manual salary entry.");
    }
    if (module.id === "ledger" && detail.debit.toLowerCase() === detail.credit.toLowerCase()) {
      throw new Invalid("Choose different debit and credit accounts.");
    }
    const values = JSON.stringify(detail);
    if (id) {
      const revision = integer(body,"revision","record revision",1,Number.MAX_SAFE_INTEGER);
      const [snapshot, updated] = await db.batch([
        db.prepare(`INSERT INTO finance_record_history(record_id,edited_by,previous_status,previous_detail,status,detail)
          SELECT id,?1,status,detail,?2,?3 FROM agency_records WHERE id=?4 AND module=?5 AND revision=?6
        `).bind(account.id,status,values,id,module.id,revision),
        db.prepare(`UPDATE agency_records SET status=?,detail=?,updated_at=CURRENT_TIMESTAMP,revision=revision+1
          WHERE id=? AND module=? AND revision=?`).bind(status,values,id,module.id,revision),
      ]);
      if (!snapshot.meta.changes || !updated.meta.changes) throw new Invalid("This record changed. Reload it before saving.",409);
    } else {
      const newId = crypto.randomUUID();
      await db.batch([
        db.prepare("INSERT INTO agency_records(id,module,status,detail) VALUES(?,?,?,?)").bind(newId,module.id,status,values),
        db.prepare("INSERT INTO finance_record_history(record_id,edited_by,status,detail) VALUES(?,?,?,?)")
          .bind(newId,account.id,status,values),
      ]);
    }
    return json({ ok:true },id ? 200 : 201);
  }
  if (module.id === "inventory") {
    detail.quantity = String(integer(detail,"quantity","whole-number stock quantity",0,1000000));
    if (detail.reorderLevel) detail.reorderLevel = String(integer(detail,"reorderLevel","low-stock threshold",0,1000000));
    if (detail.costPrice && toMinor(detail.costPrice) === null) throw new Invalid("Enter a valid PKR purchase cost.");
    detail.offer ||= "Rent or buy";
    if (detail.offer === "Rent only") detail.salePrice = "";
    if (detail.offer === "Buy only") { detail.rentalPrice = ""; detail.rentalUnit = ""; }
    if (detail.salePrice && toMinor(detail.salePrice) === null) throw new Invalid("Enter a valid PKR sale price.");
    if (detail.rentalPrice && (toMinor(detail.rentalPrice) === null || !detail.rentalUnit)) throw new Invalid("Enter a valid PKR rental price and choose a billing period.");
    const template = field(input,"template","equipment template",80,true);
    if (template && !equipmentGuide.some(item => item.key === template)) throw new Invalid("Choose a valid equipment template.");
    detail.template = template;
    return saveInventory(id,body,input,detail,status);
  }
  if (module.id === "staff" && detail.startDate && detail.endDate && detail.endDate < detail.startDate) {
    throw new Invalid("The agency end date must be on or after the start date.");
  }
  const staffEmail = module.id === "assignments" ? detail.staffEmail : "";
  if (id) {
    const result = await db.prepare("UPDATE agency_records SET status=?,detail=?,staff_email=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND module=?").bind(status, JSON.stringify(detail), staffEmail, id, module.id).run();
    if (!result.meta.changes) throw new Invalid("Record not found.", 404);
  } else {
    await db.prepare("INSERT INTO agency_records(id,module,status,detail,staff_email) VALUES(?,?,?,?,?)").bind(crypto.randomUUID(), module.id, status, JSON.stringify(detail), staffEmail).run();
  }
  return json({ ok: true }, id ? 200 : 201);
}

async function saveInventory(id: string, body: Input, input: Input, detail: Record<string,string>, status: string) {
  const duplicate = `EXISTS(SELECT 1 FROM agency_records
    WHERE module='inventory' AND json_extract(detail,'$.sku') COLLATE NOCASE=?1 AND id<>?2)`;
  const skuConflict = "This SKU is already in the inventory. Choose a unique SKU or edit the existing item.";
  if (!id) {
    const result = await db.prepare(`
      INSERT INTO agency_records(id,module,status,detail)
      SELECT ?2,'inventory',?3,?4 WHERE NOT ${duplicate}
    `).bind(detail.sku,crypto.randomUUID(),status,JSON.stringify(detail)).run();
    if (!result.meta.changes) throw new Invalid(skuConflict,409);
    return json({ ok:true },201);
  }

  const revision = integer(body,"revision","inventory revision",1,Number.MAX_SAFE_INTEGER);
  const current = await db.prepare(`
    SELECT CAST(json_extract(detail,'$.quantity') AS INTEGER) AS quantity FROM agency_records
    WHERE id=? AND module='inventory' AND revision=?
  `).bind(id,revision).first<{ quantity: number }>();
  const stale = "This inventory item changed. Close the editor and open the latest record before saving.";
  if (!current) throw new Invalid(stale,409);
  if (Number(detail.quantity) !== current.quantity) {
    detail.stockReason = field(input,"stockReason","stock change reason",180);
    detail.stockReference = field(input,"stockReference","stock change reference",120,true);
  }
  const result = await db.prepare(`
    UPDATE agency_records SET status=?3,detail=?4,updated_at=CURRENT_TIMESTAMP,revision=revision+1
    WHERE id=?2 AND module='inventory' AND revision=?5 AND
      (json_extract(agency_records.detail,'$.sku') COLLATE NOCASE=?1 OR NOT ${duplicate})
  `).bind(detail.sku,id,status,JSON.stringify(detail),revision).run();
  if (!result.meta.changes) {
    const conflict = await db.prepare(`SELECT ${duplicate} AS duplicate`).bind(detail.sku,id).first<number>("duplicate");
    throw new Invalid(conflict ? skuConflict : stale,409);
  }
  return json({ ok:true });
}

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if ((origin && origin !== new URL(request.url).origin) || request.headers.get("sec-fetch-site") === "cross-site") throw new Invalid("Submit this form from the care portal.", 403);
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new Invalid("Expected a JSON form.", 415);
    const raw = await request.text();
    if (raw.length > 24000) throw new Invalid("The submitted form is too long.", 413);
    let value: unknown;
    try { value = JSON.parse(raw); } catch { throw new Invalid("Invalid form data."); }
    const body = object(value);
    const account = await currentAccount();
    if (body.action === "request") return await requestCare(body, account);
    const signedIn = requireAccount(account);
    if (body.action === "review") return await saveReview(body, signedIn);
    if (body.action === "apply-as-nurse") {
      const { profile } = await saveNurseApplication(body,signedIn);
      return json({ profile },profile?.revision === 1 ? 201 : 200);
    }
    if (body.action === "claim-owner") return await claimOwner(body, signedIn);
    if (!(signedIn.role === "accountant" && body.action === "record")) requireAdmin(signedIn);
    return await saveAdmin(body,signedIn);
  } catch (error) {
    return failure(error);
  }
}
