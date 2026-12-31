import { getChatGPTUser } from "@/app/chatgpt-auth";
import { accountFor, db, nurseApplicationFor } from "@/lib/agency-server";
import { applicationDocumentChanges, NurseDocumentError, nurseDocumentFor, nurseDocumentResponse, nurseDocuments, saveNurseApplication, stageApplicationDocument } from "@/lib/nurse-documents-server";
import { nurseDocumentLimit, nurseDocumentSlots, nurseDocumentStatuses } from "@/lib/nurse-applications";
import { stagedDocumentUploads } from "#hcs-runtime";

export const dynamic = "force-dynamic";

function json(body:unknown,status=200) {
  return Response.json(body,{ status,headers:{ "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff" } });
}

function fail(error:unknown) {
  if (error instanceof NurseDocumentError) return json({ error:error.message },error.status);
  console.error("Nurse documents request failed",error instanceof Error ? error.name : "Unknown error");
  return json({ error:"The application is temporarily unavailable. Please try again." },503);
}

async function signedIn() {
  const user = await getChatGPTUser();
  const account = user && await accountFor(user);
  if (!account) throw new NurseDocumentError("Sign in to access nursing applications.",401);
  return account;
}

function documentId(id:unknown) {
  if (typeof id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
    throw new NurseDocumentError("Document not found.",404);
  }
  return id;
}

function limitedBody(request:Request,limit:number) {
  if (Number(request.headers.get("content-length")) > limit) throw new NurseDocumentError("The upload is too large.",413);
  if (!request.body) throw new NurseDocumentError("The request is missing the form data.");
  let size = 0;
  const stream = request.body.pipeThrough(new TransformStream<Uint8Array,Uint8Array>({
    transform(chunk,controller) {
      size += chunk.byteLength;
      if (size > limit) controller.error(new NurseDocumentError("The upload is too large.",413));
      else controller.enqueue(chunk);
    },
  }));
  return new Response(stream,{ headers:{"Content-Type":request.headers.get("content-type") ?? ""} });
}

function requireSameOrigin(request:Request) {
  const origin = request.headers.get("origin");
  if ((origin && origin !== new URL(request.url).origin) || request.headers.get("sec-fetch-site") === "cross-site") {
    throw new NurseDocumentError("Submit this form from the care portal.",403);
  }
}

async function applicationForm(request:Request,limit:number) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data;")) {
    throw new NurseDocumentError("Choose a supported application form.",415);
  }
  try { return await limitedBody(request,limit).formData(); }
  catch (error) {
    if (error instanceof NurseDocumentError) throw error;
    throw new NurseDocumentError("The form could not be read. Try uploading the files again.");
  }
}

export async function GET(request:Request) {
  try {
    const account = await signedIn();
    const query = new URL(request.url).searchParams;
    if (account.role === "accountant") throw new NurseDocumentError("Application not found.",404);
    if (query.has("file")) {
      const file = await nurseDocumentFor(documentId(query.get("file")),account);
      if (!file) throw new NurseDocumentError("Document not found.",404);
      return await nurseDocumentResponse(file);
    }
    const requested = query.get("account") ?? account.id;
    if (requested !== account.id && account.role !== "admin") throw new NurseDocumentError("Application not found.",404);
    const [profile,documents] = await Promise.all([nurseApplicationFor(requested),nurseDocuments(requested)]);
    if (requested !== account.id && !profile) throw new NurseDocumentError("Application not found.",404);
    return json({ profile,documents,stagedDocumentUploads });
  } catch (error) { return fail(error); }
}

export async function PUT(request:Request) {
  try {
    requireSameOrigin(request);
    const account = await signedIn();
    if (account.role !== "client" && account.role !== "staff") throw new NurseDocumentError("Use a nurse account to submit an application.",403);
    const form = await applicationForm(request,nurseDocumentSlots.length * nurseDocumentLimit + 64 * 1024);
    const changes = await applicationDocumentChanges(form,account);
    const result = await saveNurseApplication(Object.fromEntries(form),account,changes);
    return json(result,result.profile?.revision === 1 ? 201 : 200);
  } catch (error) { return fail(error); }
}

export async function PATCH(request:Request) {
  try {
    requireSameOrigin(request);
    const account = await signedIn();
    if (account.role !== "client" && account.role !== "staff") throw new NurseDocumentError("Use a nurse account to submit an application.",403);
    const form = await applicationForm(request,nurseDocumentLimit + 64 * 1024);
    return json({ id:await stageApplicationDocument(form,account) },201);
  } catch (error) { return fail(error); }
}

export async function POST(request:Request) {
  try {
    requireSameOrigin(request);
    const account = await signedIn();
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      throw new NurseDocumentError("Choose a supported review action.",415);
    }
    if (account.role !== "admin") throw new NurseDocumentError("Document review is available to administrators.",403);
    let body:{id?:unknown;status?:unknown;action?:unknown};
    try { body = await limitedBody(request,4096).json() as typeof body; }
    catch (error) {
      if (error instanceof NurseDocumentError) throw error;
      throw new NurseDocumentError("Invalid review details.");
    }
    if (!body || body.action !== "review" || typeof body.status !== "string" || !(nurseDocumentStatuses as readonly string[]).includes(body.status)) {
      throw new NurseDocumentError("Choose a valid document review status.");
    }
    const changed = await db.prepare(`
      UPDATE nurse_documents SET status=?1,reviewed_at=CASE WHEN ?1='Received' THEN NULL ELSE CURRENT_TIMESTAMP END WHERE id=?2
    `).bind(body.status,documentId(body.id)).run();
    if (!changed.meta.changes) throw new NurseDocumentError("The document was replaced or removed. Reload the application.",409);
    return json({ ok:true });
  } catch (error) { return fail(error); }
}
