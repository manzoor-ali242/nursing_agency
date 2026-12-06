"use client";

import { CheckCircle2, ChevronDown, CircleAlert, ClipboardList, Copy, LogOut, Menu, Plus, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AgencyIcon } from "@/components/agency-icon";
import { Brand } from "@/components/brand";
import { CareInvoicesBoard,ServiceFeesBoard } from "@/components/care-billing";
import { AttendanceBoard,StaffCareShifts,StaffWorkHistory } from "@/components/care-shifts";
import { NurseApplicationsPanel } from "@/components/nurse-applications";
import { NurseProfilePanel } from "@/components/nurse-profile-panel";
import { modules, requestStatuses, reviewQuestions, reviewStatuses, type AccessGrant, type AccountRow, type AgencyRecord, type RequestRow, type ReviewRow } from "@/lib/agency";
import { readAgency, saveAgency } from "@/lib/agency-client";

type Module = (typeof modules)[number];
type Counts = { requests: number; reviews: number; accounts: number; records: { id: string; count: number }[] };
type Shift = { id: string; name: string; date: string; start: string; end: string; area: string; status: string };
type Row = RequestRow | ReviewRow | AgencyRecord | AccountRow | Shift;
type Edit = { type: "record"; record?: AgencyRecord } | { type: "request"; record: RequestRow } | { type: "review"; record?: ReviewRow } | { type: "user"; record: AccountRow } | { type: "grant" } | { type: "setup" };
type Nav = { id: string; name: string; icon: string };

const operational = [
  ...modules.slice(0, 3),
  { id: "nurse-applications", name: "Nurse applications", icon: "badge" },
  ...modules.slice(3, 5),
  { id: "care-attendance", name: "Care attendance", icon: "clock" },
  ...modules.slice(5, 8),
];
const financial = [
  { id: "service-fees", name: "Service fees", icon: "wallet" },
  { id: "care-invoices", name: "Care invoices", icon: "receipt" },
  ...modules.slice(8).map(module => module.id === "invoices" ? { ...module, name: "Manual invoice register" } : module),
];
const adminStart = [
  { id: "overview", name: "Overview", icon: "dashboard" },
  { id: "requests", name: "Care requests", icon: "clipboard" },
  { id: "reviews", name: "Client reviews", icon: "review" },
];
const adminEnd = [{ id: "users", name: "Users & access", icon: "shield" }];
const clientMenu = [
  { id: "my-requests", name: "My requests", icon: "clipboard" }, { id: "my-invoices", name: "My invoices", icon: "receipt" },
  { id: "my-reviews", name: "My reviews", icon: "review" },
];
const staffMenu = [{ id: "my-shifts", name: "My shifts", icon: "calendar" }];
const nurseProfileNav = { id: "my-nurse-profile", name: "My nurse application", icon: "badge" };
const descriptions: Record<string, string> = {
  overview: "Manage care, staffing and agency records.",
  users: "Add a person by email or change access for an existing account.",
  "my-requests": "Track care requests you sent while signed in.",
  "my-reviews": "Send feedback directly to the care team.",
  "nurse-applications": "Review applications and grant Staff access.",
  "care-attendance": "Send attendance, review visit invoices and record nurse payments.",
  "service-fees": "Set optional public starting fees. Confirm each booking’s exact charges in its care quote.",
  "care-invoices": "View client invoices issued from accepted care quotes.",
  "my-invoices": "View issued invoices, payments and balances for your care.",
};
const dedicatedSections = new Set(["my-nurse-profile","nurse-applications","care-attendance","service-fees","care-invoices","my-invoices"]);

