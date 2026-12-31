"use client";

import { CalendarDays, CheckCircle2, Menu, MessageCircle, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { patientRelationships, services, timingOptions } from "@/lib/agency";
import { pkr } from "@/lib/care";
import { equipmentRate,maxEquipmentQuantity,maxRentalPeriods,type EquipmentChoice,type EquipmentMode } from "@/lib/equipment";
import { careWhatsAppUrl } from "@/lib/whatsapp";

export function HomeActions() {
  const [open, setOpen] = useState(false);
  return <div className="mobile-menu">
    <button className="button button-light icon-button" type="button" aria-label={open ? "Close navigation" : "Open navigation"} aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(!open)}>{open ? <X size={22} /> : <Menu size={22} />}</button>
    {open && <nav id="mobile-navigation" className="mobile-panel" aria-label="Mobile navigation" onClick={() => setOpen(false)}><a href="/">Home</a><a href="#services">Services</a><a href="/equipment">Equipment</a><a href="#pricing">Pricing</a><a href="#contact">Contact</a><a href="/portal/nurse">Nurse portal</a><a href="/portal">Care portals</a><a href="#request">Request care</a></nav>}
  </div>;
}

type DraftEquipment = { choice: EquipmentChoice; mode: EquipmentMode; quantity: string; periods: string };

