import { Activity, BedDouble, BadgeCheck, BookOpen, CalendarDays, ClipboardCheck, ClipboardList, Clock3, FlaskConical, HeartHandshake, House, LayoutDashboard, Package, Receipt, ShieldCheck, Stethoscope, UsersRound, Wallet } from "lucide-react";

const icons = {
  heart: HeartHandshake, stethoscope: Stethoscope, activity: Activity, bed: BedDouble, flask: FlaskConical,
  users: UsersRound, badge: BadgeCheck, calendar: CalendarDays, home: House, clock: Clock3, receipt: Receipt,
  wallet: Wallet, package: Package, book: BookOpen, shield: ShieldCheck, dashboard: LayoutDashboard,
  clipboard: ClipboardList, review: ClipboardCheck,
};

export function AgencyIcon({ name, size = 22 }: { name: string; size?: number }) {
  const Icon = icons[name as keyof typeof icons] ?? ClipboardList;
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" />;
}
