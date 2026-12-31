"use client";

import { useState, type FormEvent } from "react";

export function AdminPasswordForm({ returnTo }: { returnTo:string }) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");

  async function signIn(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const password = new FormData(event.currentTarget).get("password");
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin-session",{
        method:"POST", headers:{ "Content-Type":"application/json" },body:JSON.stringify({ password }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({})) as { error?:string };
        throw new Error(result.error ?? "Admin sign-in is temporarily unavailable.");
      }
      window.location.assign(returnTo);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Admin sign-in is temporarily unavailable.");
      setBusy(false);
    }
  }

  return <form className="care-form admin-password-form" method="post" action="/api/admin-session" onSubmit={signIn}>
    <label>Admin password<input type="password" name="password" maxLength={256} autoComplete="current-password" required /></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="button button-primary" disabled={busy}>{busy ? "Signing in…" : "Open admin portal"}</button>
  </form>;
}
