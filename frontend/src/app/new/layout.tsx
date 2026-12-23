import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "New Research",
  description:
    "Configure your research question, study type, domain, objectives, and dataset before launching the seven-agent workflow.",
};

export default function NewResearchLayout({ children }: { children: ReactNode }) {
  return children;
}
