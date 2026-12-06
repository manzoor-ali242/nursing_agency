import type { Metadata } from "next";
import { Brand } from "@/components/brand";
import { CareRequest } from "@/components/home-actions";
import { equipmentListings } from "@/lib/agency-server";
import { equipmentChoices,maxEquipmentSelections } from "@/lib/equipment";

export const metadata: Metadata = { title: "Request home care" };

export default async function RequestCarePage({ searchParams }: { searchParams: Promise<{ item?:string | string[]; service?:string | string[] }> }) {
  const params = await searchParams;
  const requested = [...new Set(typeof params.item === "string" ? [params.item] : (params.item ?? []))].slice(0,maxEquipmentSelections);
  const choices = requested.length ? equipmentChoices(await equipmentListings().catch(() => []),true) : [];
  const selections = requested.map(key => choices.find(choice => choice.key === key)).filter(choice => choice !== undefined);
  return <div className="portal-shell">
    <header className="portal-header"><Brand /><a className="button button-light" href="/portal/family">Family portal</a></header>
    <main className="wrap intake-page"><CareRequest standalone initialService={typeof params.service === "string" ? params.service : ""}
      selections={selections} unavailableSelections={requested.length - selections.length} /></main>
  </div>;
}
