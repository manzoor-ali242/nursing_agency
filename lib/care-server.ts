import { all, db, equipmentListings } from "@/lib/agency-server";
import type { AccountRow } from "@/lib/agency";
import type { AdminCarePlan, AdminCareShift, AttendanceRow, CarePlan, CareRate, Invoice, InvoicedVisit, InvoiceSummary, LineItem, NursePayStatement, NurseShift, Payment, PublicShift, Quote, VisitPricing } from "@/lib/care";
import type { AdminEquipmentRequestLine, EquipmentRequestLine } from "@/lib/equipment";

const publicShiftFields = `s.id,s.request_id,s.nurse_name,s.qualification,s.starts_at,s.ends_at,s.status,s.visit_minutes,
  CASE WHEN s.attendance_status='Approved' THEN s.check_in_at END AS verified_in,
  CASE WHEN s.attendance_status='Approved' THEN s.check_out_at END AS verified_out`;
const shiftPayFields = `${publicShiftFields},s.pay_minor,s.attendance_status,s.check_in_at,s.check_out_at,
  s.attendance_method,s.staff_note,s.review_note,s.paid_at,s.pay_reference,s.booking_phase,s.nurse_rate_minor,
  s.nurse_invoice_at,s.nurse_invoice_reference,s.visit_summary`;
const privateShiftFields = `${shiftPayFields},s.instructions,s.visit_address`;
export const invoiceFields = `i.number,i.request_id,i.billed_to,r.service,i.total_minor,i.issued_at,i.invoice_date,i.due_date,i.voided_at,r.billing_only,
  COALESCE((SELECT SUM(p.amount_minor) FROM care_payments p WHERE p.invoice_number=i.number AND p.reversed_at IS NULL),0) AS paid_minor`;

type WithItems<T> = Omit<T, "items"> & { items: string };
function withItems<T extends { items: LineItem[] }>(record: WithItems<T>) {
  return { ...record, items: JSON.parse(record.items) as LineItem[] };
}

export async function careRates(publishedOnly = false) {
  return all<CareRate>(publishedOnly
    ? "SELECT service,unit,amount_minor,note,published FROM care_rates WHERE published=1"
    : "SELECT service,unit,amount_minor,note,published FROM care_rates");
}

