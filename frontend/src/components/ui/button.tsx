import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps } from "react";

type Variant = "primary" | "secondary" | "quiet" | "danger";
export function Button({ variant = "primary", className = "", pending = false, children, disabled, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; pending?: boolean }) {
  return <button {...props} disabled={disabled || pending} aria-busy={pending || undefined}
    className={`button button--${variant} ${className}`}>{pending && <span className="spinner" aria-hidden="true" />}{children}</button>;
}
export function LinkButton({ variant = "primary", className = "", ...props }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link {...props} className={`button button--${variant} ${className}`} />;
}
