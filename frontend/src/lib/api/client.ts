"use client";

import { canRefresh, publishSession, withSessionLock } from "../auth/coordination";
import { ApiError, responseError } from "./errors";

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  json?: unknown;
  body?: FormData;
  signal?: AbortSignal;
  access?: "public" | "session";
  /** Credential-check endpoints can return a business 401 without an expired session. */
  retryUnauthorized?: boolean;
  /** Private image bytes use the same cookie/refresh boundary as JSON reads. */
  responseType?: "json" | "blob";
}

export interface TransportDependencies {
  fetch: typeof fetch;
  lock: <T>(work: () => Promise<T>) => Promise<T>;
  canRefresh: () => boolean;
  notify: (event: "changed" | "expired" | "uncertain") => void;
}

export function apiPath(path: string): string {
  if (!path.startsWith("/") || path.startsWith("//") || /[\\\s#]/.test(path) ||
      /%2f|%5c|%00|%0a|%0d/i.test(path) || path === "/api" || path.startsWith("/api/")) {
    throw new Error("Use an API-relative path such as /auth/me.");
  }
  const url = new URL(`/api${path}`, "https://giu.invalid");
  if (!url.pathname.startsWith("/api/")) throw new Error("The request must remain inside /api.");
  return `${url.pathname}${url.search}`;
}

export function createApiClient(deps: TransportDependencies) {
  async function send(path: string, options: RequestOptions, accept: string): Promise<Response> {
    if (options.json !== undefined && options.body) throw new Error("Choose JSON or FormData, not both.");
    try {
      return await deps.fetch(apiPath(path), {
        method: options.method ?? "GET", credentials: "same-origin", cache: "no-store", redirect: "error",
        headers: { Accept: accept, ...(options.json !== undefined ? { "Content-Type": "application/json" } : {}) },
        body: options.json !== undefined ? JSON.stringify(options.json) : options.body,
        signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000),
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      throw new ApiError(0, {}, "Unable to reach the service. Check your connection and try again.");
    }
  }

  async function read<T>(response: Response, responseType?: "json" | "blob"): Promise<T> {
    if (response.status === 204) return undefined as T;
    try { return responseType === "blob" ? await response.blob() as T : await response.json() as T; }
    catch { throw new ApiError(502, {}, "The service returned an unreadable response."); }
  }

  async function withResponse<T>(
    path: string,
    options: RequestOptions,
    accept: string,
    readResponse: (response: Response) => Promise<T>,
  ): Promise<T> {
    apiPath(path); // Reject invalid paths before network or refresh handling.
    const execute = async () => {
      let response = await send(path, options, accept);
      const authEndpoint = /^\/auth\/(login|logout|refresh)(?:\?|$)/.test(path);
      if (response.status === 401 && options.access !== "public" && !authEndpoint && options.retryUnauthorized !== false) {
        if (!deps.canRefresh()) {
          deps.notify("expired");
          throw await responseError(response);
        }
        // Never retry refresh, even after transport/5xx failure: rotation may have committed.
        let refreshed: Response;
        try { refreshed = await send("/auth/refresh", { method: "POST" }, "application/json"); }
        catch (error) { deps.notify("uncertain"); throw error; }
        if (!refreshed.ok) {
          deps.notify(refreshed.status === 401 ? "expired" : "uncertain");
          throw await responseError(refreshed);
        }
        response = await send(path, options, accept); // Exactly one retry of the original request.
        if (response.status === 401) deps.notify("expired");
      }
      if (!response.ok) throw await responseError(response);
      return readResponse(response);
    };
    return options.access === "public" ? execute() : deps.lock(execute);
  }

  function request<T>(path: string, options: RequestOptions = {}) {
    return withResponse<T>(path, options, options.responseType === "blob" ? "image/jpeg, image/png" : "application/json", (response) => read<T>(response, options.responseType));
  }

  function downloadFile(path: string, accept: string, format: string) {
    return withResponse(path, {}, accept, async (response) => {
      const contentType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
      if (contentType !== accept) {
        throw new ApiError(502, {}, `The server did not return a ${format} file.`);
      }
      return response.blob();
    });
  }

  return {
    request,
    downloadPdf: (path: string) => downloadFile(path, "application/pdf", "PDF"),
    downloadCsv: (path: string) => downloadFile(path, "text/csv", "CSV"),
  };
}

export const api = createApiClient({
  fetch: (...args) => fetch(...args), lock: withSessionLock, canRefresh, notify: publishSession,
});
