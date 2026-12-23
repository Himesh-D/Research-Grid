import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Workspace",
  description:
    "Live multi-agent collaboration graph, execution telemetry, and scientific agent inspectors.",
};

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return children;
}
