import type { Role } from "@/lib/agency";

export const nurseApplicationStatuses = ["Pending", "Approved", "Declined"] as const;
export const nurseAvailability = ["Day shifts", "Night shifts", "Day or night shifts", "Home visits only"] as const;
export const nurseApplicationPageSize = 12;
export const nurseDocumentLimit = 4 * 1024 * 1024;
export const nurseDocumentStatuses = ["Received", "Reviewed", "Needs replacement"] as const;
export const nurseDocumentSlots = [
  { kind: "photo", label: "Profile photo", hint: "A clear head-and-shoulders photo.", imageOnly: true },
  { kind: "certificate", label: "Nursing certificate or diploma", hint: "Upload the qualification you listed in your application.", imageOnly: false },
  { kind: "pnmc_card", label: "PNMC registration card", hint: "Add your current registration card or licence if available.", imageOnly: false },
  { kind: "cnic_front", label: "CNIC front", hint: "A readable copy of the front of your card.", imageOnly: false },
  { kind: "cnic_back", label: "CNIC back", hint: "A readable copy of the back of your card.", imageOnly: false },
] as const;
export const pnmcRegisterUrl = "https://online.pnmc.gov.pk/track/nursing-professional";

export type NurseDocumentKind = (typeof nurseDocumentSlots)[number]["kind"];
export type NurseDocumentStatus = (typeof nurseDocumentStatuses)[number];
export type NurseDocument = {
  id: string; kind: NurseDocumentKind; media_type: "image/jpeg" | "image/png" | "application/pdf";
  size_bytes: number; status: NurseDocumentStatus; added_at: string; reviewed_at: string | null;
};

export type NurseApplicationStatus = (typeof nurseApplicationStatuses)[number];

export type NurseApplication = {
  name: string;
  phone: string;
  area: string;
  city: string;
  home_address: string;
  languages: string;
  bank_name: string;
  bank_holder: string;
  bank_account: string;
  qualification: string;
  experience: number;
  specialties: string;
  registration: string;
  availability: string;
  remarks: string;
  status: NurseApplicationStatus;
  revision: number;
  submitted_at: string;
  updated_at: string;
};

export type AdminNurseApplication = Omit<NurseApplication,"bank_name"|"bank_holder"|"bank_account"> & {
  account_id: string;
  email: string;
  role: Role;
  internal_note: string;
  document_count: number;
  photo_id: string | null;
};

export type NurseApplicationList = {
  rows: AdminNurseApplication[];
  count: number;
  page: number;
  pages: number;
};

export function nurseDocumentUrl(id: string) {
  return "/api/nurse-documents?file=" + encodeURIComponent(id);
}
