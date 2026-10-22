import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginPage } from "@/components/auth/LoginPage";

export const metadata: Metadata = { title: "Sign in · AI Job Hunter" };

export default function Page() {
  return (
    <Suspense>
      <LoginPage />
    </Suspense>
  );
}
