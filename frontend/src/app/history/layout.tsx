import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "History",
  description:
    "Browse, filter, search, and reopen persisted scientific research sessions.",
};

export default function HistoryLayout({ children }: { children: ReactNode }) {
  return children;
}
