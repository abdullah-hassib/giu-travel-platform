"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { api } from "../api/client";
import { parseAuthResponse, parseUser, type User } from "../api/contracts";
import { ApiError, errorMessage } from "../api/errors";
import { publishSession, subscribeSession } from "./coordination";

type SessionState =
  | { status: "loading"; user: null; error: null }
  | { status: "guest"; user: null; error: null }
  | { status: "authenticated"; user: User; error: null }
  | { status: "error"; user: null; error: string };

type SessionContextValue = SessionState & {
  reload: () => Promise<void>;
  login: (form: FormData) => Promise<User>;
  logout: () => Promise<void>;
  endSession: (destination: "/" | "/login?reason=password-changed") => void;
};
const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "loading", user: null, error: null });
  const generation = useRef(0);
  const pathname = usePathname();

  const reload = useCallback(async () => {
    const current = ++generation.current;
    try {
      const user = parseUser(await api.request<unknown>("/auth/me"));
      if (current === generation.current) setState(user.status === "active" ?
        { status: "authenticated", user, error: null } : { status: "guest", user: null, error: null });
    } catch (error) {
      if (current === generation.current) setState(error instanceof ApiError && error.status === 401 ?
        { status: "guest", user: null, error: null } : { status: "error", user: null, error: errorMessage(error) });
    }
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeSession((event) => {
      if (event === "changed") void reload();
      else {
        generation.current++;
        setState(event === "expired" ? { status: "guest", user: null, error: null } :
          { status: "error", user: null, error: "Your session could not be safely renewed. Please sign in again." });
      }
    });
    const onFocus = () => { if (document.visibilityState === "visible") void reload(); };
    const invalidate = () => { generation.current++; };
    window.addEventListener("focus", onFocus);
    return () => { unsubscribe(); window.removeEventListener("focus", onFocus); invalidate(); };
  }, [reload]);

  useEffect(() => {
    // Start identity synchronization asynchronously after hydration/navigation.
    let active = true;
    queueMicrotask(() => { if (active) void reload(); });
    return () => { active = false; };
  }, [pathname, reload]);

  const login = useCallback(async (form: FormData) => {
    generation.current++;
    // Uncontrolled form -> transient request body only; never React/session/storage state.
    const { user } = parseAuthResponse(await api.request<unknown>("/auth/login", {
      method: "POST", json: { email: form.get("email"), password: form.get("password") },
    }));
    publishSession("changed");
    setState({ status: "authenticated", user, error: null });
    return user;
  }, []);

  const logout = useCallback(async () => {
    await api.request<void>("/auth/logout", { method: "POST" });
    publishSession("expired");
  }, []);

  const endSession = useCallback((destination: "/" | "/login?reason=password-changed") => {
    // Called only after backend 204 (password change/deactivation). A document
    // navigation prevents a private-page guest redirect competing with this destination.
    publishSession("expired");
    window.location.replace(destination);
  }, []);

  return <SessionContext.Provider value={{ ...state, reload, login, logout, endSession }}>{children}</SessionContext.Provider>;
}

export function useAuth(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useAuth must be used inside SessionProvider.");
  return value;
}
