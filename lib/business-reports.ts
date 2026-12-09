import { all, recordsFor } from "@/lib/agency-server";
import { modules } from "@/lib/agency";
import { amountInput, invoiceNumber, invoiceStatus, karachiInput, type Invoice, type LineItem, type Payment } from "@/lib/care";
import { invoiceFields } from "@/lib/care-server";
import { legacyEquipmentFields, type InventoryMovement } from "@/lib/equipment";

type Cell = string | number | null;
type Table = Cell[][];

export function csv(rows: Table) {
  return "\uFEFF" + rows.map(row => row.map(value => {
    if (typeof value === "number") return String(value);
    const text = value ?? "";
    const literal = /^[\s]*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + literal.replaceAll('"','""') + '"';
  }).join(",")).join("\r\n");
}

export async function registerReport(module: (typeof modules)[number]): Promise<Table> {
  const rows = await recordsFor(module.id);
  return [
    ["Record ID",...module.fields.map(field => field.label),"Status","Created (UTC)","Updated (UTC)"],
    ...rows.map(row => {
      const detail = module.id === "inventory" ? legacyEquipmentFields(row.detail) : row.detail;
      return [row.id,...module.fields.map(field => detail[field.key] ?? ""),row.status,row.created_at,row.updated_at];
    }),
  ];
}

export async function priceListReport(): Promise<Table> {
  const rows = await recordsFor("inventory");
  return [
    ["SKU","Item","Category","Model","Sale per item (PKR)","Rental rate (PKR)","Rental period","Availability","Description"],
    ...rows.flatMap(row => {
      const item = legacyEquipmentFields(row.detail);
      if (item.visibility !== "Published" || row.status !== "Available" || Number(item.quantity) <= 0) return [];
      return [[item.sku,item.name,item.category ?? "",item.model ?? "",item.offer === "Rent only" ? "" : item.salePrice,
        item.offer === "Buy only" ? "" : item.rentalPrice,item.offer === "Buy only" ? "" : item.rentalUnit,
        "Available",item.publicNotes ?? ""]];
    }),
  ];
}

export async function stockHistoryReport(): Promise<Table> {
  const rows = await all<InventoryMovement>("SELECT * FROM inventory_movements ORDER BY number DESC");
  return [
    ["Movement ID","Inventory ID","SKU","Item","Before","Change","After","Reason","Reference","Recorded (UTC)"],
    ...rows.map(row => [row.number,row.inventory_id,row.sku,row.item_name,row.before_quantity,row.after_quantity - row.before_quantity,
      row.after_quantity,row.reason,row.reference,row.recorded_at]),
  ];
}

type ExportPayment = Payment & { recorded_at: string; reversal_reason: string };
type StoredInvoice = Omit<Invoice,"items"|"visit"|"payments"> & { items: string; payments: string };

