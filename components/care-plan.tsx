"use client";

import { useRef,useState,type FormEvent } from "react";
import { Brand } from "@/components/brand";
import { AdminShift,ShiftTimes } from "@/components/care-shifts";
import { CareSection,Feedback,formValues,InvoiceRows,QuoteItems,StatusBadge,useCareAction,useCareResource,type CareActions } from "@/components/care-ui";
import { amountInput,careDate,careLocation,karachiInput,pkr,toMinor,visitAmount,visitLength,type AdminCarePlan,type CarePlan,type Quote } from "@/lib/care";
import { maxEquipmentQuantity,type AdminEquipmentRequestLine } from "@/lib/equipment";

type Plan = CarePlan | AdminCarePlan;
type QuoteDraft = { key:string; description:string; quantity:string; unit:string; amount:string };

function quoteDraft(plan: AdminCarePlan): QuoteDraft[] {
  if (plan.quote) return plan.quote.items.map((item,index) => ({
    key:String(index),description:item.description,quantity:String(item.quantity),unit:item.unit,amount:amountInput(item.amount_minor),
  }));
  if (plan.equipmentRequests.length) return plan.equipmentRequests.map(item => ({
    key:item.key,description:item.name,quantity:String(item.quantity * item.periods),
    unit:item.mode === "Rent" ? (item.billing_unit ? `item / ${item.billing_unit.toLowerCase()}` : "") : "item",
    amount:item.rate_minor === null ? "" : amountInput(item.rate_minor),
  }));
  return [{ key:"first",description:plan.request.service,quantity:"1",unit:plan.rate?.unit.toLowerCase() ?? "visit",amount:plan.rate ? amountInput(plan.rate.amount_minor) : "" }];
}

function QuoteEditor({ plan, actions, open }: { plan:AdminCarePlan; actions:CareActions; open:boolean }) {
  const quote = plan.quote;
  const activeInvoice = plan.invoices.some(invoice => !invoice.voided_at);
  const [items,setItems] = useState<QuoteDraft[]>(() => quoteDraft(plan));
  const [equipmentId,setEquipmentId] = useState("");
  const equipmentOptions = plan.equipment.flatMap(item => {
    const description = [item.name,item.model].filter(Boolean).join(" · ").slice(0,180);
    const buy = { id:`${item.id}:buy`,description,label:`${description} · Buy`,amount:item.saleAmount,unit:"item" };
    const rent = { id:`${item.id}:rent`,description,label:`${description} · Rent`,amount:item.rentalAmount,unit:item.rentalUnit ? `item / ${item.rentalUnit.toLowerCase()}` : "" };
    return item.offer === "Buy only" ? [buy] : item.offer === "Rent only" ? [rent] : [buy,rent];
  });
  const estimate = items.reduce((total,item) => total + (toMinor(item.amount) ?? 0) * (Number(item.quantity) || 0),0);
  if (activeInvoice || plan.request.status === "Closed") return null;
  function update(key:string, field:keyof Omit<QuoteDraft,"key">, value:string) {
    setItems(current => current.map(item => item.key === key ? { ...item,[field]:value } : item));
  }
  return <details className="care-edit" open={open || undefined}>
    <summary>{quote ? "Revise and share quote" : "Prepare a custom quote"}</summary>
    <form className="care-form" onSubmit={event => void actions.perform("share-quote",{ ...formValues(event), id:plan.request.id,revision:quote?.revision ?? 0,items },"Quote shared in the client’s care plan.")}>
      <p className="muted">{plan.request.service === "Medical Equipment" ? "Confirm current prices. Itemize any delivery, setup, deposit or pickup charges and state the rental and refund terms." : "Specify the billing unit and include any separately agreed supplies, rental or travel charges as line items."}</p>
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
      <div className="care-actions"><button type="button" className="button button-light" disabled={items.length >= 20} onClick={() => setItems(current => [...current,{ key:crypto.randomUUID(),description:"",quantity:"1",unit:"",amount:"" }])}>Add line item</button></div>
      {equipmentOptions.length > 0 && <div className="care-inline-form">
        <label>Equipment from inventory<select value={equipmentId} onChange={event => setEquipmentId(event.target.value)}>
          <option value="">Select equipment</option>{equipmentOptions.map(item => <option key={item.id} value={item.id}>{item.label}{item.amount === null ? "" : ` · ${pkr(item.amount)}`}</option>)}
        </select></label>
        <button type="button" className="button button-light" disabled={!equipmentId || items.length >= 20} onClick={() => {
          const item = equipmentOptions.find(entry => entry.id === equipmentId);
          if (!item) return;
          setItems(current => [...current,{ key:crypto.randomUUID(),description:item.description,quantity:"1",unit:item.unit,amount:item.amount === null ? "" : amountInput(item.amount) }]);
          setEquipmentId("");
        }}>Add equipment to quote</button>
      </div>}
      <label>Quote terms shown to the client<textarea name="note" maxLength={1400} placeholder="Include the service dates, what the fee covers and any agreed terms." defaultValue={quote?.note} /></label>
      <p className="care-total"><span>Quote total</span><strong>{pkr(estimate)}</strong></p>
      <button className="button button-primary" disabled={actions.busy}>Share quote with client</button>
    </form>
  </details>;
}

