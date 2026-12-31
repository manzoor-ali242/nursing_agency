"use client";

import { CheckCircle2, ChevronDown, CircleAlert, ClipboardList, Copy, Download, LogOut, Menu, Plus, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AgencyIcon } from "@/components/agency-icon";
import { Brand } from "@/components/brand";
import { CareInvoicesBoard,ServiceFeesBoard } from "@/components/care-billing";
import { AttendanceBoard,StaffCareShifts,StaffWorkHistory } from "@/components/care-shifts";
import { NurseApplicationsPanel } from "@/components/nurse-applications";
import { NurseProfilePanel } from "@/components/nurse-profile-panel";
import { ClientCollections, FinanceHistory, MonthlyAccounts, MySalary } from "@/components/monthly-accounts";
import { StaffRequests } from "@/components/staff-work";
import { careWhatsAppUrl } from "@/lib/whatsapp";
import { registerAmount } from "@/lib/monthly-finance";
import { financeRegisterIds, modules, requestStatuses, reviewQuestions, reviewStatuses, type AccessGrant, type AccountRow, type AgencyRecord, type Field, type RequestRow, type ReviewRow } from "@/lib/agency";
import { readAgency, saveAgency } from "@/lib/agency-client";
import { portalWorkspaces, type PortalWorkspace } from "@/lib/portal";
import { careDate, pkr, toMinor } from "@/lib/care";
import { equipmentGuide, legacyEquipmentFields, stockStatus, type InventoryMovement } from "@/lib/equipment";

type Module = (typeof modules)[number];
type Counts = { requests: number; reviews: number; accounts: number; pendingApplications: number; pendingAttendance: number; records: { id: string; count: number }[] };
type Shift = { id: string; name: string; date: string; start: string; end: string; area: string; status: string };
type Row = RequestRow | ReviewRow | AgencyRecord | AccountRow | Shift;
type Edit = { type: "record"; record?: AgencyRecord } | { type: "request"; record: RequestRow } | { type: "review"; record?: ReviewRow } | { type: "user"; record: AccountRow } | { type: "grant" } | { type: "setup" };
type Nav = { id: string; name: string; icon: string };

const operational = [
  ...modules.slice(0, 3),
  { id: "nurse-applications", name: "Nurse applications", icon: "badge" },
  ...modules.slice(3, 5).map(module => module.id === "assignments" ? { ...module,name:"Manual roster" } : module),
  { id: "care-attendance", name: "Care attendance", icon: "clock" },
  { id: "staff-requests", name: "Leave & resignations", icon: "calendar" },
  ...modules.slice(5, 8),
];
const financial = [
  { id: "monthly-accounts", name: "Monthly accounts", icon: "dashboard" },
  { id: "service-fees", name: "Service fees", icon: "wallet" },
  { id: "care-invoices", name: "Client invoices", icon: "receipt" },
  ...modules.slice(8).map(module => module.id === "invoices" ? { ...module, name: "External invoice register" } : module),
];
const adminStart = [
  { id: "overview", name: "Overview", icon: "dashboard" },
  { id: "requests", name: "Care requests", icon: "clipboard" },
  { id: "reviews", name: "Client reviews", icon: "review" },
];
const clientCollections = { id:"client-collections", name:"Client collections", icon:"receipt" };
const adminEnd = [{ id: "users", name: "Users & access", icon: "shield" }];
const clientMenu = [
  { id: "my-requests", name: "My requests", icon: "clipboard" }, { id: "my-invoices", name: "My invoices", icon: "receipt" },
  { id: "my-reviews", name: "My reviews", icon: "review" },
];
const staffMenu = [
  { id: "my-shifts", name: "Visits & attendance", icon: "calendar" },
  { id: "my-pay", name: "Earnings & invoices", icon: "receipt" },
  { id: "staff-requests", name: "Leave & resignations", icon: "calendar" },
];
const nurseProfileNav = { id: "my-nurse-profile", name: "My nursing profile", icon: "badge" };
const descriptions: Record<string, string> = {
  overview: "Manage care, staffing and agency records.",
  users: "Add a person by email or change access for an existing account.",
  "my-requests": "Track care requests you sent while signed in.",
  "my-reviews": "Send feedback directly to the care team.",
  "nurse-applications": "Review applications and grant Staff access.",
  "care-attendance": "Send attendance, review visit invoices and record nurse payments.",
  "service-fees": "Set optional public starting fees. Confirm each booking’s exact charges in its care quote.",
  "care-invoices": "Issue client invoices, download PDFs and track collections.",
  "my-invoices": "View issued invoices, payments and balances for your care.",
  "my-shifts": "See which family you’re visiting, where to go and how much time you have worked.",
  "my-pay": "Track your approved pay, recorded payments and visit statements.",
  "staff-requests": "Review leave and resignation dates and track each decision.",
  "monthly-accounts": "Track money in, money out and payments to nurses by month.",
  "client-collections": "Record payments you received against issued client invoices.",
};
const dedicatedSections = new Set(["my-nurse-profile","my-pay","nurse-applications","care-attendance","service-fees","care-invoices","my-invoices","staff-requests","monthly-accounts","client-collections"]);
const roleOptions = <><option value="client">Family / client</option><option value="staff">Nurse / staff</option><option value="admin">Administrator</option><option value="accountant">Accountant</option></>;
const whatsAppStatus: Record<string,string> = {
  Accepted:"Accepted by WhatsApp", Unavailable:"Automatic alert unavailable", Sending:"Sending",
  Unconfirmed:"Acceptance unconfirmed", Rejected:"Alert rejected",
};

