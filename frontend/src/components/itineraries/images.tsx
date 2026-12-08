"use client";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { MAX_IMAGE_BYTES, validateImage } from "@/lib/itineraries/images";
import { Button } from "../ui/button";
import { FormField } from "../ui/form-field";
import { Alert } from "../ui/status";

export function PrivateImage({ url, alt }: { url: string; alt: string }) {
  return <ItineraryImage url={url} alt={alt} access="session" />;
}
export function ItineraryImage({ url, alt, access }: { url: string; alt: string; access: "public" | "session" }) {
  const [state, setState] = useState<{ key: string; src: string; error: string }>({ key: "", src: "", error: "" });
  const [attempt, retry] = useState(0), key = `${url}:${attempt}`;
  useEffect(() => {
    const controller = new AbortController(); let local = "";
    void api.request<Blob>(url.slice(4), { responseType: "blob", access, signal: controller.signal }).then((blob) => {
      if (!["image/jpeg", "image/png"].includes(blob.type) || blob.size < 1 || blob.size > MAX_IMAGE_BYTES) throw new Error("The image could not be read.");
      if (!controller.signal.aborted) { local = URL.createObjectURL(blob); setState({ key, src: local, error: "" }); }
    }).catch((failure) => { if (!controller.signal.aborted) setState({ key, src: "", error: errorMessage(failure) }); });
    return () => { controller.abort(); if (local) URL.revokeObjectURL(local); };
  }, [url, key, access]);
  if (state.key !== key) return <span role="status">Loading image…</span>;
  if (state.error) return <div><p role="alert">{state.error}</p><Button variant="secondary" onClick={() => retry((n) => n + 1)}>Retry image</Button></div>;
  // Native blob image avoids forwarding private bytes through Next image optimization.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={state.src} alt={alt} width={240} height={160} className="itinerary-photo" />;
}
export function UploadForm({ formId, pending, count, save }: { formId: string; pending: boolean; count: number; save: (body: FormData) => Promise<void> }) {
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (pending) return;
    try {
      const data = new FormData(event.currentTarget), file = data.get("file");
      if (!(file instanceof File) || count >= 5) throw new Error("Choose an image; each activity supports at most five photos.");
      await validateImage(file); setError(""); await save(data);
    } catch (failure) { setError(errorMessage(failure)); }
  }
  return <form id={formId} className="form-stack" noValidate onSubmit={(event) => void submit(event)}>{error && <Alert tone="error">{error}</Alert>}<FormField label="Activity image" name="file" type="file" accept="image/jpeg,image/png" disabled={pending || count >= 5} required hint="JPG/PNG, up to 5 MB each. Five photos per activity." /></form>;
}
