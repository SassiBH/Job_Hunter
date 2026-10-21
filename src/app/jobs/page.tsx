import type { Metadata } from "next";
import { Suspense } from "react";
import { JobsPage } from "@/components/jobs/JobsPage";

export const metadata: Metadata = { title: "Jobs · AI Job Hunter" };

export default function Page() {
  // JobsPage reads the URL's search params, which requires a Suspense boundary.
  return (
    <Suspense>
      <JobsPage />
    </Suspense>
  );
}
