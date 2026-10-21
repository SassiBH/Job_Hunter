import type { Metadata } from "next";
import { Suspense } from "react";
import { PrintLetter } from "@/components/letters/PrintLetter";

export const metadata: Metadata = { title: "Cover letter" };

export default function Page() {
  return (
    <Suspense>
      <PrintLetter />
    </Suspense>
  );
}
