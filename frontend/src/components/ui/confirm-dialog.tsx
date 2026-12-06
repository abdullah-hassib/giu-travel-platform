"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "./button";

export function ConfirmDialog({ open, title, children, confirmLabel = "Confirm", pending = false, onConfirm, onCancel }:
  { open: boolean; title: string; children: ReactNode; confirmLabel?: string; pending?: boolean; onConfirm: () => void; onCancel: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
    else if (!open && element?.open) element.close();
  }, [open]);
  return <dialog ref={dialog} className="confirm-dialog" aria-labelledby={titleId} aria-describedby={descriptionId}
    onCancel={(event) => { event.preventDefault(); if (!pending) onCancel(); }}>
    <h2 id={titleId}>{title}</h2>
    <div id={descriptionId} className="muted">{children}</div>
    <div className="actions">
      <Button type="button" variant="secondary" autoFocus disabled={pending} onClick={onCancel}>Cancel</Button>
      <Button type="button" variant="danger" pending={pending} onClick={onConfirm}>{confirmLabel}</Button>
    </div>
  </dialog>;
}
