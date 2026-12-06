import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";
import { Skeleton } from "@/components/ui/status";
import { TravelScene } from "@/components/layout/travel-scene";

export const metadata: Metadata = { title: "Sign in" };
export default function LoginPage() {
  return <div className="container login-layout">
    <section className="login-story"><div className="login-scene"><TravelScene /></div><div className="login-story-copy"><p className="eyebrow">Your next chapter awaits</p><h1>Next stop:<br /><span className="serif-accent">anywhere.</span></h1><p className="lead">Pick up where you left off.<br />There’s a whole world ahead.</p><span className="login-story-tag">GERMAN ROOTS. GLOBAL ROUTES. ↗</span></div></section>
    <section className="login-card" aria-labelledby="login-title"><Link href="/" className="text-link back-link">← Back to discover</Link><p className="eyebrow">GIU Travel</p><h2 id="login-title">Sign in to your account</h2><p className="muted">Your plans. Your workspace. Your next adventure.</p><Suspense fallback={<Skeleton label="Loading sign-in form" />}><LoginForm /></Suspense></section>
  </div>;
}
