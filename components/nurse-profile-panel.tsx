"use client";

import { Check, FileText, IdCard, ImagePlus, ShieldCheck, Upload } from "lucide-react";
import { useEffect,useRef,useState,type FormEvent,type ReactNode } from "react";
import { careDate, careLocation } from "@/lib/care";
import { nurseAvailability,nurseDocumentLimit,nurseDocumentSlots,nurseDocumentUrl,
  type NurseApplication,type NurseDocument,type NurseDocumentKind } from "@/lib/nurse-applications";

type ApplicationData = { profile:NurseApplication|null; documents:NurseDocument[]; stagedDocumentUploads?:boolean };
type Draft = Record<"name"|"phone"|"area"|"city"|"homeAddress"|"languages"|"qualification"|"experience"|"specialties"|"registration"|"availability"|"remarks"|"bankName"|"bankHolder"|"bankAccount",string>;
type DraftDocuments = Partial<Record<NurseDocumentKind,File|"remove">>;

const steps = [
  { navigation:"Contact",title:"Your contact details",description:"The care team will use these details to contact you about your application." },
  { navigation:"Experience",title:"Your nursing experience",description:"Share your qualifications and the shifts you can take." },
  { navigation:"Documents & bank",title:"Documents and payment details",description:"Add documents for review and an account for payroll if you have one." },
  { navigation:"Review",title:"Review your application",description:"Check your details and attachments before sending them to the agency." },
];

function makeDraft(profile:NurseApplication|null,name:string):Draft {
  return {
    name:profile?.name ?? name,phone:profile?.phone ?? "",area:profile?.area ?? "",
    city:profile ? profile.city : "Karachi",homeAddress:profile?.home_address ?? "",languages:profile?.languages ?? "",
    qualification:profile?.qualification ?? "",experience:profile ? String(profile.experience) : "",
    specialties:profile?.specialties ?? "",registration:profile?.registration ?? "",
    availability:profile?.availability ?? "",remarks:profile?.remarks ?? "",
    bankName:profile?.bank_name ?? "",bankHolder:profile?.bank_holder ?? "",bankAccount:profile?.bank_account ?? "",
  };
}

