import { getChatGPTUser } from "@/app/chatgpt-auth";
import { accountFor, recordsFor } from "@/lib/agency-server";
import { modules } from "@/lib/agency";

export const dynamic = "force-dynamic";

function cell(value: string) {
  const literal = /^[\s]*[=+\-@]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + literal.replaceAll('"', '""') + '"';
}

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const user = await getChatGPTUser();
  const account = user && await accountFor(user);
  if (account?.role !== "admin") return new Response("Access denied.", { status: account ? 403 : 401, headers });
  const id = new URL(request.url).searchParams.get("module");
  const module = modules.find(item => item.id === id);
  if (!module) return new Response("Unknown report.", { status: 404, headers });
  const rows = await recordsFor(module.id);
  const lines = [
    [...module.fields.map(field => field.label), "Status", "Created"],
    ...rows.map(row => [...module.fields.map(field => row.detail[field.key] ?? ""), row.status, row.created_at]),
  ];
  return new Response("\uFEFF" + lines.map(line => line.map(cell).join(",")).join("\r\n"), {
    headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="hcs-${module.id}.csv"` },
  });
}
