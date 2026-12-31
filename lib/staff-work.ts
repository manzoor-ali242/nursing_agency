export const staffRequestKinds = ["Leave", "Resignation"] as const;
export const visitUpdateKinds = ["Care note", "Medication"] as const;
export const medicationOutcomes = ["Given", "Refused", "Not given"] as const;

export type StaffRequest = {
  id: string; name: string; email: string; kind: typeof staffRequestKinds[number];
  start_date: string; end_date: string; reason: string; review_note: string; created_at: string;
  status: "Pending" | "Approved" | "Declined" | "Withdrawn";
};

export type VisitUpdate = {
  id: string; staff_name: string; kind: typeof visitUpdateKinds[number]; occurred_at: string;
  medicine: string; dose: string; route: string; outcome: string; note: string; corrects: string | null;
  corrected: number; created_at: string;
};
