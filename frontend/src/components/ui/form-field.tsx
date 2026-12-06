"use client";

import { useId, type InputHTMLAttributes } from "react";

export function FormField({ label, hint, error, id, ...props }:
  InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const describedBy = [hint ? `${inputId}-hint` : "", error ? `${inputId}-error` : ""].filter(Boolean).join(" ");
  return <div className="field">
    <label htmlFor={inputId}>{label}{props.required && <span aria-hidden="true"> *</span>}</label>
    <input {...props} id={inputId} aria-invalid={!!error} aria-describedby={describedBy || undefined} />
    {hint && <small id={`${inputId}-hint`} className="muted">{hint}</small>}
    {error && <small id={`${inputId}-error`} className="field-error">{error}</small>}
  </div>;
}
