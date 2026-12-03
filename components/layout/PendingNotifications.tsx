"use client";

import { Bell, CheckCircle2, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  isVoiceDraftOverdue,
  OPEN_VOICE_CAPTURE_EVENT,
  readVoiceDrafts,
  VOICE_DRAFTS_EVENT,
  type VoiceDraft,
  writeVoiceDrafts,
  getLocalDateKey,
} from "@/lib/finance/voiceDrafts";

function formatDraftDate(value: string) {
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

export function PendingNotifications() {
  const [drafts, setDrafts] = useState<VoiceDraft[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | null>(() =>
    typeof window !== "undefined" && "Notification" in window
      ? window.Notification.permission
      : null,
  );

  useEffect(() => {
    const refreshDrafts = () => setDrafts(readVoiceDrafts());
    refreshDrafts();
    window.addEventListener(VOICE_DRAFTS_EVENT, refreshDrafts);
    window.addEventListener("storage", refreshDrafts);

    return () => {
      window.removeEventListener(VOICE_DRAFTS_EVENT, refreshDrafts);
      window.removeEventListener("storage", refreshDrafts);
    };
  }, []);

  const overdueDrafts = useMemo(
    () => drafts.filter((draft) => isVoiceDraftOverdue(draft)),
    [drafts],
  );

  useEffect(() => {
    if (
      notificationPermission !== "granted" ||
      overdueDrafts.length === 0 ||
      typeof window === "undefined"
    ) {
      return;
    }

    const notificationKey = `moneyflow-pending-notification:${getLocalDateKey()}:${overdueDrafts.map((draft) => draft.id).join(",")}`;

    if (window.localStorage.getItem("moneyflow-last-pending-notification") === notificationKey) {
      return;
    }

    new Notification("MoneyFlow ARSA", {
      body: `Tienes ${overdueDrafts.length} gasto${overdueDrafts.length === 1 ? "" : "s"} pendiente${overdueDrafts.length === 1 ? "" : "s"} de revisar.`,
      icon: "/icons/icon-192.png",
      tag: "moneyflow-pending-expenses",
    });
    window.localStorage.setItem("moneyflow-last-pending-notification", notificationKey);
  }, [notificationPermission, overdueDrafts]);

  async function enableNotifications() {
    if (!("Notification" in window)) {
      return;
    }

    const permission = await window.Notification.requestPermission();
    setNotificationPermission(permission);
  }

  function removeDraft(id: string) {
    writeVoiceDrafts(drafts.filter((draft) => draft.id !== id));
  }

  function openCapture() {
    setIsOpen(false);
    window.dispatchEvent(new CustomEvent(OPEN_VOICE_CAPTURE_EVENT));
  }

  return (
    <div className="relative">
      <button
        aria-expanded={isOpen}
        aria-label={
          drafts.length > 0
            ? `${drafts.length} gastos pendientes`
            : "Notificaciones"
        }
        className="relative flex size-10 items-center justify-center rounded-full border border-border-soft bg-white text-slate-600 shadow-sm transition hover:border-brand/40 hover:text-brand"
        onClick={() => setIsOpen((open) => !open)}
        type="button"
      >
        <Bell aria-hidden="true" size={18} />
        {drafts.length > 0 ? (
          <span className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-5 text-white">
            {drafts.length > 9 ? "9+" : drafts.length}
          </span>
        ) : null}
      </button>

      {isOpen ? (
        <div className="fixed left-3 right-3 top-[calc(4.5rem+env(safe-area-inset-top))] z-50 max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-lg border border-border-soft bg-white shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-[min(360px,calc(100vw-2rem))] sm:max-h-none sm:overflow-hidden">
          <div className="flex items-start justify-between gap-3 border-b border-border-soft px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-slate-950">Pendientes</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Gastos guardados para revisar después.
              </p>
            </div>
            {overdueDrafts.length > 0 ? (
              <span className="rounded-full bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-900">
                {overdueDrafts.length} atrasado{overdueDrafts.length === 1 ? "" : "s"}
              </span>
            ) : null}
          </div>

          {notificationPermission === "default" ? (
            <div className="border-b border-border-soft bg-teal-50 px-4 py-3">
              <p className="text-xs leading-5 text-teal-900">
                Activa los avisos para recordar los gastos pendientes cuando vuelvas a abrir la app.
              </p>
              <button
                className="mt-2 text-xs font-semibold text-brand hover:text-brand-strong"
                onClick={enableNotifications}
                type="button"
              >
                Activar avisos
              </button>
            </div>
          ) : null}

          {drafts.length === 0 ? (
            <div className="px-4 py-6 text-center">
              <CheckCircle2 className="mx-auto text-teal-600" size={24} />
              <p className="mt-2 text-sm font-medium text-slate-700">
                No tienes gastos pendientes.
              </p>
            </div>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto p-2">
              {drafts.map((draft) => (
                <div
                  className="flex items-center gap-2 rounded-md bg-surface-muted px-3 py-2"
                  key={draft.id}
                >
                  <button
                    className="min-w-0 flex-1 text-left"
                    onClick={openCapture}
                    type="button"
                  >
                    <span className="block truncate text-sm font-semibold text-slate-900">
                      {draft.label || draft.text}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      {draft.amount !== null
                        ? `${draft.amount.toFixed(2).replace(".", ",")} € · `
                        : "Importe pendiente · "}
                      {formatDraftDate(draft.date)}
                    </span>
                  </button>
                  <button
                    aria-label={`Eliminar pendiente ${draft.label || draft.text}`}
                    className="flex size-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                    onClick={() => removeDraft(draft.id)}
                    type="button"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {drafts.length > 0 ? (
            <div className="border-t border-border-soft p-3">
              <button
                className="w-full rounded-md bg-brand px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"
                onClick={openCapture}
                type="button"
              >
                Revisar pendientes por voz
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
