import type { Role } from "@/lib/agency";

export const nurseApplicationStatuses = ["Pending", "Approved", "Declined"] as const;
export const nurseAvailability = ["Day shifts", "Night shifts", "Day or night shifts", "Home visits only"] as const;
export const nurseApplicationPageSize = 12;

export type NurseApplicationStatus = (typeof nurseApplicationStatuses)[number];

export type NurseApplication = {
  name: string;
  phone: string;
  area: string;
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

export type AdminNurseApplication = NurseApplication & {
  account_id: string;
  email: string;
  role: Role;
  internal_note: string;
};

export type NurseApplicationList = {
  rows: AdminNurseApplication[];
  count: number;
  page: number;
  pages: number;
};
