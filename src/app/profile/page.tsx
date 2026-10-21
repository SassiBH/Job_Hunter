import type { Metadata } from "next";
import { ProfilePage } from "@/components/profile/ProfilePage";

export const metadata: Metadata = { title: "Profile · AI Job Hunter" };

export default function Page() {
  return <ProfilePage />;
}
