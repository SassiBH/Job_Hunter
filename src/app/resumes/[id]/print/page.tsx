import type { Metadata } from "next";
import { Suspense } from "react";
import { PrintResume } from "@/components/resume/PrintResume";

export const metadata: Metadata = { title: "Resume" };

export default function Page() {
  return (
    <Suspense>
      <PrintResume />
    </Suspense>
  );
}