function ApplicationDetails({ fields,email,contactAction,experienceAction }:{
  fields:Draft; email:string; contactAction?:ReactNode; experienceAction?:ReactNode;
}) {
  return <>
    <section><header><h3>Contact and location</h3>{contactAction}</header>
      <dl className="record-details">
        <div><dt>Full name</dt><dd>{fields.name}</dd></div><div><dt>Sign-in email</dt><dd>{email}</dd></div>
        <div><dt>Phone</dt><dd>{fields.phone}</dd></div>
        <div><dt>Home location</dt><dd>{careLocation(fields.homeAddress,fields.area,fields.city)}</dd></div>
        {fields.languages && <div><dt>Languages</dt><dd>{fields.languages}</dd></div>}
      </dl>
    </section>
    <section><header><h3>Qualifications and availability</h3>{experienceAction}</header>
      <dl className="record-details">
        <div><dt>Qualification</dt><dd>{fields.qualification}</dd></div><div><dt>Years of experience</dt><dd>{fields.experience}</dd></div>
        <div><dt>Availability</dt><dd>{fields.availability}</dd></div>
        {fields.registration && <div><dt>PNMC registration</dt><dd>{fields.registration}</dd></div>}
        {fields.specialties && <div><dt>Specialties</dt><dd>{fields.specialties}</dd></div>}
        {fields.remarks && <div><dt>Notes you submitted</dt><dd>{fields.remarks}</dd></div>}
      </dl>
    </section>
  </>;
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

function ApplicationWizard({ email,name,data,saved,reload }:{
  email:string; name:string; data:ApplicationData; saved:(result:ApplicationData,message:string)=>void; reload:()=>void;
}) {
  const approved = data.profile?.status === "Approved";
  const [draft,setDraft] = useState(() => makeDraft(data.profile,name));
  const [changes,setChanges] = useState<DraftDocuments>({});
  const [step,setStep] = useState(approved ? 2 : 0);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [stale,setStale] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  const hasChanges = Object.values(changes).some(value => value !== undefined);
  const bankChanged = draft.bankName !== (data.profile?.bank_name ?? "") ||
    draft.bankHolder !== (data.profile?.bank_holder ?? "") || draft.bankAccount !== (data.profile?.bank_account ?? "");
  const bankStarted = Boolean(draft.bankName || draft.bankHolder || draft.bankAccount);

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
    if (busy || (approved && !hasChanges && !bankChanged)) return;
    setBusy(true);
    setError("");
    setStale(false);
    const form = new FormData();
    for (const [key,value] of Object.entries(draft)) form.append(key,value);
    form.append("revision",String(data.profile?.revision ?? 0));
    try {
      for (const entry of nurseDocumentSlots) {
        const change = changes[entry.kind];
        if (change instanceof File && data.stagedDocumentUploads) {
          const file = new FormData();
          file.set("kind",entry.kind);
          file.set("file",change);
          const upload = await fetch("/api/nurse-documents",{ method:"PATCH",body:file });
          const result = await upload.json().catch(() => ({})) as { id?:string; error?:string };
          if (!upload.ok || !result.id) throw new Error(result.error ?? `Could not upload ${entry.label.toLowerCase()}.`);
          form.set("staged_" + entry.kind,result.id);
        } else if (change instanceof File) form.set(entry.kind,change);
        else if (change === "remove") form.set("remove_" + entry.kind,"yes");
      }
      const response = await fetch("/api/nurse-documents",{ method:"PUT",body:form });
      if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error(response.status === 413 ? "The upload is too large. Check each file is 4 MB or smaller." : "The application could not be saved. Please try again.");
      }
      const result = await response.json() as ApplicationData & {error?:string};
      if (!response.ok) {
        setStale(response.status === 409);
        throw new Error(result.error ?? "The application could not be saved.");
      }
      saved(result,approved ? "Your profile changes were saved." : "Your nursing application was sent to the agency.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The application could not be saved.");
    } finally { setBusy(false); }
  }

  const submitLabel = approved ? "Save profile changes" : data.profile?.status === "Declined" ? "Resubmit application" :
    data.profile ? "Save and send for review" : "Submit application";

  return <div className="nurse-wizard-layout">
    {data.profile && <div className="portal-card application-status">
      <span className={`status status-${approved ? "green" : data.profile.status === "Declined" ? "red" : "amber"}`}>{data.profile.status}</span>
      <p>{approved ? "Your application was approved. You can update your documents and payment details here." : data.profile.status === "Declined" ? "You can update your details and apply again." : "The agency is reviewing your application."}</p>
      {approved && step !== 2 && <button type="button" className="text-link inline-button" disabled={busy} onClick={() => setStep(2)}>Edit documents or bank details</button>}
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
          <label>Area or neighbourhood<input name="area" autoComplete="address-level3" placeholder="e.g. Korangi" value={draft.area} onChange={event => update("area",event.target.value)} readOnly={approved} required maxLength={100} /></label>
          <label>City or district<input name="city" autoComplete="address-level2" required={!approved} maxLength={100} value={draft.city} onChange={event => update("city",event.target.value)} readOnly={approved} /></label>
          <label>Home address (optional)<input name="homeAddress" autoComplete="street-address" maxLength={320} value={draft.homeAddress} onChange={event => update("homeAddress",event.target.value)} readOnly={approved} /></label>
          <label>Languages spoken (optional)<input name="languages" maxLength={180} placeholder="e.g. Urdu, Sindhi, English" value={draft.languages} onChange={event => update("languages",event.target.value)} readOnly={approved} /></label>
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
          <section className="nurse-document-group">
            <h3>Bank details <span className="optional">(optional)</span></h3>
            <p className="muted">Enter an account for payroll. Your details are visible to agency administrators.</p>
            <div className="fields-grid">
              <label>Bank name<input name="bankName" maxLength={100} required={bankStarted} value={draft.bankName} onChange={event => update("bankName",event.target.value)} /></label>
              <label>Account holder<input name="bankHolder" maxLength={140} required={bankStarted} value={draft.bankHolder} onChange={event => update("bankHolder",event.target.value)} /></label>
              <label>Account number or Pakistani IBAN<input name="bankAccount" autoComplete="off" maxLength={48} required={bankStarted} value={draft.bankAccount} onChange={event => update("bankAccount",event.target.value)} /></label>
            </div>
          </section>
        </>}
        {step === 3 && <div className="nurse-review-summary">
          <ApplicationDetails fields={draft} email={email}
            contactAction={<button type="button" className="text-link inline-button" disabled={busy} onClick={() => setStep(0)}>{approved ? "View" : "Edit"} contact</button>}
            experienceAction={<button type="button" className="text-link inline-button" disabled={busy} onClick={() => setStep(1)}>{approved ? "View" : "Edit"} experience</button>} />
          <section><header><h3>Documents and bank details</h3><button type="button" className="text-link inline-button" disabled={busy} onClick={() => setStep(2)}>Edit documents or bank details</button></header>
            {draft.bankAccount && <p>{draft.bankName} · {draft.bankHolder} · ending {draft.bankAccount.replace(/\s/g,"").slice(-4)}</p>}
            <ul>{nurseDocumentSlots.map(entry => { const change = changes[entry.kind]; const stored = slot(entry.kind); return <li key={entry.kind}><span>{entry.label}</span>
              <span>{change instanceof File ? "Ready to upload" : change === "remove" ? "Will be removed" : stored ? <DocumentStatus status={stored.status} /> : "No file added"}</span></li>; })}</ul>
          </section>
        </div>}
        {error && <div className="panel-error"><p className="form-error" role="alert">{error}</p>{stale && <button type="button" className="button button-light" onClick={reload}>Load latest application</button>}</div>}
      </div>
      <footer className="nurse-wizard-footer">
        {step > 0 && <button type="button" className="button button-light" disabled={busy} onClick={() => setStep(step-1)}>Back</button>}
        <button type="submit" className="button button-primary" disabled={busy || (step === 3 && approved && !hasChanges && !bankChanged)}>{busy ? "Saving application…" : step === 3 ? submitLabel : "Continue"}</button>
      </footer>
    </form>
  </div>;
}