export function CareRequest({ standalone = false, initialService = "", selections = [], unavailableSelections = 0 }: {
  standalone?: boolean; initialService?: string; selections?: EquipmentChoice[]; unavailableSelections?: number;
}) {
  const [service, setService] = useState(services.some(option => option.name === initialService) ? initialService : "");
  const [items,setItems] = useState<DraftEquipment[]>(() => selections.map(choice => ({
    choice,mode:choice.modes.length === 1 ? choice.modes[0] : "Either",quantity:"1",periods:"1",
  })));
  const [contact, setContact] = useState<Record<string, FormDataEntryValue>>();
  const [details, setDetails] = useState<Record<string, FormDataEntryValue>>();
  const [equipment, setEquipment] = useState("");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const equipmentService = service === "Medical Equipment";

  function updateItem(key: string, change: Partial<Omit<DraftEquipment,"choice">>) {
    setItems(current => current.map(item => item.choice.key === key ? { ...item,...change } : item));
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("service");
    if (services.some(item => item.name === requested)) setService(requested ?? "");
    if (requested === "Medical Equipment") setEquipment((params.get("equipment") ?? "").slice(0,180));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (!standalone && !contact) {
      setContact(values);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/agency", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request", ...contact, ...values, equipment:equipmentService ? items.map(item => ({
          key:item.choice.key,mode:item.mode,quantity:item.quantity,periods:item.periods,
        })) : [] }),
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

  const Heading = standalone ? "h1" : "h2";
  const showContact = standalone || !contact;
  const showDetails = standalone || Boolean(contact);
  return <div className="request-card" id="request">
    <div className="request-title"><span className="icon-tile"><CalendarDays size={21} strokeWidth={1.8} aria-hidden /></span><Heading>Request home care</Heading></div>
    {result ? <div className="request-success" role="status"><CheckCircle2 size={36} aria-hidden /><h3>Request received</h3><p>Our care team will call you to discuss availability and next steps. Keep your reference handy if you submitted as a guest.</p><p>Reference <strong>{result}</strong></p>
      <div className="care-actions"><a className="button button-primary" href="/portal/family">Open family portal</a>
        <a className="button button-light" href={careWhatsAppUrl(result)} target="_blank" rel="noreferrer"><MessageCircle size={16} aria-hidden /> Message on WhatsApp</a>
        <button className="button button-light" type="button" onClick={() => { setResult(""); setContact(undefined); setDetails(undefined); setItems([]); }}>Send another request</button></div>
    </div> : <>
      <p className="request-intro">{contact && !standalone ? "Tell us who needs care and where the visit will take place." : "Share your details and our coordinators will call you."}</p>
      {standalone && <a className="text-link intake-whatsapp" href={careWhatsAppUrl()} target="_blank" rel="noreferrer">Chat on WhatsApp</a>}
      <form onSubmit={submit} className="request-form" key={showContact ? "contact" : "details"}>
        {showContact && <>
          <label>Your full name<input name="name" autoComplete="name" placeholder="Your name" required maxLength={100} defaultValue={String(contact?.name ?? details?.name ?? "")} /></label>
          <label>Phone number<input name="phone" type="tel" autoComplete="tel" placeholder="03XX XXXXXXX" required minLength={7} maxLength={22} defaultValue={String(contact?.phone ?? details?.phone ?? "")} /></label>
          <label>Service<select name="service" value={service} onChange={event => setService(event.target.value)} required><option value="">Select a service</option>{services.map(item => <option key={item.name}>{item.name}</option>)}</select></label>
          <label>When do you need care?<select name="timing" defaultValue={String(contact?.timing ?? details?.timing ?? "")} required><option value="" disabled>Select timing</option>{timingOptions.map(option => <option key={option}>{option}</option>)}</select></label>
        </>}
        {showDetails && <>
          {equipmentService && <div className="intake-wide equipment-request-selection">
            <h2>Requested equipment</h2>
            {unavailableSelections > 0 && <p className="muted" role="status">Some selections are no longer listed. Search the catalogue again or describe what you need below.</p>}
            {items.map(item => {
              const rate = equipmentRate(item.choice,item.mode);
              const rentalTerm = item.mode === "Rent" && rate.unit;
              const total = rate.amount === null ? null : rate.amount * Number(item.quantity) * (rentalTerm ? Number(item.periods) : 1);
              return <fieldset className="equipment-request-line" key={item.choice.key}>
                <legend>{item.choice.name}{item.choice.model && ` · ${item.choice.model}`}</legend>
                <div className="equipment-request-inputs">
                  <label>Option<select value={item.mode} onChange={event => updateItem(item.choice.key,{ mode:event.target.value as EquipmentMode })}>
                    {item.choice.modes.map(mode => <option value={mode} key={mode}>{mode === "Either" ? "Ask about both" : mode}</option>)}
                  </select></label>
                  <label>Units<input type="number" min={1} max={maxEquipmentQuantity} step={1} required value={item.quantity}
                    onChange={event => updateItem(item.choice.key,{ quantity:event.target.value })} /></label>
                  {rentalTerm && <label>{rate.unit}s to rent<input type="number" min={1} max={maxRentalPeriods} step={1} required value={item.periods}
                    onChange={event => updateItem(item.choice.key,{ periods:event.target.value })} /></label>}
                </div>
                <div className="equipment-request-rate"><p>{total === null ? "Price on request" : `Estimate ${pkr(total)} · ${pkr(rate.amount ?? 0)} / ${rate.unit?.toLowerCase()}`}</p>
                  <button type="button" className="text-link inline-button" onClick={() => setItems(current => current.filter(entry => entry.choice.key !== item.choice.key))}>Remove<span className="sr-only"> {item.choice.name}</span></button>
                </div>
              </fieldset>;
            })}
            <a className="text-link" href="/equipment">{items.length ? "Back to the equipment catalogue" : "Browse equipment and prices"}</a>
          </div>}
          <label>Person receiving care<input name="patient" required maxLength={110} defaultValue={String(details?.patient ?? "")} /></label>
          <label>Your relationship<select name="relationship" required defaultValue={String(details?.relationship ?? "")}><option value="">Select a relationship</option>
            {patientRelationships.map(option => <option key={option}>{option}</option>)}
          </select></label>
          <label>City or district<input name="city" required maxLength={100} autoComplete="address-level2" defaultValue={String(details?.city ?? "Karachi")} /></label>
          <label>Area or neighbourhood<input name="area" required maxLength={100} autoComplete="address-level3" placeholder="e.g. Korangi" defaultValue={String(details?.area ?? "")} /></label>
          <label className="intake-wide">Full visit or delivery address<input name="address" autoComplete="street-address" required maxLength={320}
            placeholder="House or flat number, building and street" defaultValue={String(details?.address ?? "")} /></label>
          <label className="intake-wide">Landmark or access directions (optional)<input name="landmark" maxLength={220} placeholder="e.g. Gate B, second floor, near the pharmacy" defaultValue={String(details?.landmark ?? "")} /></label>
          <label className="intake-wide">What support do you need? (optional)<textarea name="needs" maxLength={1200} rows={3} defaultValue={String(details?.needs ?? equipment)} /></label>
        </>}
        <div className="trap" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {showDetails && <p className="intake-wide muted intake-privacy">{equipmentService ? "The care team uses this address to confirm delivery and setup." : "The assigned nurse can see your visit address and contact number to arrange the visit."}</p>}
        <div className="care-actions intake-wide">
          {!showContact && <button type="button" className="button button-light" disabled={busy} onClick={event => {
            const form = event.currentTarget.form;
            if (form) setDetails({ ...contact,...Object.fromEntries(new FormData(form)) });
            setContact(undefined);
            setError("");
          }}>Back</button>}
          <button className="button button-primary" disabled={busy}>{busy ? "Sending…" : showDetails ? "Send care request" : "Continue"}</button>
        </div>
      </form>
    </>}
  </div>;
}