export async function carePlanFor(account: AccountRow, id: string): Promise<CarePlan | AdminCarePlan | null> {
  if (account.role !== "client" && account.role !== "admin") return null;
  const admin = account.role === "admin";
  type Request = AdminCarePlan["request"];
  const request = await db.prepare(`
    SELECT r.id,r.service,r.timing,r.area,r.status,r.name,r.phone,r.account_id,a.email AS account_email,
      r.city,r.patient_name,r.relationship,r.care_address,r.care_needs,r.care_landmark
    FROM care_requests r LEFT JOIN accounts a ON a.id=r.account_id WHERE r.id=?1 AND r.billing_only=0 AND (?2=1 OR r.account_id=?3)
  `).bind(id, admin ? 1 : 0, account.id).first<Request>();
  if (!request) return null;
  const [quote, invoices] = await Promise.all([
    db.prepare(`
      SELECT q.items,q.total_minor,q.note,q.status,q.revision,q.shared_at,q.response_method,q.responded_at,
        CASE WHEN s.id IS NOT NULL THEN json_object('starts_at',s.starts_at,'ends_at',s.ends_at,
          'minutes',s.visit_minutes,'hourly_minor',s.client_rate_minor,'address',s.visit_address) END AS visit
      FROM care_quotes q LEFT JOIN care_shifts s ON q.hourly_visit_id=s.id WHERE q.request_id=?
    `).bind(id).first<WithItems<Omit<Quote,"visit">> & {visit:string|null}>(),
    all<InvoiceSummary>(`SELECT ${invoiceFields} FROM care_invoices i JOIN care_requests r ON i.request_id=r.id WHERE r.id=? ORDER BY i.number DESC`, id),
  ]);
  const shared = {
    quote: quote ? { ...withItems<Omit<Quote,"visit">>(quote),visit:quote.visit ? JSON.parse(quote.visit) as VisitPricing : null } : null,
    invoices,
  };
  const requestedEquipment = `SELECT item_key AS key,name,mode,quantity,periods,rate_minor,billing_unit,issued_name,
    issued_at,issued_quantity,issued_mode,returned_at`;
  if (!admin) {
    const [shifts,equipmentRequests] = await Promise.all([
      all<PublicShift>(`
        SELECT ${publicShiftFields} FROM care_shifts s WHERE request_id=? AND status<>'Cancelled'
          AND (booking_phase IS NULL OR booking_phase='Confirmed') ORDER BY starts_at
      `, id),
      all<EquipmentRequestLine>(`${requestedEquipment} FROM care_equipment_requests WHERE request_id=? ORDER BY name,item_key`,id),
    ]);
    const { phone: _phone, account_id: _accountId, account_email: _accountEmail, ...clientRequest } = request;
    return { ...shared, request: clientRequest, role: "client", shifts, equipmentRequests };
  }
  const [shifts, nurses, rate, equipment, equipmentRequests] = await Promise.all([
    all<AdminCareShift>(`
      SELECT ${privateShiftFields},COALESCE(n.name,a.name) AS staff_name
      FROM care_shifts s JOIN accounts a ON a.id=s.staff_id LEFT JOIN nurse_applications n ON n.account_id=a.id
      WHERE s.request_id=? ORDER BY s.starts_at
    `, id),
    all<AdminCarePlan["nurses"][number]>(`
      SELECT a.id,COALESCE(n.name,a.name) AS name,a.email,COALESCE(n.qualification,'') AS qualification
      FROM accounts a LEFT JOIN nurse_applications n ON n.account_id=a.id AND n.status='Approved'
      WHERE a.role='staff' AND NOT EXISTS (SELECT 1 FROM owner_access WHERE account_id=a.id)
        AND NOT EXISTS (SELECT 1 FROM agency_privileged_roles WHERE account_id=a.id)
        AND NOT EXISTS (SELECT 1 FROM staff_requests r WHERE r.staff_id=a.id AND r.kind='Resignation'
          AND r.status='Approved' AND r.start_date<=date('now','+5 hours'))
      ORDER BY name COLLATE NOCASE,a.email
    `),
    db.prepare("SELECT service,unit,amount_minor,note,published FROM care_rates WHERE service=?").bind(request.service).first<CareRate>(),
    equipmentListings(false),
    all<AdminEquipmentRequestLine>(`${requestedEquipment},inventory_id FROM care_equipment_requests WHERE request_id=? ORDER BY name,item_key`,id),
  ]);
  return { ...shared, request, role: "admin", shifts, nurses, rate, equipment, equipmentRequests };
}

export async function employmentStartFor(email: string) {
  return db.prepare(`
    SELECT json_extract(detail,'$.startDate') AS start FROM agency_records WHERE module='staff'
      AND lower(json_extract(detail,'$.email'))=? AND COALESCE(json_extract(detail,'$.startDate'),'')<>''
    ORDER BY CASE status WHEN 'Active' THEN 0 WHEN 'Archived' THEN 2 ELSE 1 END,updated_at DESC,id
    LIMIT 1
  `).bind(email).first<string>("start");
}

