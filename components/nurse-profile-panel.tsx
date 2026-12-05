"use client";

import { Check, FileText, IdCard, ImagePlus, ShieldCheck, Upload } from "lucide-react";
import { useEffect,useRef,useState,type FormEvent } from "react";
import { nurseAvailability,nurseDocumentLimit,nurseDocumentSlots,nurseDocumentUrl,
  type NurseApplication,type NurseDocument,type NurseDocumentKind } from "@/lib/nurse-applications";

type ApplicationData = { profile:NurseApplication|null; documents:NurseDocument[] };
type Draft = Record<"name"|"phone"|"area"|"qualification"|"experience"|"specialties"|"registration"|"availability"|"remarks",string>;
type DraftDocuments = Partial<Record<NurseDocumentKind,File|"remove">>;

const steps = [
  { navigation:"Contact",title:"Your contact details",description:"The care team will use these details to contact you about your application." },
  { navigation:"Experience",title:"Your nursing experience",description:"Share your qualifications and the shifts you can take." },
  { navigation:"Documents",title:"Upload your documents",description:"Add clear copies of any documents you want the administrator to review." },
  { navigation:"Review",title:"Review your application",description:"Check your details and attachments before sending them to the agency." },
];

function makeDraft(profile:NurseApplication|null,name:string):Draft {
  return {
    name:profile?.name ?? name,phone:profile?.phone ?? "",area:profile?.area ?? "",
    qualification:profile?.qualification ?? "",experience:profile ? String(profile.experience) : "",
    specialties:profile?.specialties ?? "",registration:profile?.registration ?? "",
    availability:profile?.availability ?? "",remarks:profile?.remarks ?? "",
  };
}

function fileSize(bytes:number) {
  return bytes < 1024*1024 ? `${Math.max(1,Math.round(bytes/1024))} KB` : `${(bytes/(1024*1024)).toFixed(1)} MB`;
}

export function DocumentStatus({ status }:{ status:NurseDocument["status"] }) {
  const color = status === "Reviewed" ? "green" : status === "Needs replacement" ? "red" : "plain";
  return <span className={`status status-${color}`}>{status}</span>;
}

