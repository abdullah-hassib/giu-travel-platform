"use client";
import { useEffect, useReducer, useState } from "react";
import { api } from "../api/client";
import { errorMessage } from "../api/errors";
export function useResource<T>(path: string, parse: (v: unknown) => T) {
  const [revision, refresh] = useReducer((n: number) => n + 1, 0);
  const [state, setState] = useState<{ key: string; value: T | null; error: string }>({ key: "", value: null, error: "" });
  const key = `${path}:${revision}`;
  useEffect(() => {
    const controller = new AbortController();
    void api.request<unknown>(path, { signal: controller.signal }).then(parse).then((value) => { if (!controller.signal.aborted) setState({ key, value, error: "" }); }).catch((failure) => { if (!controller.signal.aborted) setState({ key, value: null, error: errorMessage(failure) }); });
    return () => controller.abort();
  }, [path, key, parse]);
  return { value: state.key === key ? state.value : null, error: state.key === key ? state.error : "", loading: state.key !== key, refresh };
}
