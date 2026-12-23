import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Reports",
  description:
    "Read and export verified 16-section scientific Markdown reports with linked scholarly citations.",
};

export default function ReportsLayout({ children }: { children: ReactNode }) {
  return children;
}
