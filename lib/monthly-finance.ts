export type MonthlyEntry = {
  id: string; date: string; name: string; kind: string; reference: string;
  status: string; amount: number; direction: "In" | "Out" | ""; recordedDateAssumed?: boolean;
};

export type NursePayment = {
  id: string; name: string; email: string; date: string; amount: number; reference: string;
  source: "Visit pay" | "Salary"; recordedDateAssumed?: boolean;
};

export type MonthlyFinance = {
  month: string; entries: MonthlyEntry[]; nursePayments: NursePayment[];
  dueVisits: NursePayment[];
  received: number; paidOut: number; salaryPaid: number; visitsPaid: number;
};

export type ClientCollection = {
  number: number; invoice_date: string; due_date: string; total_minor: number; paid_minor: number;
};

export function validMonth(value: string) {
  return /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value);
}

export function registerAmount(value?: string | null) {
  const parts = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(value?.trim() ?? "");
  if (!parts) return 0;
  return Number(parts[1]) * 100 + Number((parts[2] ?? "").padEnd(2,"0"));
}
