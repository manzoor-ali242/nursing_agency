import type { Metadata } from "next";
import { Brand } from "@/components/brand";
import { CareRequest } from "@/components/home-actions";

export const metadata: Metadata = { title: "Request home care" };

export default function RequestCarePage() {
  return <div className="portal-shell">
    <header className="portal-header"><Brand /><a className="button button-light" href="/portal/family">Family portal</a></header>
    <main className="wrap intake-page"><CareRequest standalone /></main>
  </div>;
}
