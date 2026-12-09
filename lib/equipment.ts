export const equipmentCategories = [
  "Beds & pressure relief", "Mobility & transfers", "Oxygen & respiratory",
  "Monitoring", "Bath & daily living", "Infusion & supplies",
] as const;
export const inventoryCategories = [...equipmentCategories,"Other equipment"] as const;
export type EquipmentCategory = (typeof inventoryCategories)[number];

export const equipmentModes = ["Rent","Buy","Either"] as const;
export type EquipmentMode = (typeof equipmentModes)[number];
export const rentalUnits = ["Day","Week","Month"] as const;
export const equipmentOffers = ["Rent or buy","Rent only","Buy only"] as const;
export const maxEquipmentSelections = 12;
export const maxEquipmentQuantity = 25;
export const maxRentalPeriods = 24;

type EquipmentTemplate = {
  key: string; name: string; category: EquipmentCategory; description: string;
};

export const equipmentGuide: EquipmentTemplate[] = [
  { key:"manual-bed", name:"Manual hospital bed", category:"Beds & pressure relief", description:"A crank-adjusted patient bed. Ask about its size, mattress and side rails." },
  { key:"electric-bed", name:"Electric hospital bed", category:"Beds & pressure relief", description:"A powered adjustable bed. Confirm which sections move and what setup includes." },
  { key:"pressure-mattress", name:"Pressure-relief air mattress", category:"Beds & pressure relief", description:"A mattress or overlay for pressure redistribution. Check the size and compatible bed." },
  { key:"overbed-table", name:"Overbed table", category:"Beds & pressure relief", description:"A height-adjustable surface for meals and everyday items at the bedside." },
  { key:"wheelchair", name:"Manual wheelchair", category:"Mobility & transfers", description:"A seated mobility aid. Ask about seat width, folding and footrests." },
  { key:"reclining-wheelchair", name:"Reclining wheelchair", category:"Mobility & transfers", description:"A wheelchair with an adjustable backrest and additional support." },
  { key:"walker", name:"Walker or rollator", category:"Mobility & transfers", description:"A walking frame. Ask about adjustable height and wheel options." },
  { key:"crutches", name:"Crutches or walking stick", category:"Mobility & transfers", description:"Hand-held walking aids available in different sizes and styles." },
  { key:"patient-hoist", name:"Patient transfer hoist", category:"Mobility & transfers", description:"Equipment for assisted transfers. Ask about the sling, dimensions and setup." },
  { key:"concentrator-5", name:"5 L oxygen concentrator", category:"Oxygen & respiratory", description:"A mains-powered oxygen unit. The care team can confirm the model and accessories." },
  { key:"concentrator-10", name:"10 L oxygen concentrator", category:"Oxygen & respiratory", description:"A higher-capacity mains-powered oxygen unit. The care team can confirm the model and accessories." },
  { key:"oxygen-cylinder", name:"Oxygen cylinder", category:"Oxygen & respiratory", description:"A cylinder for oxygen supply. Confirm size, included accessories and refill arrangements." },
  { key:"cpap", name:"CPAP machine", category:"Oxygen & respiratory", description:"A single-pressure breathing support device. Ask which accessories come with the unit." },
  { key:"bipap", name:"BiPAP machine", category:"Oxygen & respiratory", description:"A bilevel breathing support device. Ask about model and setup availability." },
  { key:"nebulizer", name:"Nebulizer", category:"Oxygen & respiratory", description:"A device that turns prescribed liquid medication into an inhalable mist." },
  { key:"suction", name:"Suction machine", category:"Oxygen & respiratory", description:"A powered unit used to remove secretions. Ask about canister and tubing availability." },
  { key:"monitor", name:"Multiparameter patient monitor", category:"Monitoring", description:"A bedside monitor for several vital signs. Ask which sensors the model includes." },
  { key:"bp-monitor", name:"Digital blood pressure monitor", category:"Monitoring", description:"An automatic monitor with an arm cuff. Check which cuff sizes are available." },
  { key:"pulse-oximeter", name:"Pulse oximeter", category:"Monitoring", description:"A fingertip device that displays oxygen saturation and pulse." },
  { key:"thermometer", name:"Digital thermometer", category:"Monitoring", description:"A device that measures temperature. Ask about the available models." },
  { key:"commode", name:"Bedside commode chair", category:"Bath & daily living", description:"A portable toileting chair with a removable container." },
  { key:"shower-chair", name:"Shower chair", category:"Bath & daily living", description:"A seat for use in the shower. Check height, dimensions and backrest options." },
  { key:"infusion-pump", name:"Infusion pump", category:"Infusion & supplies", description:"A device used in clinician-managed infusion care. Ask about compatible supplies." },
  { key:"feeding-pump", name:"Enteral feeding pump", category:"Infusion & supplies", description:"A device for a clinician-managed tube feeding plan. Check the approved model and supplies." },
  { key:"iv-stand", name:"IV stand", category:"Infusion & supplies", description:"A height-adjustable stand for hanging infusion bags." },
  { key:"accessories", name:"Medical accessories and consumables", category:"Infusion & supplies", description:"Ask about tubing, masks, sensors or other accessories for your existing equipment." },
];

