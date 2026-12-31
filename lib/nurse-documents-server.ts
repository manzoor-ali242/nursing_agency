import { putStagedDocument, runtimeEnv, stagedDocumentUploads } from "#hcs-runtime";
import { all, db, nurseApplicationFor } from "@/lib/agency-server";
import type { AccountRow } from "@/lib/agency";
import { nurseAvailability, nurseDocumentLimit, nurseDocumentSlots, type NurseApplication, type NurseDocument, type NurseDocumentKind } from "@/lib/nurse-applications";

const bucket = runtimeEnv.NURSE_DOCUMENTS;
const documentFields = "id,kind,media_type,size_bytes,status,added_at,reviewed_at";
type Fields = Record<string, unknown>;
type Upload = { kind:NurseDocumentKind; file:File; type:NurseDocument["media_type"]; id:string };
type DocumentChange = { kind:NurseDocumentKind; upload?:Upload; stagedPath?:string };

export class NurseDocumentError extends Error {
  constructor(message:string, readonly status=400) { super(message); }
}

function objectKey(id:string) {
  return "applications/" + id;
}

export async function nurseDocuments(accountId:string) {
  return all<NurseDocument>(`SELECT ${documentFields} FROM nurse_documents WHERE account_id=? ORDER BY added_at,kind`,accountId);
}

export async function nurseDocumentFor(id:string,account:AccountRow) {
  return db.prepare(`
    SELECT ${documentFields} FROM nurse_documents WHERE id=?1 AND (?2=1 OR account_id=?3)
  `).bind(id,account.role === "admin" ? 1 : 0,account.id).first<NurseDocument>();
}

export async function nurseDocumentResponse(document:NurseDocument) {
  const file = await bucket.get(objectKey(document.id));
  if (!file || file.size !== document.size_bytes) throw new NurseDocumentError("The file is unavailable. Ask the applicant to upload it again.",404);
  const extension = document.media_type === "image/jpeg" ? "jpg" : document.media_type === "image/png" ? "png" : "pdf";
  const mode = document.kind === "photo" ? "inline" : "attachment";
  return new Response(file.body,{headers:{
    "Content-Type":document.media_type, "Content-Length":String(file.size),
    "Content-Disposition":`${mode}; filename="${document.kind.replaceAll("_","-")}.${extension}"`,
    "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff",
    "Content-Security-Policy":"default-src 'none'; sandbox", "Cross-Origin-Resource-Policy":"same-origin",
    "Referrer-Policy":"no-referrer",
  }});
}

function field(body:Fields,key:string,label:string,max:number,optional=false) {
  const raw = body[key];
  const value = typeof raw === "string" ? raw.trim() : "";
  if ((!optional && !value) || value.length > max) throw new NurseDocumentError(`Check the ${label} field.`);
  return value;
}

function integer(value:unknown,min:number,max:number,label:string) {
  const parsed = typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : value;
  if (typeof parsed !== "number" || !Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new NurseDocumentError(`Enter a valid ${label}.`);
  }
  return parsed;
}

function profileFields(body:Fields) {
  const phone = field(body,"phone","phone number",22).replace(/[\s()-]/g,"").replace(/^0(?=3\d{9}$)/,"+92").replace(/^92(?=3\d{9}$)/,"+92");
  if (!/^\+?\d{7,15}$/.test(phone)) throw new NurseDocumentError("Enter a valid phone number.");
  const availability = field(body,"availability","availability",100);
  if (!(nurseAvailability as readonly string[]).includes(availability)) throw new NurseDocumentError("Select your shift availability.");
  return [
    field(body,"name","full name",100),phone,field(body,"area","Karachi area",100),
    field(body,"qualification","nursing qualification",120),integer(body.experience,0,65,"number of years of experience"),
    field(body,"specialties","specialties",240,true),field(body,"registration","nursing registration number",100,true),
    availability,field(body,"remarks","additional notes",1500,true),field(body,"city","city",100,true),
    field(body,"homeAddress","home address",320,true),field(body,"languages","languages",180,true),
  ];
}

