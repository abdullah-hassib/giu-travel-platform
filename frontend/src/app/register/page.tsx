import { Suspense } from "react";
import type { Metadata } from "next";
import { RegisterForm } from "@/components/accounts/register-form";
import { Skeleton } from "@/components/ui/status";

export const metadata: Metadata = { title: "Create account" };
export default function RegisterPage() {
  return <div className="container accounts-public"><div><p className="eyebrow">A world ahead</p><h1>Your story<br /><span className="serif-accent">starts here.</span></h1><p className="lead">Create a traveler account.<br />Your next chapter is waiting.</p></div><section className="account-panel" aria-labelledby="register-title"><h2 id="register-title">Create your account</h2><p className="muted">All fields are required.</p><Suspense fallback={<Skeleton label="Loading registration" />}><RegisterForm /></Suspense></section></div>;
}
