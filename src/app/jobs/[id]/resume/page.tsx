import type { Metadata } from "next";
import { Suspense } from "react";
import { ResumePage } from "@/components/resume/ResumePage";

export const metadata: Metadata = { title: "Tailored resume · AI Job Hunter" };

export default function Page() {
  return (
    <Suspense>
      <ResumePage />
    </Suspense>
  );
}
