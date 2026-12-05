"use client";

import { ChevronLeft, ChevronRight, ClipboardList, MapPin, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AgencyIcon } from "@/components/agency-icon";
import { readAgency, saveAgency } from "@/lib/agency-client";
import { nurseApplicationStatuses, nurseAvailability, type AdminNurseApplication, type NurseApplication, type NurseApplicationList, type NurseApplicationStatus } from "@/lib/nurse-applications";

const statusColor: Record<NurseApplicationStatus, string> = { Pending: "amber", Approved: "green", Declined: "red" };
const dateFormat = new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeZone: "Asia/Karachi" });

function Status({ value }: { value: NurseApplicationStatus }) {
  return <span className={`status status-${statusColor[value]}`}>{value}</span>;
}

export function NurseProfilePanel({ email, name }: { email: string; name: string }) {
  const [profile, setProfile] = useState<NurseApplication | null>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    readAgency<{ profile: NurseApplication | null }>("my-nurse-profile", controller.signal).then(data => {
      setProfile(data.profile);
      setLoading(false);
    }).catch(error => {
      if (!controller.signal.aborted) {
        setLoadError(error.message);
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [refresh]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setNotice("");
    setSaveError("");
    try {
      const result = await saveAgency<{ profile: NurseApplication }>({ action: "apply-as-nurse", ...fields, revision: profile?.revision ?? 0 });
      setProfile(result.profile);
      setNotice("Your nursing application was sent to the agency.");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "The application could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  function reload() {
    setLoading(true);
    setSaveError("");
    setLoadError("");
    setRefresh(value => value + 1);
  }

  if (loading) return <p className="loading" role="status">Loading your nursing application…</p>;
  if (loadError) return <div className="panel-error"><p className="form-error" role="alert">{loadError}</p><button className="button button-light" onClick={reload}>Load again</button></div>;
  const approved = profile?.status === "Approved";

  return <>
    {notice && <p className="portal-notice" role="status">{notice}</p>}
    {profile && <div className="portal-card application-status">
      <Status value={profile.status} />
      <p>{approved ? "The agency approved your application." : profile.status === "Declined" ? "You can update your details and apply again." : "An administrator will review your details and activate Staff access if approved."}</p>
    </div>}
    <form className="portal-card nurse-profile-form" onSubmit={submit} key={profile?.revision ?? 0}>
      <h2>Professional details</h2>
      <p className="muted">The agency administrator uses this information to review your application.</p>
      <fieldset disabled={approved} className="nurse-profile-fields">
        <legend className="sr-only">Nursing profile</legend>
        <div className="fields-grid">
          <label>Full name<input name="name" autoComplete="name" defaultValue={profile?.name ?? name} required maxLength={100} /></label>
          <label>Sign-in email<input value={email} type="email" readOnly /></label>
          <label>Phone number<input name="phone" type="tel" autoComplete="tel" defaultValue={profile?.phone} placeholder="03XX XXXXXXX" required maxLength={22} /></label>
          <label>Karachi area<input name="area" autoComplete="address-level3" defaultValue={profile?.area} placeholder="e.g. Korangi" required maxLength={100} /></label>
          <label>Nursing qualification<input name="qualification" defaultValue={profile?.qualification} placeholder="e.g. RN or BSN" required maxLength={120} /></label>
          <label>Years of experience<input name="experience" type="number" defaultValue={profile?.experience} min={0} max={65} step={1} required /></label>
          <label>Shift availability<select name="availability" defaultValue={profile?.availability ?? ""} required><option value="" disabled>Select availability</option>{nurseAvailability.map(option => <option key={option}>{option}</option>)}</select></label>
          <label>Nursing registration number (optional)<input name="registration" defaultValue={profile?.registration} maxLength={100} /></label>
        </div>
        <label>Specialties (optional)<input name="specialties" defaultValue={profile?.specialties} placeholder="e.g. post-operative care, elderly care" maxLength={240} /></label>
        <label>Notes for the administrator (optional)<textarea name="remarks" defaultValue={profile?.remarks} maxLength={1500} /></label>
      </fieldset>
      {saveError && <div className="panel-error"><p className="form-error" role="alert">{saveError}</p><button className="button button-light" type="button" onClick={reload}>Reload application</button></div>}
      {!approved && <button className="button button-primary" disabled={busy}>{busy ? "Saving…" : profile?.status === "Pending" ? "Update application" : profile ? "Resubmit application" : "Submit application"}</button>}
    </form>
  </>;
}

function NurseReviewDialog({ application, close, saved, refresh }: {
  application: AdminNurseApplication;
  close: () => void;
  saved: (message: string) => void;
  refresh: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);

  async function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const button = submitter instanceof HTMLButtonElement ? submitter : null;
    const decision = button?.value || "note";
    const note = new FormData(event.currentTarget).get("note");
    setPending(true);
    setError("");
    try {
      await saveAgency({ action: "review-nurse-application", id: application.account_id, revision: application.revision, decision, note });
      saved(decision === "approve" ? "Nurse approved. Staff access is active." : decision === "decline" ? "Application declined." : "Private note saved.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The application could not be updated.");
      setPending(false);
    }
  }

  const alreadyStaff = application.status === "Approved" && application.role === "staff";
  return <dialog className="editor" ref={dialog} aria-labelledby="nurse-review-title" onCancel={event => { event.preventDefault(); if (!pending) close(); }}>
    <div className="editor-head"><h2 id="nurse-review-title">{application.name}</h2><button className="button button-light icon-button" type="button" onClick={close} disabled={pending} aria-label="Close"><X size={19} aria-hidden /></button></div>
    <form className="editor-form" onSubmit={review}>
      <p className="application-meta"><Status value={application.status} /><span>{application.role === "staff" ? "Staff access active" : "Staff access inactive"}</span></p>
      <dl className="record-details">
        <div><dt>Sign-in email</dt><dd>{application.email}</dd></div>
        <div><dt>Phone</dt><dd><a className="text-link" href={`tel:${application.phone}`}>{application.phone}</a></dd></div>
        <div><dt>Karachi area</dt><dd>{application.area}</dd></div>
        <div><dt>Qualification</dt><dd>{application.qualification}</dd></div>
        <div><dt>Experience</dt><dd>{application.experience} {application.experience === 1 ? "year" : "years"}</dd></div>
        <div><dt>Availability</dt><dd>{application.availability}</dd></div>
        <div><dt>Registration number</dt><dd>{application.registration || "—"}</dd></div>
        <div><dt>Specialties</dt><dd>{application.specialties || "—"}</dd></div>
        <div><dt>Submitted</dt><dd>{dateFormat.format(new Date(application.submitted_at.replace(" ", "T") + "Z"))}</dd></div>
      </dl>
      {application.remarks && <p className="nurse-remarks"><strong>Applicant notes</strong><br />{application.remarks}</p>}
      {application.role !== "admin" && <>
        <label>Private admin note<textarea name="note" defaultValue={application.internal_note} maxLength={2500} /></label>
        {error && <div className="panel-error"><p className="form-error" role="alert">{error}</p><button className="button button-light" type="button" onClick={refresh}>Reload applications</button></div>}
        <div className="editor-actions nurse-actions">
          <button className="button button-light" name="decision" value="note" disabled={pending}>Save note</button>
          {application.status === "Pending" && <button className="button button-light" name="decision" value="decline" disabled={pending}>Decline</button>}
          {!alreadyStaff && <button className="button button-primary" name="decision" value="approve" disabled={pending}>Approve and assign Staff role</button>}
        </div>
      </>}
    </form>
  </dialog>;
}

export function NurseApplicationsPanel() {
  const [list, setList] = useState<NurseApplicationList>();
  const [selected, setSelected] = useState<AdminNurseApplication>();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ q: search.trim(), status, page: String(page) });
    readAgency<NurseApplicationList>("nurse-applications", controller.signal, query).then(data => {
      setList(data);
      setLoading(false);
    }).catch(error => {
      if (!controller.signal.aborted) {
        setError(error.message);
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [page, search, status, refresh]);

  function reload() {
    setSelected(undefined);
    setError("");
    setLoading(true);
    setRefresh(value => value + 1);
  }

  return <div className="nurse-applications">
    <div className="portal-card nurse-toolbar">
      <label className="search-input"><span className="sr-only">Search nurse applications</span><Search size={17} aria-hidden /><input type="search" value={search} maxLength={120} onChange={event => { setSearch(event.target.value); setPage(1); setLoading(true); setError(""); }} placeholder="Search name, qualification or area" /></label>
      <label className="filter"><span className="sr-only">Application status</span><select value={status} onChange={event => { setStatus(event.target.value); setPage(1); setLoading(true); setError(""); }}><option value="">All statuses</option>{nurseApplicationStatuses.map(item => <option key={item}>{item}</option>)}</select></label>
      {list && <span className="nurse-count">{list.count} {list.count === 1 ? "application" : "applications"}</span>}
    </div>
    {notice && <p className="portal-notice" role="status">{notice}</p>}
    {error && <div className="panel-error"><p className="form-error" role="alert">{error}</p><button className="button button-light" onClick={reload}>Load again</button></div>}
    {loading && <p className="loading" role="status">Loading nurse applications…</p>}
    {!loading && !error && list && (!list.rows.length ? <div className="portal-card nurse-empty empty">
      <span className="icon-tile"><ClipboardList size={23} aria-hidden /></span><p>{search || status ? "No applications match these filters." : "New nursing applications will appear here."}</p>
    </div> : <>
      <ul className="nurse-grid">{list.rows.map(application => <li className="portal-card nurse-card" key={application.account_id}>
        <div className="nurse-card-top"><span className="icon-tile"><AgencyIcon name="badge" size={21} /></span><Status value={application.status} /></div>
        <h2>{application.name}</h2>
        <p>{application.qualification} · {application.experience} {application.experience === 1 ? "year" : "years"} of experience</p>
        <span className="nurse-area"><MapPin size={15} aria-hidden />{application.area}</span>
        <button className="button button-light" type="button" onClick={() => { setNotice(""); setSelected(application); }}>View application <span className="sr-only">for {application.name}</span></button>
      </li>)}</ul>
      {list.pages > 1 && <nav className="nurse-pagination" aria-label="Application pages">
        <button className="button button-light" type="button" disabled={list.page <= 1} onClick={() => { setLoading(true); setPage(list.page - 1); }}><ChevronLeft size={16} aria-hidden /> Previous</button>
        <span>Page {list.page} of {list.pages}</span>
        <button className="button button-light" type="button" disabled={list.page >= list.pages} onClick={() => { setLoading(true); setPage(list.page + 1); }}>Next <ChevronRight size={16} aria-hidden /></button>
      </nav>}
    </>)}
    {selected && <NurseReviewDialog application={selected} close={() => setSelected(undefined)} saved={message => { setNotice(message); reload(); }} refresh={reload} />}
  </div>;
}
