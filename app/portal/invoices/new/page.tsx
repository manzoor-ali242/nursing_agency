import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireChatGPTUser } from "@/app/chatgpt-auth";
import { InvoiceComposer, type InvoicePriceOption } from "@/components/invoice-composer";
import { accountFor, recordsFor } from "@/lib/agency-server";
import { legacyEquipmentFields } from "@/lib/equipment";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title:"New invoice", robots:{ index:false,follow:false } };

export default async function NewInvoicePage() {
  const user = await requireChatGPTUser("/portal/invoices/new");
  const account = await accountFor(user);
  if (account?.role !== "admin") notFound();

  const inventory = await recordsFor("inventory");
  const prices: InvoicePriceOption[] = [];
  for (const record of inventory) {
    if (record.status !== "Available") continue;
    const item = legacyEquipmentFields(record.detail);
    const description = [item.name,item.model,item.sku].filter(Boolean).join(" · ").slice(0,180);
    if (item.offer !== "Rent only" && item.salePrice) {
      prices.push({ id:record.id + "-sale",label:description + " (sale)",description,unit:"Item",amount:item.salePrice });
    }
    if (item.offer !== "Buy only" && item.rentalPrice && item.rentalUnit) {
      prices.push({ id:record.id + "-rent",label:description + " (rental)",description:description.slice(0,171) + " (rental)",
        unit:item.rentalUnit,amount:item.rentalPrice });
    }
  }
  prices.sort((left,right) => left.label.localeCompare(right.label));
  return <InvoiceComposer prices={prices} />;
}
