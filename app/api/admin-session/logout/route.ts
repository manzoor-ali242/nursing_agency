import { adminSessionOrigin, endAdminSession } from "@/lib/admin-password";
import { hostedUser } from "#hcs-auth";

export async function POST(request: Request) {
  const url = adminSessionOrigin(request);
  if (request.headers.get("origin") !== url.origin) return new Response("Open the admin portal to sign out.",{ status:403 });
  await endAdminSession(url.protocol === "https:");
  return Response.redirect(new URL(await hostedUser() ? "/auth/logout" : "/portal/admin",url),303);
}
