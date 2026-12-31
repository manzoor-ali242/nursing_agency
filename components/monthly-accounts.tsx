"use client";

import { Download } from "lucide-react";
import { useEffect,useState } from "react";
import { CareSection, Feedback, formValues, useCareAction, useCareResource } from "@/components/care-ui";
import { readAgency } from "@/lib/agency-client";
import { careDate, invoiceNumber, karachiInput, paymentMethods, pkr } from "@/lib/care";
import { registerAmount, validMonth, type ClientCollection, type MonthlyFinance } from "@/lib/monthly-finance";
import type { Field } from "@/lib/agency";

export function MonthlyAccounts() {
  const today = karachiInput(new Date().toISOString()).slice(0,10);
  const [month,setMonth] = useState(today.slice(0,7));
  const [data,setData] = useState<MonthlyFinance>();
  const [error,setError] = useState("");
  async function load(reportMonth: string, signal?: AbortSignal) {
    if (!validMonth(reportMonth)) return;
    try {
      const result = await readAgency<MonthlyFinance>("monthly-accounts",signal,new URLSearchParams({ month:reportMonth }));
      setData(result);
      setError("");
    } catch (failure) {
      if (!signal?.aborted) setError(failure instanceof Error ? failure.message : "Could not load this report.");
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    void load(month,controller.signal);
    return () => controller.abort();
  },[month]);
  const { busy,error:actionError,message,perform } = useCareAction(() => load(month));
  const report = data?.month === month ? data : undefined;
  const perNurse = new Map<string,{name:string;email:string;salary:number;visits:number}>();
  for (const row of report?.nursePayments ?? []) {
    const key = row.email || row.name.toLowerCase();
    const nurse = perNurse.get(key) ?? { name:row.name,email:row.email,salary:0,visits:0 };
    if (row.source === "Salary") nurse.salary += row.amount;
    else nurse.visits += row.amount;
    perNurse.set(key,nurse);
  }
  return <div className="care-stack">
    <div className="portal-card care-section finance-toolbar">
      <label>Report month<input type="month" value={month} onChange={event => { setError(""); setMonth(event.target.value); }} /></label>
      {report && <a className="button button-primary" href={`/api/agency/export?module=monthly-accounts&month=${month}`}><Download size={17} aria-hidden /> Download Excel</a>}
    </div>
    <Feedback error={error || actionError} message={message} />
    {validMonth(month) && !report && !error && <p role="status">Loading monthly accounts…</p>}
    {report && <>
      <dl className="portal-card inventory-summary finance-summary">
        <div><dt>Money in</dt><dd>{pkr(report.received)}</dd></div>
        <div><dt>Money out</dt><dd>{pkr(report.paidOut)}</dd></div>
        <div><dt>Paid to nurses and staff</dt><dd>{pkr(report.salaryPaid + report.visitsPaid)}</dd></div>
        <div><dt>Net recorded cash</dt><dd>{pkr(report.received-report.paidOut)}</dd></div>
      </dl>
      <CareSection title="Paid per nurse or staff member">
        {perNurse.size === 0 ? <p>No nurse or staff payments recorded for this month.</p> : <div className="table-scroll"><table>
          <thead><tr>{["Name","Salaries","Visit payments","Total paid"].map(value => <th scope="col" key={value}>{value}</th>)}</tr></thead>
          <tbody>{[...perNurse.entries()].map(([key,row]) => <tr key={key}><td><strong>{row.name}</strong>{row.email && <p className="muted">{row.email}</p>}</td>
            <td>{pkr(row.salary)}</td><td>{pkr(row.visits)}</td><td>{pkr(row.salary+row.visits)}</td></tr>)}</tbody>
        </table></div>}
      </CareSection>
      <CareSection title="Monthly transactions">
        <p className="muted">Cash totals use recorded payments. For older paid entries without a payment date, the report uses the original record date.</p>
        {report.entries.length === 0 ? <p>No transactions for this month.</p> : <div className="table-scroll"><table>
          <thead><tr>{["Date","Type","Record","Status","Money movement","Amount"].map(value => <th scope="col" key={value}>{value}</th>)}</tr></thead>
          <tbody>{report.entries.map(row => <tr key={row.kind+row.id}><td>{careDate(row.date)}{row.recordedDateAssumed && <p className="muted">Original record date</p>}</td>
            <td>{row.kind}</td><td>{row.name}{row.reference && <p className="muted">{row.reference}</p>}</td><td>{row.status}</td>
            <td>{row.direction || "—"}</td><td>{pkr(row.amount)}</td></tr>)}</tbody>
        </table></div>}
      </CareSection>
      <CareSection title="Approved visits awaiting payment">
        <p className="muted">Shows unpaid approved visits across all months.</p>
        {report.dueVisits.length === 0 && <p>No approved visit pay is outstanding.</p>}
        {report.dueVisits.map(row => <details className="care-edit" key={row.id}>
          <summary>{row.name} · {careDate(row.date)} · {pkr(row.amount)}</summary>
          <form className="care-form" onSubmit={event => void perform("record-payout",{ ...formValues(event),id:row.id },"Visit payment saved.")}>
            <div className="fields-grid">
              <label>Actual payment date<input type="date" name="date" defaultValue={today} max={today} required /></label>
              <label>Transfer reference<input name="reference" maxLength={120} /></label>
            </div>
            <button className="button button-primary" disabled={busy}>Record payment</button>
          </form>
        </details>)}
      </CareSection>
    </>}
  </div>;
}

