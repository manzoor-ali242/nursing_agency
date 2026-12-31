import { equipmentOffers, inventoryCategories, rentalUnits } from "@/lib/equipment";

export const services = [
  { name: "Home Nursing", icon: "heart", description: "Registered nurses for shift-based or around-the-clock care at home.", detail: "Male and female RN and BSN nursing staff are available by arrangement." },
  { name: "Doctor Home Visits", icon: "stethoscope", description: "Arrange a home consultation with a doctor in Karachi.", detail: "Ask about general medicine, orthopedics, pediatrics, pulmonology, cardiology, neurology and ENT." },
  { name: "Physiotherapy", icon: "activity", description: "In-home physiotherapy for mobility, rehabilitation and recovery.", detail: "The care team can discuss visit frequency and your preferred schedule." },
  { name: "Medical Equipment", icon: "bed", description: "Request equipment for a more comfortable home care setup.", detail: "Check the equipment list or contact the care team to ask about availability and delivery." },
  { name: "Tests & Procedures", icon: "flask", description: "Book a nurse visit for injections, ECGs or blood sample collection.", detail: "The team will confirm preparation requirements and availability for your visit." },
  { name: "Elderly & Attendant Care", icon: "users", description: "Day-to-day assistance for older adults who need support at home.", detail: "Talk to the team about mobility, companionship and everyday routines." },
] as const;

export const timingOptions = ["As soon as possible", "This week", "I’m planning ahead"] as const;
export const patientRelationships = ["Self", "Parent", "Spouse or partner", "Child", "Sibling", "Other relative", "Caregiver or representative"] as const;
export const requestStatuses = ["New", "Contacted", "Scheduled", "Completed", "Closed"] as const;
export const reviewStatuses = ["New", "Reviewed", "Follow-up", "Resolved"] as const;

export const reviewQuestions = [
  "Was the flow sheet or medicine list maintained?",
  "Was the staff member punctual?",
  "Was the staff member dressed neatly and appropriately?",
  "Was medical equipment handled properly?",
  "Did the staff member ask you for direct payment?",
  "Did you notice any valuables missing during the assignment?",
  "Was intake and output charted properly?",
  "Was the nursing care satisfactory?",
  "Did you experience any staff misbehavior or misconduct while on duty?",
  "Were any issues raised with guards or household staff?",
  "Did the staff member use their phone excessively while on duty?",
] as const;

export type Field = {
  key: string;
  label: string;
  type?: "text" | "email" | "date" | "time" | "number" | "textarea";
  options?: readonly string[];
  optional?: boolean;
};

type Module = {
  id: string;
  name: string;
  item: string;
  icon: string;
  description: string;
  statuses: string[];
  fields: Field[];
};

