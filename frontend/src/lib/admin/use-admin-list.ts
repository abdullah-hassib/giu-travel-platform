"use client";
import { useEffect, useReducer, useState } from "react";
import type { PageResult } from "../api/contracts";
import { api } from "../api/client";
import { errorMessage } from "../api/errors";

export function useAdminList<T>(path: string, parse: (value: unknown) => PageResult<T>) {
  const [revision, refresh] = useReducer((n: number) => n + 1, 0);
  const [state, setState] = useState<{ path: string; revision: number; result: PageResult<T> | null; error: string }>({ path: "", revision: -1, result: null, error: "" });
  useEffect(() => {
    const controller = new AbortController();
    void api.request<unknown>(path, { signal: controller.signal }).then(parse).then((result) => {
      if (!controller.signal.aborted) setState({ path, revision, result, error: "" });
    }).catch((failure) => { if (!controller.signal.aborted) setState({ path, revision, result: null, error: errorMessage(failure) }); });
    return () => controller.abort();
  }, [path, parse, revision]);
  const current = state.path === path && state.revision === revision;
  return { result: current ? state.result : null, error: current ? state.error : "", loading: !current, refresh };
}
