import type { ApiErrorBody } from "./contracts";

export class ApiError extends Error {
  constructor(readonly status: number, readonly details: Partial<ApiErrorBody>, message?: string) {
    super(message ?? (Array.isArray(details.message) ? details.message.join(" ") : details.message) ?? "The request could not be completed.");
    this.name = "ApiError";
  }
  get messages(): string[] {
    return Array.isArray(this.details.message) ? this.details.message : [this.message];
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export async function responseError(response: Response): Promise<ApiError> {
  let details: Partial<ApiErrorBody> = {};
  try {
    const body: unknown = await response.json();
    if (typeof body === "object" && body !== null && "message" in body) {
      const message: unknown = body.message;
      if (typeof message === "string" || (Array.isArray(message) && message.every((part: unknown) => typeof part === "string"))) {
        const record = body as Record<string, unknown>;
        details = {
          statusCode: response.status, message,
          ...(typeof record.error === "string" ? { error: record.error } : {}),
          ...(typeof record.path === "string" ? { path: record.path } : {}),
          ...(typeof record.timestamp === "string" ? { timestamp: record.timestamp } : {}),
        };
      }
    }
  } catch { /* A proxy/network error may return HTML. Never render it as HTML. */ }
  return new ApiError(response.status, details, details.message ? undefined :
    response.status === 403 ? "You do not have permission to do that." :
    response.status === 401 ? "Please sign in to continue." :
    response.status >= 500 ? "The service is unavailable. Please try again shortly." :
    "The request could not be completed.");
}
