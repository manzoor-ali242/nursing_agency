import { env } from "cloudflare:workers";
import type { ChatGPTUser } from "@/app/chatgpt-auth";
import { modules, type AccountRow, type AgencyRecord, type ReviewRow } from "@/lib/agency";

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

export async function agencyCounts() {
  const [records, requests, reviews, accounts] = await Promise.all([
    all<{ module: string; count: number }>("SELECT module,COUNT(*) AS count FROM agency_records GROUP BY module"),
    db.prepare("SELECT COUNT(*) FROM care_requests WHERE status='New'").first<number>("COUNT(*)"),
    db.prepare("SELECT COUNT(*) FROM client_reviews WHERE status IN ('New','Follow-up')").first<number>("COUNT(*)"),
    db.prepare("SELECT COUNT(*) FROM accounts").first<number>("COUNT(*)"),
  ]);
  return { records: modules.map(module => ({ id: module.id, count: records.find(row => row.module === module.id)?.count ?? 0 })), requests: requests ?? 0, reviews: reviews ?? 0, accounts: accounts ?? 0 };
}
