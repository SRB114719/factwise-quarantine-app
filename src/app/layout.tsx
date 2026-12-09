import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { FacilityProvider } from "@/context/FacilityContext";
import { ToastProvider } from "@/context/ToastContext";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "QuarantineCare Ops | 74-Bed Isolation & Triage Tracker",
  description: "Quarantine facility management system for nurses, doctors, and administrators",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ToastProvider>
          <FacilityProvider>{children}</FacilityProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
