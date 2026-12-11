"use client";

type SessionEvent = "changed" | "expired" | "uncertain";
const CHANNEL = "giu-session-events";
const LOCK = "giu-session-requests";
const LOCAL_EVENT = "giu-session-change";
let channel: BroadcastChannel | undefined;
let refreshBlocked = false;
let localQueue: Promise<unknown> = Promise.resolve();

function receive(event: SessionEvent): void {
  refreshBlocked = event !== "changed";
  window.dispatchEvent(new CustomEvent<SessionEvent>(LOCAL_EVENT, { detail: event }));
}

function getChannel(): BroadcastChannel | undefined {
  if (typeof window === "undefined" || !('BroadcastChannel' in window)) return;
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (message: MessageEvent<unknown>) => {
      if (message.data === "changed" || message.data === "expired" || message.data === "uncertain") receive(message.data);
    };
  }
  return channel;
}

export function publishSession(event: SessionEvent): void {
  receive(event);
  getChannel()?.postMessage(event); // Signals only. Never credentials or identity data.
}

export function subscribeSession(listener: (event: SessionEvent) => void): () => void {
  getChannel();
  const handler = (event: Event) => listener((event as CustomEvent<SessionEvent>).detail);
  window.addEventListener(LOCAL_EVENT, handler);
  return () => window.removeEventListener(LOCAL_EVENT, handler);
}

export function canRefresh(): boolean {
  return !refreshBlocked && typeof navigator !== "undefined" && !!navigator.locks;
}

// H1 deliberately serializes protected requests and login/logout across tabs.
// The entire 401 -> refresh -> single retry stays inside one exclusive lock.
// This queues requests during rotation without storing or reading cookie values.
export async function withSessionLock<T>(work: () => Promise<T>): Promise<T> {
  if (typeof window === "undefined") throw new Error("The session API client is browser-only.");
  getChannel();
  if (navigator.locks) return await navigator.locks.request(LOCK, work);
  // Older/insecure browsers can sign in, but automatic refresh fails closed.
  const result = localQueue.then(work, work);
  localQueue = result.catch(() => undefined);
  return result;
}
