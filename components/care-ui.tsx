"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { careDate, invoiceNumber, invoiceStatus, pkr, type InvoiceSummary, type LineItem } from "@/lib/care";

export async function careRead<T>(section: string, query = "", signal?: AbortSignal) {
  const response = await fetch(`/api/care?section=${section}${query}`, { cache: "no-store", signal });
  const data = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "The care portal could not be loaded.");
  return data;
}

export function useCareResource<T>(section: string, query = "", initial?: T) {
  const [data, setData] = useState<T | undefined>(initial);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initial !== undefined) return;
    const controller = new AbortController();
    careRead<T>(section, query, controller.signal).then(setData).catch(error => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [section, query, initial]);

  async function reload() {
    try {
      setData(await careRead<T>(section, query));
      setError("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Refresh the page to reload the latest information.");
    }
  }
  return { data, error, reload };
}

export function useCareAction(reload: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function perform(action: string, fields: Record<string, unknown>, success: string) {
    if (busy) return false;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/care", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...fields, action }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "The change could not be saved.");
      await reload();
      setMessage(success);
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Please try again.");
      return false;
    } finally { setBusy(false); }
  }
  return { busy, error, message, perform };
}

export type CareActions = ReturnType<typeof useCareAction>;

export function formValues(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
}

export function Feedback({ error, message }: { error?: string; message?: string }) {
  return <>{error && <p className="form-error" role="alert">{error}</p>}{message && <p className="portal-notice" role="status">{message}</p>}</>;
}

export function StatusBadge({ value }: { value: string }) {
  const color = ["Approved", "Accepted", "Completed", "Paid", "Confirmed visit"].includes(value) ? "green"
    : ["Cancelled", "Declined", "Voided", "Overdue", "Returned"].includes(value) ? "red"
    : ["Sent", "Submitted", "Shared", "Unpaid", "Part paid", "Awaiting client acceptance", "Payment due"].includes(value) ? "amber" : "plain";
  return <span className={`status status-${color}`}>{value}</span>;
}

export function CareSection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="portal-card care-section"><h2>{title}</h2>{children}</section>;
}

export function QuoteItems({ items, total, discount = 0 }: { items: LineItem[]; total: number; discount?: number }) {
  return <div className="care-items">
    <div className="table-scroll"><table><thead><tr><th scope="col">Description</th><th scope="col">Quantity</th><th scope="col">Unit fee</th><th scope="col">Amount</th></tr></thead><tbody>
      {items.map((item,index) => <tr key={index}><td>{item.description}</td><td>{item.quantity} × {item.unit}</td><td>{pkr(item.amount_minor)}</td><td>{pkr(item.quantity * item.amount_minor)}</td></tr>)}
    </tbody></table></div>
    {discount > 0 && <dl className="invoice-totals"><div><dt>Subtotal</dt><dd>{pkr(total + discount)}</dd></div><div><dt>Discount</dt><dd>{pkr(discount)}</dd></div></dl>}
    <p className="care-total"><span>Total</span><strong>{pkr(total)}</strong></p>
  </div>;
}

export function InvoiceRows({ rows }: { rows: InvoiceSummary[] }) {
  if (!rows.length) return <p className="muted">There are no issued invoices yet.</p>;
  return <div className="table-scroll"><table><thead><tr><th scope="col">Invoice</th><th scope="col">Billed to</th><th scope="col">Issued</th><th scope="col">Due</th><th scope="col">Total</th><th scope="col">Balance</th><th scope="col">Status</th></tr></thead><tbody>
    {rows.map(row => <tr key={row.number}><td><a className="text-link" href={`/portal/invoices/${row.number}`}>{invoiceNumber(row.number)}</a><div className="muted">{row.service}</div></td><td>{row.billed_to}</td><td>{careDate(row.invoice_date ?? row.issued_at)}</td><td>{careDate(row.due_date)}</td><td>{pkr(row.total_minor)}</td><td>{row.voided_at ? "—" : pkr(row.total_minor - row.paid_minor)}</td><td><StatusBadge value={invoiceStatus(row)} /></td></tr>)}
  </tbody></table></div>;
}
