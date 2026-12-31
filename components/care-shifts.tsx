"use client";

import { MapPin, Phone } from "lucide-react";
import { useEffect, useState } from "react";
import { readAgency } from "@/lib/agency-client";
import { VisitUpdates } from "@/components/staff-work";
import { careDate, careLocation, careTime, karachiInput, pkr, visitAmount, visitLength, workedMinutes, type AttendanceRow, type NurseShift, type PrivateShift } from "@/lib/care";
import { CareSection, Feedback, formValues, StatusBadge, useCareAction, useCareResource, type CareActions } from "@/components/care-ui";

export function ShiftTimes({ start, end }: { start: string; end: string }) {
  const first = karachiInput(start);
  const last = karachiInput(end);
  return <span>{careDate(start,true)} to {first.slice(0,10) === last.slice(0,10) ? careTime(end) : careDate(end,true)}</span>;
}

function PaySummary({ shift }: { shift: PrivateShift }) {
  const duration = workedMinutes(shift.check_in_at,shift.check_out_at);
  const estimated = shift.attendance_status !== "Approved" && shift.nurse_rate_minor !== null;
  const pay = estimated && duration ? visitAmount(shift.nurse_rate_minor ?? 0,duration) : shift.pay_minor;
  return <div className="shift-pay">
    <span>{estimated ? "Estimated shift pay" : "Shift pay"}</span><strong>{pkr(pay)}</strong>
    {shift.nurse_rate_minor !== null && <small>{pkr(shift.nurse_rate_minor)}/hour</small>}
    {shift.paid_at ? <small>Paid {careDate(shift.paid_at)}{shift.pay_reference && ` · ${shift.pay_reference}`}</small>
      : shift.status === "Cancelled" ? <small>Shift cancelled</small>
      : shift.attendance_status === "Approved" ? <small>{shift.pay_minor ? "Payment due" : "No payment due"}</small> : <small>Pending attendance approval</small>}
  </div>;
}

function TimeRecord({ shift }: { shift: PrivateShift }) {
  const duration = workedMinutes(shift.check_in_at,shift.check_out_at);
  return <div className="shift-time-record">
    {shift.check_in_at && <p><strong>Check-in</strong> {careDate(shift.check_in_at,true)}</p>}
    {shift.check_out_at && <p><strong>Check-out</strong> {careDate(shift.check_out_at,true)}</p>}
    {duration !== null && <p><strong>Time worked</strong> {visitLength(duration)}</p>}
    {shift.attendance_method && <p>{shift.attendance_method}</p>}
    {shift.nurse_invoice_at && <p><strong>Invoice submitted</strong> {careDate(shift.nurse_invoice_at,true)}{shift.nurse_invoice_reference && ` · ${shift.nurse_invoice_reference}`}</p>}
    {shift.visit_summary && <p><strong>Visit summary</strong> {shift.visit_summary}</p>}
    {shift.staff_note && <p><strong>Staff note</strong> {shift.staff_note}</p>}
    {shift.review_note && <p><strong>Review note</strong> {shift.review_note}</p>}
  </div>;
}

