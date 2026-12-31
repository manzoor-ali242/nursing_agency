import { strToU8, zipSync } from "fflate";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { accountFor } from "@/lib/agency-server";
import { financeRegisterIds, modules } from "@/lib/agency";
import { businessReports, csv, invoiceReports, priceListReport, registerReport, stockHistoryReport } from "@/lib/business-reports";
import { karachiInput } from "@/lib/care";
import { validMonth } from "@/lib/monthly-finance";
import { monthlyFinance } from "@/lib/monthly-finance-server";
import { monthlyWorkbook } from "@/lib/monthly-workbook";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

function download(body: BodyInit, filename: string, type: string) {
  return new Response(body,{
    headers: { ...headers,"Content-Type": type,"Content-Disposition": `attachment; filename="${filename}"` },
  });
}

export async function GET(request: Request) {
  try {
    const user = await getChatGPTUser();
    const account = user && await accountFor(user);
    const params = new URL(request.url).searchParams;
    const id = params.get("module") ?? "";
    if (account?.role !== "admin" && !(account?.role === "accountant" && (id === "monthly-accounts" || financeRegisterIds.includes(id)))) {
      return new Response("Access denied.",{ status: account ? 403 : 401,headers });
    }
    if (id === "monthly-accounts") {
      const month = params.get("month") ?? "";
      if (!validMonth(month)) return new Response("Choose a valid report month.",{ status:400,headers });
      const file = new Uint8Array(monthlyWorkbook(await monthlyFinance(month)));
      return download(file,`hcs-monthly-accounts-${month}.xlsx`,"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    }
    if (id === "business-records") {
      const reports = await businessReports();
      const files = Object.fromEntries(Object.entries(reports).map(([id,report]) => [`hcs-${id}.csv`,strToU8(csv(report))]));
      const archive = zipSync(files,{ level: 1 });
      const date = karachiInput(new Date().toISOString()).slice(0,10);
      return download(new Uint8Array(archive),`hcs-business-records-${date}.zip`,"application/zip");
    }
    const module = modules.find(item => item.id === id);
    const report = module ? await registerReport(module)
      : id === "stock-history" ? await stockHistoryReport()
      : id === "published-price-list" ? await priceListReport()
      : id === "issued-invoices" || id === "invoice-items" || id === "invoice-payments" ? (await invoiceReports())[id]
      : null;
    if (!report) return new Response("Unknown report.",{ status:404,headers });
    return download(csv(report),`hcs-${id}.csv`,"text/csv; charset=utf-8");
  } catch (error) {
    console.error("Agency export failed",error instanceof Error ? error.name : "Unknown error");
    return new Response("This report is temporarily unavailable. Try downloading it again.",{ status:503,headers });
  }
}
