import type { Role } from "@/lib/agency";

export const portalWorkspaces = {
  nurse: {
    title: "Nurse portal",
    icon: "badge",
    description: "Apply to join the team, view assigned visits and track your hours and earnings.",
  },
  family: {
    title: "Family portal",
    icon: "home",
    description: "Request care and view your family’s care plans, visit schedule and invoices.",
  },
  admin: {
    title: "Admin portal",
    icon: "shield",
    description: "Review applications, assign nurses, approve attendance and manage billing.",
  },
  accountant: {
    title: "Accountant portal",
    icon: "wallet",
    description: "Manage salaries, receipts, purchases, expenses and monthly reports.",
  },
} as const;

export type PortalWorkspace = keyof typeof portalWorkspaces;

export function portalForRole(role: Role): PortalWorkspace {
  return role === "staff" ? "nurse" : role === "client" ? "family" : role;
}
