"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef,useState,type FormEvent } from "react";
import { Brand } from "@/components/brand";
import { Feedback,formValues } from "@/components/care-ui";
import { karachiInput,pkr,toMinor } from "@/lib/care";

export type InvoicePriceOption = { id:string; label:string; description:string; unit:string; amount:string };
type Item = { id:number; description:string; quantity:string; unit:string; amount:string };

const blankItem = { description:"",quantity:"1",unit:"Item",amount:"" };
const priceProperties = { type:"number",min:0,max:99999999.99,step:"0.01" } as const;

function lineTotal(item: Item) {
  return (Number(item.quantity) || 0) * (toMinor(item.amount) ?? 0);
}

export function InvoiceComposer({ prices }: { prices: InvoicePriceOption[] }) {
  const [items,setItems] = useState<Item[]>([{ id:0,...blankItem }]);
  const [selected,setSelected] = useState("");
  const [discount,setDiscount] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const nextItem = useRef(1);
  const operation = useRef<string|null>(null);
  const today = karachiInput(new Date().toISOString()).slice(0,10);
  const [invoiceDate,setInvoiceDate] = useState(today);
  const subtotal = items.reduce((sum,item) => sum + lineTotal(item),0);
  const discountMinor = toMinor(discount) ?? 0;

  function changeItem(id: number, field: keyof Omit<Item,"id">, value: string) {
    setItems(current => current.map(item => item.id === id ? { ...item,[field]:value } : item));
  }

  function addPrice() {
    const price = prices.find(row => row.id === selected);
    if (!price) return;
    const item = { id:nextItem.current++,description:price.description,quantity:"1",unit:price.unit,amount:price.amount };
    setItems(current => current.length === 1 && !current[0].description.trim() && !current[0].amount ? [item] : [...current,item]);
    setSelected("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    const fields = formValues(event);
    if (busy) return;
    if (subtotal <= discountMinor) {
      setError("Enter invoice charges greater than the discount.");
      return;
    }
    setBusy(true);
    setError("");
    operation.current ??= crypto.randomUUID();
    try {
      const response = await fetch("/api/care",{
        method:"POST",headers:{ "Content-Type":"application/json" },
        body:JSON.stringify({ ...fields,items,operation:operation.current,action:"create-business-invoice" }),
      });
      const result = await response.json() as { number?:number; error?:string };
      if (!response.ok || !result.number) throw new Error(result.error || "The invoice could not be saved. Please try again.");
      window.location.assign(`/portal/invoices/${result.number}`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The invoice could not be saved. Please try again.");
      setBusy(false);
    }
  }

  return <div className="portal-shell">
    <header className="portal-header"><Brand /><a className="button button-light" href="/portal/admin?view=invoices">Invoice register</a></header>
    <main className="wrap care-workspace">
      <div className="portal-heading"><div><h1>New client invoice</h1><p>Enter the customer and charges, then issue the invoice to get its number and PDF.</p></div></div>
      <form className="business-form" onSubmit={submit}>
        <section className="portal-card care-section" aria-labelledby="billing-details">
          <h2 id="billing-details">Billing details</h2>
          <div className="fields-grid">
            <label>Client or company name<input name="billedTo" autoComplete="off" required maxLength={180} /></label>
            <label>Customer or purchase order reference (optional)<input name="billingReference" maxLength={120} /></label>
            <label className="full">Billing address<textarea name="billingAddress" required maxLength={420} rows={2} /></label>
            <label>Phone (optional)<input name="billingPhone" type="tel" maxLength={45} /></label>
            <label>Email (optional)<input name="billingEmail" type="email" maxLength={180} /></label>
            <label>Invoice date<input name="invoiceDate" type="date" max={today} value={invoiceDate} onChange={event => setInvoiceDate(event.target.value)} required /></label>
            <label>Payment due date<input name="dueDate" type="date" min={invoiceDate} defaultValue={today} required /></label>
          </div>
        </section>
        <section className="portal-card care-section" aria-labelledby="invoice-charges">
          <h2 id="invoice-charges">Itemized charges</h2>
          {prices.length > 0 && <div className="invoice-price-picker">
            <label>Equipment price list<select value={selected} onChange={event => setSelected(event.target.value)}>
              <option value="">Select a sale or rental rate</option>
              {prices.map(price => <option key={price.id} value={price.id}>{price.label} · {pkr(toMinor(price.amount) ?? 0)}/{price.unit.toLowerCase()}</option>)}
            </select></label>
            <button type="button" className="button button-light" disabled={busy || !selected || items.length >= 20} onClick={addPrice}>Add selected item</button>
          </div>}
          <div className="care-list">{items.map((item,index) => <fieldset className="invoice-line" key={item.id}>
            <legend>Line {index + 1}</legend>
            <div className="fields-grid">
              <label>Description<input value={item.description} onChange={event => changeItem(item.id,"description",event.target.value)} required maxLength={180} /></label>
              <label>Billing unit<input value={item.unit} onChange={event => changeItem(item.id,"unit",event.target.value)} required maxLength={35} placeholder="Item, visit, day" /></label>
              <label>Quantity<input type="number" min={1} max={1000} step={1} value={item.quantity} onChange={event => changeItem(item.id,"quantity",event.target.value)} required /></label>
              <label>Unit rate (PKR)<input {...priceProperties} value={item.amount} onChange={event => changeItem(item.id,"amount",event.target.value)} required /></label>
            </div>
            <div className="invoice-line-footer">
              <strong>{pkr(lineTotal(item))}</strong>
              {items.length > 1 && <button type="button" className="button button-light" aria-label={`Remove line ${index + 1}`} disabled={busy}
                onClick={() => setItems(current => current.filter(row => row.id !== item.id))}><Trash2 size={16} aria-hidden />Remove</button>}
            </div>
          </fieldset>)}</div>
          <button type="button" className="button button-light" disabled={busy || items.length >= 20} onClick={() => {
            const item = { id:nextItem.current++,...blankItem };
            setItems(current => [...current,item]);
          }}><Plus size={17} aria-hidden />Add line</button>
        </section>
        <section className="portal-card care-section" aria-labelledby="invoice-summary">
          <h2 id="invoice-summary">Review and issue</h2>
          <div className="fields-grid">
            <label>Discount (PKR, optional)<input {...priceProperties} name="discount" value={discount} onChange={event => setDiscount(event.target.value)} /></label>
            <label>Payment instructions or notes (optional)<textarea name="invoiceNote" rows={2} maxLength={1400} /></label>
          </div>
          <dl className="invoice-totals">
            <div><dt>Subtotal</dt><dd>{pkr(subtotal)}</dd></div>
            <div><dt>Discount</dt><dd>{pkr(discountMinor)}</dd></div>
            <div><dt>Total due</dt><dd>{pkr(subtotal - discountMinor)}</dd></div>
          </dl>
          <Feedback error={error} />
          <button className="button button-primary" disabled={busy}>{busy ? "Issuing invoice…" : "Issue invoice"}</button>
        </section>
      </form>
    </main>
  </div>;
}
