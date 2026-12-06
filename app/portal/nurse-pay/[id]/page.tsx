import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireChatGPTUser } from "@/app/chatgpt-auth";
import { Brand } from "@/components/brand";
import { PrintCareDocument } from "@/components/care-billing";
import { StatusBadge } from "@/components/care-ui";
import { accountFor } from "@/lib/agency-server";
import { careDate,pkr,visitLength,workedMinutes } from "@/lib/care";
import { nursePayStatementFor } from "@/lib/care-server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title:"Nurse pay statement",robots:{ index:false,follow:false } };

export default async function NursePayPage({ params }: { params:Promise<{id:string}> }) {
  const { id } = await params;
  if (!/^[a-z0-9-]{8,100}$/i.test(id)) notFound();
  const user = await requireChatGPTUser(`/portal/nurse-pay/${id}`);
  const account = await accountFor(user);
  const shift = account && await nursePayStatementFor(account,id);
  if (!shift) notFound();
  const reference = "PAY-"+id.slice(0,8).toUpperCase()+id.slice(36);
  const duration = workedMinutes(shift.verified_in,shift.verified_out);
  return <div className="portal-shell invoice-page">
    <header className="portal-header invoice-toolbar"><Brand /><div>
      <a className="button button-light" href={account?.role === "admin" ? "/portal/admin" : "/portal/nurse?view=earnings"}>{account?.role === "admin" ? "Admin portal" : "Nurse earnings"}</a><PrintCareDocument />
    </div></header>
    <main className="wrap care-workspace">
      <article className="portal-card invoice-sheet">
        <div className="invoice-header"><Brand /><div className="invoice-number">
          <h1>Nurse pay statement</h1><strong>{reference}</strong><StatusBadge value={shift.paid_at ? "Paid" : shift.pay_minor ? "Payment due" : "Approved"} />
        </div></div>
        <dl className="record-details">
          <div><dt>Prepared for</dt><dd>{shift.staff_name}</dd></div>
          <div><dt>Assignment</dt><dd>{shift.service} · {shift.area}</dd></div>
          <div><dt>Scheduled start</dt><dd>{careDate(shift.starts_at,true)}</dd></div>
          <div><dt>Scheduled end</dt><dd>{careDate(shift.ends_at,true)}</dd></div>
          {shift.verified_in && <div><dt>Verified check-in</dt><dd>{careDate(shift.verified_in,true)}</dd></div>}
          {shift.verified_out && <div><dt>Verified check-out</dt><dd>{careDate(shift.verified_out,true)}</dd></div>}
          {duration !== null && <div><dt>Verified time worked</dt><dd>{visitLength(duration)}</dd></div>}
          {shift.visit_minutes && <div><dt>Agreed visit duration</dt><dd>{visitLength(shift.visit_minutes)}</dd></div>}
          {shift.nurse_rate_minor !== null && <div><dt>Nurse hourly pay rate</dt><dd>{pkr(shift.nurse_rate_minor)}/hour</dd></div>}
          {shift.nurse_invoice_at && <div><dt>Nurse invoice submitted</dt><dd>{careDate(shift.nurse_invoice_at,true)}</dd></div>}
          {shift.nurse_invoice_reference && <div><dt>Nurse invoice reference</dt><dd>{shift.nurse_invoice_reference}</dd></div>}
          <div><dt>Attendance approved</dt><dd>{careDate(shift.approved_at)}</dd></div>
          {shift.paid_at && <div><dt>Paid on</dt><dd>{careDate(shift.paid_at)}{shift.pay_reference && ` · ${shift.pay_reference}`}</dd></div>}
        </dl>
        {shift.visit_summary && <p className="care-note"><strong>Visit summary</strong><br />{shift.visit_summary}</p>}
        <p className="care-total"><span>Nurse assignment pay</span><strong>{pkr(shift.pay_minor)}</strong></p>
      </article>
    </main>
  </div>;
}
