import type { AdminEquipmentRequestLine, EquipmentListing, EquipmentRequestLine } from "@/lib/equipment";

export const rateUnits = ["Visit", "Hour", "Session", "8-hour shift", "12-hour shift", "24-hour period", "Rental day", "Week", "Month"] as const;
export const paymentMethods = ["Bank transfer", "Cash", "Mobile wallet", "Cheque", "Other"] as const;
export const invoiceIssuer = {
  name:"Health Care Station",
  address:["Plot R88, Sector 31C2, KDA Employees, 60 Ft Road","Korangi, Karachi"],
  phone:"+92 309 2505351",
};

export type CareRate = { service: string; unit: string; amount_minor: number; note: string; published: number };
export type LineItem = { description: string; quantity: number; unit: string; amount_minor: number };
export type VisitPricing = { starts_at: string; ends_at: string; minutes: number; hourly_minor: number; address: string };
export type InvoicedVisit = Omit<VisitPricing,"address"> & { nurse_name: string; qualification: string };
export type Quote = {
  items: LineItem[]; total_minor: number; note: string; status: "Shared" | "Accepted" | "Declined";
  revision: number; shared_at: string; response_method: string | null; responded_at: string | null; visit: VisitPricing | null;
};
export type PublicShift = {
  id: string; request_id: string; nurse_name: string; qualification: string; starts_at: string; ends_at: string;
  status: "Scheduled" | "Completed" | "Cancelled"; verified_in: string | null; verified_out: string | null; visit_minutes: number | null;
};
export type PrivateShift = PublicShift & {
  pay_minor: number; attendance_status: "Not sent" | "Sent" | "Checked in" | "Submitted" | "Returned" | "Approved";
  check_in_at: string | null; check_out_at: string | null; attendance_method: string | null;
  staff_note: string; review_note: string; paid_at: string | null; pay_reference: string; instructions: string;
  booking_phase: "Awaiting quote" | "Confirmed" | "Cancelled" | null; nurse_rate_minor: number | null; visit_address: string | null;
  nurse_invoice_at: string | null; nurse_invoice_reference: string; visit_summary: string;
};
export type NurseShift = PrivateShift & {
  service: string; area: string; city: string; family_name: string | null; patient_name: string | null;
  contact_phone: string | null; landmark: string | null; care_needs: string | null;
};
export type AdminCareShift = PrivateShift & { staff_name: string };
export type AttendanceRow = PrivateShift & { service: string; area: string; client_name: string; staff_name: string };
export type Payment = { id: string; amount_minor: number; paid_date: string; method: string; reference: string; reversed_at: string | null };
export type InvoiceSummary = {
  number: number; request_id: string; billed_to: string; service: string; total_minor: number;
  paid_minor: number; issued_at: string; invoice_date: string | null; due_date: string; voided_at: string | null; billing_only: number;
};
export type Invoice = InvoiceSummary & {
  billing_area: string; billing_address: string; billing_phone: string; billing_email: string;
  billing_reference: string; discount_minor: number; items: LineItem[]; note: string; void_reason: string;
  payments: Payment[]; visit: InvoicedVisit | null;
};
export type NursePayStatement = Pick<NurseShift,"id"|"service"|"area"|"starts_at"|"ends_at"|"verified_in"|"verified_out"|"visit_minutes"|"nurse_rate_minor"|"pay_minor"|"paid_at"|"pay_reference"|"nurse_invoice_at"|"nurse_invoice_reference"|"visit_summary"> & { staff_name:string; approved_at:string };
export type CareRequestDetails = {
  id: string; service: string; timing: string; area: string; status: string; name: string;
  city: string; patient_name: string; relationship: string; care_address: string; care_needs: string; care_landmark: string;
};
export type CarePlan = {
  role: "client"; request: CareRequestDetails; quote: Quote | null;
  shifts: PublicShift[]; invoices: InvoiceSummary[];
  equipmentRequests: EquipmentRequestLine[];
};
export type AdminCarePlan = Omit<CarePlan, "role" | "request" | "shifts" | "equipmentRequests"> & {
  role: "admin"; request: CareRequestDetails & { phone: string; account_id: string | null; account_email: string | null };
  shifts: AdminCareShift[];
  nurses: { id: string; name: string; email: string; qualification: string }[];
  rate: CareRate | null;
  equipment: EquipmentListing[];
  equipmentRequests: AdminEquipmentRequestLine[];
};

const wholeCurrency = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 });
const fractionalCurrency = new Intl.NumberFormat("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeZone: "Asia/Karachi" });
const dateTime = new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" });
const time = new Intl.DateTimeFormat("en-PK", { timeStyle: "short", timeZone: "Asia/Karachi" });

export function pkr(amountMinor: number) {
  return "PKR " + (amountMinor % 100 ? fractionalCurrency : wholeCurrency).format(amountMinor / 100);
}

export function amountInput(minor: number) {
  return (minor / 100).toFixed(minor % 100 ? 2 : 0);
}

export function visitAmount(hourlyMinor:number,minutes:number) {
  return Math.round(hourlyMinor * minutes / 60);
}

export function visitLength(minutes:number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (!hours) return `${remainder} ${remainder === 1 ? "minute" : "minutes"}`;
  const whole = `${hours} ${hours === 1 ? "hour" : "hours"}`;
  return remainder ? `${whole} ${remainder} min` : whole;
}

export function careLocation(address: string | null, area: string, city: string) {
  const location = [address,area,city].filter((part): part is string => Boolean(part));
  return [...new Set(location)].join(", ");
}

export function workedMinutes(start: string | null, end: string | null) {
  if (!start || !end) return null;
  const difference = Date.parse(end) - Date.parse(start);
  return Number.isFinite(difference) && difference >= 0 ? Math.max(1, Math.round(difference / 60_000)) : null;
}

export function toMinor(value: string) {
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(value.trim());
  return match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : null;
}

export function invoiceNumber(number: number) {
  return "HCS-" + String(number).padStart(6, "0");
}

export function careDate(value: string, withTime = false) {
  const input = value.includes(" ") ? value.replace(" ", "T") + "Z" : value;
  const parsed = new Date(input);
  return Number.isFinite(parsed.getTime()) ? (withTime ? dateTime : date).format(parsed) : value;
}

export function careTime(value: string) {
  return time.format(new Date(value));
}

export function karachiInput(value: string) {
  const time = Date.parse(value.includes(" ") ? value.replace(" ", "T") + "Z" : value);
  return new Date(time + 18_000_000).toISOString().slice(0, 16);
}

export function invoiceStatus(invoice: InvoiceSummary) {
  if (invoice.voided_at) return "Voided";
  if (invoice.paid_minor >= invoice.total_minor) return "Paid";
  if (invoice.due_date < karachiInput(new Date().toISOString()).slice(0, 10)) return "Overdue";
  return invoice.paid_minor ? "Part paid" : "Unpaid";
}
