import type { Metadata } from "next";
import { Brand } from "@/components/brand";
import { EquipmentCatalogue } from "@/components/equipment-catalogue";
import { equipmentListings } from "@/lib/agency-server";
import { equipmentChoices } from "@/lib/equipment";

export const metadata: Metadata = { title:"Medical equipment catalogue in Karachi" };
export const dynamic = "force-dynamic";

export default async function EquipmentPage() {
  const listings = await equipmentListings().catch(() => []);
  return <div className="portal-shell equipment-page">
    <header className="portal-header"><Brand /><a className="button button-light" href="/portal/family">Family portal</a></header>
    <main className="wrap equipment-main">
      <div className="equipment-intro"><h1>Medical equipment</h1>
        <p>Browse equipment for home care in Karachi. Select the items you need and get one written quote for the equipment, rental terms and delivery.</p>
      </div>
      <EquipmentCatalogue items={equipmentChoices(listings)} />
    </main>
  </div>;
}
