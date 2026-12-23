import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Command Center",
  description:
    "Overview of recent research sessions, latest statistical findings, and live workflow telemetry.",
};

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return children;
}
