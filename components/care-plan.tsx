"use client";

import { useRef,useState,type FormEvent } from "react";
import { Brand } from "@/components/brand";
import { AdminShift,ShiftTimes } from "@/components/care-shifts";
import { CareSection,Feedback,formValues,InvoiceRows,QuoteItems,StatusBadge,useCareAction,useCareResource,type CareActions } from "@/components/care-ui";
import { amountInput,careDate,pkr,toMinor,type AdminCarePlan,type CarePlan,type Quote } from "@/lib/care";

type Plan = CarePlan | AdminCarePlan;
type QuoteDraft = { key:string; description:string; quantity:string; unit:string; amount:string };

function QuoteEditor({ plan, actions }: { plan:AdminCarePlan; actions:CareActions }) {
  const quote = plan.quote;
  const activeInvoice = plan.invoices.some(invoice => !invoice.voided_at);
  const [items,setItems] = useState<QuoteDraft[]>(() => quote?.items.map((item,index) => ({
    key:String(index),description:item.description,quantity:String(item.quantity),unit:item.unit,amount:amountInput(item.amount_minor),
  })) ?? [{ key:"first", description:plan.request.service, quantity:"1", unit:plan.rate?.unit.toLowerCase() ?? "visit", amount:plan.rate ? amountInput(plan.rate.amount_minor) : "" }]);
  const estimate = items.reduce((total,item) => total + (toMinor(item.amount) ?? 0) * (Number(item.quantity) || 0),0);
  if (activeInvoice || plan.request.status === "Closed") return null;
  function update(key:string, field:keyof Omit<QuoteDraft,"key">, value:string) {
    setItems(current => current.map(item => item.key === key ? { ...item,[field]:value } : item));
  }
  return <details className="care-edit" open={!quote || undefined}>
    <summary>{quote ? "Revise and share quote" : "Prepare client quote"}</summary>
    <form className="care-form" onSubmit={event => void actions.perform("share-quote",{ ...formValues(event), id:plan.request.id,revision:quote?.revision ?? 0,items },"Quote shared in the client’s care plan.")}>
      <p className="muted">Specify the billing unit and include any separately agreed supplies, rental or travel charges as line items.</p>
      {items.map((item,index) => <fieldset className="care-quote-line" key={item.key}>
        <legend>Line item {index+1}</legend>
        <label>Description<input value={item.description} required maxLength={180} onChange={event => update(item.key,"description",event.target.value)} /></label>
        <div className="care-line-inputs">
          <label>Quantity<input value={item.quantity} type="number" required min={1} max={1000} onChange={event => update(item.key,"quantity",event.target.value)} /></label>
          <label>Billing unit<input value={item.unit} required maxLength={35} placeholder="e.g. 12-hour shift" onChange={event => update(item.key,"unit",event.target.value)} /></label>
          <label>Unit fee (PKR)<input value={item.amount} required inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,2})?" onChange={event => update(item.key,"amount",event.target.value)} /></label>
        </div>
        {items.length > 1 && <button type="button" className="text-link inline-button" onClick={() => setItems(current => current.filter(entry => entry.key !== item.key))}>Remove line {index+1}</button>}
      </fieldset>)}
      <button type="button" className="button button-light" disabled={items.length >= 20} onClick={() => setItems(current => [...current,{ key:crypto.randomUUID(),description:"",quantity:"1",unit:"",amount:"" }])}>Add line item</button>
      <label>Quote terms shown to the client<textarea name="note" maxLength={1400} placeholder="Include the service dates, what the fee covers and any agreed terms." defaultValue={quote?.note} /></label>
      <p className="care-total"><span>Quote total</span><strong>{pkr(estimate)}</strong></p>
      <button className="button button-primary" disabled={actions.busy}>Share quote with client</button>
    </form>
  </details>;
}

