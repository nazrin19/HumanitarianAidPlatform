"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AUTH_SESSION_LOADING, clearSessionCredentials } from "../lib/auth-session";
import styles from "../dashboard/page.module.css";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5001"
).replace(/\/+$/, "");
const notificationRoles = new Set(["Admin", "Coordinator", "CaseManager"]);

type NotificationChannel = "Email" | "Sms" | "InApp" | "Unknown";

type ApiNotificationHistoryItem = {
  id: string;
  eventId: string | null;
  recipient: string;
  channel: NotificationChannel;
  createdAt: string;
  status: string;
  succeeded: boolean;
  completedAt: string | null;
  correlationId: string | null;
  attemptCount: number;
  errorCode: string | null;
  errorMessage: string | null;
};

type InboxNotification = {
  id: string;
  title: string;
  message: string;
  eventType: "ApplicationStatus" | "ShelterAssignment" | "EmergencyAnnouncement" | "General";
  language: string;
  createdAt: string;
  isRead: boolean;
};

type NotificationDeliveryResult = {
  succeeded: boolean;
  status: string;
  channel: string;
  attemptedAt?: string;
  errorCode?: string | null;
  errorMessage?: string | null;
  correlationId?: string | null;
  attemptCount?: number;
  nextRetryAt?: string | null;
  isDuplicate?: boolean;
};

type NotificationLogEntry = {
  id: string;
  eventId?: string | null;
  recipient: string;
  channel: NotificationChannel;
  createdAt: string;
  status: string;
  succeeded: boolean;
  correlationId?: string | null;
  attemptCount?: number;
  isDuplicate?: boolean;
  errorCode?: string | null;
  errorMessage?: string | null;
};

function isNotificationDeliveryResult(
  value: unknown,
): value is NotificationDeliveryResult {
  if (!value || typeof value !== "object") return false;
  const result = value as Record<string, unknown>;
  return (
    typeof result.succeeded === "boolean" &&
    typeof result.status === "string" &&
    typeof result.channel === "string"
  );
}

function isApiNotificationHistoryItem(
  value: unknown,
): value is ApiNotificationHistoryItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    (typeof item.eventId === "string" || item.eventId === null) &&
    typeof item.recipient === "string" &&
    (item.channel === "Email" ||
      item.channel === "Sms" ||
      item.channel === "InApp" ||
      item.channel === "Unknown") &&
    typeof item.createdAt === "string" &&
    typeof item.status === "string" &&
    typeof item.succeeded === "boolean" &&
    (typeof item.completedAt === "string" || item.completedAt === null) &&
    (typeof item.correlationId === "string" || item.correlationId === null) &&
    typeof item.attemptCount === "number" &&
    (typeof item.errorCode === "string" || item.errorCode === null) &&
    (typeof item.errorMessage === "string" || item.errorMessage === null)
  );
}

function isInboxNotification(value: unknown): value is InboxNotification {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.title === "string" &&
    typeof item.message === "string" &&
    (item.eventType === "ApplicationStatus" ||
      item.eventType === "ShelterAssignment" ||
      item.eventType === "EmergencyAnnouncement" ||
      item.eventType === "General") &&
    typeof item.language === "string" &&
    typeof item.createdAt === "string" &&
    typeof item.isRead === "boolean"
  );
}

function mapApiNotificationHistoryItem(
  item: ApiNotificationHistoryItem,
): NotificationLogEntry {
  return {
    id: item.id,
    eventId: item.eventId,
    recipient: item.recipient,
    channel: item.channel,
    createdAt: item.createdAt,
    status: item.status,
    succeeded: item.succeeded,
    correlationId: item.correlationId,
    attemptCount: item.attemptCount,
    errorCode: item.errorCode,
    errorMessage: item.errorMessage,
  };
}

function isNotificationPersistenceWarning(entry: NotificationLogEntry): boolean {
  return (
    entry.errorCode === "NOTIFICATION_PERSISTENCE_FAILED" ||
    entry.errorCode === "NOTIFICATION_STATUS_PERSISTENCE_FAILED"
  );
}