const dates = new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeZone: "Asia/Karachi" });
function dateLabel(value: string) {
  const date = new Date(value.includes(" ") ? value.replace(" ", "T") + "Z" : value);
  return Number.isFinite(date.getTime()) ? dates.format(date) : value;
}
function badge(value: string) {
  const status = ["client","staff","admin","accountant"].includes(value) ? value[0].toUpperCase() + value.slice(1) : value;
  const color = ["Active", "Completed", "Paid", "Reviewed", "Approved", "Resolved", "Reconciled", "Present", "Available", "In stock", "Admin"].includes(status) ? "green"
    : status === "Out of stock" ? "red"
    : ["New", "Pending", "Follow-up", "Late", "On hold", "Onboarding", "Low stock"].includes(status) ? "amber" : "plain";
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
    { label: "Applications to review", id: "nurse-applications", count: counts.pendingApplications, icon: "badge" },
    { label: "Visit invoices to review", id: "care-attendance", count: counts.pendingAttendance, icon: "clock" },
    { label: "Family reviews to check", id: "reviews", count: counts.reviews, icon: "review" },
  ];
  return <>
    <div className="metric-grid">{cards.map(card => <button className="metric-card" key={card.id} onClick={() => choose(card.id)}><span className="icon-tile"><AgencyIcon name={card.icon} size={20} /></span><span>{card.label}</span><strong>{card.count}</strong></button>)}</div>
    <div className="portal-card reports"><h2>Business records</h2><p>Download the inventory, invoice items, payments, purchases, payroll, expenses and other agency registers in one ZIP of CSV files.</p>
      <div className="report-actions">
        <a className="button button-primary" href="/api/agency/export?module=business-records"><Download size={17} aria-hidden />Download business records</a>
        <button type="button" className="button button-light" onClick={() => choose("inventory")}>Equipment &amp; inventory</button>
        <button type="button" className="button button-light" onClick={() => choose("care-invoices")}>Client invoices</button>
      </div>
      <ul>{counts.records.map(item => {
      const module = modules.find(entry => entry.id === item.id);
      return module && <li key={item.id}><button className="text-link inline-button" onClick={() => choose(item.id)}>{module.id === "invoices" ? "External invoice register" : module.name}</button><span>{item.count}</span><a className="text-link" href={`/api/agency/export?module=${item.id}`}>CSV<span className="sr-only"> for {module.name}</span></a></li>;
    })}</ul></div>
  </>;
}

