import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireChatGPTUser } from "@/app/chatgpt-auth";
import { InvoiceWorkspace } from "@/components/care-billing";
import { accountFor } from "@/lib/agency-server";
import { careInvoiceFor } from "@/lib/care-server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title:"Care invoice", robots:{ index:false, follow:false } };

export default async function InvoicePage({ params }: { params:Promise<{ number:string }> }) {
  const { number } = await params;
  const id = Number(number);
  if (!/^\d+$/.test(number) || !Number.isSafeInteger(id) || id < 1) notFound();
  const user = await requireChatGPTUser(`/portal/invoices/${id}`);
  const account = await accountFor(user);
  const invoice = account && await careInvoiceFor(account,id);
  if (!invoice || !account) notFound();
  return <InvoiceWorkspace initial={invoice} admin={account.role === "admin"} />;
}
