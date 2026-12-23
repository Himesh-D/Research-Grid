import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Settings",
  description:
    "Configure appearance, inspect live backend health, and review LLM provider routing priority.",
};

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return children;
}