const dates = new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeZone: "Asia/Karachi" });
function dateLabel(value: string) {
  const date = new Date(value.includes(" ") ? value.replace(" ", "T") + "Z" : value);
  return Number.isFinite(date.getTime()) ? dates.format(date) : value;
}
function badge(value: string) {
  const status = value === "client" || value === "staff" || value === "admin" ? value[0].toUpperCase() + value.slice(1) : value;
  const color = ["Active", "Completed", "Paid", "Reviewed", "Approved", "Resolved", "Reconciled", "Present", "Available", "Admin"].includes(status) ? "green"
    : ["New", "Pending", "Follow-up", "Late", "On hold", "Onboarding"].includes(status) ? "amber" : "plain";
  return <span className={`status status-${color}`}>{status}</span>;
}

function PageTable({ columns, rows, message }: { columns: string[]; rows: ReactNode[][]; message: string }) {
  if (!rows.length) return <div className="empty"><span className="icon-tile"><ClipboardList size={23} aria-hidden /></span><p>{message}</p></div>;
  return <div className="table-scroll"><table><thead><tr>{columns.map(column => <th scope="col" key={column}>{column}</th>)}</tr></thead><tbody>
    {rows.map((row, index) => <tr key={index}>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}
  </tbody></table></div>;
}

function NavGroup({ title, items, section, choose }: { title: string; items: Nav[]; section: string; choose: (section: string) => void }) {
  return <div className="nav-group"><p>{title}</p>{items.map(item => <button type="button" key={item.id} onClick={() => choose(item.id)} aria-current={section === item.id ? "page" : undefined}><AgencyIcon name={item.icon} size={18} />{item.name}</button>)}</div>;
}

function CopyFormLink({ path, label }: { path: string; label: string }) {
  const [notice,setNotice] = useState("");
  const [manual,setManual] = useState("");
  async function copy() {
    const url = new URL(path,window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Link copied.");
      setManual("");
    } catch {
      setManual(url);
      setNotice("Select and copy the link below.");
    }
  }
  return <div className="share-form-control">
    <button className="button button-light" type="button" onClick={() => void copy()}><Copy size={16} aria-hidden />{label}</button>
    {notice && <span className="muted" role="status">{notice}</span>}
    {manual && <input type="url" aria-label="Form link" value={manual} readOnly onFocus={event => event.target.select()} />}
  </div>;
}

function Dashboard({ counts, choose }: { counts: Counts; choose: (section: string) => void }) {
  const cards = [
    { label: "New care requests", id: "requests", count: counts.requests, icon: "clipboard" },
    { label: "Reviews to check", id: "reviews", count: counts.reviews, icon: "review" },
    { label: "Assignments", id: "assignments", count: counts.records.find(item => item.id === "assignments")?.count ?? 0, icon: "calendar" },
    { label: "Portal accounts", id: "users", count: counts.accounts, icon: "users" },
  ];
  return <>
    <div className="metric-grid">{cards.map(card => <button className="metric-card" key={card.id} onClick={() => choose(card.id)}><span className="icon-tile"><AgencyIcon name={card.icon} size={20} /></span><span>{card.label}</span><strong>{card.count}</strong></button>)}</div>
    <div className="portal-card reports"><h2>Records & reports</h2><p>Open a register or download its records as a CSV.</p><ul>{counts.records.map(item => {
      const module = modules.find(entry => entry.id === item.id);
      return module && <li key={item.id}><button className="text-link inline-button" onClick={() => choose(item.id)}>{module.name}</button><span>{item.count}</span><a className="text-link" href={`/api/agency/export?module=${item.id}`}>CSV<span className="sr-only"> for {module.name}</span></a></li>;
    })}</ul></div>
  </>;
}

function ReviewFields() {
  return <>
    <div className="fields-grid">
      <label>Your name<input name="reviewer" required maxLength={110} /></label>
      <label>Assigned staff name<input name="staff" required maxLength={110} /></label>
      <label>Patient name<input name="patient" required maxLength={110} /></label>
      <label>Review date<input name="date" type="date" required /></label>
    </div>
    <label>Patient address<input name="address" required maxLength={260} /></label>
    <div className="review-questions">{reviewQuestions.map((question, index) => <fieldset key={question}>
      <legend>{question}</legend>
      <div className="radio-row">{["Yes", "No"].map(answer => <label key={answer}><input type="radio" name={`check-${index}`} value={answer} required />{answer}</label>)}</div>
      <label>Remarks for this item <span className="optional">(optional)</span><input name={`note-${index}`} maxLength={250} /></label>
    </fieldset>)}</div>
    <label>Additional remarks <span className="optional">(optional)</span><textarea name="remarks" maxLength={2000} /></label>
    <label>Signature (type your full name)<input name="signature" required maxLength={110} /></label>
  </>;
}

function Editor({ edit, module, admin, close, saved }: { edit: Edit; module?: Module; admin: boolean; close: () => void; saved: (message: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [showHistory,setShowHistory] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const isExistingReview = edit.type === "review" && Boolean(edit.record);
  const showSubmit = !isExistingReview || admin;
  const heading = edit.type === "record" ? (edit.record ? "Edit " : "Add ") + module?.item
    : edit.type === "review" ? (edit.record ? "Staff review" : "Review your care")
    : edit.type === "request" ? "Care request"
    : edit.type === "user" ? "Edit account access" : edit.type === "grant" ? "Add portal access" : "Set up administrator access";

  function payload(form: FormData): Record<string, unknown> {
    const data = Object.fromEntries(form);
    if (edit.type === "setup") return { action: "claim-owner", code: data.code };
    if (edit.type === "user") return { action: "role", id: edit.record.id, role: data.role };
    if (edit.type === "grant") return { action: "grant-access", email: data.email, role: data.role };
    if (edit.type === "request") return { action: "request-status", id: edit.record.id, status: data.status, note: data.note };
    if (edit.type === "review" && edit.record) return { action: "review-status", id: edit.record.id, status: data.status, note: data.note };
    if (edit.type === "review") return {
      action: "review", reviewer: data.reviewer, staff: data.staff, patient: data.patient, address: data.address,
      signature: data.signature, date: data.date, remarks: data.remarks,
      checks: reviewQuestions.map((_, index) => ({ answer: data[`check-${index}`], note: data[`note-${index}`] })),
    };
    return { action: "record", module: module?.id, id: edit.record?.id, status: data.status, detail: data };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !showSubmit) return;
    setPending(true);
    setError("");
    try {
      const result = await saveAgency<{ pending?:boolean }>(payload(new FormData(event.currentTarget)));
      const message = edit.type === "grant" ? (result.pending ? "Access is ready. Share the portal link and ask them to sign in with this email." : "Account access updated.")
        : edit.type === "review" && !edit.record ? "Review submitted." : edit.type === "setup" ? "Administrator access activated." : "Changes saved.";
      saved(message);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Please try again.");
      setPending(false);
    }
  }

  return <dialog className="editor" ref={dialog} aria-labelledby="editor-title" onCancel={event => { event.preventDefault(); if (!pending) close(); }}>
    <div className="editor-head"><h2 id="editor-title">{heading}</h2><button type="button" className="button button-light icon-button" aria-label="Close" disabled={pending} onClick={close}><X size={19} aria-hidden /></button></div>
    <form className="editor-form" onSubmit={submit}>
      {edit.type === "setup" && <label>One-time setup code<input name="code" type="password" required maxLength={100} autoComplete="off" /></label>}
      {edit.type === "grant" && <>
        <p>Enter the email they will use to sign in. The role takes effect on their first sign-in, or immediately if they already have an account.</p>
        <div className="fields-grid">
          <label>Portal email<input name="email" type="email" required maxLength={180} /></label>
          <label>Role<select name="role"><option value="client">Family / client</option><option value="staff">Nurse / staff</option></select></label>
        </div>
      </>}
      {edit.type === "user" && <><p>{edit.record.name} <span className="muted">({edit.record.email})</span></p><label>Role<select name="role" defaultValue={edit.record.role}><option value="client">Client</option><option value="staff">Staff</option></select></label><p className="muted">Staff can view shifts assigned to their portal email. Clients can submit requests and reviews.</p></>}
      {edit.type === "request" && <>
        <dl className="record-details"><div><dt>Reference</dt><dd>{edit.record.id.slice(0, 8).toUpperCase()}</dd></div><div><dt>Name</dt><dd>{edit.record.name}</dd></div><div><dt>Phone</dt><dd><a className="text-link" href={`tel:${edit.record.phone}`}>{edit.record.phone}</a></dd></div><div><dt>Area</dt><dd>{edit.record.area}</dd></div><div><dt>Service</dt><dd>{edit.record.service}</dd></div><div><dt>Timing</dt><dd>{edit.record.timing}</dd></div></dl>
        <label>Status<select name="status" defaultValue={edit.record.status}>{requestStatuses.map(status => <option key={status}>{status}</option>)}</select></label>
        <label>Internal note<textarea name="note" defaultValue={edit.record.internal_note} maxLength={2500} /></label>
      </>}
      {edit.type === "review" && (edit.record ? <>
        <dl className="record-details"><div><dt>Reviewer</dt><dd>{edit.record.reviewer}</dd></div><div><dt>Staff</dt><dd>{edit.record.staff}</dd></div><div><dt>Patient</dt><dd>{edit.record.patient}</dd></div><div><dt>Address</dt><dd>{edit.record.address}</dd></div><div><dt>Review date</dt><dd>{dateLabel(edit.record.review_date)}</dd></div><div><dt>Signature</dt><dd>{edit.record.signature}</dd></div></dl>
        <dl className="answer-list">{reviewQuestions.map((question, index) => { const check = edit.record?.checks[index]; return <div key={question}><dt>{question}</dt><dd><strong>{check?.answer}</strong>{check?.note && <span>{check.note}</span>}</dd></div>; })}</dl>
        {edit.record.remarks && <p><strong>Additional remarks</strong><br />{edit.record.remarks}</p>}
        {admin && <><label>Status<select name="status" defaultValue={edit.record.status}>{reviewStatuses.map(status => <option key={status}>{status}</option>)}</select></label><label>Internal note<textarea name="note" defaultValue={edit.record.internal_note} maxLength={2500} /></label></>}
      </> : <ReviewFields />)}
      {edit.type === "record" && module && <>
        <div className="fields-grid">{module.fields.map(field => <label className={field.type === "textarea" ? "full" : undefined} key={field.key}>{field.label}
          {field.options ? <select name={field.key} required={!field.optional} defaultValue={edit.record?.detail[field.key] || (field.key === "visibility" ? "Private" : "")}>
            {field.key !== "visibility" && <option value="">Select a unit</option>}
            {field.options.map(option => <option key={option}>{option}</option>)}
          </select> : field.type === "textarea" ? <textarea name={field.key} maxLength={2500} required={!field.optional} defaultValue={edit.record?.detail[field.key]} /> : <input name={field.key} type={field.type ?? "text"} maxLength={180} required={!field.optional} min={field.type === "number" ? 0 : undefined} step={field.type === "number" ? (field.key === "quantity" ? 1 : ".01") : undefined} defaultValue={edit.record?.detail[field.key]} />}
        </label>)}</div>
        <label>Status<select name="status" defaultValue={edit.record?.status ?? module.statuses[0]}>{module.statuses.map(status => <option key={status}>{status}</option>)}</select></label>
      </>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="editor-actions"><button type="button" className="button button-light" disabled={pending} onClick={close}>{showSubmit ? "Cancel" : "Close"}</button>{showSubmit && <button className="button button-primary" disabled={pending}>{pending ? "Saving…" : edit.type === "review" && !edit.record ? "Submit review" : "Save"}</button>}</div>
    </form>
    {edit.type === "record" && edit.record && module?.id === "staff" && <details className="care-edit staff-history" onToggle={event => {
      if (event.currentTarget.open) setShowHistory(true);
    }}>
      <summary>Work history for the saved profile</summary>
      {showHistory && <StaffWorkHistory recordId={edit.record.id} />}
    </details>}
  </dialog>;
}

export function Portal({ signOut, localAccount, joinNursingTeam }: { signOut: string; localAccount?: "administrator" | "nurse" | "family"; joinNursingTeam: boolean }) {
  const [account, setAccount] = useState<AccountRow>();
  const [canSetUp, setCanSetUp] = useState(false);
  const [section, setSection] = useState("");
  const [revision, setRevision] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [grants, setGrants] = useState<AccessGrant[]>([]);
  const [grantBusy,setGrantBusy] = useState(false);
  const [counts, setCounts] = useState<Counts>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [edit, setEdit] = useState<Edit>();
  const [navigation, setNavigation] = useState(false);
  const [finance, setFinance] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    readAgency<{ account: AccountRow; canSetUp: boolean }>("self", controller.signal).then(data => {
      setAccount(data.account);
      setCanSetUp(data.canSetUp);
      const role = data.account.role;
      let firstSection = role === "staff" ? "my-shifts" : "my-requests";
      if (role === "admin") firstSection = "overview";
      else if (joinNursingTeam || (localAccount === "nurse" && role === "client")) firstSection = "my-nurse-profile";
      setSection(current => current || firstSection);
    }).catch(failure => { if (!controller.signal.aborted) { setError(failure.message); setLoading(false); } });
    return () => controller.abort();
  }, [joinNursingTeam, localAccount]);

  useEffect(() => {
    if (!section || dedicatedSections.has(section)) return;
    const controller = new AbortController();
    readAgency<{ rows?: Row[]; counts?: Counts; grants?:AccessGrant[] }>(section, controller.signal).then(data => {
      setRows(data.rows ?? []);
      setGrants(data.grants ?? []);
      setCounts(data.counts);
      setLoading(false);
    }).catch(failure => { if (!controller.signal.aborted) { setError(failure.message); setLoading(false); } });
    return () => controller.abort();
  }, [revision, section]);

  function choose(next: string) {
    setNavigation(false);
    if (next === section) return;
    setSearch("");
    setNotice("");
    setError("");
    setLoading(true);
    setSection(next);
  }

  async function onSaved(message: string) {
    setEdit(undefined);
    setNotice(message);
    setError("");
    if (edit?.type === "setup") {
      try {
        const data = await readAgency<{ account: AccountRow }>("self");
        setAccount(data.account);
        setCanSetUp(false);
        choose("overview");
      } catch (failure) { setError(failure instanceof Error ? failure.message : "Reload the portal to see your updated access."); }
    }
    setRevision(value => value + 1);
  }

  async function revokeAccess(email: string) {
    setGrantBusy(true);
    setNotice("");
    setError("");
    try {
      await saveAgency({ action:"revoke-access-grant",email });
      await onSaved("Pending access removed.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Access could not be removed.");
    } finally {
      setGrantBusy(false);
    }
  }

  const admin = account?.role === "admin";
  const module = modules.find(item => item.id === section);
  const title = [...adminStart, ...operational, ...financial, ...adminEnd, ...clientMenu, ...staffMenu, nurseProfileNav].find(item => item.id === section)?.name ?? "Care portal";
  const filtered = rows.filter(row => JSON.stringify(row).toLowerCase().includes(search.toLowerCase().trim()));
  const roleLabel = admin ? "Owner administration" : account?.role === "staff" ? "Nurse portal" : "Family portal";

  function table() {
    const open = (label: string, value: Edit) => <button className="text-link inline-button" onClick={() => setEdit(value)}>{label}</button>;
    if (section === "requests" || section === "my-requests") {
      const requestRows = (filtered as RequestRow[]).map(row => [
        <strong key="service">{row.service}</strong>, row.name, row.area, dateLabel(row.created_at), badge(row.status),
        <div className="care-row-actions" key="actions"><a className="text-link" href={`/portal/care/${row.id}`}>View care plan<span className="sr-only"> for {row.name}</span></a>
          {admin && open("Update status",{ type:"request",record:row })}</div>,
      ]);
      return <PageTable columns={["Service", "Requested by", "Area", "Received", "Status", "Details"]} rows={requestRows} message={search ? "No requests match your search." : "There are no care requests yet."} />;
    }
    if (section === "reviews" || section === "my-reviews") {
      return <PageTable columns={["Staff member", "Reviewer", "Date", "Status", "Details"]} rows={(filtered as ReviewRow[]).map(row => [row.staff, row.reviewer, dateLabel(row.review_date), badge(row.status), open("View review", { type: "review", record: row })])} message={search ? "No reviews match your search." : "There are no reviews yet."} />;
    }
    if (section === "users") {
      return <><PageTable columns={["Account", "Email", "Role", "Joined", "Access"]} rows={(filtered as AccountRow[]).map(row => [row.name, row.email, badge(row.role), dateLabel(row.created_at), row.role === "admin" ? "Site owner" : open("Change role", { type: "user", record: row })])} message="No accounts match your search." />
        {grants.length > 0 && <section className="pending-access"><h2>Awaiting sign-in</h2>
          <PageTable columns={["Email","Role","Added","Access"]} rows={grants.filter(grant => grant.email.includes(search.trim().toLowerCase())).map(grant => [
            grant.email,badge(grant.role),dateLabel(grant.created_at),
            <button key={grant.email} className="text-link inline-button" type="button" disabled={grantBusy} onClick={() => void revokeAccess(grant.email)}>Remove pending access</button>,
          ])} message="No pending access matches your search." />
        </section>}
      </>;
    }
    if (section === "my-shifts") {
      return <PageTable columns={["Shift", "Date", "Time", "Area", "Status"]} rows={(filtered as Shift[]).map(row => [row.name, dateLabel(row.date), `${row.start}–${row.end}`, row.area, badge(row.status)])} message={search ? "No shifts match your search." : "No shifts are assigned to your account yet."} />;
    }
    if (!module) return null;
    const visibleFields = module.fields.filter(field => field.type !== "textarea").slice(0, 4);
    return <PageTable columns={[...visibleFields.map(field => field.label), "Status", "Details"]} rows={(filtered as AgencyRecord[]).map(row => [
      ...visibleFields.map(field => field.type === "date" ? dateLabel(row.detail[field.key] || "") : (row.detail[field.key] || "—")), badge(row.status), open("Edit", { type: "record", record: row }),
    ])} message={search ? "No records match your search." : "There are no records in this register yet."} />;
  }

  return <div className="portal-shell">
    <header className="portal-header"><Brand /><div>
      {account && <span className="portal-name">{account.name}</span>}
      <a className="button button-light" href={signOut} target="_top"><LogOut size={16} aria-hidden /> Sign out</a>
      <button className="button button-light icon-button portal-menu-toggle" aria-expanded={navigation} aria-controls="portal-nav" onClick={() => setNavigation(!navigation)} aria-label="Toggle portal navigation">{navigation ? <X size={20} /> : <Menu size={20} />}</button>
    </div></header>
    <div className="portal-body">
      <aside id="portal-nav" className={`portal-nav ${navigation ? "visible" : ""}`} aria-label="Portal navigation">
        {admin ? <>
          <NavGroup title="Overview" items={adminStart} section={section} choose={choose} />
          <NavGroup title="Care operations" items={operational} section={section} choose={choose} />
          <button className="finance-toggle" onClick={() => setFinance(!finance)} aria-expanded={finance}><AgencyIcon name="wallet" size={18} /> Finance<ChevronDown size={15} aria-hidden /></button>
          {finance && <NavGroup title="Finance records" items={financial} section={section} choose={choose} />}
          <NavGroup title="Administration" items={adminEnd} section={section} choose={choose} />
        </> : account && <>
          <NavGroup title={roleLabel} items={account.role === "staff" ? staffMenu : clientMenu} section={section} choose={choose} />
          <NavGroup title="Nursing team" items={[nurseProfileNav]} section={section} choose={choose} />
        </>}
        {canSetUp && !localAccount && <button className="button button-light setup-button" onClick={() => setEdit({ type: "setup" })}>Administrator setup</button>}
      </aside>
      <main className="portal-main" id="portal-content">
        <div className="portal-heading"><div><p className="eyebrow">{account ? roleLabel.toUpperCase() : "HEALTH CARE STATION"}</p><h1>{title}</h1>
          <p>{module?.description ?? descriptions[section]}</p>
        </div><div className="portal-actions">
          {module && <><a className="button button-light" href={`/api/agency/export?module=${module.id}`}>Export CSV</a><button className="button button-primary" onClick={() => setEdit({ type: "record" })}><Plus size={17} aria-hidden /> Add {module.item}</button></>}
          {section === "assignments" && <button className="button button-light" onClick={() => choose("requests")}>Open client care requests</button>}
          {section === "attendance" && <button className="button button-light" onClick={() => choose("care-attendance")}>Open care attendance</button>}
          {section === "nurse-applications" && admin && <CopyFormLink key={section} path="/portal?join=nurse" label="Copy nurse application link" />}
          {section === "requests" && admin && <CopyFormLink key={section} path="/request-care" label="Copy family intake link" />}
          {section === "users" && admin && <><CopyFormLink key={section} path="/portal" label="Copy portal link" /><button className="button button-primary" onClick={() => setEdit({ type:"grant" })}><Plus size={17} aria-hidden /> Add portal access</button></>}
          {section === "my-requests" && <a className="button button-primary" href="/request-care"><Plus size={17} aria-hidden /> Request care</a>}
          {section === "my-reviews" && <button className="button button-primary" onClick={() => setEdit({ type: "review" })}><Plus size={17} aria-hidden /> Write a review</button>}
        </div></div>
        {canSetUp && localAccount === "administrator" && <div className="portal-card setup-panel">
          <div><h2>Activate the test administrator</h2><p>Enter the one-time code from your local .dev.vars file.</p></div>
          <button className="button button-primary" onClick={() => setEdit({ type: "setup" })}>Administrator setup</button>
        </div>}
        {notice && <p className="portal-notice" role="status"><CheckCircle2 size={17} aria-hidden />{notice}</p>}
        {error && <p className="form-error" role="alert"><CircleAlert size={16} aria-hidden /> {error}</p>}
        {section === "my-nurse-profile" && account && !admin ? <NurseProfilePanel email={account.email} name={account.name} />
        : section === "nurse-applications" && admin ? <NurseApplicationsPanel />
        : section === "care-attendance" && admin ? <AttendanceBoard />
        : section === "service-fees" && admin ? <ServiceFeesBoard />
        : (section === "care-invoices" && admin) || (section === "my-invoices" && account?.role === "client") ? <CareInvoicesBoard key={section} />
        : section === "my-shifts" && account?.role === "staff" ? <div className="care-stack"><StaffCareShifts />
          {!loading && rows.length > 0 && <section className="portal-card care-section"><h2>Other assigned shifts</h2>{table()}</section>}
        </div>
        : loading ? <p className="loading" role="status">Loading care portal…</p> : !error && (section === "overview" && counts ? <Dashboard counts={counts} choose={choose} /> : section && <div className="portal-card">
          <div className="table-tools"><label className="search-input"><span className="sr-only">Search {title}</span><Search size={17} aria-hidden /><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search records" /></label><span>{filtered.length} {filtered.length === 1 ? "record" : "records"}</span></div>
          {table()}
        </div>)}
      </main>
    </div>
    {edit && <Editor edit={edit} module={module} admin={admin} close={() => setEdit(undefined)} saved={onSaved} />}
  </div>;
}
