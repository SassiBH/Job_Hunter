import type { Metadata } from "next";
import { Suspense } from "react";
import { JobDetailPage } from "@/components/jobs/JobDetailPage";

export const metadata: Metadata = { title: "Job offer · AI Job Hunter" };

export default function Page() {
  return (
    <Suspense>
      <JobDetailPage />
    </Suspense>
  );
}