function InventoryHistory() {
  const [rows,setRows] = useState<InventoryMovement[]>();
  const [error,setError] = useState("");
  useEffect(() => {
    const request = new AbortController();
    readAgency<{ rows:InventoryMovement[] }>("inventory-history",request.signal).then(result => setRows(result.rows)).catch(failure => {
      if (!request.signal.aborted) setError(failure.message);
    });
    return () => request.abort();
  },[]);

  if (error) return <p className="form-error" role="alert">{error}</p>;
  if (!rows) return <p role="status">Loading stock movements…</p>;
  return <PageTable columns={["Recorded","Item / SKU","Before","Change","After","Reason / reference"]}
    rows={rows.map(row => {
      const change = row.after_quantity - row.before_quantity;
      return [
        careDate(row.recorded_at,true),
        <div key="item"><strong>{row.item_name}</strong><div className="muted">{row.sku}</div></div>,
        row.before_quantity,change > 0 ? `+${change}` : change,row.after_quantity,
        <div key="reason">{row.reason}{row.reference && <div className="muted inventory-reference">{row.reference}</div>}</div>,
      ];
    })} message="No stock movements have been recorded yet." />;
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
  const inventory = edit.type === "record" && module?.id === "inventory";
  const savedDetails = edit.type === "record" ? edit.record?.detail : undefined;
  const defaults = inventory && savedDetails ? legacyEquipmentFields(savedDetails) : savedDetails;
  const [quantity,setQuantity] = useState(defaults?.quantity ?? "0");
  const [offer,setOffer] = useState(defaults?.offer ?? "Rent or buy");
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
    return { action: "record", module: module?.id, id: edit.record?.id, revision: edit.record?.revision, status: data.status, detail: data };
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

  function renderField(field: Field) {
    const whole = field.key === "quantity" || field.key === "reorderLevel";
    return <label className={field.type === "textarea" ? "full" : undefined} key={field.key}>{field.label}
      {field.options ? <select name={field.key} required={!field.optional}
        defaultValue={defaults?.[field.key] || (field.key === "visibility" ? "Private" : field.key === "offer" ? "Rent or buy" : "")}
        onChange={field.key === "offer" ? event => setOffer(event.target.value) : undefined}>
        {field.key !== "visibility" && field.key !== "offer" && <option value="">Select an option</option>}
        {field.options.map(option => <option key={option}>{option}</option>)}
      </select> : field.type === "textarea" ? <textarea name={field.key} maxLength={2500} required={!field.optional} defaultValue={defaults?.[field.key]} />
        : <input name={field.key} type={field.type ?? "text"} maxLength={180} required={!field.optional}
          min={field.type === "number" ? 0 : undefined} max={inventory && whole ? 1000000 : undefined}
          step={field.type === "number" ? (whole ? 1 : ".01") : undefined}
          defaultValue={field.key === "quantity" && inventory ? quantity : defaults?.[field.key]}
          onChange={field.key === "quantity" && inventory ? event => setQuantity(event.target.value) : undefined} />}
    </label>;
  }

  function inventoryFields(keys: string[]) {
    return keys.map(key => module?.fields.find(field => field.key === key)).filter((field): field is Field => Boolean(field)).map(renderField);
  }

  return <dialog className="editor" ref={dialog} aria-labelledby="editor-title" onCancel={event => { event.preventDefault(); if (!pending) close(); }}>
    <div className="editor-head"><h2 id="editor-title">{heading}</h2><button type="button" className="button button-light icon-button" aria-label="Close" disabled={pending} onClick={close}><X size={19} aria-hidden /></button></div>
    <form className="editor-form" onSubmit={submit}>
      {edit.type === "setup" && <label>One-time setup code<input name="code" type="password" required maxLength={100} autoComplete="off" /></label>}
      {edit.type === "grant" && <>
        <p>Enter the email they will use to sign in. The role takes effect on their first sign-in, or immediately if they already have an account.</p>
        <div className="fields-grid">
          <label>Portal email<input name="email" type="email" required maxLength={180} /></label>
          <label>Role<select name="role">{roleOptions}</select></label>
        </div>
      </>}
      {edit.type === "user" && <><p>{edit.record.name} <span className="muted">({edit.record.email})</span></p><label>Role<select name="role" defaultValue={edit.record.role}>{roleOptions}</select></label></>}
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
        {inventory && <label>Equipment template<select name="template" defaultValue={defaults?.template ?? ""} onChange={event => {
          const template = equipmentGuide.find(item => item.key === event.target.value);
          if (!template) return;
          for (const [key,value] of Object.entries({ name:template.name,category:template.category,publicNotes:template.description })) {
            const field = event.currentTarget.form?.elements.namedItem(key);
            if ((field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) && !field.value) field.value = value;
          }
        }}>
          <option value="">Custom equipment</option>{equipmentGuide.map(template => <option key={template.key} value={template.key}>{template.name}</option>)}
        </select></label>}
        {inventory ? <>
          <fieldset className="register-fieldset"><legend>Item and stock</legend>
            <div className="fields-grid">{inventoryFields(["name","sku","category","model","location","supplier","quantity","reorderLevel"])}
              {edit.record && Number(quantity) !== Number(defaults?.quantity) && <>
                <label>Stock change reason<input name="stockReason" maxLength={180} required placeholder="e.g. Supplier delivery or stock count" /></label>
                <label>Stock reference (optional)<input name="stockReference" maxLength={120} placeholder="e.g. Purchase or invoice number" /></label>
              </>}
            </div>
          </fieldset>
          <fieldset className="register-fieldset"><legend>Pricing in PKR</legend>
            <div className="fields-grid">
              {inventoryFields(["costPrice","offer"])}
              <div hidden={offer === "Rent only"}>{inventoryFields(["salePrice"])}</div>
              <div hidden={offer === "Buy only"}>{inventoryFields(["rentalPrice"])}</div>
              <div hidden={offer === "Buy only"}>{inventoryFields(["rentalUnit"])}</div>
            </div>
            <p className="muted">Leave a public rate blank to show “Ask for price”. Enter the billing period for a rental rate.</p>
          </fieldset>
          <fieldset className="register-fieldset"><legend>Catalogue and notes</legend>
            <div className="fields-grid">{inventoryFields(["visibility","publicNotes","notes"])}</div>
          </fieldset>
        </> : <div className="fields-grid">{module.fields.map(renderField)}</div>}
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
    {edit.type === "record" && edit.record && module && financeRegisterIds.includes(module.id) &&
      <details className="care-edit staff-history" onToggle={event => { if (event.currentTarget.open) setShowHistory(true); }}>
        <summary>Record change history</summary>
        {showHistory && <FinanceHistory id={edit.record.id} fields={module.fields} />}
      </details>}
  </dialog>;
}