export const modules: Module[] = [
  { id: "clients", name: "Clients & families", item: "client", icon: "users", description: "Manage household and billing contacts.", statuses: ["Active", "On hold", "Closed"], fields: [
    { key: "name", label: "Client or household" }, { key: "email", label: "Email", type: "email", optional: true }, { key: "phone", label: "Phone" }, { key: "area", label: "Area" }, { key: "notes", label: "Address or account notes", type: "textarea", optional: true },
  ] },
  { id: "patients", name: "Patient profiles", item: "patient", icon: "heart", description: "Manage patient contacts and care plans.", statuses: ["Active", "Discharged", "On hold"], fields: [
    { key: "name", label: "Patient name" }, { key: "client", label: "Household or caregiver" }, { key: "contact", label: "Emergency contact", optional: true }, { key: "notes", label: "Private care notes", type: "textarea", optional: true },
  ] },
  { id: "staff", name: "Nursing staff", item: "staff profile", icon: "badge", description: "Keep credential, hiring and availability records.", statuses: ["Active", "Onboarding", "Unavailable", "Archived"], fields: [
    { key: "name", label: "Staff name" }, { key: "email", label: "Portal email", type: "email" }, { key: "phone", label: "Phone" }, { key: "qualification", label: "Qualifications" },
    { key: "startDate", label: "Agency start date", type: "date", optional: true }, { key: "position", label: "Position", optional: true },
    { key: "area", label: "Home area", optional: true }, { key: "availability", label: "Availability", optional: true },
    { key: "registration", label: "Professional registration number", optional: true }, { key: "expiry", label: "Credential expiry", type: "date", optional: true },
    { key: "emergency", label: "Emergency contact details", optional: true }, { key: "endDate", label: "Agency end date", type: "date", optional: true },
    { key: "notes", label: "Private onboarding and reference notes", type: "textarea", optional: true },
  ] },
  { id: "assignments", name: "Assignments & roster", item: "assignment", icon: "calendar", description: "Plan care shifts and share schedules with assigned staff.", statuses: ["Scheduled", "In progress", "Completed", "Cancelled"], fields: [
    { key: "name", label: "Service or shift" }, { key: "date", label: "Shift date", type: "date" }, { key: "start", label: "Start time", type: "time" }, { key: "end", label: "End time", type: "time" }, { key: "staffEmail", label: "Assigned staff portal email", type: "email" }, { key: "area", label: "Area" }, { key: "patient", label: "Private patient reference", optional: true }, { key: "notes", label: "Private coordinator notes", type: "textarea", optional: true },
  ] },
  { id: "visits", name: "Home visits", item: "visit", icon: "home", description: "Schedule and record home visits.", statuses: ["Scheduled", "Completed", "Cancelled"], fields: [
    { key: "name", label: "Visit type" }, { key: "patient", label: "Patient reference" }, { key: "date", label: "Visit date", type: "date" }, { key: "time", label: "Visit time", type: "time" }, { key: "staff", label: "Assigned professional" }, { key: "notes", label: "Private visit notes", type: "textarea", optional: true },
  ] },
  { id: "attendance", name: "Attendance", item: "attendance record", icon: "clock", description: "Record shift check-in and check-out times.", statuses: ["Present", "Late", "Absent", "Pending verification"], fields: [
    { key: "name", label: "Staff name" }, { key: "date", label: "Shift date", type: "date" }, { key: "in", label: "Check-in", type: "time", optional: true }, { key: "out", label: "Check-out", type: "time", optional: true }, { key: "notes", label: "Private attendance notes", type: "textarea", optional: true },
  ] },
  { id: "leave", name: "Staff leave", item: "leave record", icon: "calendar", description: "Record leave and update approval decisions.", statuses: ["Pending", "Approved", "Declined"], fields: [
    { key: "name", label: "Staff name" }, { key: "from", label: "Start date", type: "date" }, { key: "to", label: "End date", type: "date" }, { key: "notes", label: "Private leave notes", type: "textarea", optional: true },
  ] },
  { id: "inventory", name: "Equipment & inventory", item: "inventory item", icon: "bed", description: "Manage stock, equipment prices and the listings families can see.", statuses: ["Available", "Issued", "Maintenance", "Retired"], fields: [
    { key: "name", label: "Item name" }, { key: "sku", label: "SKU or asset reference" }, { key: "quantity", label: "Units in stock", type: "number" }, { key: "location", label: "Storage or issue location" },
    { key: "category", label: "Category", options: inventoryCategories, optional: true },
    { key: "model", label: "Model or size", optional: true },
    { key: "supplier", label: "Supplier", optional: true },
    { key: "reorderLevel", label: "Low-stock threshold", type: "number", optional: true },
    { key: "costPrice", label: "Purchase cost per item (PKR)", type: "number", optional: true },
    { key: "offer", label: "Offer options", options: equipmentOffers, optional: true },
    { key: "salePrice", label: "Sale price per item (PKR)", type: "number", optional: true },
    { key: "rentalPrice", label: "Rental price (PKR)", type: "number", optional: true },
    { key: "rentalUnit", label: "Rental billing period", options: rentalUnits, optional: true },
    { key: "visibility", label: "Public equipment listing", options: ["Private", "Published"], optional: true },
    { key: "publicNotes", label: "Public description", type: "textarea", optional: true },
    { key: "notes", label: "Private inventory notes", type: "textarea", optional: true },
  ] },
  { id: "invoices", name: "Billing & invoices", item: "invoice", icon: "receipt", description: "Record invoices and track collection status.", statuses: ["Draft", "Issued", "Part paid", "Paid", "Void"], fields: [
    { key: "name", label: "Invoice reference" }, { key: "client", label: "Client account" }, { key: "amount", label: "Total (PKR)", type: "number" }, { key: "due", label: "Due date", type: "date" }, { key: "notes", label: "Line items or billing notes", type: "textarea", optional: true },
  ] },
  { id: "payments", name: "Payments & receipts", item: "payment", icon: "wallet", description: "Record payments made outside the invoice, payroll, purchase and expense registers.", statuses: ["Recorded", "Reconciled", "Reversed"], fields: [
    { key: "name", label: "Receipt reference" }, { key: "party", label: "Payer or payee" }, { key: "amount", label: "Amount (PKR)", type: "number" }, { key: "date", label: "Payment date", type: "date" }, { key: "method", label: "Payment method" }, { key: "direction", label: "Money movement", options: ["Money in", "Money out"], optional: true }, { key: "notes", label: "Linked invoice or payment notes", type: "textarea", optional: true },
  ] },
  { id: "payroll", name: "Salaries & payroll", item: "salary record", icon: "wallet", description: "Record salaries, bonuses and deductions. Record individual visit payments in Monthly accounts.", statuses: ["Draft", "Approved", "Paid"], fields: [
    { key: "name", label: "Staff name" }, { key: "date", label: "Period end", type: "date" }, { key: "gross", label: "Gross pay (PKR)", type: "number" }, { key: "deductions", label: "Deductions (PKR)", type: "number" },
    { key: "staffEmail", label: "Nurse portal email", type: "email", optional: true }, { key: "paidDate", label: "Actual payment date", type: "date", optional: true },
    { key: "reference", label: "Transfer reference", optional: true }, { key: "notes", label: "Payroll notes", type: "textarea", optional: true },
  ] },
  { id: "purchases", name: "Purchases", item: "purchase", icon: "package", description: "Record purchases and supplier balances.", statuses: ["Ordered", "Received", "Paid", "Cancelled"], fields: [
    { key: "name", label: "Purchase reference" }, { key: "supplier", label: "Supplier" }, { key: "item", label: "Item or service" }, { key: "quantity", label: "Quantity", type: "number" }, { key: "amount", label: "Cost (PKR)", type: "number" }, { key: "date", label: "Purchase date", type: "date" },
    { key: "paidDate", label: "Actual payment date", type: "date", optional: true },
  ] },
  { id: "expenses", name: "Expenses", item: "expense", icon: "receipt", description: "Record operating expenses and approval status.", statuses: ["Pending", "Approved", "Paid"], fields: [
    { key: "name", label: "Expense description" }, { key: "amount", label: "Amount (PKR)", type: "number" }, { key: "date", label: "Expense date", type: "date" }, { key: "paidDate", label: "Actual payment date", type: "date", optional: true }, { key: "notes", label: "Category and payment notes", type: "textarea", optional: true },
  ] },
  { id: "ledger", name: "Accounts & ledger", item: "ledger entry", icon: "book", description: "Record manual debit and credit entries.", statuses: ["Draft", "Posted", "Reversed"], fields: [
    { key: "name", label: "Transaction reference" }, { key: "date", label: "Posting date", type: "date" }, { key: "debit", label: "Debit account" }, { key: "credit", label: "Credit account" }, { key: "amount", label: "Amount (PKR)", type: "number" }, { key: "notes", label: "Narration", type: "textarea", optional: true },
  ] },
];

export const financeRegisterIds = ["invoices", "payments", "payroll", "purchases", "expenses", "ledger"];
export const roles = ["client", "staff", "admin", "accountant"] as const;
export type Role = typeof roles[number];
export type AccessGrant = { email: string; role: Role; created_at: string };
export type RequestRow = { id: string; name: string; phone: string; area: string; city: string; patient_name: string; service: string; timing: string; status: string; quote_status?: string | null; internal_note?: string; created_at: string; whatsapp_status?: string };
export type ReviewRow = { id: string; reviewer: string; staff: string; patient: string; address: string; review_date: string; signature: string; checks: { answer: string; note: string }[]; remarks: string; status: string; internal_note?: string; created_at: string };
export type AgencyRecord = { id: string; status: string; detail: Record<string, string>; created_at: string; updated_at: string; revision?: number };
export type AccountRow = { id: string; name: string; email: string; role: Role; created_at: string; is_owner?: number };
