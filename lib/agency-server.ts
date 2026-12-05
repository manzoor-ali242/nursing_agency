import { env } from "cloudflare:workers";
import type { ChatGPTUser } from "@/app/chatgpt-auth";
import { modules, type AccountRow, type AgencyRecord, type ReviewRow } from "@/lib/agency";
import { nurseApplicationPageSize, nurseApplicationStatuses, type AdminNurseApplication, type NurseApplication, type NurseApplicationList, type NurseApplicationStatus } from "@/lib/nurse-applications";

const runtime = env as { DB: D1Database; HCS_OWNER_SETUP_CODE?: string };
export const db = runtime.DB;
export const ownerSetupCode = runtime.HCS_OWNER_SETUP_CODE;

export async function accountFor(user: ChatGPTUser) {
  const email = user.email.trim().toLowerCase();
  const name = user.fullName?.trim().slice(0, 100) || email;
  await db.prepare(
    "INSERT INTO accounts(id,email,name) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET email=excluded.email, name=excluded.name WHERE accounts.email<>excluded.email OR accounts.name<>excluded.name",
  ).bind(user.userId, email, name).run();
  return db.prepare(`
    SELECT a.id, a.email, a.name, a.created_at,
      CASE WHEN o.account_id IS NOT NULL THEN 'admin' ELSE a.role END AS role
    FROM accounts a LEFT JOIN owner_access o ON a.id=o.account_id WHERE a.id=?
  `).bind(user.userId).first<AccountRow>();
}

export async function hasOwner() {
  return Boolean(await db.prepare("SELECT account_id FROM owner_access WHERE slot=1").first());
}

export async function all<T>(query: string, ...args: (string | number)[]) {
  const { results } = await db.prepare(query).bind(...args).all<T>();
  return results;
}

export async function recordsFor(module: string) {
  const rows = await all<Omit<AgencyRecord, "detail"> & { detail: string }>(
    "SELECT id,status,detail,created_at FROM agency_records WHERE module=? ORDER BY created_at DESC", module,
  );
  return rows.map(record => ({ ...record, detail: JSON.parse(record.detail) as Record<string, string> }));
}

export async function reviewsFor(accountId?: string) {
  type ReviewData = Omit<ReviewRow, "checks"> & { checks: string };
  const columns = "id,reviewer,staff,patient,address,review_date,signature,checks,remarks,status,created_at";
  const rows = accountId
    ? await all<ReviewData>(`SELECT ${columns} FROM client_reviews WHERE account_id=? ORDER BY created_at DESC`, accountId)
    : await all<ReviewData>(`SELECT ${columns}, internal_note FROM client_reviews ORDER BY created_at DESC`);
  return rows.map(row => ({ ...row, checks: JSON.parse(row.checks) as ReviewRow["checks"] }));
}

export async function nurseApplicationFor(accountId: string) {
  return db.prepare(`
    SELECT name,phone,area,qualification,experience,specialties,registration,availability,
      remarks,status,revision,submitted_at,updated_at
    FROM nurse_applications WHERE account_id=?
  `).bind(accountId).first<NurseApplication>();
}

export async function nurseApplicationList(params: URLSearchParams): Promise<NurseApplicationList> {
  const search = (params.get("q") ?? "").trim().slice(0, 120).toLowerCase();
  const filter = params.get("status") as NurseApplicationStatus | null;
  const status = filter && nurseApplicationStatuses.includes(filter) ? filter : "";
  const requestedPage = Number(params.get("page"));
  const criteria = `
    FROM nurse_applications AS n
    JOIN accounts AS a ON a.id=n.account_id
    LEFT JOIN owner_access AS o ON o.account_id=a.id
    WHERE (?1='' OR n.status=?1) AND (
      ?2='' OR instr(lower(n.name),?2)>0 OR instr(lower(n.area),?2)>0 OR
      instr(lower(n.qualification),?2)>0 OR instr(lower(n.specialties),?2)>0 OR instr(a.email,?2)>0
    )
  `;
  const count = await db.prepare(`SELECT COUNT(*) AS total ${criteria}`).bind(status, search).first<number>("total") ?? 0;
  const pages = Math.max(1, Math.ceil(count / nurseApplicationPageSize));
  const page = Number.isSafeInteger(requestedPage) ? Math.min(Math.max(1, requestedPage), pages) : 1;
  const rows = await all<AdminNurseApplication>(`
    SELECT n.account_id,n.name,n.phone,n.area,n.qualification,n.experience,n.specialties,n.registration,
      n.availability,n.remarks,n.status,n.internal_note,n.revision,n.submitted_at,n.updated_at,
      a.email,CASE WHEN o.account_id IS NOT NULL THEN 'admin' ELSE a.role END AS role,
      (SELECT COUNT(*) FROM nurse_documents d WHERE d.account_id=n.account_id) AS document_count,
      (SELECT d.id FROM nurse_documents d WHERE d.account_id=n.account_id AND d.kind='photo') AS photo_id
    ${criteria}
    ORDER BY CASE n.status WHEN 'Pending' THEN 0 WHEN 'Approved' THEN 1 ELSE 2 END,
      n.updated_at DESC,n.account_id
    LIMIT ?3 OFFSET ?4
  `, status, search, nurseApplicationPageSize, (page - 1) * nurseApplicationPageSize);
  return { rows, count, page, pages };
}

export async function agencyCounts() {
  const [records, requests, reviews, accounts] = await Promise.all([
    all<{ module: string; count: number }>("SELECT module,COUNT(*) AS count FROM agency_records GROUP BY module"),
    db.prepare("SELECT COUNT(*) FROM care_requests WHERE status='New'").first<number>("COUNT(*)"),
    db.prepare("SELECT COUNT(*) FROM client_reviews WHERE status IN ('New','Follow-up')").first<number>("COUNT(*)"),
    db.prepare("SELECT COUNT(*) FROM accounts").first<number>("COUNT(*)"),
  ]);
  return { records: modules.map(module => ({ id: module.id, count: records.find(row => row.module === module.id)?.count ?? 0 })), requests: requests ?? 0, reviews: reviews ?? 0, accounts: accounts ?? 0 };
}
