import type { Metadata } from "next";
import { SessionGuard } from "@/components/auth/session-guard";
import { AccountProfile } from "@/components/accounts/profile-form";

export const metadata: Metadata = { title: "My account" };
export default function AccountPage() {
  return <SessionGuard><div className="container account-page"><p className="eyebrow">Made for your journey</p><h1>My account</h1><p className="lead">Your details, preferences and account security.</p><AccountProfile /></div></SessionGuard>;
}
