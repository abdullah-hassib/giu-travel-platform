"use client";

import { useRef, useState } from "react";
import { errorMessage } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth/session-provider";
import { SessionGuard } from "@/components/auth/session-guard";
import { Button, LinkButton } from "@/components/ui/button";
import { Alert, PageState } from "@/components/ui/status";
import { Pagination } from "@/components/ui/pagination";
import { useResource } from "@/lib/itineraries/use-resource";
import { parseNotificationPage } from "@/lib/notifications/contracts";
import { markNotificationRead } from "@/lib/notifications/api";
import { notificationHref } from "@/lib/notifications/routes";

const NOTIFICATION_ROLES = [
  "traveler",
  "admin",
  "airline_moderator",
  "hotel_moderator",
] as const;

export default function NotificationsPage() {
  const { user } = useAuth();
  return (
    <SessionGuard roles={NOTIFICATION_ROLES}>
      {user && <NotificationsInbox key={user.id} />}
    </SessionGuard>
  );
}

function NotificationsInbox() {
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const requestLocked = useRef(false);

  const path = `/notifications?page=${page}&limit=20&unreadOnly=${unreadOnly}`;
  const resource = useResource(path, parseNotificationPage);
  const notifications = resource.value?.data ?? [];

  async function markRead(id: string) {
    if (requestLocked.current) {
      return;
    }

    requestLocked.current = true;
    setPendingId(id);
    setActionError("");

    try {
      await markNotificationRead(id);
      window.dispatchEvent(new Event("giu:notification-updated"));
      if (unreadOnly && page > 1 && notifications.length === 1) {
        setPage((current) => current === page ? page - 1 : current);
      }
      resource.refresh();
    } catch (failure) {
      setActionError(errorMessage(failure));
    } finally {
      requestLocked.current = false;
      setPendingId(null);
    }
  }

  return (
    <div className="container itinerary-page">
      <header>
        <p className="eyebrow">Your account</p>
        <h1>Notifications</h1>
        <p className="lead">
          Updates about your bookings and account appear here.
        </p>
      </header>

      <div className="actions" role="group" aria-label="Filter notifications">
        <Button
          type="button"
          variant={unreadOnly ? "secondary" : "primary"}
          aria-pressed={!unreadOnly}
          onClick={() => {
            setUnreadOnly(false);
            setPage(1);
          }}
        >
          All
        </Button>
        <Button
          type="button"
          variant={unreadOnly ? "primary" : "secondary"}
          aria-pressed={unreadOnly}
          onClick={() => {
            setUnreadOnly(true);
            setPage(1);
          }}
        >
          Unread only
        </Button>
      </div>

      {actionError && <Alert tone="error">{actionError}</Alert>}

      {resource.loading ? (
        <PageState loading title="Loading notifications…" />
      ) : resource.error ? (
        <PageState
          title="Notifications are unavailable"
          description={resource.error}
          action={
            <Button
              variant="secondary"
              onClick={resource.refresh}
              type="button"
            >
              Try again
            </Button>
          }
        />
      ) : notifications.length === 0 ? (
        <PageState
          title={unreadOnly ? "No unread notifications" : "No notifications yet"}
          description={
            unreadOnly
              ? "You’re all caught up."
              : "When there’s an update for your account, it will appear here."
          }
        />
      ) : (
        <>
          <ul className="itinerary-list" aria-label="Your notifications">
            {notifications.map((notification) => {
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
                  <p className="muted">
                    {notification.isRead ? "Read" : "Unread"}
                  </p>
                  {href ? (
                    <LinkButton href={href} variant="secondary">
                      Open details
                    </LinkButton>
                  ) : (
                    <p className="muted">Details unavailable</p>
                  )}
                  {!notification.isRead && (
                    <Button
                      type="button"
                      variant="secondary"
                      pending={pendingId === notification.id}
                      disabled={pendingId !== null}
                      onClick={() => void markRead(notification.id)}
                    >
                      Mark as read
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>

        </>
      )}
      {resource.value && (
        <Pagination meta={resource.value.meta} onPageChange={setPage} />
      )}
      {resource.value?.meta.totalPages === 0 && page > 1 && (
        <Button variant="secondary" onClick={() => setPage(1)}>Back to first page</Button>
      )}
    </div>
  );
}