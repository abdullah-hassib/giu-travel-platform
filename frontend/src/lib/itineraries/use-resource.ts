"use client";
import { useEffect, useReducer, useState } from "react";
import { api } from "../api/client";
import { errorMessage } from "../api/errors";
export function useResource<T>(path: string | null, parse: (v: unknown) => T, access: "session" | "public" = "session", revalidate = false) {
  const [revision, refresh] = useReducer((n: number) => n + 1, 0);
  const [state, setState] = useState<{ key: string; value: T | null; error: string }>({ key: "", value: null, error: "" });
  const key = `${path}:${revision}`;
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    void api.request<unknown>(path, { access, signal: controller.signal }).then(parse).then((value) => { if (!controller.signal.aborted) setState({ key, value, error: "" }); }).catch((failure) => { if (!controller.signal.aborted) setState({ key, value: null, error: errorMessage(failure) }); });
    return () => controller.abort();
  }, [path, key, parse, access]);
  useEffect(() => {
    if (!revalidate || !path) return;
    const visible = () => { if (document.visibilityState === "visible") refresh(); };
    const timer = setInterval(visible, 20_000);
    window.addEventListener("focus", visible); window.addEventListener("pageshow", visible); window.addEventListener("pagehide", refresh); document.addEventListener("visibilitychange", visible);
    return () => { clearInterval(timer); window.removeEventListener("focus", visible); window.removeEventListener("pageshow", visible); window.removeEventListener("pagehide", refresh); document.removeEventListener("visibilitychange", visible); };
  }, [path, revalidate]);
  return { value: path && state.key === key ? state.value : null, error: path && state.key === key ? state.error : "", loading: !!path && state.key !== key, refresh };
}
