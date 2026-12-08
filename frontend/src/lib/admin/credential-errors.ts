import { ApiError } from "../api/errors";

// Never display an arbitrary response body from an endpoint receiving a password.
export function credentialError(failure: unknown, operation: "reset" | "create"): string {
  if (failure instanceof ApiError) {
    if (failure.status === 400) return "Check the submitted name, email, password and provider fields against the displayed rules.";
    if (failure.status === 401) return "Your administrator session could not be verified. Sign in again.";
    if (failure.status === 403) return "Administrator permission is required; administrator password targets are excluded.";
    if (failure.status === 404) return operation === "create" ? "No matching provider exists for the selected role and ID." : "The target account no longer exists.";
    if (failure.status === 409) return "The email or moderator assignment is already registered. Refresh Accounts before retrying.";
    if (failure.status === 503) return "Administration is temporarily unavailable. Check Accounts before retrying an uncertain request.";
  }
  return "The operation could not be confirmed. Check Accounts before retrying, as a lost response may have followed a successful change.";
}
