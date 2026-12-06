"use client";

import { Check, Package, Search, X } from "lucide-react";
import { useState } from "react";
import { pkr } from "@/lib/care";
import { inventoryCategories,maxEquipmentSelections,type EquipmentChoice } from "@/lib/equipment";

export function EquipmentCatalogue({ items }: { items: EquipmentChoice[] }) {
  const [query,setQuery] = useState("");
  const [category,setCategory] = useState("");
  const [selected,setSelected] = useState<string[]>([]);
  const search = query.trim().toLowerCase();
  const filtered = items.filter(item => (!category || item.category === category) &&
    (!search || [item.name,item.model,item.category,item.description].join(" ").toLowerCase().includes(search)));
  const available = filtered.filter(item => item.key.startsWith("stock:"));
  const guide = filtered.filter(item => item.key.startsWith("guide:"));
  const selection = selected.map(key => items.find(item => item.key === key)).filter(item => item !== undefined);
  const params = new URLSearchParams({ service:"Medical Equipment" });
  selected.forEach(key => params.append("item",key));

  function toggle(key: string) {
    setSelected(current => current.includes(key) ? current.filter(item => item !== key) : current.length < maxEquipmentSelections ? [...current,key] : current);
  }

  function cards(rows: EquipmentChoice[]) {
    return <div className="equipment-cards">{rows.map(item => {
      const picked = selected.includes(item.key);
      const listed = item.key.startsWith("stock:");
      return <article className="equipment-card" key={item.key}>
        <p className="equipment-category">{item.category}</p>
        <h3>{item.name}</h3>{item.model && <p className="equipment-model">{item.model}</p>}
        {item.description && <p className="muted">{item.description}</p>}
        <div className="equipment-card-pricing">
          {listed ? <>
            {item.modes.includes("Buy") && <p><span>Buy</span><strong>{item.saleAmount === null ? "Ask for price" : `${pkr(item.saleAmount)} / item`}</strong></p>}
            {item.modes.includes("Rent") && <p><span>Rent</span><strong>{item.rentalAmount === null ? "Ask for price" : `${pkr(item.rentalAmount)} / ${item.rentalUnit?.toLowerCase() ?? "period"}`}</strong></p>}
          </> : <p><strong>Price on request</strong></p>}
        </div>
        <button className={`button ${picked ? "button-primary" : "button-light"}`} type="button" aria-pressed={picked}
          aria-label={`${picked ? "Remove" : "Select"} ${item.name}`} disabled={!picked && selected.length >= maxEquipmentSelections} onClick={() => toggle(item.key)}>
          {picked && <Check size={16} aria-hidden />}{picked ? "Selected" : "Select for quote"}
        </button>
      </article>;
    })}</div>;
  }

  return <div className="equipment-workspace">
    <div className="equipment-filters">
      <label><span>Search equipment</span><span className="search-input"><Search size={18} aria-hidden />
        <input value={query} type="search" onChange={event => setQuery(event.target.value)} placeholder="e.g. wheelchair or oxygen" />
      </span></label>
      <label>Category<select value={category} onChange={event => setCategory(event.target.value)}>
        <option value="">All categories</option>{inventoryCategories.map(item => <option key={item}>{item}</option>)}
      </select></label>
    </div>
    <aside className={`equipment-selection${selection.length ? " equipment-selection-active" : ""}`} aria-label="Equipment selected for quote">
      <div><span className="icon-tile"><Package size={21} aria-hidden /></span><div><h2>Your equipment request</h2>
        <p className="muted" role="status">{selection.length ? `${selection.length} item ${selection.length === 1 ? "type" : "types"} selected` : "Select the items you’d like us to quote."}</p>
      </div></div>
      {selection.length > 0 && <ul>{selection.map(item => <li key={item.key}><button type="button" aria-label={`Remove ${item.name}`} onClick={() => toggle(item.key)}>{item.name}<X size={14} aria-hidden /></button></li>)}</ul>}
      <a className="button button-primary" href={`/request-care?${params}`}>{selection.length ? "Continue to request" : "Ask for equipment"}</a>
    </aside>
    {available.length > 0 && <section aria-labelledby="catalogue-available"><h2 id="catalogue-available">Agency listings</h2>{cards(available)}</section>}
    {guide.length > 0 && <section aria-labelledby="catalogue-guide"><h2 id="catalogue-guide">Equipment you can ask about</h2>
      <p className="muted">The care team will confirm availability, price and delivery for these items.</p>{cards(guide)}</section>}
    {!filtered.length && <div className="equipment-no-results" role="status"><h2>No matching equipment</h2><button className="button button-light" type="button" onClick={() => { setQuery(""); setCategory(""); }}>Clear filters</button></div>}
  </div>;
}
