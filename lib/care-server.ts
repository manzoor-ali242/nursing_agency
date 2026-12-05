import { all, db } from "@/lib/agency-server";
import type { AccountRow } from "@/lib/agency";
import type { AdminCarePlan, AdminCareShift, AttendanceRow, CarePlan, CareRate, Invoice, InvoiceSummary, LineItem, NurseShift, Payment, PublicShift, Quote } from "@/lib/care";

const publicShiftFields = `s.id,s.request_id,s.nurse_name,s.qualification,s.starts_at,s.ends_at,s.status,
  CASE WHEN s.attendance_status='Approved' THEN s.check_in_at END AS verified_in,
  CASE WHEN s.attendance_status='Approved' THEN s.check_out_at END AS verified_out`;
const privateShiftFields = `${publicShiftFields},s.pay_minor,s.attendance_status,s.check_in_at,s.check_out_at,
  s.attendance_method,s.staff_note,s.review_note,s.paid_at,s.pay_reference,s.instructions`;
const invoiceFields = `i.number,i.request_id,i.billed_to,r.service,i.total_minor,i.issued_at,i.due_date,i.voided_at,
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
  if (account.role === "staff") return null;
  const admin = account.role === "admin";
  type Request = AdminCarePlan["request"];
  const request = await db.prepare(`
    SELECT r.id,r.service,r.timing,r.area,r.status,r.name,r.phone,r.account_id,a.email AS account_email
    FROM care_requests r LEFT JOIN accounts a ON a.id=r.account_id WHERE r.id=?1 AND (?2=1 OR r.account_id=?3)
  `).bind(id, admin ? 1 : 0, account.id).first<Request>();
  if (!request) return null;
  const [quote, invoices] = await Promise.all([
    db.prepare("SELECT items,total_minor,note,status,revision,shared_at,response_method,responded_at FROM care_quotes WHERE request_id=?")
      .bind(id).first<WithItems<Quote>>(),
    all<InvoiceSummary>(`SELECT ${invoiceFields} FROM care_invoices i JOIN care_requests r ON i.request_id=r.id WHERE r.id=? ORDER BY i.number DESC`, id),
  ]);
  const shared = { quote: quote ? withItems<Quote>(quote) : null, invoices };
  if (!admin) {
    const shifts = await all<PublicShift>(`
      SELECT ${publicShiftFields} FROM care_shifts s WHERE request_id=? AND status<>'Cancelled' ORDER BY starts_at
    `, id);
    const { phone: _phone, account_id: _accountId, account_email: _accountEmail, ...clientRequest } = request;
    return { ...shared, request: clientRequest, role: "client", shifts };
  }
  const [shifts, nurses, rate] = await Promise.all([
    all<AdminCareShift>(`
      SELECT ${privateShiftFields},COALESCE(n.name,a.name) AS staff_name
      FROM care_shifts s JOIN accounts a ON a.id=s.staff_id LEFT JOIN nurse_applications n ON n.account_id=a.id
      WHERE s.request_id=? ORDER BY s.starts_at
    `, id),
    all<AdminCarePlan["nurses"][number]>(`
      SELECT a.id,COALESCE(n.name,a.name) AS name,a.email,COALESCE(n.qualification,'') AS qualification
      FROM accounts a LEFT JOIN nurse_applications n ON n.account_id=a.id AND n.status='Approved'
      WHERE a.role='staff' AND NOT EXISTS (SELECT 1 FROM owner_access WHERE account_id=a.id)
      ORDER BY name COLLATE NOCASE,a.email
    `),
    db.prepare("SELECT service,unit,amount_minor,note,published FROM care_rates WHERE service=?").bind(request.service).first<CareRate>(),
  ]);
  return { ...shared, request, role: "admin", shifts, nurses, rate };
}

export async function nurseShifts(accountId: string) {
  return all<NurseShift>(`
    SELECT ${privateShiftFields},r.service,r.area
    FROM care_shifts s JOIN care_requests r ON r.id=s.request_id WHERE s.staff_id=?
    ORDER BY CASE s.status WHEN 'Scheduled' THEN 0 WHEN 'Completed' THEN 1 ELSE 2 END,s.starts_at DESC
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
    WHERE ?1=1 OR r.account_id=?2 ORDER BY i.number DESC
  `, account.role === "admin" ? 1 : 0, account.id);
}

export async function careInvoiceFor(account: AccountRow, number: number): Promise<Invoice | null> {
  if (account.role === "staff") return null;
  const record = await db.prepare(`
    SELECT ${invoiceFields},i.billing_area,i.items,i.note,i.void_reason
    FROM care_invoices i JOIN care_requests r ON r.id=i.request_id
    WHERE i.number=?1 AND (?2=1 OR r.account_id=?3)
  `).bind(number, account.role === "admin" ? 1 : 0, account.id).first<WithItems<Omit<Invoice, "payments">>>();
  if (!record) return null;
  const payments = await all<Payment>(`
    SELECT id,amount_minor,paid_date,method,reference,reversed_at FROM care_payments WHERE invoice_number=?
    ORDER BY paid_date,recorded_at,id
  `, number);
  return { ...withItems<Omit<Invoice, "payments">>(record), payments };
}