function EquipmentIssueForm({ plan,item,actions }: { plan:AdminCarePlan; item:AdminEquipmentRequestLine; actions:CareActions }) {
  if (item.issued_at) {
    return item.issued_mode === "Rent" && !item.returned_at ? <details className="care-edit">
      <summary>Record rental return</summary>
      <form className="care-form" onSubmit={event => {
        formValues(event);
        void actions.perform("return-equipment",{ id:plan.request.id,key:item.key },"Rental returned and stock updated.");
      }}>
        <p className="muted">Confirm that the returned units have been checked and are ready to go back into stock.</p>
        <label className="care-check"><input type="checkbox" required />Units checked and ready for stock</label>
        <button className="button button-primary" disabled={actions.busy}>Record checked return</button>
      </form>
    </details> : null;
  }
  if (plan.quote?.status !== "Accepted" || plan.request.status === "Closed") return null;
  if (!plan.equipment.length) return <p className="muted">Add available units to Equipment & inventory to record delivery.</p>;
  return <details className="care-edit">
    <summary>Record equipment delivered</summary>
    <form className="care-form" onSubmit={event => void actions.perform("issue-equipment",{ ...formValues(event),id:plan.request.id,key:item.key,revision:plan.quote?.revision },"Delivery recorded and stock updated.")}>
      <div className="fields-grid">
        <label>Inventory item<select name="inventory" required defaultValue={plan.equipment.some(entry => entry.id === item.inventory_id) ? item.inventory_id ?? "" : ""}>
          <option value="">Select from stock</option>{plan.equipment.map(entry => <option value={entry.id} key={entry.id}>{[entry.name,entry.model].filter(Boolean).join(" · ")}</option>)}
        </select></label>
        <label>Units delivered<input name="quantity" type="number" min={1} max={maxEquipmentQuantity} defaultValue={item.quantity} required /></label>
        <label>Agreed option<select name="mode" required defaultValue={item.mode === "Either" ? "" : item.mode}>
          <option value="">Choose the agreed option</option><option value="Rent">Rental</option><option value="Buy">Sale</option>
        </select></label>
      </div>
      <button className="button button-primary" disabled={actions.busy}>Save delivery and update stock</button>
    </form>
  </details>;
}

function EquipmentRequests({ plan,actions }: { plan:Plan; actions:CareActions }) {
  return <CareSection title="Requested equipment">
    {!plan.equipmentRequests.length && <p className="muted">This request has no catalogue selections. Refer to the family’s notes for the equipment they need.</p>}
    <div className="care-list">{plan.equipmentRequests.map((item,index) => {
      const adminItem = plan.role === "admin" ? plan.equipmentRequests[index] : undefined;
      const status = item.returned_at ? "Returned" : item.issued_at ? "Delivered" : "Requested";
      const preference = item.mode === "Either" ? "Rent or buy enquiry" : item.mode === "Rent" ? "Rental" : "Purchase";
      return <article className="care-shift" key={item.key}>
        <div className="care-card-head"><div><h3>{item.name}</h3><p>{preference} · {item.quantity} {item.quantity === 1 ? "unit" : "units"}
          {item.mode === "Rent" && item.billing_unit && ` · ${item.periods} ${item.billing_unit.toLowerCase()}${item.periods === 1 ? "" : "s"}`}</p></div>
          <StatusBadge value={status} /></div>
        {item.rate_minor !== null && <p>Estimate at request <strong>{pkr(item.rate_minor * item.quantity * item.periods)}</strong></p>}
        {item.issued_at && <p>{item.issued_name} · {item.issued_quantity} {item.issued_quantity === 1 ? "unit" : "units"} delivered {careDate(item.issued_at)}
          {item.returned_at && ` · Returned ${careDate(item.returned_at)}`}</p>}
        {plan.role === "admin" && adminItem && <EquipmentIssueForm plan={plan} item={adminItem} actions={actions} />}
      </article>;
    })}</div>
  </CareSection>;
}