export function AdminShift({ shift, actions, context }: { shift: PrivateShift & { staff_name:string }; actions: CareActions; context?: string }) {
  const { busy, perform } = actions;
  const current = shift.status === "Scheduled";
  const attendance = shift.attendance_status;
  const awaiting = shift.booking_phase === "Awaiting quote";
  const label = current ? awaiting ? "Awaiting client acceptance" : shift.booking_phase === "Confirmed" && attendance === "Not sent" ? "Confirmed visit" : attendance : shift.status;
  return <article className="care-shift">
    <div className="care-card-head"><div><h3>{shift.staff_name}{shift.qualification !== "Nursing staff" && ` · ${shift.qualification}`}</h3>
      {context && <p>{context}</p>}<p><ShiftTimes start={shift.starts_at} end={shift.ends_at} />{shift.visit_minutes && ` · ${visitLength(shift.visit_minutes)}`}</p></div><StatusBadge value={label} /></div>
    <PaySummary shift={shift} />
    {shift.visit_address && <p><strong>Visit address</strong> {shift.visit_address}</p>}
    <TimeRecord shift={shift} />
    {shift.instructions && <p className="muted"><strong>Nurse instructions</strong> {shift.instructions}</p>}
    <VisitUpdates shift={shift.id} editable={false} />
    {current && (attendance === "Not sent" || attendance === "Sent") && <div className="care-actions">
      {!awaiting && attendance === "Not sent" && <button type="button" disabled={busy} className="button button-primary" onClick={() => void perform("send-attendance",{ id: shift.id },"Attendance was sent to the nurse’s portal.")}>Send attendance</button>}
      <button type="button" disabled={busy} className="button button-light" onClick={() => void perform("cancel-shift",{ id: shift.id },"Shift cancelled.")}>{shift.booking_phase ? "Cancel visit" : "Cancel shift"}</button>
    </div>}
    {attendance === "Submitted" && <form className="care-form" onSubmit={event => {
      const fields = formValues(event);
      const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      const decision = button?.value === "approve" ? "approve-attendance" : "return-attendance";
      void perform(decision,{ ...fields,id:shift.id,observedStart:shift.check_in_at,observedEnd:shift.check_out_at,observedInvoice:shift.nurse_invoice_at },decision === "approve-attendance" ? "Visit and nurse invoice approved." : "Visit returned to the nurse for correction.");
    }}>
      <label>Review note<input name="note" maxLength={1000} placeholder="Required when returning a submission" /></label>
      <div className="care-actions"><button className="button button-light" disabled={busy} value="return">Return for correction</button><button className="button button-primary" disabled={busy} value="approve">Approve visit and pay</button></div>
    </form>}
    {attendance === "Approved" && !shift.paid_at && shift.pay_minor > 0 && <details className="care-edit">
      <summary>Record nurse payment</summary>
      <form className="care-form" onSubmit={event => void perform("record-payout",{ ...formValues(event),id:shift.id },"Nurse payment recorded.")}>
        <p className="muted">Record the completed payment of {pkr(shift.pay_minor)} to this nurse.</p>
        <div className="fields-grid">
          <label>Paid date<input type="date" name="date" required /></label>
          <label>Payment reference (optional)<input name="reference" maxLength={120} /></label>
        </div>
        <button className="button button-primary" disabled={busy}>Save payment record</button>
      </form>
    </details>}
    {attendance === "Approved" && <a className="text-link" href={`/portal/nurse-pay/${shift.id}`}>View nurse payment statement</a>}
  </article>;
}

function NurseInvoiceFields({ shift }: { shift: NurseShift }) {
  return <>
    <label>Visit summary<textarea name="summary" required maxLength={1500} defaultValue={shift.visit_summary} placeholder="Summarize the work completed and any handover needed." /></label>
    <label>Your invoice reference (optional)<input name="reference" maxLength={100} defaultValue={shift.nurse_invoice_reference} /></label>
  </>;
}

