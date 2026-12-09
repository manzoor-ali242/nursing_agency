"use client";

import { useRef,useState } from "react";
import { Download, Plus, Printer } from "lucide-react";
import { Brand } from "@/components/brand";
import { ShiftTimes } from "@/components/care-shifts";
import { CareSection,Feedback,formValues,InvoiceRows,QuoteItems,StatusBadge,useCareAction,useCareResource } from "@/components/care-ui";
import { services } from "@/lib/agency";
import { amountInput,careDate,invoiceIssuer,invoiceNumber,invoiceStatus,karachiInput,paymentMethods,pkr,rateUnits,visitLength,type CareRate,type Invoice,type InvoiceSummary } from "@/lib/care";

export function PrintCareDocument({ secondary = false }: { secondary?: boolean }) {
  return <button className={`button ${secondary ? "button-light" : "button-primary"}`} type="button" onClick={() => window.print()}><Printer size={17} aria-hidden />Print / Save PDF</button>;
}

export function ServiceFeesBoard() {
  const { data,error,reload } = useCareResource<{ rows:CareRate[] }>("rates");
  const actions = useCareAction(reload);
  return <div className="care-stack">
    <Feedback error={error || actions.error} message={actions.message} />
    {!data && !error && <p className="loading" role="status">Loading starting fees…</p>}
    {data && <div className="nurse-grid">{services.map(service => {
      const rate = data.rows.find(row => row.service === service.name);
      return <CareSection key={service.name} title={service.name}>
        <form className="care-form" onSubmit={event => {
          const fields = formValues(event);
          void actions.perform("save-rate",{ ...fields,service:service.name,published:fields.published === "on" },`${service.name} starting fee saved.`);
        }}>
          <label>Starting fee (PKR)<input name="amount" defaultValue={rate ? amountInput(rate.amount_minor) : ""} inputMode="decimal" required pattern="[0-9]+(\.[0-9]{1,2})?" /></label>
          <label>Billing unit<select name="unit" defaultValue={rate?.unit ?? "Visit"}>{rateUnits.map(unit => <option key={unit}>{unit}</option>)}</select></label>
          <label>Pricing note<input name="note" defaultValue={rate?.note} maxLength={200} placeholder="e.g. Standard day shift" /></label>
          <label className="care-check"><input name="published" type="checkbox" defaultChecked={rate?.published === 1} />Show starting fee on the homepage</label>
          <button className="button button-primary" disabled={actions.busy}>Save fee</button>
        </form>
      </CareSection>;
    })}</div>}
  </div>;
}

export function CareInvoicesBoard({ admin }: { admin: boolean }) {
  const { data,error } = useCareResource<{ rows:InvoiceSummary[] }>("invoices");
  const [search,setSearch] = useState("");
  const [status,setStatus] = useState("");
  const term = search.trim().toLowerCase();
  const rows = data?.rows.filter(row => (!status || invoiceStatus(row) === status)
    && `${invoiceNumber(row.number)} ${row.billed_to} ${row.service}`.toLowerCase().includes(term));
  const totals = rows?.reduce((totals,row) => {
    if (!row.voided_at) { totals.invoiced += row.total_minor; totals.paid += row.paid_minor; }
    return totals;
  },{ invoiced:0,paid:0 });
  return <CareSection title="Invoice register">
    {admin && <div className="report-actions">
      <a className="button button-primary" href="/portal/invoices/new"><Plus size={17} aria-hidden />New invoice</a>
      <a className="button button-light" href="/api/agency/export?module=issued-invoices"><Download size={17} aria-hidden />Invoice register CSV</a>
      <a className="text-link" href="/api/agency/export?module=invoice-items">Invoice items CSV</a>
      <a className="text-link" href="/api/agency/export?module=invoice-payments">Invoice payments CSV</a>
    </div>}
    {totals && <dl className="record-details care-income"><div><dt>Invoiced</dt><dd>{pkr(totals.invoiced)}</dd></div><div><dt>Payments recorded</dt><dd>{pkr(totals.paid)}</dd></div><div><dt>Balance due</dt><dd>{pkr(totals.invoiced - totals.paid)}</dd></div></dl>}
    <div className="fields-grid">
      <label>Find an invoice<input type="search" placeholder="Invoice number, client or service" value={search} onChange={event => setSearch(event.target.value)} /></label>
      <label>Status<select value={status} onChange={event => setStatus(event.target.value)}>
        <option value="">All statuses</option>{["Unpaid","Part paid","Overdue","Paid","Voided"].map(value => <option key={value}>{value}</option>)}
      </select></label>
    </div>
    <Feedback error={error} />
    {!data && !error && <p className="loading" role="status">Loading invoices…</p>}
    {rows && ((search || status) && !rows.length ? <p className="muted">No invoices match the selected filters.</p> : <InvoiceRows rows={rows} />)}
  </CareSection>;
}

