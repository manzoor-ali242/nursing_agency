"use client";

import { useState } from "react";
import { careDate, karachiInput } from "@/lib/care";
import { medicationOutcomes, staffRequestKinds, visitUpdateKinds, type StaffRequest, type VisitUpdate } from "@/lib/staff-work";
import { CareSection, Feedback, StatusBadge, formValues, useCareAction, useCareResource } from "@/components/care-ui";

export function StaffRequests({ admin }: { admin: boolean }) {
  const { data, error, reload } = useCareResource<{ rows: StaffRequest[] }>("staff-requests");
  const { busy, error: actionError, message, perform } = useCareAction(reload);
  const [kind, setKind] = useState("Leave");
  const today = karachiInput(new Date().toISOString()).slice(0,10);
  return <div className="care-stack">
    <Feedback error={error || actionError} message={message} />
    {!admin && <CareSection title="Send a request">
      <form className="care-form" onSubmit={async event => {
        const form = event.currentTarget;
        if (await perform("submit-staff-request",formValues(event),"Request sent to the agency.")) form.reset();
      }}>
        <div className="fields-grid">
          <label>Request type<select name="kind" value={kind} onChange={event => setKind(event.target.value)}>
            {staffRequestKinds.map(value => <option key={value}>{value}</option>)}
          </select></label>
          <label>{kind === "Leave" ? "First day of leave" : "Resignation effective date"}<input type="date" name="from" min={today} required /></label>
          {kind === "Leave" && <label>Last day of leave<input type="date" name="to" min={today} required /></label>}
        </div>
        <label>Reason<textarea name="reason" maxLength={1500} required /></label>
        <button className="button button-primary" disabled={busy}>Send request</button>
      </form>
    </CareSection>}
    <CareSection title={admin ? "Requests from nursing staff" : "My request history"}>
      {!data && !error && <p role="status">Loading requests…</p>}
      {data?.rows.length === 0 && <p>No leave or resignation requests yet.</p>}
      {data?.rows.map(row => <article className="care-shift" key={row.id}>
        <div className="care-card-head"><div><h3>{row.kind}{admin && ` · ${row.name}`}</h3>
          <p>{careDate(row.start_date)}{row.kind === "Leave" && row.end_date !== row.start_date && ` to ${careDate(row.end_date)}`}</p>
          {admin && <p>{row.email}</p>}</div><StatusBadge value={row.status} /></div>
        <p>{row.reason}</p>
        {row.review_note && <p><strong>Agency response</strong> {row.review_note}</p>}
        {row.status === "Pending" && (admin ? <form className="care-form" onSubmit={event => {
          const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
          void perform("review-staff-request",{ ...formValues(event),id:row.id,decision:submitter?.value },"Decision saved.");
        }}>
          <label>Review note<input name="note" maxLength={1000} placeholder="Required when declining" /></label>
          <div className="care-actions">
            <button className="button button-light" value="Declined" disabled={busy}>Decline</button>
            <button className="button button-primary" value="Approved" disabled={busy}>Approve</button>
          </div>
        </form> : <button className="button button-light" type="button" disabled={busy}
          onClick={() => void perform("withdraw-staff-request",{ id:row.id },"Request withdrawn.")}>Withdraw request</button>)}
      </article>)}
    </CareSection>
  </div>;
}

function VisitUpdateForm({ shift, correction, done, save, busy }: {
  shift: string; correction?: VisitUpdate; done: () => void; busy: boolean;
  save: ReturnType<typeof useCareAction>["perform"];
}) {
  const [kind,setKind] = useState<string>(correction?.kind ?? "Care note");
  const [outcome,setOutcome] = useState<string>(correction?.outcome || "Given");
  const [operation,setOperation] = useState("");
  const now = karachiInput(new Date().toISOString());
  return <form className="care-form" onSubmit={async event => {
    const form = event.currentTarget;
    const values = formValues(event);
    const id = operation || crypto.randomUUID();
    setOperation(id);
    if (await save("save-visit-update",{ ...values, kind, id:shift, operation:id, corrects:correction?.id },"Visit update saved.")) {
      form.reset();
      setOperation("");
      setOutcome("Given");
      done();
    }
  }}>
    <div className="fields-grid">
      <label>Entry type<select value={kind} disabled={Boolean(correction)} onChange={event => setKind(event.target.value)}>
        {visitUpdateKinds.map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>When it happened (Karachi)<input type="datetime-local" name="occurredAt" defaultValue={correction ? karachiInput(correction.occurred_at) : now} required /></label>
      {kind === "Medication" && <>
        <label>Medication name<input name="medicine" defaultValue={correction?.medicine} maxLength={160} required /></label>
        <label>Dose with unit<input name="dose" defaultValue={correction?.dose} maxLength={100} required /></label>
        <label>Route<input name="route" defaultValue={correction?.route} maxLength={80} required /></label>
        <label>Outcome<select name="outcome" value={outcome} onChange={event => setOutcome(event.target.value)}>
          {medicationOutcomes.map(value => <option key={value}>{value}</option>)}
        </select></label>
      </>}
    </div>
    <label>{correction ? "Updated note and reason for correction" : kind === "Medication" && outcome !== "Given" ? "Reason it was not given" : "Care notes"}
      <textarea name="note" maxLength={1500} defaultValue={correction?.note} required={Boolean(correction) || kind !== "Medication" || outcome !== "Given"} />
    </label>
    <div className="care-actions">
      <button className="button button-primary" disabled={busy}>{correction ? "Save correction" : "Save visit update"}</button>
      {correction && <button type="button" className="button button-light" onClick={done}>Cancel correction</button>}
    </div>
  </form>;
}

function VisitUpdatesBody({ shift, editable }: { shift: string; editable: boolean }) {
  const { data,error,reload } = useCareResource<{ rows: VisitUpdate[] }>("visit-updates",`&id=${encodeURIComponent(shift)}`);
  const { busy,error:actionError,message,perform } = useCareAction(reload);
  const [correction,setCorrection] = useState<VisitUpdate>();
  return <div className="care-stack">
    <Feedback error={error || actionError} message={message} />
    {editable && <VisitUpdateForm key={correction?.id ?? "new"} shift={shift} correction={correction}
      done={() => setCorrection(undefined)} save={perform} busy={busy} />}
    {!data && !error && <p role="status">Loading visit updates…</p>}
    {data?.rows.length === 0 && <p className="muted">No updates recorded for this visit.</p>}
    {data?.rows.map(row => <article className="visit-log-entry" key={row.id}>
      <strong>{row.kind === "Medication" ? `${row.medicine} · ${row.outcome}` : row.kind}</strong>
      {row.corrected ? <StatusBadge value="Superseded" /> : row.corrects && <StatusBadge value="Correction" />}
      {row.kind === "Medication" && <p>{row.dose} · {row.route}</p>}
      <p className="muted">{careDate(row.occurred_at,true)} · {row.staff_name} · Saved {careDate(row.created_at,true)}</p>
      {row.note && <p>{row.note}</p>}
      {editable && !row.corrected && <button className="text-link inline-button" type="button" onClick={() => setCorrection(row)}>Correct entry</button>}
    </article>)}
  </div>;
}

export function VisitUpdates({ shift, editable }: { shift: string; editable: boolean }) {
  const [loaded,setLoaded] = useState(false);
  return <details className="care-edit" onToggle={event => { if (event.currentTarget.open) setLoaded(true); }}>
    <summary>Daily care & medication</summary>
    {loaded && <VisitUpdatesBody shift={shift} editable={editable} />}
  </details>;
}