export async function nurseShifts(accountId: string) {
  return all<NurseShift>(`
    SELECT ${shiftPayFields},r.service,r.area,r.city,
      CASE WHEN s.status<>'Cancelled' THEN r.name END AS family_name,
      CASE WHEN s.status<>'Cancelled' THEN NULLIF(r.patient_name,'') END AS patient_name,
      CASE WHEN s.status='Scheduled' THEN NULLIF(r.phone,'') END AS contact_phone,
      CASE WHEN s.status<>'Cancelled' THEN COALESCE(NULLIF(s.visit_address,''),NULLIF(r.care_address,'')) END AS visit_address,
      CASE WHEN s.status='Scheduled' AND (s.visit_address IS NULL OR s.visit_address=r.care_address) THEN NULLIF(r.care_landmark,'') END AS landmark,
      CASE WHEN s.status='Scheduled' THEN NULLIF(r.care_needs,'') END AS care_needs,
      CASE WHEN s.status<>'Cancelled' THEN s.instructions ELSE '' END AS instructions
    FROM care_shifts s JOIN care_requests r ON r.id=s.request_id WHERE s.staff_id=?
      AND (s.booking_phase IS NULL OR s.booking_phase='Confirmed' OR s.visit_confirmed_at IS NOT NULL)
    ORDER BY CASE WHEN s.attendance_status='Checked in' THEN 0 WHEN s.status='Scheduled' THEN 1 WHEN s.status='Completed' THEN 2 ELSE 3 END,
      CASE WHEN s.status='Scheduled' THEN s.starts_at END ASC,s.starts_at DESC,s.id
  `, accountId);
}

export async function attendanceRows() {
  return all<AttendanceRow>(`
    SELECT ${privateShiftFields},r.service,r.area,r.name AS client_name,COALESCE(n.name,a.name) AS staff_name
    FROM care_shifts s JOIN care_requests r ON r.id=s.request_id
    JOIN accounts a ON a.id=s.staff_id LEFT JOIN nurse_applications n ON n.account_id=a.id
    ORDER BY CASE s.attendance_status WHEN 'Submitted' THEN 0 WHEN 'Returned' THEN 1 ELSE 2 END,s.starts_at DESC
  `);
}

export async function careInvoices(account: AccountRow) {
  return all<InvoiceSummary>(`
    SELECT ${invoiceFields} FROM care_invoices i JOIN care_requests r ON r.id=i.request_id
    WHERE ?1=1 OR (r.account_id=?2 AND r.billing_only=0) ORDER BY i.number DESC
  `, account.role === "admin" ? 1 : 0, account.id);
}

export async function careInvoiceFor(account: AccountRow, number: number): Promise<Invoice | null> {
  if (account.role !== "client" && account.role !== "admin") return null;
  const record = await db.prepare(`
    SELECT ${invoiceFields},i.billing_area,i.billing_address,i.billing_phone,i.billing_email,i.billing_reference,
      i.discount_minor,i.items,i.note,i.void_reason,i.visit_details AS visit
    FROM care_invoices i JOIN care_requests r ON r.id=i.request_id
    WHERE i.number=?1 AND (?2=1 OR (r.account_id=?3 AND r.billing_only=0))
  `).bind(number, account.role === "admin" ? 1 : 0, account.id).first<WithItems<Omit<Invoice,"payments"|"visit">> & {visit:string|null}>();
  if (!record) return null;
  const payments = await all<Payment>(`
    SELECT id,amount_minor,paid_date,method,reference,reversed_at FROM care_payments WHERE invoice_number=?
    ORDER BY paid_date,recorded_at,id
  `, number);
  return { ...withItems<Omit<Invoice,"payments"|"visit">>(record),payments,visit:record.visit ? JSON.parse(record.visit) as InvoicedVisit : null };
}

export async function nursePayStatementFor(account:AccountRow,id:string) {
  if (account.role !== "staff" && account.role !== "admin") return null;
  return db.prepare(`
    SELECT s.id,r.service,r.area,s.starts_at,s.ends_at,s.check_in_at AS verified_in,s.check_out_at AS verified_out,
      s.visit_minutes,s.nurse_rate_minor,s.pay_minor,s.paid_at,s.pay_reference,s.approved_at,COALESCE(n.name,a.name) AS staff_name,
      s.nurse_invoice_at,s.nurse_invoice_reference,s.visit_summary
    FROM care_shifts s JOIN care_requests r ON r.id=s.request_id JOIN accounts a ON a.id=s.staff_id
    LEFT JOIN nurse_applications n ON n.account_id=a.id
    WHERE s.id=?1 AND s.attendance_status='Approved' AND (?2=1 OR s.staff_id=?3)
  `).bind(id,account.role === "admin" ? 1 : 0,account.id).first<NursePayStatement>();
}