function NurseShiftActions({ shift, actions }: { shift: NurseShift; actions: CareActions }) {
  const attendance = shift.attendance_status;
  if (shift.status !== "Scheduled") return null;
  if (attendance === "Not sent") return <p className="muted">The coordinator will send the attendance check-in.</p>;
  if (attendance === "Submitted") return <p className="muted">Your visit and invoice are awaiting review.</p>;
  return <>
    <div className="care-actions">
      {attendance === "Sent" && <button type="button" className="button button-primary" disabled={actions.busy} onClick={() => void actions.perform("clock-in",{ id:shift.id },"Check-in recorded.")}>Check in</button>}
    </div>
    {attendance === "Checked in" && <details className="care-edit">
      <summary>Finish visit and submit invoice</summary>
      <form className="care-form" onSubmit={event => void actions.perform("clock-out",{ ...formValues(event),id:shift.id },"Check-out recorded and invoice submitted for review.")}>
        <NurseInvoiceFields shift={shift} />
        <button className="button button-primary" disabled={actions.busy}>Check out and submit invoice</button>
      </form>
    </details>}
    <details className="care-edit" open={attendance === "Returned" || undefined}>
      <summary>{attendance === "Returned" ? "Correct and resubmit invoice" : "Enter actual times manually"}</summary>
      <form className="care-form" onSubmit={event => void actions.perform("actual-times",{ ...formValues(event),id:shift.id },"Times and invoice submitted for review.")}>
        <div className="fields-grid">
          <label>Actual check-in (Karachi)<input type="datetime-local" name="starts" required defaultValue={shift.check_in_at ? karachiInput(shift.check_in_at) : undefined} /></label>
          <label>Actual check-out (Karachi)<input type="datetime-local" name="ends" required defaultValue={shift.check_out_at ? karachiInput(shift.check_out_at) : undefined} /></label>
        </div>
        <label>Reason for entering times manually<textarea name="note" required maxLength={1000} defaultValue={shift.staff_note} /></label>
        <NurseInvoiceFields shift={shift} />
        <button className="button button-primary" disabled={actions.busy}>Submit visit invoice</button>
      </form>
    </details>
  </>;
}

