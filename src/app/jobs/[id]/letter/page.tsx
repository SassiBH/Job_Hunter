import type { Metadata } from "next";
import { Suspense } from "react";
import { LetterPage } from "@/components/letters/LetterPage";

export const metadata: Metadata = { title: "Cover letter · AI Job Hunter" };

export default function Page() {
  return (
    <Suspense>
      <LetterPage />
    </Suspense>
  );
}