export function ClientCollections() {
  const { data,error,reload } = useCareResource<{rows:ClientCollection[]}>("client-collections");
  const { busy,error:actionError,message,perform } = useCareAction(reload);
  const [search,setSearch] = useState("");
  const today = karachiInput(new Date().toISOString()).slice(0,10);
  const invoices = data?.rows.filter(row => invoiceNumber(row.number).toLowerCase().includes(search.trim().toLowerCase()));
  return <div className="care-stack">
    <Feedback error={error || actionError} message={message} />
    <CareSection title="Outstanding client invoices">
      <label className="finance-search">Find invoice by number<input type="search" placeholder="HCS-000001"
        value={search} onChange={event => setSearch(event.target.value)} /></label>
      {!data && !error && <p role="status">Loading outstanding invoices…</p>}
      {invoices?.length === 0 && <p>{search ? "No outstanding invoices match this number." : "There are no outstanding client invoices."}</p>}
      {invoices?.map(row => {
        const balance = row.total_minor-row.paid_minor;
        return <details className="care-edit" key={row.number}>
          <summary>{invoiceNumber(row.number)} · {pkr(balance)} due · {careDate(row.due_date)}</summary>
          <form className="care-form" onSubmit={event => void perform("record-payment",{
            ...formValues(event),number:row.number,operation:crypto.randomUUID(),
          },"Client payment recorded.")}>
            <div className="fields-grid">
              <label>Amount received (PKR)<input type="number" name="amount" min="0.01" max={balance/100} step="0.01" required /></label>
              <label>Payment date<input type="date" name="date" defaultValue={today} max={today} required /></label>
              <label>Payment method<select name="method" required>{paymentMethods.map(method => <option key={method}>{method}</option>)}</select></label>
              <label>Payment reference<input name="reference" maxLength={120} /></label>
            </div>
            <button className="button button-primary" disabled={busy}>Record client payment</button>
          </form>
        </details>;
      })}
    </CareSection>
  </div>;
}

type History = { number:number; changed_at:string; editor:string; status:string; previous_status:string|null; detail:string; previous_detail:string|null };

export function FinanceHistory({ id, fields }: { id:string; fields:Field[] }) {
  const [rows,setRows] = useState<History[]>();
  const [error,setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    readAgency<{rows:History[]}>("finance-history",controller.signal,new URLSearchParams({ id })).then(result => setRows(result.rows))
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  },[id]);
  return <div className="care-stack">
    <Feedback error={error} />
    {!rows && !error && <p role="status">Loading changes…</p>}
    {rows?.length === 0 && <p>No recorded changes yet.</p>}
    {rows?.map(row => {
      const previous = row.previous_detail ? JSON.parse(row.previous_detail) as Record<string,string> : {};
      const detail = JSON.parse(row.detail) as Record<string,string>;
      return <div key={row.number}>
        <strong>{careDate(row.changed_at,true)} · {row.editor}</strong>
        <p>{row.previous_status && row.previous_status !== row.status ? `${row.previous_status} → ${row.status}` : row.status}</p>
        <ul>{fields.filter(field => (detail[field.key] || "") !== (previous[field.key] || "")).map(field =>
          <li key={field.key}>{field.label} · {previous[field.key] && `${previous[field.key]} → `}{detail[field.key] || "Cleared"}</li>)}</ul>
      </div>;
    })}
  </div>;
}

type Salary = { id:string; status:string; date:string; paidDate:string|null; gross:string; deductions:string; reference:string|null };
export function MySalary() {
  const [rows,setRows] = useState<Salary[]>();
  const [error,setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    readAgency<{rows:Salary[]}>("my-salary",controller.signal).then(result => setRows(result.rows))
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  },[]);
  if (!rows?.length && !error) return null;
  return <CareSection title="My salary records">
    <Feedback error={error} />
    {rows?.map(row => <div className="care-card-head" key={row.id}>
      <div><strong>Period ending {careDate(row.date)}</strong><p>{row.status}{row.paidDate && ` ${careDate(row.paidDate)}`}{row.reference && ` · ${row.reference}`}</p></div>
      <strong>{pkr(registerAmount(row.gross)-registerAmount(row.deductions))}</strong>
    </div>)}
  </CareSection>;
}
