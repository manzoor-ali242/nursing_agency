import { all } from "@/lib/agency-server";
import { financeRegisterIds, type AgencyRecord } from "@/lib/agency";
import { registerAmount, type MonthlyEntry, type MonthlyFinance, type NursePayment } from "@/lib/monthly-finance";

export async function monthlyFinance(month: string): Promise<MonthlyFinance> {
  const first = month + "-01";
  const [receipts, visits, registers] = await Promise.all([
    all<MonthlyEntry>(`
      SELECT p.id,p.paid_date AS date,'Invoice '||p.invoice_number AS name,'Client invoice payment' AS kind,
        p.reference,CASE WHEN p.reversed_at IS NULL THEN 'Received' ELSE 'Reversed' END AS status,
        p.amount_minor AS amount,CASE WHEN p.reversed_at IS NULL THEN 'In' ELSE '' END AS direction
      FROM care_payments p WHERE p.paid_date>=? AND p.paid_date<date(?,'+1 month')
    `,first,first),
    all<NursePayment & { paid_at: string|null }>(`
      SELECT s.id,a.email,COALESCE(n.name,a.name) AS name,COALESCE(s.paid_at,date(s.check_out_at,'+5 hours'),date(s.starts_at,'+5 hours')) AS date,
        s.pay_minor AS amount,s.pay_reference AS reference,'Visit pay' AS source,s.paid_at
      FROM care_shifts s JOIN accounts a ON a.id=s.staff_id LEFT JOIN nurse_applications n ON n.account_id=a.id
      WHERE s.attendance_status='Approved' AND s.pay_minor>0
        AND (s.paid_at IS NULL OR (s.paid_at>=? AND s.paid_at<date(?,'+1 month')))
      ORDER BY date DESC
    `,first,first),
    all<Omit<AgencyRecord,"detail"> & { module:string; detail:string }>(`
      SELECT id,module,status,detail FROM agency_records
      WHERE module IN (${financeRegisterIds.map(() => "?").join(",")})
        AND (substr(json_extract(detail,'$.date'),1,7)=? OR substr(json_extract(detail,'$.paidDate'),1,7)=?
          OR (module='invoices' AND substr(json_extract(detail,'$.due'),1,7)=?))
    `,...financeRegisterIds,month,month,month),
  ]);

  const entries = receipts;
  const nursePayments: NursePayment[] = [];
  const dueVisits: NursePayment[] = [];
  for (const { paid_at, ...visit } of visits) {
    if (!paid_at) {
      dueVisits.push(visit);
      continue;
    }
    nursePayments.push(visit);
    entries.push({ ...visit,kind:"Visit pay",status:"Paid",direction:"Out" });
  }
  const labels: Record<string,string> = {
    invoices:"External invoice due", payments:"Manual payment", payroll:"Salary",
    purchases:"Purchase", expenses:"Expense", ledger:"Journal entry",
  };
  for (const record of registers) {
    const detail = JSON.parse(record.detail) as Record<string,string>;
    const { id,module,status } = record;
    const paid = status === "Paid" && ["payroll","purchases","expenses"].includes(module);
    const postedDate = module === "invoices" ? detail.due : detail.date;
    const date = paid ? detail.paidDate || postedDate : postedDate;
    if (!date?.startsWith(month + "-")) continue;
    const amount = module === "payroll"
      ? Math.max(0,registerAmount(detail.gross) - registerAmount(detail.deductions)) : registerAmount(detail.amount);
    const direction = paid ? "Out" : module === "payments" && status !== "Reversed"
      ? detail.direction === "Money in" ? "In" : detail.direction === "Money out" ? "Out" : "" : "";
    const name = detail.name;
    const reference = detail.reference || (module === "payments" ? detail.party : "");
    const recordedDateAssumed = paid && !detail.paidDate;
    entries.push({ id,date,name,kind:labels[module],status,amount,direction,reference,recordedDateAssumed });
    if (module === "payroll" && paid) nursePayments.push({
      id,name,email:detail.staffEmail || "",date,amount,reference,source:"Salary",recordedDateAssumed,
    });
  }
  const sortDate = (a:{date:string},b:{date:string}) => b.date.localeCompare(a.date);
  entries.sort(sortDate);
  nursePayments.sort(sortDate);
  return {
    month, entries, nursePayments, dueVisits,
    received: entries.reduce((sum,entry) => sum + (entry.direction === "In" ? entry.amount : 0),0),
    paidOut: entries.reduce((sum,entry) => sum + (entry.direction === "Out" ? entry.amount : 0),0),
    salaryPaid: nursePayments.reduce((sum,entry) => sum + (entry.source === "Salary" ? entry.amount : 0),0),
    visitsPaid: nursePayments.reduce((sum,entry) => sum + (entry.source === "Visit pay" ? entry.amount : 0),0),
  };
}