function getNotificationErrorMessage(value: unknown, fallback: string): string {
  if (typeof value === "string" && value.trim()) return value;
  if (!value || typeof value !== "object") return fallback;
  const response = value as Record<string, unknown>;
  if (response.error && typeof response.error === "object") {
    const error = response.error as Record<string, unknown>;
    if (typeof error.message === "string" && error.message.trim()) {
      return error.message;
    }
  }
  if (typeof response.errorMessage === "string" && response.errorMessage.trim()) {
    return response.errorMessage;
  }
  if (typeof response.detail === "string" && response.detail.trim()) {
    return response.detail;
  }
  if (typeof response.title === "string" && response.title.trim()) {
    return response.title;
  }
  if (typeof response.message === "string" && response.message.trim()) {
    return response.message;
  }
  if (response.errors && typeof response.errors === "object") {
    const messages = Object.values(response.errors).flatMap((messages) =>
      Array.isArray(messages)
        ? messages.filter(
            (message): message is string => typeof message === "string",
          )
        : [],
    );
    if (messages.length > 0) return messages.join(" ");
  }
  return fallback;
}

function maskNotificationRecipient(recipient: string): string {
  const trimmed = recipient.trim();
  const atIndex = trimmed.indexOf("@");
  if (atIndex > 0) {
    return `${trimmed.slice(0, Math.min(2, atIndex))}***${trimmed.slice(atIndex)}`;
  }
  const digits = trimmed.replace(/\D/g, "");
  return digits.length >= 4 ? `***${digits.slice(-4)}` : "***";
}


