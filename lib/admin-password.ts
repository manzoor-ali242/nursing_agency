import { cookies } from "next/headers";
import { runtimeEnv } from "#hcs-runtime";
import { db } from "@/lib/agency-server";

const { HCS_ADMIN_PASSWORD:password, APP_BASE_URL:baseUrl } = runtimeEnv as {
  HCS_ADMIN_PASSWORD?: string; APP_BASE_URL?: string;
};
const cookieName = "hcs_admin";
const encoder = new TextEncoder();
const sessionDuration = 8 * 60 * 60;
export const passwordAdminEnabled = Boolean(password);
export const passwordSignOutPath = "/api/admin-session/logout";

export function adminSessionOrigin(request: Request) {
  const { protocol,host } = new URL(request.url);
  return new URL(baseUrl || `${protocol}//${request.headers.get("host") || host}`);
}

async function fingerprint(value: string) {
  const key = await crypto.subtle.importKey("raw",encoder.encode(password ?? ""),{ name:"HMAC",hash:"SHA-256" },false,["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(value)));
  return Array.from(bytes,byte => byte.toString(16).padStart(2,"0")).join("");
}

async function matches(value: string) {
  const digest = async (input: string) => new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(input)));
  const [actual,expected] = await Promise.all([digest(value),digest(password ?? "")]);
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= expected[i] ^ actual[i];
  return difference === 0;
}

export async function passwordAdminUser() {
  if (!password) return null;
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const owner = await db.prepare(`
    SELECT a.id,a.email,a.name FROM admin_password_sessions s
    JOIN owner_access o ON o.account_id=s.account_id
    JOIN accounts a ON a.id=s.account_id
    WHERE token_hash=? AND expires_at>CURRENT_TIMESTAMP
  `).bind(await fingerprint("session:"+token)).first<{ id:string; email:string; name:string }>();
  return owner ? { userId:owner.id,email:owner.email,displayName:owner.name,fullName:owner.name,passwordAdmin:true as const } : null;
}

export async function startAdminSession(value: string, address: string, secure: boolean) {
  if (!password) return "disabled";
  const network = await fingerprint("network:"+address);
  const limit = (scope: string, maximum: number) => db.prepare(`
    INSERT INTO admin_password_attempts(scope) VALUES(?1)
    ON CONFLICT(scope) DO UPDATE SET
      attempts=CASE WHEN window_start<=datetime('now','-15 minutes') THEN 1 ELSE attempts+1 END,
      window_start=CASE WHEN window_start<=datetime('now','-15 minutes') THEN CURRENT_TIMESTAMP ELSE window_start END
    WHERE attempts<?2 OR window_start<=datetime('now','-15 minutes')
    RETURNING attempts
  `).bind(scope,maximum);
  const local = await limit(network,8).first();
  if (!local || !(await limit("all",80).first())) return "limited";
  if (!(await matches(value))) return "incorrect";

  const token = crypto.randomUUID().replaceAll("-","") + crypto.randomUUID().replaceAll("-","");
  const storedToken = await fingerprint("session:"+token);
  await db.batch([
    db.prepare(`
      INSERT INTO accounts(id,email,name)
      SELECT 'hcs-admin-password','agency-admin@hcs.invalid','Agency administrator'
      WHERE NOT EXISTS(SELECT 1 FROM owner_access)
      ON CONFLICT(id) DO NOTHING
    `),
    db.prepare(`
      INSERT INTO owner_access(slot,account_id)
      SELECT 1,id FROM accounts WHERE id='hcs-admin-password' ON CONFLICT(slot) DO NOTHING
    `),
    db.prepare(`
      INSERT INTO admin_password_sessions(token_hash,account_id,expires_at)
      SELECT ?,account_id,datetime('now',?) FROM owner_access WHERE slot=1
    `).bind(storedToken,`+${sessionDuration} seconds`),
    db.prepare("DELETE FROM admin_password_sessions WHERE expires_at<=CURRENT_TIMESTAMP"),
    db.prepare("DELETE FROM admin_password_attempts WHERE window_start<datetime('now','-1 day') OR scope=?").bind(network),
  ]);
  (await cookies()).set(cookieName,token,{ httpOnly:true,secure,sameSite:"lax",path:"/",maxAge:sessionDuration });
  return "ok";
}

export async function endAdminSession(secure: boolean) {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (password && token && /^[a-f0-9]{64}$/.test(token)) {
    await db.prepare("DELETE FROM admin_password_sessions WHERE token_hash=?").bind(await fingerprint("session:"+token)).run();
  }
  jar.set(cookieName,"",{ httpOnly:true,secure,sameSite:"lax",path:"/",maxAge:0 });
}
