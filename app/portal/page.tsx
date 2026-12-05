import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { chatGPTSignInPath, chatGPTSignOutPath, getChatGPTUser } from "@/app/chatgpt-auth";
import { Brand } from "@/components/brand";
import { Portal } from "@/components/portal";
import { localPreviewAccounts } from "@/lib/local-preview";

export const metadata: Metadata = { title: "Care Portal", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PortalPage({ searchParams }: { searchParams: Promise<{ join?: string | string[] }> }) {
  const user = await getChatGPTUser();
  const localPreview = process.env.NODE_ENV === "development";
  const joinNursingTeam = (await searchParams).join === "nurse";
  const signInPath = chatGPTSignInPath(joinNursingTeam ? "/portal?join=nurse" : "/portal");
  if (!user) return <main className="signin-page"><div className="signin-card">
    <Brand />
    <span className="icon-tile"><ShieldCheck size={25} aria-hidden /></span>
    <h1>{joinNursingTeam ? "Join our nursing team" : "Care portal"}</h1>
    <p>{joinNursingTeam ? "Sign in to send your professional details to the agency administrator." : "Sign in to view your requests, leave a staff review or check your assigned shifts."}</p>
    {localPreview ? <div className="test-signin">
      <h2>Local test sign-in</h2>
      <p>Choose an account to try the care workflow.</p>
      {localPreviewAccounts.map(account => <a
        key={account.key}
        className={`button ${account.key === "administrator" ? "button-primary" : "button-light"}`}
        href={signInPath + "&local_account=" + account.key}
        target="_top"
      >{account.label}</a>)}
    </div> : <a className="button button-primary" href={signInPath} target="_top">Continue with ChatGPT</a>}
    {!joinNursingTeam && <a className="text-link" href="/portal?join=nurse">Apply as a nurse</a>}
    <a className="text-link" href="/">Back to Health Care Station</a>
  </div></main>;
  const localAccount = localPreview ? localPreviewAccounts.find(account => account.id === user.userId)?.key : undefined;
  return <Portal signOut={chatGPTSignOutPath(localPreview ? "/portal" : "/")} localAccount={localAccount} joinNursingTeam={joinNursingTeam} />;
}