async function inspectFile(file:File,slot:(typeof nurseDocumentSlots)[number]):Promise<Upload> {
  if (!file.size) throw new NurseDocumentError(`${slot.label} is empty.`);
  if (file.size > nurseDocumentLimit) throw new NurseDocumentError(`${slot.label} must be 4 MB or smaller.`,413);
  const [head,tail] = await Promise.all([file.slice(0,16).arrayBuffer(),file.slice(Math.max(0,file.size-1024)).arrayBuffer()]);
  const header = new Uint8Array(head);
  const ending = new Uint8Array(tail);
  const matches = (bytes:Uint8Array,signature:number[]) => signature.every((value,index) => bytes[index] === value);
  let type:NurseDocument["media_type"] | undefined;
  if (matches(header,[255,216,255]) && ending.at(-2) === 255 && ending.at(-1) === 217 && /\.jpe?g$/i.test(file.name)) {
    type = "image/jpeg";
  } else if (matches(header,[137,80,78,71,13,10,26,10]) && matches(ending.slice(-8),[73,69,78,68,174,66,96,130]) && /\.png$/i.test(file.name)) {
    type = "image/png";
  } else if (!slot.imageOnly && new TextDecoder().decode(header).startsWith("%PDF-") &&
    new TextDecoder().decode(ending).trimEnd().endsWith("%%EOF") && /\.pdf$/i.test(file.name)) {
    type = "application/pdf";
  }
  if (!type) throw new NurseDocumentError(`Upload ${slot.label.toLowerCase()} as ${slot.imageOnly ? "a JPG or PNG" : "a PDF, JPG or PNG"}.`,415);
  return { kind:slot.kind,file,type,id:crypto.randomUUID() };
}

function stagePath(account:AccountRow, kind:NurseDocumentKind, id:string) {
  return `nurse-staging/${encodeURIComponent(account.id)}/${kind}/${id}`;
}

export async function stageApplicationDocument(form:FormData,account:AccountRow) {
  if (!stagedDocumentUploads) throw new NurseDocumentError("Staged uploads are unavailable.",404);
  const slot = nurseDocumentSlots.find(entry => entry.kind === form.get("kind"));
  const uploads = form.getAll("file");
  const file = uploads[0];
  if (!slot || uploads.length !== 1 || !(file instanceof File)) throw new NurseDocumentError("Choose one nursing document.");
  const upload = await inspectFile(file,slot);
  await putStagedDocument(stagePath(account,slot.kind,upload.id),await file.arrayBuffer(),upload.type);
  return upload.id;
}

export async function applicationDocumentChanges(form:FormData, account:AccountRow):Promise<DocumentChange[]> {
  const changes:DocumentChange[] = [];
  for (const slot of nurseDocumentSlots) {
    const entries = form.getAll(slot.kind);
    const references = form.getAll("staged_" + slot.kind);
    const remove = form.get("remove_" + slot.kind) === "yes";
    if (entries.length + references.length + Number(remove) > 1) throw new NurseDocumentError(`Choose one action for ${slot.label.toLowerCase()}.`);
    const entry = entries[0];
    if (entry instanceof File) changes.push({ kind:slot.kind,upload:await inspectFile(entry,slot) });
    else if (entry !== undefined) throw new NurseDocumentError("Invalid document upload.");
    else if (references.length) {
      const reference = references[0];
      if (!stagedDocumentUploads || typeof reference !== "string" || !/^[a-f0-9-]{36}$/.test(reference)) {
        throw new NurseDocumentError("Upload the document again.");
      }
      const path = stagePath(account,slot.kind,reference);
      const staged = await bucket.get(path);
      if (!staged || staged.size > nurseDocumentLimit) throw new NurseDocumentError("The upload expired. Upload the document again.",409);
      const type = staged.httpMetadata?.contentType;
      const extension = type === "image/png" ? "png" : type === "image/jpeg" ? "jpg" : "pdf";
      const file = new File([await new Response(staged.body).arrayBuffer()], "document." + extension, { type });
      changes.push({ kind:slot.kind,upload:await inspectFile(file,slot),stagedPath:path });
    }
    else if (remove) changes.push({ kind:slot.kind });
  }
  return changes;
}

async function discard(keys:string[]) {
  if (!keys.length) return;
  try { await bucket.delete(keys.map(objectKey)); }
  catch { console.warn("Unlinked nurse documents could not be removed from private storage."); }
}

function bankFields(body:Fields,current:NurseApplication|null) {
  if (!["bankName","bankHolder","bankAccount"].some(key => Object.hasOwn(body,key))) {
    return [current?.bank_name ?? "",current?.bank_holder ?? "",current?.bank_account ?? ""];
  }
  const bank = field(body,"bankName","bank name",100,true);
  const holder = field(body,"bankHolder","account holder name",140,true);
  const account = field(body,"bankAccount","account number or IBAN",48,true).replace(/[\s-]/g,"").toUpperCase();
  if ((bank || holder || account) && (!bank || !holder || !/^(?:\d{6,30}|PK\d{2}[A-Z]{4}[A-Z0-9]{16})$/.test(account))) {
    throw new NurseDocumentError("Enter the bank name, account holder, and a valid account number or Pakistani IBAN.");
  }
  return [bank,holder,account];
}