export function NurseProfilePanel({ email,name,staff }:{ email:string; name:string; staff:boolean }) {
  const [data,setData] = useState<ApplicationData>();
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [refresh,setRefresh] = useState(0);
  const [editing,setEditing] = useState(false);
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
  const profile = data.profile;
  if (!profile || editing) return <div className="care-stack">
    {profile && <button type="button" className="button button-light profile-back" onClick={() => setEditing(false)}>Back to saved profile</button>}
    <ApplicationWizard key={profile?.revision ?? 0} email={email} name={name} data={data} reload={reload}
      saved={(result,message) => { setData(result); setNotice(message); setEditing(false); }} />
  </div>;
  const approved = profile.status === "Approved";
  const photo = data.documents.find(document => document.kind === "photo");
  return <div className="care-stack">
    {notice && <p className="portal-notice" role="status"><Check size={18} aria-hidden />{notice}</p>}
    <section className="portal-card care-section saved-nurse-profile">
      <div className="saved-profile-header">
        {photo && <img src={nurseDocumentUrl(photo.id)} alt="Your uploaded profile photo" width={64} height={64} />}
        <div><h2>{profile.name}</h2>
          <div className="application-meta"><span className={`status status-${approved ? "green" : profile.status === "Declined" ? "red" : "amber"}`}>{profile.status}</span>
            <span>Submitted {careDate(profile.submitted_at)}</span></div>
        </div>
      </div>
      <div className="nurse-review-summary">
        <ApplicationDetails fields={makeDraft(profile,name)} email={email} />
        <section><h3>Bank details</h3><p>{profile.bank_account ? `${profile.bank_name} · ${profile.bank_holder} · ending ${profile.bank_account.slice(-4)}` : "No bank account added."}</p></section>
        <section><header><h3>Documents you submitted</h3></header><ul>
          {nurseDocumentSlots.map(entry => {
            const document = data.documents.find(item => item.kind === entry.kind);
            return <li key={entry.kind}><span>{entry.label}</span>
              {document ? <span className="care-actions"><DocumentStatus status={document.status} /><a className="text-link" href={nurseDocumentUrl(document.id)} target="_blank" rel="noreferrer">Open file<span className="sr-only"> for {entry.label}</span></a></span> : <span>No file added</span>}
            </li>;
          })}
        </ul></section>
      </div>
      <div className="care-actions">
        <button type="button" className="button button-light" onClick={() => setEditing(true)}>{approved ? "Edit documents or bank details" : profile.status === "Declined" ? "Edit and resubmit" : "Edit application"}</button>
        {approved && !staff && <a className="button button-primary" href="/portal/nurse">Open assignments</a>}
      </div>
    </section>
  </div>;
}
