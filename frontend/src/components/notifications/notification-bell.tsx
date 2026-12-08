"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SyntheticEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { errorMessage } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth/session-provider";
import { Button } from "@/components/ui/button";
import { Alert, PageState } from "@/components/ui/status";
import {
  fetchNotifications,
  fetchUnreadCount,
} from "@/lib/notifications/api";
import type { Notification } from "@/lib/notifications/contracts";
import { notificationHref } from "@/lib/notifications/routes";

export function NotificationBell() {
  const { status, user } = useAuth();

  if (status !== "authenticated" || user.mustChangePassword) {
    return null;
  }

  return <SignedInNotificationBell key={user.id} />;
}

function SignedInNotificationBell() {
  const pathname = usePathname();
  const detailsRef = useRef<HTMLDetailsElement | null>(null);
  const summaryRef = useRef<HTMLElement | null>(null);
  const previewController = useRef<AbortController | null>(null);

  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [preview, setPreview] = useState<Notification[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");

  const loadPreview = useCallback(async () => {
    previewController.current?.abort();

    const controller = new AbortController();
    previewController.current = controller;
    setPreviewLoading(true);
    setPreviewError("");

    try {
      const result = await fetchNotifications({
        page: 1,
        limit: 5,
        signal: controller.signal,
      });

      if (!controller.signal.aborted) {
        setPreview(result.data);
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        setPreviewError(errorMessage(failure));
      }
    } finally {
      if (!controller.signal.aborted) {
        setPreviewLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let controller: AbortController | undefined;

    function refreshCount() {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      void fetchUnreadCount(request.signal)
        .then((result) => {
          if (!request.signal.aborted) setUnreadCount(result.count);
        })
        .catch(() => {
          if (!request.signal.aborted) setUnreadCount(null);
        });
    }

    function handleNotificationUpdate() {
      refreshCount();

      if (detailsRef.current?.open) {
        void loadPreview();
      }
    }

    refreshCount();
    function refreshVisible() {
      if (document.visibilityState === "visible") refreshCount();
    }
    const timer = window.setInterval(refreshVisible, 30_000);
    window.addEventListener("focus", refreshVisible);
    window.addEventListener(
      "giu:notification-updated",
      handleNotificationUpdate,
    );

    return () => {
      controller?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshVisible);
      window.removeEventListener(
        "giu:notification-updated",
        handleNotificationUpdate,
      );
    };
  }, [pathname, loadPreview]);

  useEffect(() => {
    return () => previewController.current?.abort();
  }, []);

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && detailsRef.current?.open) {
        detailsRef.current.open = false;
        summaryRef.current?.focus();
      }
    }

    function closeOnOutsideClick(event: PointerEvent) {
      const details = detailsRef.current;

      if (
        details?.open &&
        event.target instanceof Node &&
        !details.contains(event.target)
      ) {
        details.open = false;
      }
    }

    window.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOnOutsideClick);

    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeOnOutsideClick);
    };
  }, []);

  function handleToggle(event: SyntheticEvent<HTMLDetailsElement>) {
    if (event.currentTarget.open) {
      void loadPreview();
    }
  }

  const accessibleLabel =
    unreadCount === null
      ? "Notifications, unread count unavailable"
      : unreadCount === 1
        ? "Notifications, 1 unread"
        : `Notifications, ${unreadCount} unread`;

  return (
    <details
      className="notification-disclosure"
      onToggle={handleToggle}
      ref={detailsRef}
    >
      <summary
        aria-controls="notification-preview"
        aria-label={accessibleLabel}
        className="button button--quiet"
        ref={summaryRef}
        style={{ listStyle: "none" }}
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </svg>
        <span>Notifications</span>
        {unreadCount !== null && unreadCount > 0 && (
          <span aria-live="polite">
            ({unreadCount > 99 ? "99+" : unreadCount})
          </span>
        )}
      </summary>

      <div
        id="notification-preview"
        className="itinerary-panel notification-preview"
        role="region"
        aria-labelledby="notification-preview-title"
        style={{
          zIndex: 50,
          width: "min(25rem, calc(100vw - 2rem))",
          maxHeight: "min(70vh, 38rem)",
          overflowY: "auto",
          padding: "1rem",
          boxShadow: "var(--shadow)",
        }}
      >
        <header
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "1rem",
          }}
        >
          <h2 id="notification-preview-title">Recent notifications</h2>
          <Link
            className="text-link"
            href="/notifications"
            onClick={() => {
              if (detailsRef.current) {
                detailsRef.current.open = false;
              }
            }}
          >
            View all
          </Link>
        </header>

        {previewLoading ? (
          <PageState loading title="Loading recent notifications…" />
        ) : previewError ? (
          <Alert tone="error">
            <p>{previewError}</p>
            <Button
              type="button"
              variant="secondary"
              onClick={() => void loadPreview()}
            >
              Try again
            </Button>
          </Alert>
        ) : preview.length === 0 ? (
          <PageState
            title="No notifications yet"
            description="When there’s an update for your account, it will appear here."
          />
        ) : (
          <ul className="itinerary-list" aria-label="Recent notifications">
            {preview.map((notification) => {
              const href = notificationHref(notification);
              const title = notification.eventType
                .split(/[._-]/)
                .filter(Boolean)
                .map((word) => word[0].toUpperCase() + word.slice(1))
                .join(" ");

              return (
                <li className="itinerary-panel" key={notification.id}>
                  <p className="eyebrow">{title}</p>
                  <p>{notification.message}</p>
                  <time dateTime={notification.createdAt}>
                    {new Intl.DateTimeFormat(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(new Date(notification.createdAt))}
                  </time>
                  {href ? (
                    <p>
                      <Link
                        className="text-link"
                        href={href}
                        onClick={() => {
                          if (detailsRef.current) {
                            detailsRef.current.open = false;
                          }
                        }}
                      >
                        Open details
                      </Link>
                    </p>
                  ) : (
                    <p className="muted">Details unavailable</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </details>
  );
}