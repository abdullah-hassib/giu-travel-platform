"use client";

import { useId, useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { validateImage } from "@/lib/itineraries/images";
import { Button } from "../ui/button";
import { ConfirmDialog } from "../ui/confirm-dialog";
import { Alert } from "../ui/status";

interface Image { id: string; url: string }

/**
 * GEN-08 uploads for a saved post or hotel: JPG/PNG up to 5 MB, five per item.
 * The checks here are for quick feedback; the backend validates the real file again.
 * A failed upload never touches the rest of the form.
 */
export function ImageManager<T extends { images: Image[] }>({ images, basePath, label, onSaved, className }:
  { images: Image[]; basePath: string; label: string; onSaved: (updated: T) => void; className?: string }) {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<Image>();
  const full = images.length >= 5;

  async function upload(file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      if (full) throw new Error("You can add at most 5 images.");
      await validateImage(file);
    } catch (failure) { setError(errorMessage(failure)); if (input.current) input.current.value = ""; return; }
    const body = new FormData();
    body.append("file", file);
    setPending(true);
    try { onSaved(await api.request<T>(`${basePath}/images`, { method: "POST", body })); }
    catch (failure) { setError(`Upload failed: ${errorMessage(failure)}`); }
    finally { setPending(false); if (input.current) input.current.value = ""; }
  }

  async function remove() {
    if (!removing) return;
    setPending(true); setError("");
    try { onSaved(await api.request<T>(`${basePath}/images/${removing.id}`, { method: "DELETE" })); setRemoving(undefined); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setPending(false); }
  }

  return <div className="form-stack">
    {images.length > 0 ? <ul className={className} aria-label={`${label} images`}>{images.map((image, index) => <li key={image.id}>
      <figure>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image.url} alt={`${label} image ${index + 1}`} />
        <Button type="button" variant="quiet" disabled={pending} onClick={() => setRemoving(image)} aria-label={`Remove image ${index + 1}`}>Remove</Button>
      </figure>
    </li>)}</ul> : <p className="muted">No images yet.</p>}
    <div className="field">
      <label htmlFor={inputId}>Add an image ({images.length} of 5)</label>
      <input ref={input} id={inputId} type="file" accept="image/jpeg,image/png" disabled={pending || full} onChange={(event) => void upload(event.target.files?.[0])} />
      <small className="muted">{full ? "Remove an image to add another." : "JPG or PNG, up to 5 MB."}{pending ? " Working…" : ""}</small>
    </div>
    {error && !removing && <Alert tone="error">{error}</Alert>}
    <ConfirmDialog open={!!removing} title="Remove this image?" confirmLabel="Remove image" pending={pending}
      onCancel={() => { setRemoving(undefined); setError(""); }} onConfirm={() => void remove()}>
      <p>The image is deleted from the server.</p>{removing && error && <Alert tone="error">{error}</Alert>}
    </ConfirmDialog>
  </div>;
}
