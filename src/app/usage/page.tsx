import type { Metadata } from "next";
import { UsagePage } from "@/components/UsagePage";

export const metadata: Metadata = { title: "Usage · AI Job Hunter" };

export default function Page() {
  return <UsagePage />;
}