function DocumentSlot({ slot,stored,change,onChange,disabled }:{
  slot:(typeof nurseDocumentSlots)[number]; stored?:NurseDocument; change?:File|"remove";
  onChange:(change?:File|"remove")=>void; disabled:boolean;
}) {
  const [error,setError] = useState("");
  const [preview,setPreview] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const picked = typeof change === "object" ? change : undefined;
  const Icon = slot.kind === "photo" ? ImagePlus : slot.kind.startsWith("cnic") ? IdCard : FileText;

  useEffect(() => {
    if (!picked || !slot.imageOnly) return;
    const url = URL.createObjectURL(picked);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  },[picked,slot.imageOnly]);

  function pick(file:File|undefined) {
    if (!file) return;
    setError("");
    if (!file.size || file.size > nurseDocumentLimit) { setError("Choose a nonempty file up to 4 MB."); return; }
    const valid = slot.imageOnly ? /\.(jpe?g|png)$/i : /\.(pdf|jpe?g|png)$/i;
    if (!valid.test(file.name)) { setError(slot.imageOnly ? "Choose a JPG or PNG image." : "Choose a PDF, JPG or PNG file."); return; }
    onChange(file);
  }

  const photo = slot.imageOnly && (picked ? preview : stored && change !== "remove" ? nurseDocumentUrl(stored.id) : "");
  return <div className="nurse-upload-slot">
    <div className="nurse-upload-symbol">
      {photo ? <img src={photo} alt="Profile photo preview" width={56} height={56} /> : <Icon size={22} strokeWidth={1.7} aria-hidden />}
    </div>
    <div className="nurse-upload-info">
      <h4>{slot.label}</h4><p>{slot.hint}</p>
      {picked ? <p title={picked.name} className="nurse-file-name"><strong>{picked.name}</strong> · {fileSize(picked.size)}</p>
        : change === "remove" ? <p>Will be removed when you save.</p>
        : stored && <div className="nurse-document-meta"><DocumentStatus status={stored.status} /><span>{fileSize(stored.size_bytes)}</span><a className="text-link" href={nurseDocumentUrl(stored.id)} download={stored.kind === "photo" || undefined}>Download</a></div>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
    <div className="nurse-upload-actions">
      <input ref={input} className="sr-only" type="file" tabIndex={-1} aria-label={slot.label}
        accept={slot.imageOnly ? ".jpg,.jpeg,.png" : ".pdf,.jpg,.jpeg,.png"} disabled={disabled}
        onChange={event => { pick(event.target.files?.[0]); event.target.value = ""; }} />
      <button type="button" className="button button-light" disabled={disabled} onClick={() => input.current?.click()}><Upload size={15} aria-hidden /> {stored || picked ? "Replace" : "Choose file"}<span className="sr-only"> for {slot.label}</span></button>
      {(change || stored) && <button type="button" disabled={disabled} className="text-link inline-button"
        onClick={() => { setError(""); onChange(change ? undefined : "remove"); }}>{change ? "Undo change" : "Remove file"}<span className="sr-only"> for {slot.label}</span></button>}
    </div>
  </div>;
}

function ApplicationWizard({ email,name,data,saved,notice,reload }:{
  email:string; name:string; data:ApplicationData; saved:(result:ApplicationData,message:string)=>void; notice:string; reload:()=>void;
}) {
  const approved = data.profile?.status === "Approved";
  const [draft,setDraft] = useState(() => makeDraft(data.profile,name));
  const [changes,setChanges] = useState<DraftDocuments>({});
  const [step,setStep] = useState(notice ? 3 : 0);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [stale,setStale] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  const hasChanges = Object.values(changes).some(value => value !== undefined);

  useEffect(() => {
    if (previousStep.current !== step) heading.current?.focus();
    previousStep.current = step;
  },[step]);

  function update<K extends keyof Draft>(key:K,value:Draft[K]) {
    setDraft(fields => ({ ...fields,[key]:value }));
  }

  function slot(kind:NurseDocumentKind) {
    return data.documents.find(document => document.kind === kind);
  }

  async function next(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < steps.length-1) { setStep(step+1); return; }
    if (busy || (approved && !hasChanges)) return;
    setBusy(true);
    setError("");
    setStale(false);
    const form = new FormData();
    for (const [key,value] of Object.entries(draft)) form.append(key,value);
    form.append("revision",String(data.profile?.revision ?? 0));
    for (const entry of nurseDocumentSlots) {
      const change = changes[entry.kind];
      if (change instanceof File) form.set(entry.kind,change);
      else if (change === "remove") form.set("remove_" + entry.kind,"yes");
    }
    try {
      const response = await fetch("/api/nurse-documents",{ method:"PUT",body:form });
      if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error(response.status === 413 ? "The upload is too large. Check each file is 4 MB or smaller." : "The application could not be saved. Please try again.");
      }
      const result = await response.json() as ApplicationData & {error?:string};
      if (!response.ok) {
        setStale(response.status === 409);
        throw new Error(result.error ?? "The application could not be saved.");
      }
      saved(result,approved ? "Your document changes were saved for review." : "Your nursing application was sent to the agency.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The application could not be saved.");
    } finally { setBusy(false); }
  }

  const submitLabel = approved ? "Save document changes" : data.profile?.status === "Declined" ? "Resubmit application" :
    data.profile ? "Save and send for review" : "Submit application";

  return <div className="nurse-wizard-layout">
    {notice && <p className="portal-notice" role="status"><Check size={18} aria-hidden />{notice}</p>}
    {data.profile && <div className="portal-card application-status">
      <span className={`status status-${approved ? "green" : data.profile.status === "Declined" ? "red" : "amber"}`}>{data.profile.status}</span>
      <p>{approved ? "Your application was approved. You can update your documents here." : data.profile.status === "Declined" ? "You can update your details and apply again." : "The agency is reviewing your application."}</p>
      {approved && step !== 2 && <button type="button" className="text-link inline-button" disabled={busy} onClick={() => setStep(2)}>Manage documents</button>}
    </div>}
    <form className="portal-card nurse-wizard" onSubmit={next} aria-busy={busy}>
      <nav aria-label="Application steps"><ol className="nurse-steps">
        {steps.map((entry,index) => <li key={entry.navigation}>
          <button type="button" aria-current={index === step ? "step" : undefined} disabled={busy || index > step}
            onClick={() => setStep(index)} className={index < step ? "step-completed" : undefined}>
            <span className="nurse-step-marker" aria-hidden>{index < step ? <Check size={15} /> : index+1}</span><span>{entry.navigation}</span>
          </button>
        </li>)}
      </ol></nav>
      <div className="nurse-step-content">
        <header className="nurse-step-heading"><p className="eyebrow">STEP {step+1} OF {steps.length}</p><h2 ref={heading} tabIndex={-1}>{steps[step].title}</h2><p>{steps[step].description}</p></header>
        {step === 0 && <div className="fields-grid">
          <label>Full name<input name="name" autoComplete="name" value={draft.name} onChange={event => update("name",event.target.value)} readOnly={approved} required maxLength={100} /></label>
          <label>Sign-in email<input name="email" type="email" value={email} readOnly /></label>
          <label>Phone number<input name="phone" type="tel" autoComplete="tel" placeholder="03XX XXXXXXX" value={draft.phone} onChange={event => update("phone",event.target.value)} readOnly={approved} required maxLength={22} /></label>
          <label>Karachi area<input name="area" autoComplete="address-level3" placeholder="e.g. Korangi" value={draft.area} onChange={event => update("area",event.target.value)} readOnly={approved} required maxLength={100} /></label>
        </div>}
        {step === 1 && <fieldset className="nurse-profile-fields" disabled={approved}>
          <legend className="sr-only">Professional details</legend>
          <div className="fields-grid">
            <label>Nursing qualification<input name="qualification" placeholder="e.g. BSN or General Nursing Diploma" required maxLength={120} value={draft.qualification} onChange={event => update("qualification",event.target.value)} /></label>
            <label>Years of experience<input name="experience" type="number" min={0} max={65} step={1} required value={draft.experience} onChange={event => update("experience",event.target.value)} /></label>
            <label>Shift availability<select name="availability" required value={draft.availability} onChange={event => update("availability",event.target.value)}><option value="" disabled>Select availability</option>{nurseAvailability.map(option => <option key={option}>{option}</option>)}</select></label>
            <label>PNMC registration number (optional)<input name="registration" maxLength={100} value={draft.registration} onChange={event => update("registration",event.target.value)} /></label>
          </div>
          <label>Specialties (optional)<input name="specialties" maxLength={240} placeholder="e.g. elderly care or post-operative care" value={draft.specialties} onChange={event => update("specialties",event.target.value)} /></label>
          <label>Notes for the administrator (optional)<textarea name="remarks" maxLength={1500} value={draft.remarks} onChange={event => update("remarks",event.target.value)} /></label>
        </fieldset>}
        {step === 2 && <>
          <div className="nurse-privacy-note"><ShieldCheck size={21} aria-hidden /><div><strong>Private recruitment documents</strong><p>Only you and the agency administrator can access these files. Use JPG or PNG for your photo and PDF, JPG or PNG for documents. Each file can be up to 4 MB.</p></div></div>
          <section className="nurse-document-group"><h3>Photo and credentials</h3>{nurseDocumentSlots.filter(entry => !entry.kind.startsWith("cnic")).map(entry =>
            <DocumentSlot key={entry.kind} slot={entry} stored={slot(entry.kind)} change={changes[entry.kind]} disabled={busy} onChange={value => setChanges(current => ({ ...current,[entry.kind]:value }))} />
          )}</section>
          <section className="nurse-document-group"><h3>Identity documents <span className="optional">(optional)</span></h3>{nurseDocumentSlots.filter(entry => entry.kind.startsWith("cnic")).map(entry =>
            <DocumentSlot key={entry.kind} slot={entry} stored={slot(entry.kind)} change={changes[entry.kind]} disabled={busy} onChange={value => setChanges(current => ({ ...current,[entry.kind]:value }))} />
          )}</section>
        </>}
        {step === 3 && <div className="nurse-review-summary">
          <section><header><h3>Contact</h3><button type="button" className="text-link inline-button" disabled={busy} onClick={() => setStep(0)}>{approved ? "View" : "Edit"} contact</button></header>
            <dl className="record-details"><div><dt>Name</dt><dd>{draft.name}</dd></div><div><dt>Sign-in email</dt><dd>{email}</dd></div><div><dt>Phone</dt><dd>{draft.phone}</dd></div><div><dt>Karachi area</dt><dd>{draft.area}</dd></div></dl>
          </section>
          <section><header><h3>Nursing experience</h3><button type="button" className="text-link inline-button" disabled={busy} onClick={() => setStep(1)}>{approved ? "View" : "Edit"} experience</button></header>
            <dl className="record-details"><div><dt>Qualification</dt><dd>{draft.qualification}</dd></div><div><dt>Years of experience</dt><dd>{draft.experience}</dd></div><div><dt>Availability</dt><dd>{draft.availability}</dd></div><div><dt>PNMC registration</dt><dd>{draft.registration || "—"}</dd></div>{draft.specialties && <div><dt>Specialties</dt><dd>{draft.specialties}</dd></div>}{draft.remarks && <div><dt>Notes</dt><dd>{draft.remarks}</dd></div>}</dl>
          </section>
          <section><header><h3>Documents</h3><button type="button" className="text-link inline-button" disabled={busy} onClick={() => setStep(2)}>Edit documents</button></header>
            <ul>{nurseDocumentSlots.map(entry => { const change = changes[entry.kind]; const stored = slot(entry.kind); return <li key={entry.kind}><span>{entry.label}</span>
              <span>{change instanceof File ? "Ready to upload" : change === "remove" ? "Will be removed" : stored ? <DocumentStatus status={stored.status} /> : "No file added"}</span></li>; })}</ul>
          </section>
        </div>}
        {error && <div className="panel-error"><p className="form-error" role="alert">{error}</p>{stale && <button type="button" className="button button-light" onClick={reload}>Load latest application</button>}</div>}
      </div>
      <footer className="nurse-wizard-footer">
        {step > 0 && <button type="button" className="button button-light" disabled={busy} onClick={() => setStep(step-1)}>Back</button>}
        <button type="submit" className="button button-primary" disabled={busy || (step === 3 && approved && !hasChanges)}>{busy ? "Saving application…" : step === 3 ? submitLabel : "Continue"}</button>
      </footer>
    </form>
  </div>;
}

export function NurseProfilePanel({ email,name }:{ email:string; name:string }) {
  const [data,setData] = useState<ApplicationData>();
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [refresh,setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/nurse-documents",{ cache:"no-store",signal:controller.signal }).then(async response => {
      const result = await response.json() as ApplicationData & { error?:string };
      if (!response.ok) throw new Error(result.error ?? "The application could not be loaded.");
      setData(result);
    }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  },[refresh]);

  function reload() {
    setData(undefined);
    setError("");
    setNotice("");
    setRefresh(value => value+1);
  }

  if (error) return <div className="panel-error"><p className="form-error" role="alert">{error}</p><button className="button button-light" onClick={reload}>Load application again</button></div>;
  if (!data) return <p className="loading" role="status">Loading your nursing application…</p>;
  return <ApplicationWizard key={data.profile?.revision ?? 0} email={email} name={name} data={data} notice={notice} reload={reload}
    saved={(result,message) => { setData(result); setNotice(message); }} />;
}
