import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Health Care Station | Home Nursing in Karachi", template: "%s | Health Care Station" },
  description: "Arrange home nursing, doctor visits, physiotherapy and medical equipment with Health Care Station in Karachi.",
  icons: { icon: "/hcs-logo.webp" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