function NurseVisitCard({ shift, actions }: { shift:NurseShift; actions:CareActions }) {
  const visit = careLocation(shift.visit_address,shift.area,shift.city);
  const title = shift.patient_name || shift.family_name || shift.service;
  const status = shift.status === "Scheduled" ? shift.attendance_status : shift.status;
  const showAddress = shift.status === "Scheduled" || shift.visit_address;
  return <article className="care-shift nurse-visit-card">
    <div className="care-card-head"><div><h3>{title}</h3><p>{title !== shift.service && `${shift.service} · `}<ShiftTimes start={shift.starts_at} end={shift.ends_at} /></p></div>
      <StatusBadge value={status === "Not sent" ? "Scheduled" : status} />
    </div>
    {shift.status !== "Cancelled" && <div className="nurse-visit-details">
      <dl className="record-details">
        {shift.family_name && <div><dt>Family contact</dt><dd>{shift.family_name}{shift.contact_phone && <> · <a className="text-link" href={`tel:${shift.contact_phone}`}>{shift.contact_phone}</a></>}</dd></div>}
        {showAddress && <div><dt>Visit address</dt><dd>{shift.visit_address ? visit : "Ask the care coordinator for the full address."}</dd></div>}
        {shift.landmark && <div><dt>Landmark or directions</dt><dd>{shift.landmark}</dd></div>}
      </dl>
      {shift.status === "Scheduled" && (shift.visit_address || shift.contact_phone) && <div className="care-actions">
        {shift.visit_address && <a className="button button-light" rel="noreferrer" target="_blank" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(visit)}`}><MapPin size={16} aria-hidden /> Open in Maps</a>}
        {shift.contact_phone && <a className="button button-light" href={`tel:${shift.contact_phone}`}><Phone size={16} aria-hidden /> Call family</a>}
      </div>}
      {shift.care_needs && <p className="care-note"><strong>Support requested</strong><br />{shift.care_needs}</p>}
      {shift.instructions && <p className="care-note"><strong>Coordinator instructions</strong><br />{shift.instructions}</p>}
    </div>}
    <TimeRecord shift={shift} />
    <PaySummary shift={shift} />
    <NurseShiftActions shift={shift} actions={actions} />
    {shift.status !== "Cancelled" && <VisitUpdates shift={shift.id} editable />}
    {shift.attendance_status === "Approved" && <a className="text-link" href={`/portal/nurse-pay/${shift.id}`}>View my pay statement</a>}
  </article>;
}

export function StaffCareShifts({ earnings = false }: { earnings?:boolean }) {
  const { data,error,reload } = useCareResource<{ rows:NurseShift[]; employmentStart:string | null }>("my-shifts");
  const actions = useCareAction(reload);
  const due = data?.rows.reduce((sum,shift) => sum + (shift.attendance_status === "Approved" && !shift.paid_at ? shift.pay_minor : 0), 0);
  const paid = data?.rows.reduce((sum,shift) => sum + (shift.paid_at ? shift.pay_minor : 0), 0);
  const recordedMinutes = data?.rows.reduce((total,shift) => total + (workedMinutes(shift.check_in_at,shift.check_out_at) ?? 0),0) ?? 0;
  const approvedMinutes = data?.rows.reduce((total,shift) => total + (workedMinutes(shift.verified_in,shift.verified_out) ?? 0),0) ?? 0;
  const firstShift = data?.rows.reduce<string | null>((earliest,shift) =>
    shift.check_in_at && (!earliest || shift.check_in_at < earliest) ? shift.check_in_at : earliest,null);
  const active = data?.rows.filter(shift => shift.status === "Scheduled" && (shift.attendance_status === "Not sent" || shift.attendance_status === "Sent" || shift.attendance_status === "Checked in")) ?? [];
  const history = data?.rows.filter(shift => !active.includes(shift)).sort((first,last) => last.starts_at.localeCompare(first.starts_at)) ?? [];
  const invoiced = history.filter(shift => shift.nurse_invoice_at || shift.attendance_status === "Approved" || shift.attendance_status === "Submitted" || shift.attendance_status === "Returned");
  return <div className="care-stack">
    <Feedback error={error || actions.error} message={actions.message} />
    {!data && !error && <p className="loading" role="status">Loading assigned shifts…</p>}
    {data && <>
      <dl className="portal-stat-strip">
        {earnings ? <>
          <div><dt>Approved pay due</dt><dd>{pkr(due ?? 0)}</dd></div>
          <div><dt>Recorded payments</dt><dd>{pkr(paid ?? 0)}</dd></div>
          <div><dt>Approved time</dt><dd>{visitLength(approvedMinutes)}</dd></div>
        </> : <>
          <div><dt>Scheduled visits</dt><dd>{active.length}</dd></div>
          <div><dt>Total time worked</dt><dd>{visitLength(recordedMinutes)}</dd></div>
          <div><dt>Approved time</dt><dd>{visitLength(approvedMinutes)}</dd></div>
          {(data.employmentStart || firstShift) && <div><dt>{data.employmentStart ? "Agency start date" : "First visit check-in"}</dt>
            <dd>{data.employmentStart ? careDate(data.employmentStart) : firstShift && careDate(firstShift,true)}</dd></div>}
        </>}
      </dl>
      {earnings ? <CareSection title="Visit invoices and pay statements">
        {invoiced.length ? <div className="care-list">{invoiced.map(shift => <article className="care-shift" key={shift.id}>
          <div className="care-card-head"><div><h3>{shift.patient_name || shift.family_name || shift.service}</h3>
            <p>{shift.service} · {careDate(shift.starts_at,true)}</p></div><StatusBadge value={shift.paid_at ? "Paid" : shift.attendance_status} /></div>
          <PaySummary shift={shift} /><TimeRecord shift={shift} />
          {shift.attendance_status === "Approved" && <a className="text-link" href={`/portal/nurse-pay/${shift.id}`}>View my pay statement</a>}
          {shift.attendance_status === "Returned" && <a className="text-link" href="/portal/nurse">Open assignments to correct invoice</a>}
        </article>)}</div> : <p className="muted">Your visit invoices will appear after you submit them.</p>}
      </CareSection> : <>
        <CareSection title="Scheduled visits">
          {active.length ? <div className="care-list">{active.map(shift => <NurseVisitCard shift={shift} actions={actions} key={shift.id} />)}</div>
            : <p className="muted">New assignments from the agency will appear here.</p>}
        </CareSection>
        <CareSection title="Visit history">
          {history.length ? <div className="care-list">{history.map(shift => <NurseVisitCard shift={shift} actions={actions} key={shift.id} />)}</div>
            : <p className="muted">Your submitted and completed visits will appear here.</p>}
        </CareSection>
      </>}
    </>}
  </div>;
}

export function StaffWorkHistory({ recordId }: { recordId: string }) {
  const [rows,setRows] = useState<NurseShift[]>();
  const [error,setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    readAgency<{ rows:NurseShift[] }>("staff-history",controller.signal,new URLSearchParams({ id:recordId }))
      .then(data => setRows(data.rows))
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [recordId]);
  if (error) return <p className="form-error" role="alert">{error}</p>;
  if (!rows) return <p className="muted" role="status">Loading work history…</p>;
  if (!rows.length) return <p className="muted">No care assignments are linked to this staff profile’s saved email.</p>;
  const first = rows.reduce<string | null>((earliest,shift) => {
    return shift.check_in_at && (!earliest || shift.check_in_at < earliest) ? shift.check_in_at : earliest;
  },null);
  const approvedMinutes = rows.reduce((total,shift) => total + (workedMinutes(shift.verified_in,shift.verified_out) ?? 0),0);
  return <div className="care-list">
    <dl className="record-details">
      {first && <div><dt>First recorded check-in</dt><dd>{careDate(first,true)}</dd></div>}
      <div><dt>Approved time worked</dt><dd>{approvedMinutes ? visitLength(approvedMinutes) : "0 minutes"}</dd></div>
    </dl>
    {rows.map(shift => <article className="care-shift" key={shift.id}>
      <div className="care-card-head"><div><h3>{shift.service}</h3><p>{shift.area} · <ShiftTimes start={shift.starts_at} end={shift.ends_at} /></p></div><StatusBadge value={shift.status === "Scheduled" ? shift.attendance_status : shift.status} /></div>
      <TimeRecord shift={shift} /><PaySummary shift={shift} />
      <a className="text-link" href={`/portal/care/${shift.request_id}`}>Open care plan</a>
    </article>)}
  </div>;
}

export function AttendanceBoard() {
  const { data,error,reload } = useCareResource<{ rows:AttendanceRow[] }>("attendance");
  const actions = useCareAction(reload);
  const [filter,setFilter] = useState("");
  const rows = data?.rows.filter(shift => !filter || shift.attendance_status === filter);
  const payroll = data?.rows.reduce((totals,shift) => {
    if (shift.paid_at) totals.paid += shift.pay_minor;
    else if (shift.attendance_status === "Approved") totals.due += shift.pay_minor;
    return totals;
  },{ due:0,paid:0 });
  return <CareSection title="Care shift attendance">
    {payroll && <dl className="record-details care-income"><div><dt>Approved nurse pay due</dt><dd>{pkr(payroll.due)}</dd></div><div><dt>Nurse payments recorded</dt><dd>{pkr(payroll.paid)}</dd></div></dl>}
    <label className="care-filter">Attendance status<select value={filter} onChange={event => setFilter(event.target.value)}>
      <option value="">All attendance statuses</option>{["Not sent","Sent","Checked in","Submitted","Returned","Approved"].map(item => <option key={item}>{item}</option>)}
    </select></label>
    <Feedback error={error || actions.error} message={actions.message} />
    {!data && !error && <p className="loading" role="status">Loading attendance…</p>}
    {rows && (!rows.length ? <p className="muted">No shifts match this view.</p> : <div className="care-list">{rows.map(shift => <div key={shift.id}>
      <AdminShift shift={shift} actions={actions} context={`${shift.client_name} · ${shift.service} · ${shift.area}`} />
      <a className="text-link care-plan-link" href={`/portal/care/${shift.request_id}`}>Open care plan<span className="sr-only"> for {shift.client_name}</span></a>
    </div>)}</div>)}
  </CareSection>;
}
