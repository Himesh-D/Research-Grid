import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/LandingPage";

export const metadata: Metadata = {
  title: {
    absolute: "ResearchGrid | Multi-Agent Scientific Research Platform",
  },
  description:
    "Automate scientific research across seven specialized agents with verified OpenAlex/Crossref citations, deterministic Python statistics, and structured Markdown reports.",
};

export default function HomePage() {
  return <LandingPage />;
}
