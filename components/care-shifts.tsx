"use client";

import { useState } from "react";
import { careDate, careTime, karachiInput, pkr, type AttendanceRow, type NurseShift, type PrivateShift } from "@/lib/care";
import { CareSection, Feedback, formValues, StatusBadge, useCareAction, useCareResource, type CareActions } from "@/components/care-ui";

export function ShiftTimes({ start, end }: { start: string; end: string }) {
  const first = karachiInput(start);
  const last = karachiInput(end);
  return <span>{careDate(start,true)} to {first.slice(0,10) === last.slice(0,10) ? careTime(end) : careDate(end,true)}</span>;
}

function PaySummary({ shift }: { shift: PrivateShift }) {
  return <div className="shift-pay">
    <span>Shift pay</span><strong>{pkr(shift.pay_minor)}</strong>
    {shift.paid_at ? <small>Paid {careDate(shift.paid_at)}{shift.pay_reference && ` · ${shift.pay_reference}`}</small>
      : shift.status === "Cancelled" ? <small>Shift cancelled</small>
      : shift.attendance_status === "Approved" ? <small>Payment due</small> : <small>Pending attendance approval</small>}
  </div>;
}

function TimeRecord({ shift }: { shift: PrivateShift }) {
  return <div className="shift-time-record">
    {shift.check_in_at && <p><strong>In</strong> {careDate(shift.check_in_at,true)}</p>}
    {shift.check_out_at && <p><strong>Out</strong> {careDate(shift.check_out_at,true)}</p>}
    {shift.attendance_method && <p>{shift.attendance_method}</p>}
    {shift.staff_note && <p><strong>Staff note</strong> {shift.staff_note}</p>}
    {shift.review_note && <p><strong>Review note</strong> {shift.review_note}</p>}
  </div>;
}

export function AdminShift({ shift, actions, context }: { shift: PrivateShift & { staff_name:string }; actions: CareActions; context?: string }) {
  const { busy, perform } = actions;
  const current = shift.status === "Scheduled";
  const attendance = shift.attendance_status;
  return <article className="care-shift">
    <div className="care-card-head"><div><h3>{shift.staff_name}{shift.qualification !== "Nursing staff" && ` · ${shift.qualification}`}</h3>
      {context && <p>{context}</p>}<p><ShiftTimes start={shift.starts_at} end={shift.ends_at} /></p></div><StatusBadge value={current ? attendance : shift.status} /></div>
    <PaySummary shift={shift} />
    <TimeRecord shift={shift} />
    {shift.instructions && <p className="muted"><strong>Nurse instructions</strong> {shift.instructions}</p>}
    {current && (attendance === "Not sent" || attendance === "Sent") && <div className="care-actions">
      {attendance === "Not sent" && <button type="button" disabled={busy} className="button button-primary" onClick={() => void perform("send-attendance",{ id: shift.id },"Attendance was sent to the nurse’s portal.")}>Send attendance</button>}
      <button type="button" disabled={busy} className="button button-light" onClick={() => void perform("cancel-shift",{ id: shift.id },"Shift cancelled.")}>Cancel shift</button>
    </div>}
    {attendance === "Submitted" && <form className="care-form" onSubmit={event => {
      const fields = formValues(event);
      const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      const decision = button?.value === "approve" ? "approve-attendance" : "return-attendance";
      void perform(decision,{ ...fields,id:shift.id,observedStart:shift.check_in_at,observedEnd:shift.check_out_at },decision === "approve-attendance" ? "Attendance approved. Shift pay is due." : "Attendance returned to the nurse.");
    }}>
      <label>Review note<input name="note" maxLength={1000} placeholder="Required when returning a submission" /></label>
      <div className="care-actions"><button className="button button-light" disabled={busy} value="return">Return for correction</button><button className="button button-primary" disabled={busy} value="approve">Approve attendance</button></div>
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
  </article>;
}

function NurseShiftActions({ shift, actions }: { shift: NurseShift; actions: CareActions }) {
  const attendance = shift.attendance_status;
  if (shift.status !== "Scheduled") return null;
  if (attendance === "Not sent") return <p className="muted">The coordinator will send the attendance check-in.</p>;
  if (attendance === "Submitted") return <p className="muted">Submitted for coordinator review.</p>;
  return <>
    <div className="care-actions">
      {attendance === "Sent" && <button type="button" className="button button-primary" disabled={actions.busy} onClick={() => void actions.perform("clock-in",{ id:shift.id },"Check-in recorded.")}>Check in</button>}
      {attendance === "Checked in" && <button type="button" className="button button-primary" disabled={actions.busy} onClick={() => void actions.perform("clock-out",{ id:shift.id },"Check-out recorded. Attendance sent for review.")}>Check out and submit</button>}
    </div>
    <details className="care-edit" open={attendance === "Returned" || undefined}>
      <summary>{attendance === "Returned" ? "Correct and resubmit times" : "Submit actual times manually"}</summary>
      <form className="care-form" onSubmit={event => void actions.perform("actual-times",{ ...formValues(event),id:shift.id },"Attendance submitted for review.")}>
        <div className="fields-grid">
          <label>Actual check-in (Karachi)<input type="datetime-local" name="starts" required defaultValue={shift.check_in_at ? karachiInput(shift.check_in_at) : undefined} /></label>
          <label>Actual check-out (Karachi)<input type="datetime-local" name="ends" required defaultValue={shift.check_out_at ? karachiInput(shift.check_out_at) : undefined} /></label>
        </div>
        <label>Reason for entering times manually<textarea name="note" required maxLength={1000} defaultValue={shift.staff_note} /></label>
        <button className="button button-primary" disabled={actions.busy}>Submit times</button>
      </form>
    </details>
  </>;
}

export function StaffCareShifts() {
  const { data,error,reload } = useCareResource<{ rows:NurseShift[] }>("my-shifts");
  const actions = useCareAction(reload);
  const due = data?.rows.reduce((sum,shift) => sum + (shift.attendance_status === "Approved" && !shift.paid_at ? shift.pay_minor : 0), 0);
  const paid = data?.rows.reduce((sum,shift) => sum + (shift.paid_at ? shift.pay_minor : 0), 0);
  return <CareSection title="Care shifts and earnings">
    <Feedback error={error || actions.error} message={actions.message} />
    {!data && !error && <p className="loading" role="status">Loading assigned shifts…</p>}
    {data && (data.rows.length ? <>
      <dl className="record-details care-income"><div><dt>Approved pay due</dt><dd>{pkr(due ?? 0)}</dd></div><div><dt>Recorded payments</dt><dd>{pkr(paid ?? 0)}</dd></div></dl>
      <div className="care-list">{data.rows.map(shift => <article className="care-shift" key={shift.id}>
        <div className="care-card-head"><div><h3>{shift.service}</h3><p>{shift.area} · <ShiftTimes start={shift.starts_at} end={shift.ends_at} /></p></div><StatusBadge value={shift.status === "Scheduled" ? shift.attendance_status : shift.status} /></div>
        <PaySummary shift={shift} />
        {shift.instructions && <p>{shift.instructions}</p>}
        <TimeRecord shift={shift} />
        <NurseShiftActions shift={shift} actions={actions} />
      </article>)}</div>
    </> : <p className="muted">New care assignments will appear here.</p>)}
  </CareSection>;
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