export function Portal({ signOut, postSignOut, workspace, account, canSetUp, initialSection }: {
  signOut: string; postSignOut?: boolean; workspace: PortalWorkspace; account: AccountRow; canSetUp: boolean; initialSection: string;
}) {
  const [section, setSection] = useState(initialSection);
  const [revision, setRevision] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [grants, setGrants] = useState<AccessGrant[]>([]);
  const [grantBusy,setGrantBusy] = useState(false);
  const [alertBusy,setAlertBusy] = useState("");
  const [counts, setCounts] = useState<Counts>();
  const [loading, setLoading] = useState(Boolean(initialSection));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [edit, setEdit] = useState<Edit>();
  const [navigation, setNavigation] = useState(false);
  const [finance, setFinance] = useState(initialSection === "care-invoices");
  const [stockFilter,setStockFilter] = useState("");
  const [showStockHistory,setShowStockHistory] = useState(false);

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
    if (financial.some(item => item.id === next)) setFinance(true);
    if (next === section) return;
    setSearch("");
    setStockFilter("");
    setShowStockHistory(false);
    setNotice("");
    setError("");
    setLoading(true);
    setSection(next);
  }

  async function onSaved(message: string) {
    setEdit(undefined);
    setNotice(message);
    setError("");
    if (edit?.type === "setup") window.location.assign("/portal/admin");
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

  async function retryAlert(id: string) {
    setAlertBusy(id);
    setError("");
    setNotice("");
    try {
      const { status } = await saveAgency<{status:string}>({ action:"retry-whatsapp",id });
      await onSaved(whatsAppStatus[status] ?? status);
    } catch (failure) {
      setNotice(failure instanceof Error ? failure.message : "The WhatsApp alert could not be sent.");
    } finally { setAlertBusy(""); }
  }

  const admin = account.role === "admin" && workspace === "admin";
  const accountant = account.role === "accountant" && workspace === "accountant";
  const module = modules.find(item => item.id === section);
  const title = [...adminStart, ...operational, ...financial, ...adminEnd, ...clientMenu, ...staffMenu, nurseProfileNav, clientCollections].find(item => item.id === section)?.name ?? "Administrator setup";
  const inventoryRows = section === "inventory" ? rows.filter((row): row is AgencyRecord => "detail" in row) : [];
  const inventoryStats = inventoryRows.reduce((stats,row) => {
    const stock = stockStatus(row.detail,row.status);
    if (row.status === "Available") stats.available += Number(row.detail.quantity) || 0;
    if (stock === "Low stock" || stock === "Out of stock") stats.reorder += 1;
    if (row.detail.visibility === "Published" && row.status === "Available" && Number(row.detail.quantity) > 0) stats.listed += 1;
    return stats;
  },{ available:0,reorder:0,listed:0 });
  const searchTerm = search.toLowerCase().trim();
  const filtered = section === "inventory"
    ? inventoryRows.filter(row => (!stockFilter || stockStatus(row.detail,row.status) === stockFilter) &&
      [row.detail.name,row.detail.sku,row.detail.location,row.detail.supplier,row.detail.model,row.detail.category]
        .some(value => value?.toLowerCase().includes(searchTerm)))
      .sort((left,right) => left.detail.name.localeCompare(right.detail.name))
    : rows.filter(row => JSON.stringify(row).toLowerCase().includes(searchTerm));
  const roleLabel = portalWorkspaces[workspace].title;

  function table() {
    const open = (label: string, value: Edit) => <button className="text-link inline-button" onClick={() => setEdit(value)}>{label}</button>;
    if (section === "requests" || section === "my-requests") {
      const requestRows = (filtered as RequestRow[]).map(row => [
        <div key="service"><strong>{row.service}</strong><p className="muted">{row.id.slice(0,8).toUpperCase()}</p></div>,
        row.patient_name || row.name, [row.area,row.city].filter(Boolean).join(", "), dateLabel(row.created_at), badge(row.status),
        ...(admin ? [<div key="alert">{whatsAppStatus[row.whatsapp_status ?? "Unavailable"]}
          {["Rejected","Unavailable"].includes(row.whatsapp_status ?? "") && <p><button type="button" className="text-link inline-button"
            disabled={Boolean(alertBusy)} onClick={() => void retryAlert(row.id)}>Send alert</button></p>}
        </div>] : []),
        <div className="care-row-actions" key="actions"><a className="text-link" href={`/portal/care/${row.id}`}>{!admin && row.quote_status === "Shared" && row.status !== "Closed" ? "Review quote" : "View care plan"}<span className="sr-only"> for {row.patient_name || row.name}</span></a>
          {admin && open("Update status",{ type:"request",record:row })}</div>,
      ]);
      return <PageTable columns={["Service", "Person receiving care", "Location", "Received", "Status", ...(admin ? ["WhatsApp alert"] : []), "Details"]} rows={requestRows} message={search ? "No requests match your search." : "There are no care requests yet."} />;
    }
    if (section === "reviews" || section === "my-reviews") {
      return <PageTable columns={["Staff member", "Reviewer", "Date", "Status", "Details"]} rows={(filtered as ReviewRow[]).map(row => [row.staff, row.reviewer, dateLabel(row.review_date), badge(row.status), open("View review", { type: "review", record: row })])} message={search ? "No reviews match your search." : "There are no reviews yet."} />;
    }
    if (section === "users") {
      return <><PageTable columns={["Account", "Email", "Role", "Joined", "Access"]} rows={(filtered as AccountRow[]).map(row => [row.name, row.email, badge(row.role), dateLabel(row.created_at), row.is_owner ? "Site owner" : open("Change role", { type: "user", record: row })])} message="No accounts match your search." />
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
    if (module.id === "inventory") {
      return <PageTable columns={["Equipment","SKU","Units in stock","Purchase cost","Sale price","Rental price","Catalogue","Stock status","Details"]}
        rows={(filtered as AgencyRecord[]).map(record => {
          const item = legacyEquipmentFields(record.detail);
          const cost = item.costPrice ? toMinor(item.costPrice) : null;
          const sale = item.offer !== "Rent only" && item.salePrice ? toMinor(item.salePrice) : null;
          const rent = item.offer !== "Buy only" && item.rentalPrice ? toMinor(item.rentalPrice) : null;
          return [
            <div key="equipment"><strong>{item.name}</strong>{(item.category || item.model) && <p className="muted">{[item.category,item.model].filter(Boolean).join(" · ")}</p>}</div>,
            item.sku,<div key="stock"><strong>{item.quantity}</strong><div className="muted">{item.location}</div></div>,
            cost === null ? "—" : pkr(cost),sale === null ? "—" : pkr(sale),
            rent === null ? "—" : [pkr(rent),item.rentalUnit?.toLowerCase()].filter(Boolean).join(" / "),
            item.visibility || "Private",badge(stockStatus(item,record.status)),open("Edit",{ type:"record",record }),
          ];
        })} message={search || stockFilter ? "No equipment matches the selected filters." : "Add your first item to start tracking stock and prices."} />;
    }
    const visibleFields = module.fields.filter(field => field.type !== "textarea").slice(0, 4);
    return <PageTable columns={[...visibleFields.map(field => field.label), ...(module.id === "payroll" ? ["Net pay","Paid date"] : []), "Status", "Details"]} rows={(filtered as AgencyRecord[]).map(row => [
      ...visibleFields.map(field => field.type === "date" ? dateLabel(row.detail[field.key] || "") : (row.detail[field.key] || "—")),
      ...(module.id === "payroll" ? [pkr(registerAmount(row.detail.gross)-registerAmount(row.detail.deductions)),row.detail.paidDate ? dateLabel(row.detail.paidDate) : "—"] : []),
      badge(row.status), open("Edit", { type: "record", record: row }),
    ])} message={search ? "No records match your search." : "There are no records in this register yet."} />;
  }

  return <div className="portal-shell">
    <header className="portal-header"><Brand /><div>
      <span className="portal-name">{account.name}</span>
      <a className="text-link portal-index-link" href="/portal">All portals</a>
      {postSignOut ? <form method="post" action={signOut}><button className="button button-light" type="submit"><LogOut size={16} aria-hidden /> Sign out</button></form>
        : <a className="button button-light" href={signOut} target="_top"><LogOut size={16} aria-hidden /> Sign out</a>}
      <button className="button button-light icon-button portal-menu-toggle" aria-expanded={navigation} aria-controls="portal-nav" onClick={() => setNavigation(!navigation)} aria-label="Toggle portal navigation">{navigation ? <X size={20} /> : <Menu size={20} />}</button>
    </div></header>
    <div className="portal-body">
      <aside id="portal-nav" className={`portal-nav ${navigation ? "visible" : ""}`} aria-label="Portal navigation">
        {admin ? <>
          <NavGroup title="Overview" items={adminStart} section={section} choose={choose} />
          <NavGroup title="Care operations" items={operational} section={section} choose={choose} />
          <button className="finance-toggle" onClick={() => setFinance(!finance)} aria-expanded={finance}><AgencyIcon name="wallet" size={18} /> Finance<ChevronDown size={15} aria-hidden /></button>
          {finance && <NavGroup title="Finance records" items={financial} section={section} choose={choose} />}
          {Boolean(account.is_owner) && <NavGroup title="Administration" items={adminEnd} section={section} choose={choose} />}
        </> : accountant ? <NavGroup title="Finance" items={[financial[0],clientCollections,...financial.filter(item => financeRegisterIds.includes(item.id))]} section={section} choose={choose} />
          : workspace === "nurse" ? <NavGroup title={roleLabel} items={account.role === "staff" ? [...staffMenu,nurseProfileNav] : [nurseProfileNav]} section={section} choose={choose} />
          : workspace === "family" ? <NavGroup title={roleLabel} items={clientMenu} section={section} choose={choose} />
          : <a className="text-link" href="/portal">All care portals</a>}
      </aside>
      <main className="portal-main" id="portal-content">
        <div className="portal-heading"><div><p className="eyebrow">{roleLabel.toUpperCase()}</p><h1>{title}</h1>
          <p>{section === "assignments" ? "View previous roster entries. Open a care request to assign a nurse with a family, address and payable visit." : module?.description ?? descriptions[section]}</p>
        </div><div className="portal-actions">
          {module && <><a className="button button-light" href={`/api/agency/export?module=${module.id}`}>
            <Download size={17} aria-hidden />{module.id === "inventory" ? "Inventory CSV" : "Export CSV"}</a>
            {module.id !== "assignments" && <button className="button button-primary" onClick={() => setEdit({ type: "record" })}>
              <Plus size={17} aria-hidden />{module.id === "invoices" ? "Log external invoice" : `Add ${module.item}`}</button>}</>}
          {section === "assignments" && <button className="button button-primary" onClick={() => choose("requests")}>Assign from a care request</button>}
          {section === "attendance" && <button className="button button-light" onClick={() => choose("care-attendance")}>Open care attendance</button>}
          {section === "nurse-applications" && admin && <CopyFormLink key={section} path="/portal/nurse?view=profile" label="Copy nurse application link" />}
          {section === "requests" && admin && <CopyFormLink key={section} path="/request-care" label="Copy family intake link" />}
          {section === "users" && admin && <><CopyFormLink key={section} path="/portal" label="Copy portal link" /><button className="button button-primary" onClick={() => setEdit({ type:"grant" })}><Plus size={17} aria-hidden /> Add portal access</button></>}
          {section === "my-requests" && <><a className="button button-light" href={careWhatsAppUrl()} target="_blank" rel="noreferrer">Chat on WhatsApp</a><a className="button button-light" href="/equipment">Browse equipment</a><a className="button button-primary" href="/request-care"><Plus size={17} aria-hidden /> Request care</a></>}
          {section === "my-reviews" && <button className="button button-primary" onClick={() => setEdit({ type: "review" })}><Plus size={17} aria-hidden /> Write a review</button>}
        </div></div>
        {canSetUp && <div className="portal-card setup-panel">
          <div><h2>Activate the owner account</h2><p>Enter the agency’s one-time setup code to activate administrator access.</p></div>
          <button className="button button-primary" onClick={() => setEdit({ type: "setup" })}>Enter setup code</button>
        </div>}
        {notice && <p className="portal-notice" role="status"><CheckCircle2 size={17} aria-hidden />{notice}</p>}
        {error && <p className="form-error" role="alert"><CircleAlert size={16} aria-hidden /> {error}</p>}
        {section === "my-nurse-profile" && workspace === "nurse" ? <NurseProfilePanel email={account.email} name={account.name} staff={account.role === "staff"} />
        : section === "nurse-applications" && admin ? <NurseApplicationsPanel />
        : section === "care-attendance" && admin ? <AttendanceBoard />
        : section === "staff-requests" && (admin || account.role === "staff") ? <StaffRequests admin={admin} />
        : section === "monthly-accounts" && (admin || accountant) ? <MonthlyAccounts />
        : section === "client-collections" && accountant ? <ClientCollections />
        : section === "service-fees" && admin ? <ServiceFeesBoard />
        : (section === "care-invoices" && admin) || (section === "my-invoices" && account?.role === "client") ? <CareInvoicesBoard key={section} admin={admin} />
        : section === "my-pay" && account.role === "staff" ? <div className="care-stack"><MySalary /><StaffCareShifts key={section} earnings /></div>
        : section === "my-shifts" && account.role === "staff" ? <div className="care-stack"><StaffCareShifts key={section} />
          {!loading && rows.length > 0 && <section className="portal-card care-section"><h2>Other assigned shifts</h2>{table()}</section>}
        </div>
        : loading ? <p className="loading" role="status">Loading care portal…</p> : !error && (section === "overview" && counts ? <Dashboard counts={counts} choose={choose} /> : section && <div className="care-stack">
          {section === "inventory" && <>
            <dl className="portal-card inventory-summary">
              <div><dt>Inventory items</dt><dd>{inventoryRows.length}</dd></div>
              <div><dt>Units available</dt><dd>{inventoryStats.available}</dd></div>
              <div><dt>Low or out of stock</dt><dd>{inventoryStats.reorder}</dd></div>
              <div><dt>Listed in catalogue</dt><dd>{inventoryStats.listed}</dd></div>
            </dl>
            <div className="report-actions">
              <a className="button button-light" href="/api/agency/export?module=published-price-list"><Download size={17} aria-hidden />Published price list CSV</a>
              <a className="button button-light" href="/equipment">View public catalogue</a>
              <button className="button button-light" onClick={() => { choose("requests"); setSearch("Medical Equipment"); }}>Equipment requests</button>
            </div>
          </>}
          <div className="portal-card">
            <div className="table-tools">
              <label className="search-input"><span className="sr-only">Search {title}</span><Search size={17} aria-hidden /><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder={section === "inventory" ? "Find item, SKU or supplier" : "Search records"} /></label>
              {section === "inventory" && <label className="inventory-filter"><span className="sr-only">Stock status</span><select value={stockFilter} onChange={event => setStockFilter(event.target.value)}>
                <option value="">All stock statuses</option>
                {["In stock","Low stock","Out of stock","Issued","Maintenance","Retired"].map(status => <option key={status}>{status}</option>)}
              </select></label>}
              <span>{filtered.length} {filtered.length === 1 ? "record" : "records"}</span>
            </div>
            {table()}
          </div>
          {section === "inventory" && <section className="portal-card care-section">
            <div className="record-heading">
              <h2>Stock history</h2>
              <a className="button button-light" href="/api/agency/export?module=stock-history"><Download size={17} aria-hidden />Stock history CSV</a>
            </div>
            <details className="care-edit" onToggle={event => setShowStockHistory(event.currentTarget.open)}>
              <summary>View recent stock movements</summary>
              {showStockHistory && <InventoryHistory key={revision} />}
            </details>
          </section>}
        </div>)}
      </main>
    </div>
    {edit && <Editor edit={edit} module={module} admin={admin} close={() => setEdit(undefined)} saved={onSaved} />}
  </div>;
}
