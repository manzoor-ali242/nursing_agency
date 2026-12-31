import { adminSessionOrigin, passwordAdminEnabled, startAdminSession } from "@/lib/admin-password";
import { usesSitesAuth } from "#hcs-auth";

export const dynamic = "force-dynamic";

function reply(error: string | null, status: number) {
  return Response.json(error ? { error } : { ok:true },{ status,headers:{ "Cache-Control":"no-store" } });
}

export async function POST(request: Request) {
  if (!passwordAdminEnabled) return reply("Password sign-in is unavailable.",404);
  const { origin,protocol } = adminSessionOrigin(request);
  if (request.headers.get("origin") !== origin) return reply("Open the admin portal to sign in.",403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return reply("Choose a supported sign-in form.",415);
  if (Number(request.headers.get("content-length")) > 4096) return reply("The sign-in request is too large.",413);
  let body: { password?:unknown } | null;
  try {
    const content = await request.text();
    if (content.length > 4096) return reply("The sign-in request is too large.",413);
    body = JSON.parse(content);
  } catch {
    return reply("Choose a supported sign-in form.",400);
  }
  if (typeof body?.password !== "string" || !body.password.length || body.password.length > 256) return reply("Enter the admin password.",400);
  try {
    const address = request.headers.get(usesSitesAuth ? "cf-connecting-ip" : "x-vercel-forwarded-for") ?? "unavailable";
    const result = await startAdminSession(body.password,address,protocol === "https:");
    if (result === "limited") return reply("Too many attempts. Try again in 15 minutes.",429);
    if (result !== "ok") return reply("The admin password is incorrect.",401);
    return reply(null,200);
  } catch (error) {
    console.error("Admin sign-in unavailable",error instanceof Error ? error.name : "Unknown error");
    return reply("Admin sign-in is temporarily unavailable. Try again.",503);
  }
}