function QuoteOutput({ quote }: { quote:Quote }) {
  const status = quote.response_method === "Cancelled by agency" ? "Cancelled" : quote.status;
  return <>
    <div className="application-meta"><StatusBadge value={status} /><span>Shared {careDate(quote.shared_at)}{quote.response_method && ` · ${quote.response_method}`}</span></div>
    {quote.visit && <dl className="record-details">
      <div><dt>Visit time</dt><dd><ShiftTimes start={quote.visit.starts_at} end={quote.visit.ends_at} /></dd></div>
      <div><dt>Duration and rate</dt><dd>{visitLength(quote.visit.minutes)} · {pkr(quote.visit.hourly_minor)}/hour</dd></div>
      <div><dt>Visit address</dt><dd>{quote.visit.address}</dd></div>
    </dl>}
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
      decision === "Accepted" ? quote.visit ? "Quote accepted. The visit is confirmed and the nurse can see it." : "Quote accepted." : "Quote declined.");
  }
  return <form className="care-form" onSubmit={submit}>
    {admin && <label className="care-check"><input type="checkbox" name="confirmed" required />I have confirmed the client’s decision for this total.</label>}
    <div className="care-actions">
      <button className="button button-light" value="Declined" disabled={actions.busy}>{admin ? "Record decline" : "Decline quote"}</button>
      <button className="button button-primary" value="Accepted" disabled={actions.busy}>{admin ? "Record acceptance" : `Accept ${pkr(quote.total_minor)} quote`}</button>
    </div>
  </form>;
}

function HourlyVisitForm({ plan, actions }: { plan:AdminCarePlan; actions:CareActions }) {
  const suggested = plan.rate?.unit === "Hour" ? amountInput(plan.rate.amount_minor) : "";
  const [minutes,setMinutes] = useState("60");
  const [clientRate,setClientRate] = useState(suggested);
  const [nurseRate,setNurseRate] = useState("");
  const operation = useRef<string|null>(null);
  const duration = Number(minutes);
  const validDuration = Number.isInteger(duration) && duration > 0 && duration <= 1440;
  const client = toMinor(clientRate);
  const staff = toMinor(nurseRate);
  return <CareSection title="Book an hourly visit">
    <p className="muted">Choose the nurse and start time. The visit is confirmed when the client accepts the quote.</p>
    {plan.nurses.length ? <form className="care-form" onSubmit={async event => {
      const form = event.currentTarget;
      operation.current ??= crypto.randomUUID();
      if (await actions.perform("offer-hourly-visit",{ ...formValues(event),id:plan.request.id,operation:operation.current,revision:plan.quote?.revision ?? 0 },"Visit quote shared. The nurse’s time is held until the client responds.")) {
        operation.current = null;
        form.reset();
      }
    }}>
      <div className="fields-grid">
        <label>Assigned nurse<select name="staff" required defaultValue=""><option value="" disabled>Select a nurse</option>
          {plan.nurses.map(nurse => <option key={nurse.id} value={nurse.id}>{nurse.name} · {nurse.email}</option>)}
        </select></label>
        <label>Visit start (Karachi)<input type="datetime-local" name="starts" required /></label>
        <label>Duration (minutes)<input name="minutes" type="number" min={1} max={1440} step={1} required value={minutes} onChange={event => setMinutes(event.target.value)} /></label>
      </div>
      <label>Visit address<input name="address" required maxLength={320} defaultValue={plan.request.care_address} placeholder="House or building, street and area" /></label>
      <div className="visit-rate-grid">
        <div><label>Client fee per hour (PKR)<input name="clientRate" inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,2})?" required value={clientRate} onChange={event => setClientRate(event.target.value)} /></label>
          <p>Client visit total <strong>{validDuration && client !== null ? pkr(visitAmount(client,duration)) : "—"}</strong></p></div>
        <div><label>Nurse pay per hour (PKR)<input name="nurseRate" inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,2})?" required value={nurseRate} onChange={event => setNurseRate(event.target.value)} /></label>
          <p>Nurse visit pay <strong>{validDuration && staff !== null ? pkr(visitAmount(staff,duration)) : "—"}</strong></p></div>
      </div>
      <label>Notes shown to the client (optional)<textarea name="note" maxLength={1400} /></label>
      <label>Private handover for the assigned nurse (optional)<textarea name="instructions" maxLength={1500} /></label>
      {plan.quote?.status === "Shared" && <p className="muted">Sharing this booking replaces the previous unaccepted quote.</p>}
      <button className="button button-primary" disabled={actions.busy}>Share visit quote</button>
    </form> : <p className="muted">Approve a nurse in Nurse applications to begin booking visits.</p>}
  </CareSection>;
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
      <label>Visit address<input name="address" required maxLength={320} defaultValue={plan.request.care_address} /></label>
      <label>Instructions for the assigned nurse<textarea name="instructions" maxLength={1500} placeholder="Share the access or handover information this nurse needs." /></label>
      <button className="button button-primary" disabled={actions.busy}>Assign shift</button>
    </form> : <p className="muted">Approve a nurse in Nurse applications to begin scheduling.</p>}
  </details>;
}