export function InvoiceWorkspace({ initial, admin }: { initial:Invoice; admin:boolean }) {
  const { data,error,reload } = useCareResource<Invoice>("invoice","&number="+initial.number,initial);
  const invoice = data ?? initial;
  const actions = useCareAction(reload);
  const operation = useRef<string|null>(null);
  const [downloading,setDownloading] = useState(false);
  const [downloadError,setDownloadError] = useState("");
  const balance = invoice.total_minor - invoice.paid_minor;
  const today = karachiInput(new Date().toISOString()).slice(0,10);

  async function savePdf() {
    setDownloading(true);
    setDownloadError("");
    try {
      const { downloadInvoice } = await import("@/lib/invoice-pdf");
      await downloadInvoice(invoice);
    } catch {
      setDownloadError("The PDF could not be downloaded. Try again or use Print / Save PDF.");
    } finally {
      setDownloading(false);
    }
  }

  return <div className="portal-shell invoice-page">
    <header className="portal-header invoice-toolbar"><Brand /><div>
      {invoice.billing_only ? <a className="button button-light" href="/portal/admin?view=invoices">Invoice register</a>
        : <a className="button button-light" href={`/portal/care/${invoice.request_id}`}>Care plan</a>}
      <button type="button" className="button button-primary" onClick={() => void savePdf()} disabled={downloading || actions.busy}>
        <Download size={17} aria-hidden />{downloading ? "Preparing PDF…" : "Download PDF"}
      </button>
      <PrintCareDocument secondary />
    </div></header>
    <main className="wrap care-workspace">
      <div className="invoice-toolbar"><Feedback error={downloadError || error || actions.error} message={actions.message} /></div>
      <article className="portal-card invoice-sheet">
        <div className="invoice-header">
          <div><Brand /><p className="invoice-multiline">{[...invoiceIssuer.address,invoiceIssuer.phone].join("\n")}</p></div>
          <div className="invoice-number"><h1>Invoice</h1><strong>{invoiceNumber(invoice.number)}</strong><StatusBadge value={invoiceStatus(invoice)} /></div>
        </div>
        <dl className="record-details invoice-address">
          <div><dt>Billed to</dt><dd className="invoice-multiline">{[invoice.billed_to,invoice.billing_address || invoice.billing_area,invoice.billing_phone,invoice.billing_email].filter(Boolean).join("\n")}</dd></div>
          <div><dt>Invoice date</dt><dd>{careDate(invoice.invoice_date ?? invoice.issued_at)}</dd></div>
          <div><dt>Due date</dt><dd>{careDate(invoice.due_date)}</dd></div>
          {!invoice.billing_only && <div><dt>Care reference</dt><dd>{invoice.request_id.slice(0,8).toUpperCase()}</dd></div>}
          {invoice.billing_reference && <div><dt>Customer reference</dt><dd>{invoice.billing_reference}</dd></div>}
        </dl>
        {invoice.visit && <section className="invoice-visit"><h2>Booked nurse visit</h2><dl className="record-details">
          <div><dt>Assigned nurse</dt><dd>{invoice.visit.nurse_name} · {invoice.visit.qualification}</dd></div>
          <div><dt>Appointment time</dt><dd><ShiftTimes start={invoice.visit.starts_at} end={invoice.visit.ends_at} /></dd></div>
          <div><dt>Duration</dt><dd>{visitLength(invoice.visit.minutes)}</dd></div>
          <div><dt>Client rate</dt><dd>{pkr(invoice.visit.hourly_minor)}/hour</dd></div>
        </dl></section>}
        <QuoteItems items={invoice.items} total={invoice.total_minor} discount={invoice.discount_minor} />
        <dl className="invoice-totals"><div><dt>Payments recorded</dt><dd>{pkr(invoice.paid_minor)}</dd></div>
          <div><dt>Balance due</dt><dd>{invoice.voided_at ? "—" : pkr(balance)}</dd></div></dl>
        {invoice.note && <p className="care-note invoice-multiline">{invoice.note}</p>}
        {invoice.voided_at && <p className="form-error">Voided {careDate(invoice.voided_at)}. {invoice.void_reason}</p>}
        {invoice.payments.length > 0 && <section className="invoice-payments"><h2>Payments received</h2>
          <div className="table-scroll"><table><thead><tr><th scope="col">Date</th><th scope="col">Method</th><th scope="col">Reference</th><th scope="col">Amount</th><th scope="col">Status</th></tr></thead>
            <tbody>{invoice.payments.map(payment => <tr key={payment.id}><td>{careDate(payment.paid_date)}</td><td>{payment.method}</td><td>{payment.reference || "—"}</td><td>{pkr(payment.amount_minor)}</td><td>{payment.reversed_at ? "Reversed" : "Recorded"}</td></tr>)}</tbody>
          </table></div>
        </section>}
        {!invoice.voided_at && balance > 0 && <p className="muted">Contact the agency on {invoiceIssuer.phone} to confirm payment arrangements.</p>}
      </article>
      {admin && !invoice.voided_at && <div className="invoice-toolbar care-stack">
        {balance > 0 && <CareSection title="Record a client payment">
          <form className="care-form" onSubmit={async event => {
            const form = event.currentTarget;
            operation.current ??= crypto.randomUUID();
            if (await actions.perform("record-payment",{ ...formValues(event),number:invoice.number,operation:operation.current },"Client payment recorded.")) {
              operation.current = null;
              form.reset();
            }
          }}>
            <div className="fields-grid">
              <label>Amount received (PKR)<input name="amount" type="number" min="0.01" max={balance/100} step="0.01" required /></label>
              <label>Payment date<input name="date" type="date" defaultValue={today} max={today} required /></label>
              <label>Payment method<select name="method">{paymentMethods.map(method => <option key={method}>{method}</option>)}</select></label>
              <label>Reference (optional)<input name="reference" maxLength={120} /></label>
            </div>
            <button className="button button-primary" disabled={actions.busy}>Record payment</button>
          </form>
        </CareSection>}
        <CareSection title="Corrections">
          {invoice.payments.filter(payment => !payment.reversed_at).map(payment => <details className="care-edit" key={payment.id}>
            <summary>Reverse {pkr(payment.amount_minor)} entry from {careDate(payment.paid_date)}</summary>
            <form className="care-form" onSubmit={event => void actions.perform("reverse-payment",{ ...formValues(event),id:payment.id,number:invoice.number },"Payment entry reversed.")}>
              <label>Reason for correcting the payment record<input name="reason" maxLength={300} required /></label>
              <button className="button button-light" disabled={actions.busy}>Reverse payment entry</button>
            </form>
          </details>)}
          {!invoice.paid_minor && <details className="care-edit"><summary>Void this invoice</summary>
            <form className="care-form" onSubmit={event => void actions.perform("void-invoice",{ ...formValues(event),number:invoice.number },"Invoice voided.")}>
              <label>Reason shown to the client<input name="reason" maxLength={300} required /></label>
              <button className="button button-light" disabled={actions.busy}>Void invoice</button>
            </form>
          </details>}
        </CareSection>
      </div>}
    </main>
  </div>;
}