export type EquipmentListing = {
  id: string; name: string; category: EquipmentCategory; description: string; model: string;
  template: string; offer: (typeof equipmentOffers)[number]; saleAmount: number | null;
  rentalAmount: number | null; rentalUnit: (typeof rentalUnits)[number] | null;
};
export type EquipmentChoice = {
  key: string; name: string; category: EquipmentCategory; description: string; model: string;
  modes: readonly EquipmentMode[]; saleAmount: number | null; rentalAmount: number | null;
  rentalUnit: EquipmentListing["rentalUnit"];
};
export type EquipmentRequestLine = {
  key: string; name: string; mode: EquipmentMode; quantity: number; periods: number; rate_minor: number | null;
  billing_unit: string | null; issued_at: string | null; issued_quantity: number | null;
  issued_mode: "Rent" | "Buy" | null; issued_name: string | null; returned_at: string | null;
};
export type AdminEquipmentRequestLine = EquipmentRequestLine & { inventory_id: string | null };

export type InventoryMovement = {
  number: number; inventory_id: string; sku: string; item_name: string; before_quantity: number;
  after_quantity: number; reason: string; reference: string; recorded_at: string;
};

export function stockStatus(detail: Record<string,string>, status: string) {
  if (status !== "Available") return status;
  const quantity = Number(detail.quantity);
  if (quantity === 0) return "Out of stock";
  return detail.reorderLevel && quantity <= Number(detail.reorderLevel) ? "Low stock" : "In stock";
}

export function legacyEquipmentFields(detail: Record<string,string>): Record<string,string> {
  if (detail.offer) return detail;
  const rental = Boolean(detail.priceUnit && detail.priceUnit !== "Item");
  return {
    ...detail, offer: detail.priceUnit ? (rental ? "Rent only" : "Buy only") : "Rent or buy",
    salePrice: rental ? "" : detail.price ?? "",
    rentalPrice: rental ? detail.price ?? "" : "",
    rentalUnit: rental ? (detail.priceUnit === "Rental day" ? "Day" : detail.priceUnit) : "",
  };
}

export function equipmentChoices(listings: EquipmentListing[], includeAllGuide = false): EquipmentChoice[] {
  const actual = listings.map(({ id,name,category,description,model,offer,saleAmount,rentalAmount,rentalUnit }): EquipmentChoice => ({
    key:`stock:${id}`,name,category,description,model,saleAmount,rentalAmount,rentalUnit,
    modes: offer === "Rent only" ? ["Rent"] : offer === "Buy only" ? ["Buy"] : equipmentModes,
  }));
  const covered = new Set(listings.flatMap(item => [item.template,item.name.trim().toLowerCase()]));
  return [...actual,...equipmentGuide.filter(item => includeAllGuide || (!covered.has(item.key) && !covered.has(item.name.toLowerCase()))).map(item => ({
    ...item,key:`guide:${item.key}`,model:"",modes:equipmentModes,saleAmount:null,rentalAmount:null,rentalUnit:null,
  }))];
}

export function equipmentRate(choice: EquipmentChoice, mode: EquipmentMode) {
  if (mode === "Buy") return { amount:choice.saleAmount,unit:"Item" };
  if (mode === "Rent") return { amount:choice.rentalAmount,unit:choice.rentalUnit };
  return { amount:null,unit:null };
}