function QuoteOutput({ quote }: { quote:Quote }) {
  return <>
    <div className="application-meta"><StatusBadge value={quote.status} /><span>Shared {careDate(quote.shared_at)}{quote.response_method && ` · ${quote.response_method}`}</span></div>
    <QuoteItems items={quote.items} total={quote.total_minor} />
    {quote.note && <p className="care-note">{quote.note}</p>}
  </>;
}

function QuoteResponse({ plan, actions }: { plan:Plan; actions:CareActions }) {
  if (!plan.quote || plan.quote.status !== "Shared" || plan.request.status === "Closed") return null;
  const quote = plan.quote;
  const admin = plan.role === "admin";
  function submit(event:FormEvent<HTMLFormElement>) {
    const fields = formValues(event);
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const decision = submitter?.value;
    if (decision !== "Accepted" && decision !== "Declined") return;
    void actions.perform("quote-response",{ id:plan.request.id,revision:quote.revision,status:decision,confirmed:fields.confirmed === "on" },
      decision === "Accepted" ? "Quote accepted." : "Quote declined.");
  }
  return <form className="care-form" onSubmit={submit}>
    {admin && <label className="care-check"><input type="checkbox" name="confirmed" required />I have confirmed the client’s decision for this total.</label>}
    <div className="care-actions">
      <button className="button button-light" value="Declined" disabled={actions.busy}>{admin ? "Record decline" : "Decline quote"}</button>
      <button className="button button-primary" value="Accepted" disabled={actions.busy}>{admin ? "Record acceptance" : `Accept ${pkr(quote.total_minor)} quote`}</button>
    </div>
  </form>;
}

function AssignShiftForm({ plan, actions }: { plan:AdminCarePlan; actions:CareActions }) {
  const operation = useRef<string | null>(null);
  if (plan.request.status === "Closed") return null;
  return <details className="care-edit">
    <summary>Assign nurse to this request</summary>
    {plan.nurses.length ? <form className="care-form" onSubmit={async event => {
      const form = event.currentTarget;
      operation.current ??= crypto.randomUUID();
      if (await actions.perform("assign-shift",{ ...formValues(event), id:plan.request.id,operation:operation.current },"Shift added to the nurse and client portals.")) {
        form.reset();
        operation.current = null;
      }
    }}>
      <label>Staff account<select name="staff" required defaultValue=""><option value="" disabled>Select a nurse</option>
        {plan.nurses.map(nurse => <option key={nurse.id} value={nurse.id}>{nurse.name} · {nurse.email}</option>)}
      </select></label>
      <div className="fields-grid">
        <label>Shift start (Karachi)<input type="datetime-local" name="starts" required /></label>
        <label>Shift end (Karachi)<input type="datetime-local" name="ends" required /></label>
        <label>Nurse pay for this shift (PKR)<input name="pay" inputMode="decimal" required pattern="[0-9]+(\.[0-9]{1,2})?" /></label>
        <label>Consecutive shifts (one per day)<input name="days" type="number" defaultValue={1} min={1} max={31} step={1} required /></label>
      </div>
      <label>Instructions for the assigned nurse<textarea name="instructions" maxLength={1500} placeholder="Share the access or handover information this nurse needs." /></label>
      <button className="button button-primary" disabled={actions.busy}>Assign shift</button>
    </form> : <p className="muted">Approve a nurse in Nurse applications to begin scheduling.</p>}
  </details>;
}