function applicationWrite(account:AccountRow,body:Fields,revision:number,approved:boolean,token:string,bank:string[]) {
  if (approved) return db.prepare(`
    UPDATE nurse_applications SET document_submission_token=?,bank_name=?,bank_holder=?,bank_account=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP
    WHERE account_id=? AND revision=? AND status='Approved'
  `).bind(token,...bank,account.id,revision);
  const values = profileFields(body);
  if (revision === 0) return db.prepare(`
    INSERT INTO nurse_applications(account_id,name,phone,area,qualification,experience,specialties,registration,availability,remarks,city,home_address,languages,document_submission_token,bank_name,bank_holder,bank_account)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(account_id) DO NOTHING
  `).bind(account.id,...values,token,...bank);
  return db.prepare(`
    UPDATE nurse_applications SET name=?,phone=?,area=?,qualification=?,experience=?,specialties=?,registration=?,
      availability=?,remarks=?,city=?,home_address=?,languages=?,document_submission_token=?,bank_name=?,bank_holder=?,bank_account=?,status='Pending',revision=revision+1,updated_at=CURRENT_TIMESTAMP
    WHERE account_id=? AND revision=? AND status IN ('Pending','Declined')
  `).bind(...values,token,...bank,account.id,revision);
}

function documentWrite(accountId:string,token:string,change:DocumentChange) {
  const upload = change.upload;
  if (!upload) return db.prepare(`
    DELETE FROM nurse_documents WHERE account_id=?1 AND kind=?2
      AND EXISTS(SELECT 1 FROM nurse_applications WHERE account_id=?1 AND document_submission_token=?3)
  `).bind(accountId,change.kind,token);
  return db.prepare(`
    INSERT INTO nurse_documents(id,account_id,kind,media_type,size_bytes)
    SELECT ?1,?2,?3,?4,?5 WHERE EXISTS(
      SELECT 1 FROM nurse_applications WHERE account_id=?2 AND document_submission_token=?6
    ) ON CONFLICT(account_id,kind) DO UPDATE SET id=excluded.id,media_type=excluded.media_type,
      size_bytes=excluded.size_bytes,added_at=CURRENT_TIMESTAMP,status='Received',reviewed_at=NULL
  `).bind(upload.id,accountId,change.kind,upload.type,upload.file.size,token);
}

export async function saveNurseApplication(body:Fields,account:AccountRow,changes:DocumentChange[] = []) {
  if (account.role !== "client" && account.role !== "staff") throw new NurseDocumentError("Use a nurse account to submit an application.",403);
  const revision = integer(body.revision,0,Number.MAX_SAFE_INTEGER,"application revision");
  const current = await nurseApplicationFor(account.id);
  const approved = current?.status === "Approved";
  if (revision !== (current?.revision ?? 0)) {
    throw new NurseDocumentError("This application has changed. Reload it to see its latest details.",409);
  }
  const token = crypto.randomUUID();
  const existing = changes.length ? await nurseDocuments(account.id) : [];
  const bank = bankFields(body,current);
  const statements = [applicationWrite(account,body,revision,approved,token,bank),...changes.map(change => documentWrite(account.id,token,change))];
  const staged:string[] = [];
  try {
    for (const { upload } of changes) {
      if (!upload) continue;
      staged.push(upload.id);
      await bucket.put(objectKey(upload.id),await upload.file.arrayBuffer(),{ httpMetadata:{ contentType:upload.type } });
    }
  } catch {
    await discard(staged);
    throw new NurseDocumentError("The documents could not be uploaded. Your previous application is still saved.",503);
  }
  let outcome:D1Result[];
  try { outcome = await db.batch(statements); }
  catch (error) {
    if (staged.length) {
      try {
        const referenced = await all<{ id:string }>(`SELECT id FROM nurse_documents WHERE id IN (${staged.map(() => "?").join(",")})`,...staged);
        await discard(staged.filter(id => !referenced.some(row => row.id === id)));
      } catch {
        console.warn("Could not check unlinked nurse documents after an interrupted write.");
      }
    }
    throw error;
  }
  if (!outcome[0]?.meta.changes) {
    await discard(staged);
    throw new NurseDocumentError("This application has changed. Reload it to see its latest details.",409);
  }
  await discard(existing.filter(document => changes.some(change => change.kind === document.kind)).map(document => document.id));
  const temporary = changes.flatMap(change => change.stagedPath ? [change.stagedPath] : []);
  if (temporary.length) {
    try { await bucket.delete(temporary); }
    catch { console.warn("Temporary nursing uploads will expire."); }
  }
  return { profile:await nurseApplicationFor(account.id),documents:await nurseDocuments(account.id),stagedDocumentUploads };
}