export async function invoiceReports() {
  const rows = await all<StoredInvoice>(`
    SELECT ${invoiceFields},i.billing_area,i.billing_address,i.billing_phone,i.billing_email,i.billing_reference,
      i.discount_minor,i.items,i.note,i.void_reason,
      (SELECT json_group_array(json_object('id',p.id,'amount_minor',p.amount_minor,'paid_date',p.paid_date,
        'method',p.method,'reference',p.reference,'recorded_at',p.recorded_at,'reversed_at',p.reversed_at,
        'reversal_reason',p.reversal_reason)) FROM care_payments p WHERE p.invoice_number=i.number) AS payments
    FROM care_invoices i JOIN care_requests r ON r.id=i.request_id ORDER BY i.number DESC
  `);
  const invoices: Table = [["Invoice","Source","Service","Care request ID","Client","Billing address","Phone","Email","Reference",
    "Invoice date","Issued (UTC)","Due date","Subtotal (PKR)","Discount (PKR)","Total (PKR)","Paid (PKR)","Balance (PKR)","Status","Note","Voided (UTC)","Void reason"]];
  const items: Table = [["Invoice","Line","Description","Quantity","Unit","Unit price (PKR)","Line total (PKR)"]];
  const payments: Table = [["Payment ID","Invoice","Date","Method","Reference","Amount (PKR)","Status","Recorded (UTC)","Reversed (UTC)","Reversal reason"]];
  for (const row of rows) {
    const number = invoiceNumber(row.number);
    invoices.push([number,row.billing_only ? "Standalone" : "Care quote",row.service,row.billing_only ? "" : row.request_id,
      row.billed_to,row.billing_address || row.billing_area,row.billing_phone,row.billing_email,row.billing_reference,
      row.invoice_date ?? karachiInput(row.issued_at).slice(0,10),row.issued_at,row.due_date,amountInput(row.total_minor + row.discount_minor),
      amountInput(row.discount_minor),amountInput(row.total_minor),amountInput(row.paid_minor),
      row.voided_at ? "" : amountInput(row.total_minor - row.paid_minor),invoiceStatus(row),row.note,row.voided_at,row.void_reason]);
    const invoiceItems = JSON.parse(row.items) as LineItem[];
    invoiceItems.forEach((item,index) => items.push([number,index + 1,item.description,item.quantity,item.unit,
      amountInput(item.amount_minor),amountInput(item.quantity * item.amount_minor)]));
    const invoicePayments = JSON.parse(row.payments) as ExportPayment[];
    invoicePayments.sort((left,right) => left.paid_date.localeCompare(right.paid_date) || left.recorded_at.localeCompare(right.recorded_at));
    invoicePayments.forEach(payment => payments.push([payment.id,number,payment.paid_date,payment.method,payment.reference,
      amountInput(payment.amount_minor),payment.reversed_at ? "Reversed" : "Recorded",payment.recorded_at,payment.reversed_at,payment.reversal_reason]));
  }
  return { "issued-invoices": invoices,"invoice-items": items,"invoice-payments": payments };
}

async function careRequestsReport(): Promise<Table> {
  const rows = await all<{ id:string; name:string; service:string; area:string; city:string; status:string; created_at:string; quote_status:string|null }>(`
    SELECT r.id,r.name,r.service,r.area,r.city,r.status,r.created_at,q.status AS quote_status
    FROM care_requests r LEFT JOIN care_quotes q ON q.request_id=r.id WHERE r.billing_only=0 ORDER BY r.created_at DESC
  `);
  return [
    ["Care request ID","Client","Service","Area","City","Status","Quote status","Created (UTC)"],
    ...rows.map(row => [row.id,row.name,row.service,row.area,row.city,row.status,row.quote_status,row.created_at]),
  ];
}

async function nursePayoutReport(): Promise<Table> {
  const rows = await all<{ id:string; request_id:string; name:string; approved_at:string; pay_minor:number; paid_at:string|null; pay_reference:string }>(`
    SELECT s.id,s.request_id,a.name,s.approved_at,s.pay_minor,s.paid_at,s.pay_reference
    FROM care_shifts s JOIN accounts a ON a.id=s.staff_id WHERE s.attendance_status='Approved' ORDER BY s.approved_at DESC
  `);
  return [
    ["Shift ID","Care request ID","Nurse","Approved (UTC)","Approved pay (PKR)","Paid (UTC)","Payment reference"],
    ...rows.map(row => [row.id,row.request_id,row.name,row.approved_at,amountInput(row.pay_minor),row.paid_at,row.pay_reference]),
  ];
}

export async function businessReports(): Promise<Record<string,Table>> {
  const [registers,billing,stock,prices,requests,payouts] = await Promise.all([
    Promise.all(modules.map(async module => [module.id,await registerReport(module)] as const)),
    invoiceReports(),stockHistoryReport(),priceListReport(),careRequestsReport(),nursePayoutReport(),
  ]);
  return { ...Object.fromEntries(registers),...billing,"stock-history":stock,"published-price-list":prices,
    "care-requests":requests,"approved-nurse-pay":payouts };
}