export function CarePlanWorkspace({ initial }: { initial:Plan }) {
  const { data,error,reload } = useCareResource<Plan>("plan","&id="+encodeURIComponent(initial.request.id),initial);
  const plan = data ?? initial;
  const actions = useCareAction(reload);
  return <div className="portal-shell">
    <header className="portal-header"><Brand /><a className="button button-light" href="/portal">Care portal</a></header>
    <main className="wrap care-workspace">
      <div className="portal-heading"><div><p className="eyebrow">CARE PLAN · {plan.request.id.slice(0,8).toUpperCase()}</p><h1>{plan.request.service}</h1><p>{plan.request.area} · {plan.request.timing}</p></div><div className="care-actions">
        <StatusBadge value={plan.request.status} />{plan.role === "client" && <a className="button button-light" href="tel:+923092505351">Contact care team</a>}
      </div></div>
      <Feedback error={error || actions.error} message={actions.message} />
      {plan.role === "admin" && <CareSection title="Client account">
        <p>{plan.request.name} · <a className="text-link" href={`tel:${plan.request.phone}`}>{plan.request.phone}</a>{plan.request.account_email && ` · ${plan.request.account_email}`}</p>
        {!plan.request.account_id && <details className="care-edit">
          <summary>Link this guest request to a client</summary>
          <form className="care-form" onSubmit={event => {
            const fields = formValues(event);
            void actions.perform("link-client",{ id:plan.request.id,email:fields.email,confirmed:fields.confirmed === "on" },"Request linked to the client portal.");
          }}>
            <p className="muted">After the client signs in, confirm their identity before sharing this request, quotes and invoices with their account.</p>
            <label>Client portal email<input type="email" name="email" required maxLength={180} /></label>
            <label className="care-check"><input type="checkbox" name="confirmed" required />I confirmed that this account belongs to the requester.</label>
            <button className="button button-primary" disabled={actions.busy}>Link client account</button>
          </form>
        </details>}
      </CareSection>}
      <CareSection title="Care quote">
        {plan.quote ? <QuoteOutput quote={plan.quote} /> : <p className="muted">{plan.role === "admin" ? "Share the service fees and terms with the client before billing." : "Your coordinator will share an itemized quote here."}</p>}
        <QuoteResponse plan={plan} actions={actions} />
        {plan.role === "admin" && <QuoteEditor key={plan.quote?.revision ?? 0} plan={plan} actions={actions} />}
      </CareSection>
      <CareSection title="Assigned nurses and shifts">
        {plan.role === "admin" ? <>
          {plan.shifts.filter(shift => shift.status === "Scheduled" && shift.attendance_status === "Not sent").length > 1 &&
            <button className="button button-light care-filter" disabled={actions.busy} onClick={() => void actions.perform("send-request-attendance",{ id:plan.request.id },"Attendance sent for all unsent shifts on this care plan.")}>Send all unsent attendance</button>}
          {plan.shifts.length > 0 && <div className="care-list">{plan.shifts.map(shift => <AdminShift shift={shift} actions={actions} key={shift.id} />)}</div>}
          <AssignShiftForm plan={plan} actions={actions} />
        </> : (plan.shifts.length ? <div className="care-list">{plan.shifts.map(shift => <article className="care-shift" key={shift.id}>
          <div className="care-card-head"><div><h3>{shift.nurse_name} · {shift.qualification}</h3><p><ShiftTimes start={shift.starts_at} end={shift.ends_at} /></p></div><StatusBadge value={shift.status} /></div>
          {shift.verified_in && shift.verified_out && <p>Verified attendance <ShiftTimes start={shift.verified_in} end={shift.verified_out} /></p>}
        </article>)}</div> : <p className="muted">Your coordinator will confirm the nurse and shift here.</p>)}
      </CareSection>
      <CareSection title="Invoices">
        <InvoiceRows rows={plan.invoices} />
        {plan.role === "admin" && plan.quote?.status === "Accepted" && !plan.invoices.some(invoice => !invoice.voided_at) && <form className="care-inline-form" onSubmit={event => void actions.perform("issue-invoice",{ ...formValues(event),id:plan.request.id,revision:plan.quote?.revision },"Invoice issued from the accepted quote.")}>
          <label>Payment due date<input type="date" name="dueDate" required /></label>
          <button className="button button-primary" disabled={actions.busy}>Issue invoice</button>
        </form>}
      </CareSection>
    </main>
  </div>;
}
