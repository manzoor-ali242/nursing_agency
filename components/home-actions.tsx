"use client";

import { CalendarDays, CheckCircle2, Menu, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { services, timingOptions } from "@/lib/agency";

export function HomeActions() {
  const [open, setOpen] = useState(false);
  return <div className="mobile-menu">
    <button className="button button-light icon-button" type="button" aria-label={open ? "Close navigation" : "Open navigation"} aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(!open)}>{open ? <X size={22} /> : <Menu size={22} />}</button>
    {open && <nav id="mobile-navigation" className="mobile-panel" aria-label="Mobile navigation" onClick={() => setOpen(false)}><a href="/">Home</a><a href="#services">Services</a><a href="#pricing">Pricing</a><a href="#about">About</a><a href="#contact">Contact</a><a href="/portal?join=nurse">For nurses</a><a href="/portal">Care portal</a><a href="#request">Request care</a></nav>}
  </div>;
}

export function CareRequest() {
  const [service, setService] = useState("");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("service");
    if (services.some(item => item.name === requested)) setService(requested ?? "");
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch("/api/agency", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request", ...values }),
      });
      const data = await response.json() as { error?: string; reference?: string };
      if (!response.ok) throw new Error(data.error || "Your request could not be submitted.");
      if (!data.reference) throw new Error("A request reference could not be retrieved. Please call the care team.");
      setResult(data.reference);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="request-card" id="request">
    <div className="request-title"><span className="icon-tile"><CalendarDays size={21} strokeWidth={1.8} aria-hidden /></span><h2>Request home care</h2></div>
    {result ? <div className="request-success" role="status"><CheckCircle2 size={36} aria-hidden /><h3>Request received</h3><p>Our care team will call you to discuss availability and next steps.</p><p>Reference <strong>{result}</strong></p><button className="button button-light" type="button" onClick={() => setResult("")}>Send another request</button></div> : <>
      <p className="request-intro">Share your details and our coordinators will call you.</p>
      <form onSubmit={submit} className="request-form">
        <label>Full name<input name="name" autoComplete="name" placeholder="Your name" required maxLength={100} /></label>
        <label>Phone number<input name="phone" type="tel" autoComplete="tel" placeholder="03XX XXXXXXX" required minLength={7} maxLength={22} /></label>
        <label>Karachi area<input name="area" autoComplete="address-level3" placeholder="e.g. Korangi" required maxLength={100} /></label>
        <label>Service<select name="service" value={service} onChange={event => setService(event.target.value)} required><option value="">Select a service</option>{services.map(item => <option key={item.name}>{item.name}</option>)}</select></label>
        <label className="sr-only" htmlFor="care-timing">When do you need care?</label>
        <select id="care-timing" name="timing" defaultValue="" required><option value="" disabled>When do you need care?</option>{timingOptions.map(option => <option key={option}>{option}</option>)}</select>
        <div className="trap" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-primary" disabled={busy}>{busy ? "Sending…" : "Send care request"}</button>
      </form>
    </>}
  </div>;
}
