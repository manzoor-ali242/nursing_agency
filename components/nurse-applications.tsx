"use client";

import { ChevronLeft, ChevronRight, ClipboardList, FileText, IdCard, MapPin, Search, ShieldCheck, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AgencyIcon } from "@/components/agency-icon";
import { DocumentStatus } from "@/components/nurse-profile-panel";
import { readAgency, saveAgency } from "@/lib/agency-client";
import { nurseApplicationStatuses,nurseDocumentSlots,nurseDocumentStatuses,nurseDocumentUrl,pnmcRegisterUrl,
  type AdminNurseApplication,type NurseApplicationList,type NurseApplicationStatus,type NurseDocument,type NurseDocumentStatus } from "@/lib/nurse-applications";

const statusColor: Record<NurseApplicationStatus, string> = { Pending: "amber", Approved: "green", Declined: "red" };
const dateFormat = new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeZone: "Asia/Karachi" });

function Status({ value }: { value: NurseApplicationStatus }) {
  return <span className={`status status-${statusColor[value]}`}>{value}</span>;
}

function NurseReviewDocuments({ accountId }: { accountId:string }) {
  const [documents,setDocuments] = useState<NurseDocument[]>();
  const [bank,setBank] = useState<{bank_name:string;bank_holder:string;bank_account:string}>();
  const [error,setError] = useState("");
  const [pending,setPending] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/nurse-documents?account="+encodeURIComponent(accountId),{ cache:"no-store",signal:controller.signal }).then(async response => {
      const result = await response.json() as { documents:NurseDocument[];profile?:typeof bank;error?:string };
      if (!response.ok) throw new Error(result.error ?? "The documents could not be loaded.");
      setDocuments(result.documents);
      setBank(result.profile);
    }).catch(error => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [accountId,refresh]);

  async function mark(document:NurseDocument,status:NurseDocumentStatus) {
    setPending(document.id);
    setError("");
    try {
      const response = await fetch("/api/nurse-documents",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ action:"review",id:document.id,status }),
      });
      const result = await response.json() as { error?:string };
      if (!response.ok) throw new Error(result.error ?? "The review status could not be saved.");
      setDocuments(current => current?.map(row => row.id === document.id ? { ...row,status } : row));
    } catch (error) {
      setError(error instanceof Error ? error.message : "The review status could not be saved.");
    } finally {
      setPending("");
    }
  }

  function reload() {
    setDocuments(undefined);
    setBank(undefined);
    setError("");
    setRefresh(value => value + 1);
  }

  return <section className="nurse-review-documents">
    {bank && <details className="care-edit">
      <summary>Bank details for payroll</summary>
      {bank.bank_account ? <dl className="record-details">
        <div><dt>Bank</dt><dd>{bank.bank_name}</dd></div>
        <div><dt>Account holder</dt><dd>{bank.bank_holder}</dd></div>
        <div><dt>Account number or IBAN</dt><dd>{bank.bank_account}</dd></div>
      </dl> : <p className="muted">The applicant has not added a bank account.</p>}
    </details>}
    <div className="nurse-documents-heading"><h3>Private documents</h3><a className="text-link" href={pnmcRegisterUrl} target="_blank" rel="noopener noreferrer">Open official PNMC register</a></div>
    <p className="muted">Check current registration in the official register when reviewing nursing credentials.</p>
    {error && <div className="panel-error"><p className="form-error" role="alert">{error}</p><button type="button" className="button button-light" onClick={reload}>Reload documents</button></div>}
    {!documents && !error && <p className="loading" role="status">Loading supporting documents…</p>}
    {documents?.length === 0 && <p className="muted">The applicant has not added any files.</p>}
    {documents && nurseDocumentSlots.map(slot => {
      const document = documents.find(item => item.kind === slot.kind);
      if (!document) return null;
      const Icon = slot.kind.startsWith("cnic") ? IdCard : FileText;
      return <div className="nurse-upload-slot" key={document.id}>
        <div className="nurse-upload-symbol">{slot.imageOnly ? <img src={nurseDocumentUrl(document.id)} width={56} height={56} alt="Applicant portrait" /> : <Icon size={21} aria-hidden />}</div>
        <div className="nurse-upload-info"><h4>{slot.label}</h4>
          <div className="nurse-document-meta"><DocumentStatus status={document.status} /><a className="text-link" href={nurseDocumentUrl(document.id)} download={slot.imageOnly || undefined}>Download<span className="sr-only"> {slot.label}</span></a></div>
        </div>
        <label className="nurse-document-review"><span className="sr-only">Review status for {slot.label}</span>
          <select value={document.status} disabled={Boolean(pending)} onChange={event => void mark(document,event.target.value as NurseDocumentStatus)}>
            {nurseDocumentStatuses.map(status => <option key={status}>{status}</option>)}
          </select>
        </label>
      </div>;
    })}
  </section>;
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
        {application.city && <div><dt>City or district</dt><dd>{application.city}</dd></div>}
        {application.home_address && <div><dt>Home address</dt><dd>{application.home_address}</dd></div>}
        {application.languages && <div><dt>Languages</dt><dd>{application.languages}</dd></div>}
        <div><dt>Karachi area</dt><dd>{application.area}</dd></div>
        <div><dt>Qualification</dt><dd>{application.qualification}</dd></div>
        <div><dt>Experience</dt><dd>{application.experience} {application.experience === 1 ? "year" : "years"}</dd></div>
        <div><dt>Availability</dt><dd>{application.availability}</dd></div>
        <div><dt>Registration number</dt><dd>{application.registration || "—"}</dd></div>
        <div><dt>Specialties</dt><dd>{application.specialties || "—"}</dd></div>
        <div><dt>Submitted</dt><dd>{dateFormat.format(new Date(application.submitted_at.replace(" ", "T") + "Z"))}</dd></div>
      </dl>
      {application.remarks && <p className="nurse-remarks"><strong>Applicant notes</strong><br />{application.remarks}</p>}
      <NurseReviewDocuments accountId={application.account_id} />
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
        <div className="nurse-card-top">{application.photo_id ? <img className="nurse-card-photo" src={nurseDocumentUrl(application.photo_id)} width={45} height={45} loading="lazy" alt="" /> : <span className="icon-tile"><AgencyIcon name="badge" size={21} /></span>}<Status value={application.status} /></div>
        <h2>{application.name}</h2>
        <p>{application.qualification} · {application.experience} {application.experience === 1 ? "year" : "years"} of experience</p>
        <span className="nurse-area"><MapPin size={15} aria-hidden />{application.area}</span>
        <span className="nurse-document-count"><ShieldCheck size={15} aria-hidden />{application.document_count} {application.document_count === 1 ? "file" : "files"}</span>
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
