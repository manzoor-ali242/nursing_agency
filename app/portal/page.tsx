import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { AgencyIcon } from "@/components/agency-icon";
import { Brand } from "@/components/brand";
import { accountFor } from "@/lib/agency-server";
import { portalForRole, portalWorkspaces, type PortalWorkspace } from "@/lib/portal";

export const metadata: Metadata = { title: "Care portals", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PortalPage({ searchParams }: { searchParams: Promise<{ join?: string | string[] }> }) {
  if ((await searchParams).join === "nurse") redirect("/portal/nurse?view=profile");
  const user = await getChatGPTUser();
  const account = user && await accountFor(user);
  const workspace = account && portalForRole(account.role);
  return <div className="portal-shell portal-entry">
    <header className="portal-header"><Brand /><a className="button button-light" href="/">Agency website</a></header>
    <main className="wrap portal-directory">
      <div className="portal-directory-heading"><h1>Care portals</h1>
        {workspace && <p>Signed in as {account.name}. <a className="text-link" href={`/portal/${workspace}`}>Open your portal</a></p>}
      </div>
      <div className="portal-directory-grid">
        {(Object.keys(portalWorkspaces) as PortalWorkspace[]).map(key => {
          const entry = portalWorkspaces[key];
          return <article className="portal-directory-card" key={key}>
            <span className="icon-tile"><AgencyIcon name={entry.icon} size={24} /></span>
            <h2>{entry.title}</h2><p>{entry.description}</p>
            <a className="button button-primary" href={`/portal/${key}`}>Open {entry.title.toLowerCase()}</a>
          </article>;
        })}
      </div>
    </main>
  </div>;
}
