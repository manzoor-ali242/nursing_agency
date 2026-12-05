import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { chatGPTSignInPath, chatGPTSignOutPath, getChatGPTUser } from "@/app/chatgpt-auth";
import { Brand } from "@/components/brand";
import { Portal } from "@/components/portal";

export const metadata: Metadata = { title: "Care Portal", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PortalPage() {
  const user = await getChatGPTUser();
  if (!user) return <main className="signin-page"><div className="signin-card">
    <Brand />
    <span className="icon-tile"><ShieldCheck size={25} aria-hidden /></span>
    <h1>Care portal</h1>
    <p>Sign in to view your requests, leave a staff review or check your assigned shifts.</p>
    <a className="button button-primary" href={chatGPTSignInPath("/portal")} target="_top">Continue with ChatGPT</a>
    <a className="text-link" href="/">Back to Health Care Station</a>
  </div></main>;
  return <Portal signOut={chatGPTSignOutPath("/")} />;
}
