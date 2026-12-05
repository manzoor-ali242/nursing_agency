import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireChatGPTUser } from "@/app/chatgpt-auth";
import { CarePlanWorkspace } from "@/components/care-plan";
import { accountFor } from "@/lib/agency-server";
import { carePlanFor } from "@/lib/care-server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title:"Care plan", robots:{ index:false, follow:false } };

export default async function CarePlanPage({ params }: { params:Promise<{ id:string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requireChatGPTUser(`/portal/care/${id}`);
  const account = await accountFor(user);
  const plan = account && await carePlanFor(account,id);
  if (!plan) notFound();
  return <CarePlanWorkspace initial={plan} />;
}