export function useNotifications(accountRole: string, enabled = true) {
  const router = useRouter();
  const [feedback, setFeedback] = useState("");
  function notify(message: string) {
    setFeedback(message);
  }
  const [notificationRecipient, setNotificationRecipient] = useState("");
  const [notificationChannel, setNotificationChannel] =
    useState<NotificationChannel>("Email");
  const [notificationLogs, setNotificationLogs] = useState<
    NotificationLogEntry[]
  >([]);
  const [isLoadingNotificationHistory, setIsLoadingNotificationHistory] =
    useState(false);
  const [notificationHistoryError, setNotificationHistoryError] = useState("");
  const [notificationRefreshVersion, setNotificationRefreshVersion] =
    useState(0);
  const [inboxNotifications, setInboxNotifications] = useState<
    InboxNotification[]
  >([]);
  const [isLoadingInbox, setIsLoadingInbox] = useState(false);
  const [notificationInboxError, setNotificationInboxError] = useState("");
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [notificationTab, setNotificationTab] = useState<"All" | "Unread">(
    "All",
  );
  const [isSendingTestNotification, setIsSendingTestNotification] =
    useState(false);
  const [emergencyTitle, setEmergencyTitle] = useState("");
  const [emergencyMessage, setEmergencyMessage] = useState("");
  const [emergencyTargetAudience, setEmergencyTargetAudience] = useState<
    "all" | "admin" | "coordinator" | "citizen" | "volunteer"
  >("all");
  const [emergencyChannel, setEmergencyChannel] =
    useState<NotificationChannel>("Email");
  const [emergencyLanguage, setEmergencyLanguage] = useState("en");
  const [isSendingEmergencyAnnouncement, setIsSendingEmergencyAnnouncement] =
    useState(false);
  const notificationPopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (
      !enabled || accountRole === AUTH_SESSION_LOADING ||
      !notificationRoles.has(accountRole)
    ) {
      return;
    }

    const controller = new AbortController();
    let active = true;
    const token = window.sessionStorage.getItem("authToken");

    if (!token) {
      router.replace("/login");
      return () => {
        active = false;
        controller.abort();
      };
    }

    async function loadNotificationHistory() {
      setIsLoadingNotificationHistory(true);
      setNotificationHistoryError("");

      try {
        const response = await fetch(
          `${API_BASE_URL}/api/notifications?limit=50`,
          {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
          },
        );

        if (response.status === 401) {
          clearSessionCredentials();
          router.replace("/login");
          return;
        }

        const responseBody: unknown = await response.json().catch(() => undefined);
        if (!response.ok) {
          throw new Error(
            getNotificationErrorMessage(
              responseBody,
              `Unable to load notifications (${response.status}).`,
            ),
          );
        }

        if (
          !Array.isArray(responseBody) ||
          !responseBody.every(isApiNotificationHistoryItem)
        ) {
          throw new Error(
            "The server returned notifications in an unexpected format.",
          );
        }

        if (active) {
          const historyEntries = responseBody.map(mapApiNotificationHistoryItem);
          setNotificationLogs((currentLogs) => {
            const localPersistenceOutcomes = currentLogs.filter(
              (entry) =>
                Boolean(entry.eventId) &&
                isNotificationPersistenceWarning(entry),
            );
            const localOutcomesByEventId = new Map<
              string,
              NotificationLogEntry
            >();
            for (const entry of localPersistenceOutcomes) {
              if (entry.eventId) {
                localOutcomesByEventId.set(entry.eventId, entry);
              }
            }
            const serverEventIds = new Set(
              historyEntries
                .map((entry) => entry.eventId)
                .filter((eventId): eventId is string => Boolean(eventId)),
            );
            const mergedHistory = historyEntries.map((entry) =>
              entry.eventId
                ? (localOutcomesByEventId.get(entry.eventId) ?? entry)
                : entry,
            );
            const unpersistedOutcomes = localPersistenceOutcomes.filter(
              (entry) =>
                !entry.eventId || !serverEventIds.has(entry.eventId),
            );

            return [...unpersistedOutcomes, ...mergedHistory].slice(0, 50);
          });
          setNotificationHistoryError("");
        }
      } catch (error) {
        if (
          active &&
          !(error instanceof DOMException && error.name === "AbortError")
        ) {
          setNotificationHistoryError(
            error instanceof Error
              ? error.message
              : "Unable to load notifications. Please try again.",
          );
        }
      } finally {
        if (active) setIsLoadingNotificationHistory(false);
      }
    }

    void loadNotificationHistory();
    return () => {
      active = false;
      controller.abort();
    };
  }, [accountRole, enabled, notificationRefreshVersion, router]);

  useEffect(() => {
    if (!enabled || accountRole === AUTH_SESSION_LOADING) return;

    const controller = new AbortController();
    let active = true;
    const token = window.sessionStorage.getItem("authToken");
    if (!token) {
      router.replace("/login");
      return () => {
        active = false;
        controller.abort();
      };
    }

    async function loadInbox() {
      setIsLoadingInbox(true);
      setNotificationInboxError("");
      try {
        const response = await fetch(
          `${API_BASE_URL}/api/notifications/inbox?limit=30`,
          {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
          },
        );
        if (response.status === 401) {
          clearSessionCredentials();
          router.replace("/login");
          return;
        }
        const body: unknown = await response.json().catch(() => undefined);
        if (!response.ok) {
          throw new Error(
            getNotificationErrorMessage(
              body,
              `Unable to load your notifications (${response.status}).`,
            ),
          );
        }
        if (!Array.isArray(body) || !body.every(isInboxNotification)) {
          throw new Error("The inbox response had an unexpected format.");
        }
        if (active) setInboxNotifications(body);
      } catch (error) {
        if (
          active &&
          !(error instanceof DOMException && error.name === "AbortError")
        ) {
          setNotificationInboxError(
            error instanceof Error
              ? error.message
              : "Unable to load your notifications.",
          );
        }
      } finally {
        if (active) setIsLoadingInbox(false);
      }
    }

    void loadInbox();
    return () => {
      active = false;
      controller.abort();
    };
  }, [accountRole, enabled, notificationRefreshVersion, router]);

  useEffect(() => {
    if (!isNotificationsOpen) return;
    function dismissPopover(event: MouseEvent) {
      if (
        notificationPopoverRef.current &&
        !notificationPopoverRef.current.contains(event.target as Node)
      ) {
        setIsNotificationsOpen(false);
      }
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setIsNotificationsOpen(false);
    }
    document.addEventListener("mousedown", dismissPopover);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("mousedown", dismissPopover);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [isNotificationsOpen]);

  const failedNotificationCount = notificationRoles.has(accountRole)
    ? notificationLogs.filter((log) => !log.succeeded).length
    : 0;
  const unreadNotificationCount = inboxNotifications.filter(
    (notification) => !notification.isRead,
  ).length;
  const visibleInboxNotifications =
    notificationTab === "Unread"
      ? inboxNotifications.filter((notification) => !notification.isRead)
      : inboxNotifications;
  const notificationHistorySummary = !notificationRoles.has(accountRole)
    ? "Notification history is restricted to authorized staff."
    : isLoadingNotificationHistory
      ? "Loading recent notification history."
      : notificationHistoryError
        ? `Notification history is unavailable: ${notificationHistoryError}`
        : notificationLogs.length === 0
          ? "No recent notification attempts."
          : `${notificationLogs.length} recent notification attempts; ${failedNotificationCount} failed.`;
  function openNotificationHistory() {
    setIsNotificationsOpen(false);
    document
      .getElementById("notification-history")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function markNotificationRead(notificationId: string): Promise<boolean> {
    const token = window.sessionStorage.getItem("authToken");
    if (!token) {
      router.replace("/login");
      return false;
    }

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/notifications/inbox/${notificationId}/read`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      if (response.status === 401) {
        clearSessionCredentials();
        router.replace("/login");
        return false;
      }
      if (!response.ok) {
        throw new Error(`Unable to update notification (${response.status}).`);
      }
      setInboxNotifications((items) =>
        items.map((item) =>
          item.id === notificationId ? { ...item, isRead: true } : item,
        ),
      );
      setNotificationInboxError("");
      return true;
    } catch (error) {
      setNotificationInboxError(
        error instanceof Error
          ? error.message
          : "Unable to update the notification.",
      );
      return false;
    }
  }

  async function markAllNotificationsRead() {
    const token = window.sessionStorage.getItem("authToken");
    if (!token) {
      router.replace("/login");
      return;
    }

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/notifications/inbox/read-all`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      if (response.status === 401) {
        clearSessionCredentials();
        router.replace("/login");
        return;
      }
      const body: unknown = await response.json().catch(() => undefined);
      if (!response.ok) {
        throw new Error(
          getNotificationErrorMessage(
            body,
            `Unable to mark notifications as read (${response.status}).`,
          ),
        );
      }
      setInboxNotifications((items) =>
        items.map((item) => ({ ...item, isRead: true })),
      );
      setNotificationInboxError("");
    } catch (error) {
      setNotificationInboxError(
        error instanceof Error
          ? error.message
          : "Unable to mark notifications as read.",
      );
    }
  }

  async function sendTestNotification(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = window.sessionStorage.getItem("authToken");
    if (!token) {
      router.replace("/login");
      return;
    }

    const eventId = window.crypto.randomUUID();
    const recipient = notificationRecipient.trim();
    const channel = notificationChannel;
    const createdAt = new Date().toISOString();
    setIsSendingTestNotification(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/notifications/send`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          eventId,
          recipient,
          channel,
          subject: "Dashboard test notification",
          message: "This is a test notification sent from the dashboard.",
        }),
      });

      if (response.status === 401) {
        clearSessionCredentials();
        setNotificationLogs([]);
        router.replace("/login");
        return;
      }

      const responseBody: unknown = await response.json().catch(() => undefined);
      const delivery = isNotificationDeliveryResult(responseBody)
        ? responseBody
        : undefined;
      const succeeded = response.ok && (delivery?.succeeded ?? false);
      const status = delivery?.status ?? (response.ok ? "Unknown" : "Failed");
      const fallbackError = response.ok
        ? "The API response did not include a delivery result."
        : `Notification request failed with HTTP ${response.status}.`;
      const errorMessage = succeeded
        ? null
        : getNotificationErrorMessage(responseBody, fallbackError);

      setNotificationLogs((logs) => [
        {
          id: eventId,
          eventId,
          recipient: maskNotificationRecipient(recipient),
          channel,
          createdAt,
          status: succeeded ? status : status === "Unknown" ? "Failed" : status,
          succeeded,
          correlationId: delivery?.correlationId,
          attemptCount: delivery?.attemptCount,
          isDuplicate: delivery?.isDuplicate,
          errorCode: delivery?.errorCode,
          errorMessage: delivery?.errorMessage ?? errorMessage,
        },
        ...logs,
      ]);
      setNotificationRefreshVersion((version) => version + 1);
      notify(
        succeeded
          ? `Notification result: ${status}.`
          : `Notification failed: ${errorMessage}`,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "The notification request could not be completed.";
      setNotificationLogs((logs) => [
        {
          id: eventId,
          eventId,
          recipient: maskNotificationRecipient(recipient),
          channel,
          createdAt,
          status: "Failed",
          succeeded: false,
          errorMessage,
        },
        ...logs,
      ]);
      setNotificationRefreshVersion((version) => version + 1);
      notify(`Notification failed: ${errorMessage}`);
    } finally {
      setIsSendingTestNotification(false);
    }
  }

  async function sendEmergencyAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = window.sessionStorage.getItem("authToken");
    if (!token) {
      router.replace("/login");
      return;
    }

    const title = emergencyTitle.trim();
    const message = emergencyMessage.trim();
    const targetAudience = emergencyTargetAudience;
    const channel = emergencyChannel;
    const language = emergencyLanguage;
    const eventId = window.crypto.randomUUID();
    const createdAt = new Date().toISOString();

    if (!title || !message) {
      notify("Emergency announcement title and message are required.");
      return;
    }

    setIsSendingEmergencyAnnouncement(true);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/notifications/emergency`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            eventId,
            title,
            message,
            targetAudience,
            channel,
            language,
          }),
        },
      );

      if (response.status === 401) {
        clearSessionCredentials();
        setNotificationLogs([]);
        router.replace("/login");
        return;
      }

      if (response.status === 403) {
        notify(
          "You do not have permission to send emergency announcements. Only Admins and Coordinators can send these.",
        );
        return;
      }

      const responseBody: unknown = await response.json().catch(() => undefined);
      const isValidBroadcastResult = (
        value: unknown,
      ): value is {
        allSucceeded: boolean;
        totalRecipients: number;
        successfulDeliveries: number;
        failedDeliveries: number;
        errorMessages?: string[];
        correlationId?: string;
      } => {
        if (!value || typeof value !== "object") return false;
        const result = value as Record<string, unknown>;
        return (
          typeof result.allSucceeded === "boolean" &&
          typeof result.totalRecipients === "number" &&
          typeof result.successfulDeliveries === "number" &&
          typeof result.failedDeliveries === "number" &&
          (result.errorMessages == null ||
            (Array.isArray(result.errorMessages) &&
              result.errorMessages.every((message) => typeof message === "string"))) &&
          (result.correlationId == null || typeof result.correlationId === "string")
        );
      };

      const result = isValidBroadcastResult(responseBody)
        ? responseBody
        : undefined;

      if (!result) {
        throw new Error(getNotificationErrorMessage(
          responseBody,
          response.ok
            ? "The emergency announcement response had an unexpected format."
            : `Emergency announcement request failed (${response.status}).`,
        ));
      }

      const succeeded = response.ok && result.allSucceeded && result.totalRecipients > 0;
      const recipientCount = result.totalRecipients;
      const successfulCount = result.successfulDeliveries;
      const failedCount = result.failedDeliveries;

      const statusMessage = succeeded
        ? `Delivery attempts succeeded for ${successfulCount}/${recipientCount} recipients. Check history for provider status`
        : successfulCount > 0
          ? `Partial success: ${successfulCount}/${recipientCount} delivery attempts succeeded`
          : recipientCount === 0
            ? "No recipients were notified"
            : `Delivery failed for ${failedCount}/${recipientCount} recipients`;
      const errorDetails =
        result?.errorMessages && result.errorMessages.length > 0
          ? result.errorMessages.slice(0, 3).join("; ")
          : `HTTP ${response.status}`;
      const finalMessage = succeeded
        ? `${statusMessage}.`
        : `${statusMessage}. Issues: ${errorDetails}`;

      // Determine status: "Sent", "PartialSuccess", "Failed", or "NoRecipients"
      let notificationStatus: "Sent" | "PartialSuccess" | "Failed" | "NoRecipients";
      if (recipientCount === 0) {
        notificationStatus = "NoRecipients";
      } else if (succeeded && successfulCount === recipientCount) {
        notificationStatus = "Sent";
      } else if (successfulCount > 0 && failedCount > 0) {
        notificationStatus = "PartialSuccess";
      } else {
        notificationStatus = "Failed";
      }

      setNotificationLogs((logs) => [
        {
          id: eventId,
          eventId,
          recipient: `${targetAudience} audience (${recipientCount} recipients)`,
          channel,
          createdAt,
          status: notificationStatus,
          succeeded,
          correlationId: result.correlationId,
          attemptCount: 1,
          errorMessage: notificationStatus !== "Sent"
            ? `${successfulCount}/${recipientCount} attempts succeeded. Failed: ${failedCount}. ${errorDetails}`
            : undefined,
        },
        ...logs,
      ]);
      setNotificationRefreshVersion((version) => version + 1);

      // Clear form on success
      if (succeeded) {
        setEmergencyTitle("");
        setEmergencyMessage("");
        setEmergencyTargetAudience("all");
        setEmergencyChannel("Email");
        setEmergencyLanguage("en");
      }

      notify(finalMessage);
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "The emergency announcement could not be sent.";
      setNotificationLogs((logs) => [
        {
          id: eventId,
          eventId,
          recipient: `${targetAudience} audience`,
          channel,
          createdAt,
          status: "Failed",
          succeeded: false,
          errorMessage,
        },
        ...logs,
      ]);
      setNotificationRefreshVersion((version) => version + 1);
      notify(`Emergency announcement failed: ${errorMessage}`);
    } finally {
      setIsSendingEmergencyAnnouncement(false);
    }
  }


  const notificationBell = (
    <div ref={notificationPopoverRef} className={styles.notificationControl}>
            <button
              className={styles.bell}
              type="button"
              aria-label={
                isLoadingInbox
                  ? "Notifications, loading"
                  : notificationInboxError
                    ? "Notifications, inbox unavailable"
                    : `Notifications, ${unreadNotificationCount} unread in recent notifications`
              }
              aria-expanded={isNotificationsOpen}
              aria-controls="notification-popover"
              onClick={() => setIsNotificationsOpen((open) => !open)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4" />
              </svg>
              {unreadNotificationCount > 0 && (
                <span className={`${styles.bellBadge} ${styles.bellBadgeFailed}`} aria-hidden="true">
                  {unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}
                </span>
              )}
            </button>
            {isNotificationsOpen && (
              <section
                className={styles.notificationPopover}
                id="notification-popover"
                aria-label="Notifications"
              >
                <div className={styles.popoverHeading}>
                  <h2>Notifications</h2>
                  <button
                    className={styles.textButton}
                    type="button"
                    onClick={() => void markAllNotificationsRead()}
                    disabled={unreadNotificationCount === 0}
                  >
                    Mark all as read
                  </button>
                </div>
                <div className={styles.notificationTabs} role="tablist">
                  {(["All", "Unread"] as const).map((tab) => (
                    <button
                      className={
                        notificationTab === tab
                          ? styles.notificationTabActive
                          : styles.notificationTab
                      }
                      id={`notification-tab-${tab.toLowerCase()}`}
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={notificationTab === tab}
                      onClick={() => setNotificationTab(tab)}
                    >
                      {tab}
                      {tab === "Unread" && unreadNotificationCount > 0
                        ? ` (${unreadNotificationCount})`
                        : ""}
                    </button>
                  ))}
                </div>
                <div className={styles.inboxList} role="tabpanel">
                  {isLoadingInbox ? (
                    <p className={styles.note} role="status">
                      Loading notifications…
                    </p>
                  ) : notificationInboxError ? (
                    <p className={styles.notificationHistoryError} role="alert">
                      {notificationInboxError}
                    </p>
                  ) : visibleInboxNotifications.length === 0 ? (
                    <p className={styles.note}>
                      {notificationTab === "Unread"
                        ? "You are all caught up."
                        : "No notifications yet."}
                    </p>
                  ) : (
                    visibleInboxNotifications.map((notification) => (
                      <button
                        className={`${styles.inboxItem} ${
                          notification.isRead ? "" : styles.inboxItemUnread
                        }`}
                        type="button"
                        key={notification.id}
                        onClick={() => {
                          if (!notification.isRead) {
                            void markNotificationRead(notification.id);
                          }
                        }}
                      >
                        <span className={styles.inboxItemHeading}>
                          <strong>{notification.title}</strong>
                          {!notification.isRead && (
                            <span
                              className={styles.unreadDot}
                              aria-label="Unread"
                            />
                          )}
                        </span>
                        <span className={styles.inboxMessage}>
                          {notification.message}
                        </span>
                        <time dateTime={notification.createdAt}>
                          {new Date(notification.createdAt).toLocaleString()}
                        </time>
                      </button>
                    ))
                  )}
                </div>
                <div className={styles.popoverFooter}>
                  {notificationRoles.has(accountRole) && (
                    <p className={styles.note}>{notificationHistorySummary}</p>
                  )}
                  <a href="#notification-history" onClick={openNotificationHistory}>
                    View notification delivery history
                  </a>
                </div>
              </section>
            )}
    </div>
  );
  const notificationHistory = (
            <section
              className={styles.card}
              id="notification-history"
              aria-labelledby="notifications-title"
            >
              <div className={styles.cardHeading}>
                <h2 id="notifications-title">Notification delivery history</h2>
                <span className={`${styles.tag} ${styles.redTag}`}>
                  {failedNotificationCount} failed
                </span>
              </div>
              {notificationRoles.has(accountRole) ? (
                <>
                  <div className={styles.notificationTestTools}>
                    <h3>Staff test-send</h3>
                    <p className={styles.note}>
                      Test attempts only. Sandbox mode reports MockSent and
                      does not contact an email or SMS recipient.
                    </p>
                    <form
                      className={styles.notificationForm}
                      onSubmit={sendTestNotification}
                    >
                      <label>
                        Test recipient
                        <input
                          type={notificationChannel === "Email" ? "email" : "tel"}
                          required
                          value={notificationRecipient}
                          onChange={(event) =>
                            setNotificationRecipient(event.target.value)
                          }
                          placeholder={
                            notificationChannel === "Email"
                              ? "name@example.com"
                              : "+1 555 555 0100"
                          }
                          autoComplete="off"
                        />
                      </label>
                      <label>
                        Channel
                        <select
                          value={notificationChannel}
                          onChange={(event) =>
                            setNotificationChannel(
                              event.target.value === "Sms" ? "Sms" : "Email",
                            )
                          }
                        >
                          <option value="Email">Email</option>
                          <option value="Sms">SMS</option>
                        </select>
                      </label>
                      <button
                        className={`${styles.button} ${styles.primaryButton}`}
                        type="submit"
                        disabled={isSendingTestNotification}
                      >
                        {isSendingTestNotification
                          ? "Sending…"
                          : "Send Test Notification"}
                      </button>
                    </form>
                  </div>
                  {accountRole === "Admin" || accountRole === "Coordinator" ? (
                    <div className={styles.notificationTestTools}>
                      <h3>Emergency announcement</h3>
                      <p className={styles.note}>
                        Send a critical alert to users. Email/SMS delivery depends on provider configuration.
                      </p>
                      <form
                        className={styles.notificationForm}
                        onSubmit={sendEmergencyAnnouncement}
                      >
                        <label>
                          Announcement title
                          <input
                            type="text"
                            required
                            value={emergencyTitle}
                            onChange={(event) =>
                              setEmergencyTitle(event.target.value)
                            }
                            placeholder="Critical alert title"
                            maxLength={200}
                            autoComplete="off"
                          />
                        </label>
                        <label>
                          Message
                          <textarea
                            required
                            value={emergencyMessage}
                            onChange={(event) =>
                              setEmergencyMessage(event.target.value)
                            }
                            placeholder="Detailed emergency message"
                            maxLength={4000}
                            rows={4}
                          />
                          <small style={{ display: "block", marginTop: "0.25rem", color: "#666" }}>
                            Enter your message in the language selected below.
                          </small>
                        </label>
                        <label>
                          Target audience
                          <select
                            value={emergencyTargetAudience}
                            onChange={(event) =>
                              setEmergencyTargetAudience(
                                event.target.value as
                                  | "all"
                                  | "admin"
                                  | "coordinator"
                                  | "citizen"
                                  | "volunteer",
                              )
                            }
                          >
                            <option value="all">All users</option>
                            <option value="admin">Admins only</option>
                            <option value="coordinator">
                              Coordinators &amp; staff
                            </option>
                            <option value="citizen">Citizens only</option>
                            <option value="volunteer">Volunteers only</option>
                          </select>
                        </label>
                        <label>
                          Channel
                          <select
                            value={emergencyChannel}
                            onChange={(event) =>
                              setEmergencyChannel(
                                event.target.value === "Sms"
                                  ? "Sms"
                                  : ("Email" as NotificationChannel),
                              )
                            }
                          >
                            <option value="Email">Email</option>
                            <option value="Sms">SMS</option>
                          </select>
                        </label>
                        <label>
                          Language
                          <select
                            value={emergencyLanguage}
                            onChange={(event) =>
                              setEmergencyLanguage(event.target.value)
                            }
                          >
                            <option value="en">English</option>
                            <option value="si">Sinhala</option>
                            <option value="ta">Tamil</option>
                          </select>
                        </label>
                        <button
                          className={`${styles.button} ${styles.primaryButton}`}
                          type="submit"
                          disabled={
                            isSendingEmergencyAnnouncement ||
                            !emergencyTitle ||
                            !emergencyMessage
                          }
                        >
                          {isSendingEmergencyAnnouncement
                            ? "Sending…"
                            : "Send Emergency Announcement"}
                        </button>
                      </form>
                    </div>
                  ) : null}
                  {feedback && <p role="status" aria-live="polite">{feedback}</p>}
                  <h3 className={styles.notificationSubheading}>
                    Recent attempts
                  </h3>
                </>
              ) : (
                <p className={styles.note}>
                  Notification tests are available to authorized staff.
                </p>
              )}
              <div className={styles.logs}>
                {!notificationRoles.has(accountRole) ? (
                  <p className={styles.note}>
                    Notification history is available to authorized staff.
                  </p>
                ) : isLoadingNotificationHistory ? (
                  <p role="status">Loading notification history…</p>
                ) : (
                  <>
                    {notificationHistoryError ? (
                      <div className={styles.notificationHistoryError} role="alert">
                        <p>{notificationHistoryError}</p>
                        <button
                          className={styles.button}
                          type="button"
                          onClick={() =>
                            setNotificationRefreshVersion((version) => version + 1)
                          }
                        >
                          Retry
                        </button>
                      </div>
                    ) : notificationLogs.length === 0 ? (
                      <p className={styles.note}>
                        No notification attempts are recorded in recent history.
                      </p>
                    ) : null}
                    {notificationLogs.map((log) => (
                      <LogEntry key={log.id} entry={log} />
                    ))}
                  </>
                )}
              </div>
            </section>
  );
  return { notificationBell, notificationHistory };
}

