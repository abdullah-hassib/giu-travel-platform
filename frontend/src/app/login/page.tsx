import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";
import { Skeleton } from "@/components/ui/status";
import { TravelScene } from "@/components/layout/travel-scene";
import { Brand } from "@/components/layout/app-shell";

export const metadata: Metadata = { title: "Sign in" };
export default function LoginPage() {
  return <div className="auth-journey">
    <aside className="auth-visual"><div className="auth-art" aria-hidden="true"><TravelScene /></div><div className="auth-veil" /><div className="auth-visual-content"><Brand /><p className="eyebrow">Your next chapter awaits</p><h1>Somewhere new.<br /><em>Someone more you.</em></h1><p>Good to have you back.<br />There’s a whole world ahead.</p><small>GERMAN ROOTS. GLOBAL ROUTES. ↗</small></div></aside>
    <div className="auth-form-side"><Link href="/" className="text-link back-link">← Back to discover</Link><section className="login-card" aria-labelledby="login-title"><p className="eyebrow">THE JOURNEY CONTINUES</p><h2 id="login-title">Sign in to your account</h2><p className="muted">Your plans. Your workspace. Your next adventure.</p><Suspense fallback={<Skeleton label="Loading sign-in form" />}><LoginForm /></Suspense></section><p className="auth-footer">GIU TRAVEL <span>BLACK. RED. GOLD. BEYOND.</span></p></div>
  </div>;
}