export function CarePlanWorkspace({ initial }: { initial:Plan }) {
  const { data,error,reload } = useCareResource<Plan>("plan","&id="+encodeURIComponent(initial.request.id),initial);
  const plan = data ?? initial;
  const actions = useCareAction(reload);
  const hourly = plan.role === "admin" && plan.shifts.some(shift => shift.status !== "Cancelled" && shift.booking_phase !== null);
  const hasAddress = Boolean(plan.request.care_address.trim());
  const equipmentOnly = plan.request.service === "Medical Equipment";
  const canOfferVisit = plan.role === "admin" && hasAddress && ["New","Contacted","Scheduled"].includes(plan.request.status) &&
    plan.request.service !== "Medical Equipment" && !plan.shifts.some(shift => shift.status !== "Cancelled") && plan.quote?.status !== "Accepted" && !plan.invoices.some(invoice => !invoice.voided_at);
  return <div className="portal-shell">
    <header className="portal-header"><Brand /><a className="button button-light" href={plan.role === "admin" ? "/portal/admin" : "/portal/family"}>{plan.role === "admin" ? "Admin portal" : "Family portal"}</a></header>
    <main className="wrap care-workspace">
      <div className="portal-heading"><div><p className="eyebrow">CARE PLAN · {plan.request.id.slice(0,8).toUpperCase()}</p><h1>{plan.request.service}</h1><p>{[plan.request.area,plan.request.city,plan.request.timing].filter(Boolean).join(" · ")}</p></div><div className="care-actions">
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
      <CareSection title="Family intake and visit location">
        <dl className="record-details">
          <div><dt>Requested by</dt><dd>{plan.request.name}</dd></div>
          {plan.request.patient_name && <div><dt>Person receiving care</dt><dd>{plan.request.patient_name}</dd></div>}
          {plan.request.relationship && <div><dt>Requester’s relationship</dt><dd>{plan.request.relationship}</dd></div>}
          <div><dt>Area and city</dt><dd>{careLocation(null,plan.request.area,plan.request.city)}</dd></div>
          {hasAddress && <div><dt>Visit or delivery address</dt><dd>{plan.request.care_address}</dd></div>}
          {plan.request.care_landmark && <div><dt>Landmark or directions</dt><dd>{plan.request.care_landmark}</dd></div>}
        </dl>
        {plan.request.care_needs && <p className="care-note"><strong>Support requested</strong><br />{plan.request.care_needs}</p>}
        {!hasAddress && (plan.role === "admin" && plan.request.status !== "Closed" ? <form className="care-form" onSubmit={event =>
          void actions.perform("complete-visit-address",{ ...formValues(event),id:plan.request.id },"Visit address saved.")}>
          <p className="muted">Confirm the full address with the family before preparing a quote or scheduling care.</p>
          <div className="fields-grid">
            <label>Street, house or flat<input name="address" required maxLength={320} defaultValue={plan.quote?.visit?.address ?? ""} /></label>
            <label>City or district<input name="city" required maxLength={100} defaultValue={plan.request.city || "Karachi"} /></label>
          </div>
          <label>Landmark or directions (optional)<input name="landmark" maxLength={220} /></label>
          <button className="button button-primary" disabled={actions.busy}>Save visit address</button>
        </form> : plan.role === "client" && <p className="muted">Your coordinator will contact you to confirm the full address.</p>)}
      </CareSection>
      {equipmentOnly && <EquipmentRequests plan={plan} actions={actions} />}
      {plan.role === "admin" && canOfferVisit && <HourlyVisitForm plan={plan} actions={actions} />}
      <CareSection title={equipmentOnly ? "Equipment quote" : plan.quote?.visit ? "Visit quote" : "Care quote"}>
        {plan.quote ? <QuoteOutput quote={plan.quote} /> : <p className="muted">{plan.role === "admin" ? "Share the service fees and terms with the client before billing." : "Your coordinator will share an itemized quote here."}</p>}
        <QuoteResponse plan={plan} actions={actions} />
        {plan.role === "admin" && hasAddress && !hourly && <QuoteEditor key={plan.quote?.revision ?? 0} plan={plan} actions={actions} open={!canOfferVisit && !plan.quote} />}
      </CareSection>
      {(!equipmentOnly || plan.shifts.length > 0) && <CareSection title="Assigned nurses and shifts">
        {plan.role === "admin" ? <>
          {plan.shifts.filter(shift => shift.status === "Scheduled" && shift.attendance_status === "Not sent" && shift.booking_phase !== "Awaiting quote").length > 1 &&
            <button className="button button-light care-filter" disabled={actions.busy} onClick={() => void actions.perform("send-request-attendance",{ id:plan.request.id },"Attendance sent for all unsent shifts on this care plan.")}>Send all unsent attendance</button>}
          {plan.shifts.length > 0 && <div className="care-list">{plan.shifts.map(shift => <AdminShift shift={shift} actions={actions} key={shift.id} />)}</div>}
          {hasAddress && !hourly && <AssignShiftForm plan={plan} actions={actions} />}
        </> : (plan.shifts.length ? <div className="care-list">{plan.shifts.map(shift => <article className="care-shift" key={shift.id}>
          <div className="care-card-head"><div><h3>{shift.nurse_name} · {shift.qualification}</h3><p><ShiftTimes start={shift.starts_at} end={shift.ends_at} />{shift.visit_minutes && ` · ${visitLength(shift.visit_minutes)}`}</p></div><StatusBadge value={shift.status} /></div>
          {shift.verified_in && shift.verified_out && <p>Verified attendance <ShiftTimes start={shift.verified_in} end={shift.verified_out} /></p>}
        </article>)}</div> : <p className="muted">Your coordinator will confirm the nurse and shift here.</p>)}
      </CareSection>}
      <CareSection title="Invoices">
        <InvoiceRows rows={plan.invoices} />
        {plan.role === "admin" && plan.quote?.visit && plan.quote.status === "Shared" && <p className="muted">Issue the client invoice after the visit quote is accepted.</p>}
        {plan.role === "admin" && hasAddress && plan.quote?.status === "Accepted" && !plan.invoices.some(invoice => !invoice.voided_at) &&
          <details className="care-edit" key={plan.quote.revision}><summary>Fill and issue client invoice</summary>
            <form className="care-form" onSubmit={event => void actions.perform("issue-invoice",{ ...formValues(event),id:plan.request.id,revision:plan.quote?.revision },"Invoice issued. Open its invoice number to download the PDF.")}>
              <p>Invoice charges come from the accepted quote. Confirm the billing details before issuing.</p>
              <div className="fields-grid">
                <label>Bill to<input name="billedTo" defaultValue={plan.request.name} maxLength={180} required /></label>
                <label>Payment due date<input type="date" name="dueDate" min={karachiInput(new Date().toISOString()).slice(0,10)} required /></label>
                <label className="full">Billing address<textarea name="billingAddress" defaultValue={careLocation(plan.request.care_address,plan.request.area,plan.request.city)} maxLength={420} required /></label>
                <label className="full">Customer reference (optional)<input name="billingReference" maxLength={120} /></label>
                <label className="full">Invoice notes or payment instructions (optional)<textarea name="invoiceNote" defaultValue={plan.quote.note} maxLength={1400} /></label>
              </div>
              <button className="button button-primary" disabled={actions.busy}>Issue client invoice</button>
            </form>
          </details>}
      </CareSection>
    </main>
  </div>;
}