function LogEntry({ entry }: { entry: NotificationLogEntry }) {
  const className = entry.succeeded
    ? entry.status === "MockSent"
      ? styles.logPending
      : entry.status === "PartialSuccess"
        ? styles.logWarning
        : styles.logSuccess
    : entry.status === "PartialSuccess"
      ? styles.logWarning
      : styles.logFailed;
  const timestamp = new Date(entry.createdAt).toLocaleString([], {
    dateStyle: "short",
    timeStyle: "short",
  });
  const details = [
    entry.eventId ? `Event ${entry.eventId}` : null,
    entry.correlationId ? `Correlation ${entry.correlationId}` : null,
    entry.attemptCount !== undefined
      ? `Attempts ${entry.attemptCount}`
      : null,
    entry.isDuplicate ? "Duplicate suppressed" : null,
    entry.errorCode ?? null,
    entry.errorMessage ?? null,
  ].filter((detail): detail is string => Boolean(detail));

  return (
    <div className={styles.logEntry}>
      <span className={styles.logIcon}>
        {entry.channel === "Sms" ? <MessageIcon /> : <MailIcon />}
      </span>
      <div>
        <b>Notification attempt</b>
        <small>
          {entry.channel === "Sms"
            ? "SMS"
            : entry.channel === "InApp"
              ? "In-app"
              : entry.channel === "Unknown"
                ? "Unknown channel"
                : "Email"}{" "}
          · {entry.recipient}
        </small>
        {details.map((detail) => (
          <small className={styles.notificationDetail} key={detail}>
            {detail}
          </small>
        ))}
      </div>
      <div className={styles.logResult}>
        <span className={`${styles.pill} ${className}`}>{entry.status}</span>
        <small>{timestamp}</small>
      </div>
    </div>
  );
}

function MessageIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /></svg>;
}

function MailIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>;
}
