import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { chatGPTSignInPath, chatGPTSignOutPath, getChatGPTUser } from "@/app/chatgpt-auth";
import { AgencyIcon } from "@/components/agency-icon";
import { AdminPasswordForm } from "@/components/admin-password-form";
import { Brand } from "@/components/brand";
import { Portal } from "@/components/portal";
import { accountFor, canClaimOwner } from "@/lib/agency-server";
import { passwordAdminEnabled, passwordSignOutPath } from "@/lib/admin-password";
import { usesSitesAuth } from "#hcs-auth";
import { localPreviewAccounts } from "@/lib/local-preview";
import { portalForRole, portalWorkspaces } from "@/lib/portal";

type Props = {
  params: Promise<{ workspace: string }>;
  searchParams: Promise<{ view?: string | string[] }>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { workspace } = await params;
  const title = Object.hasOwn(portalWorkspaces,workspace) ? portalWorkspaces[workspace as keyof typeof portalWorkspaces].title : "Care portals";
  return { title, robots: { index: false, follow: false } };
}

export default async function WorkspacePage({ params, searchParams }: Props) {
  const { workspace } = await params;
  if (workspace !== "nurse" && workspace !== "family" && workspace !== "admin" && workspace !== "accountant") notFound();
  const entry = portalWorkspaces[workspace];
  const view = (await searchParams).view;
  const profile = workspace === "nurse" && view === "profile";
  const invoices = workspace === "admin" && view === "invoices";
  const returnTo = `/portal/${workspace}${profile ? "?view=profile" : invoices ? "?view=invoices" : ""}`;
  const user = await getChatGPTUser();
  const account = user && await accountFor(user);
  const signOut = user?.passwordAdmin ? passwordSignOutPath : chatGPTSignOutPath(returnTo);
  const preview = usesSitesAuth && process.env.NODE_ENV === "development";
  if (workspace === "admin" && passwordAdminEnabled && account?.role !== "admin") {
    return <main className="signin-page"><div className="signin-card">
      <Brand /><span className="icon-tile"><AgencyIcon name={entry.icon} size={24} /></span>
      <h1>Admin portal</h1>
      <AdminPasswordForm returnTo={returnTo} />
      <a className="text-link" href="/portal">All care portals</a>
    </div></main>;
  }
  if (!account) {
    const signIn = chatGPTSignInPath(returnTo);
    const localKey = workspace === "admin" ? "administrator" : workspace;
    const local = preview && localPreviewAccounts.find(entry => entry.key === localKey);
    return <main className="signin-page"><div className="signin-card">
      <Brand /><span className="icon-tile"><AgencyIcon name={entry.icon} size={24} /></span>
      <h1>{entry.title}</h1>
      <p>{profile ? "Sign in to complete your nursing application and view its review status." : entry.description}</p>
      <a className="button button-primary" href={local ? signIn + "&local_account=" + local.key : signIn} target="_top">
        {local ? `Sign in as ${local.label.toLowerCase()}` : usesSitesAuth ? "Continue with ChatGPT" : "Sign in or create an account"}
      </a>
      {!usesSitesAuth && <p className="muted">Verify your email to open the portal.</p>}
      {workspace === "family" && <a className="text-link" href="/request-care">Fill out a care request</a>}
      <a className="text-link" href="/portal">All care portals</a>
    </div></main>;
  }
  const canSetUp = workspace === "admin" && await canClaimOwner(account);
  const ownWorkspace = portalForRole(account.role);
  if (ownWorkspace !== workspace && !(workspace === "nurse" && account.role === "client") && !canSetUp) {
    return <main className="signin-page"><div className="signin-card">
      <Brand /><span className="icon-tile"><AgencyIcon name="shield" size={24} /></span>
      <h1>{entry.title}</h1><p>This account has access to the {portalWorkspaces[ownWorkspace].title.toLowerCase()}.</p>
      <a className="button button-primary" href={`/portal/${ownWorkspace}`}>Open your portal</a>
      {user?.passwordAdmin ? <form action={signOut} method="post"><button type="submit" className="text-link inline-button">Sign out to switch accounts</button></form>
        : <a className="text-link" href={signOut} target="_top">Sign out to switch accounts</a>}
    </div></main>;
  }
  return <Portal workspace={workspace} account={account} canSetUp={canSetUp} signOut={signOut} postSignOut={user?.passwordAdmin}
    initialSection={workspace === "admin" ? (canSetUp ? "" : invoices ? "care-invoices" : "overview") : workspace === "family" ? "my-requests"
      : workspace === "accountant" ? "monthly-accounts"
      : account.role === "staff" && !profile ? (view === "earnings" ? "my-pay" : "my-shifts") : "my-nurse-profile"} />;
}
