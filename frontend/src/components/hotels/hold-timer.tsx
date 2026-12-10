"use client";

import { useEffect, useState } from "react";

const clock = new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit" });

/** Counts down to the server's holdExpiresAt. The server, not this timer, decides expiry. */
export function HoldTimer({ expiresAt }: { expiresAt: string }) {
  const end = Date.parse(expiresAt);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.floor((end - now) / 1000));
  if (left === 0) return <span role="status">The hold time has run out. Refresh to see the latest status.</span>;
  const minutes = Math.floor(left / 60), seconds = String(left % 60).padStart(2, "0");
  return <span>Held until {clock.format(new Date(end))} · <b aria-label={`${minutes} minutes ${seconds} seconds left`}>{minutes}:{seconds}</b> left</span>;
}
