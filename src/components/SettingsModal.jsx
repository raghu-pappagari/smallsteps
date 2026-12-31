import { useRef, useState } from "react";
import {
  BellRing,
  CheckCircle2,
  Download,
  RefreshCw,
  Send,
  Upload,
  X,
} from "lucide-react";
import { getBrowserTimezone, getLocalDateKey } from "../utils/dates";

export const DEFAULT_WORKER_URL =
  import.meta.env.VITE_WORKER_URL ||
  "";

export const DEFAULT_VAPID_PUBLIC_KEY =
  import.meta.env.VITE_VAPID_PUBLIC_KEY || "";

export function getOrCreateDeviceId() {
  const existing = localStorage.getItem("atoms_device_id");
  if (existing) return existing;
  const id =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  localStorage.setItem("atoms_device_id", id);
  return id;
}

function urlBase64ToUint8Array(base64String) {
  const clean = String(base64String).trim();
  const padding = "=".repeat((4 - (clean.length % 4)) % 4);
  const base64 = (clean + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function syncSchedulesWithWorker({
  workerUrl,
  habits,
  timezone,
  subscription,
}) {
  const cleanUrl = String(workerUrl || "").trim().replace(/\/+$/, "");
  if (!cleanUrl) throw new Error("Missing Cloudflare Worker URL.");

  const leanHabits = habits.map((h) => ({
    id: h.id,
    name: h.name,
    twoMin: h.twoMin || "",
    reminderEnabled: Boolean(h.reminderEnabled),
    reminderTime: h.reminderTime || "08:00",
    reminderDays: Array.isArray(h.reminderDays)
      ? h.reminderDays
      : [0, 1, 2, 3, 4, 5, 6],
    reminderMessage: h.reminderMessage || "",
  }));

  const res = await fetch(`${cleanUrl}/api/sync`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      deviceId: getOrCreateDeviceId(),
      subscription: typeof subscription.toJSON === "function"
        ? subscription.toJSON()
        : subscription,
      habits: leanHabits,
      timezone: timezone || getBrowserTimezone(),
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Sync failed (${res.status}): ${errText}`);
  }

  return res.json();
}

export default function SettingsModal({
  open,
  habits,
  settings,
  onUpdateSettings,
  onImportHabits,
  onClose,
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null); // { type: 'ok' | 'err' | 'info', text: string }
  const fileInputRef = useRef(null);

  if (!open) return null;

  const isStandalone =
    typeof window !== "undefined" &&
    (window.navigator.standalone === true ||
      window.matchMedia?.("(display-mode: standalone)").matches);

  const isIOS =
    typeof navigator !== "undefined" &&
    /iPad|iPhone|iPod/.test(navigator.userAgent);

  const supportsPush =
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;

  const handleEnablePush = async () => {
    setStatus(null);
    const workerUrl = settings.workerUrl.trim().replace(/\/+$/, "");
    const vapidKey = settings.vapidPublicKey.trim();

    if (!workerUrl) {
      setStatus({ type: "err", text: "Enter your Cloudflare Worker URL first." });
      return;
    }
    if (!vapidKey) {
      setStatus({
        type: "err",
        text: "Paste your VAPID Public Key from Step 2 first.",
      });
      return;
    }
    if (isIOS && !isStandalone) {
      setStatus({
        type: "info",
        text: "On iPhone, tap Share → Add to Home Screen first, then open SmallSteps from your Home Screen to enable push alerts.",
      });
      return;
    }
    if (!supportsPush) {
      setStatus({
        type: "err",
        text: "This browser does not support Web Push notifications.",
      });
      return;
    }

    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus({
          type: "err",
          text: "Notification permission denied. Enable it in iPhone Settings → Notifications → SmallSteps.",
        });
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidKey),
        });
      }

      const result = await syncSchedulesWithWorker({
        workerUrl,
        habits,
        timezone: settings.timezone,
        subscription,
      });

      onUpdateSettings({
        pushEnabled: true,
        lastSyncedAt: new Date().toISOString(),
      });

      setStatus({
        type: "ok",
        text: `Connected! Synced ${result.count} habit schedule${result.count === 1 ? "" : "s"} (${settings.timezone}).`,
      });
    } catch (err) {
      setStatus({
        type: "err",
        text: err.message || "Could not enable push notifications.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTestPush = async () => {
    setStatus(null);
    const workerUrl = settings.workerUrl.trim().replace(/\/+$/, "");
    if (!workerUrl) {
      setStatus({ type: "err", text: "Enter your Cloudflare Worker URL first." });
      return;
    }
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        setStatus({
          type: "err",
          text: "Tap 'Enable Push Notifications' first to register this device.",
        });
        return;
      }

      const res = await fetch(`${workerUrl}/api/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription: subscription.toJSON(),
        }),
      });
      const data = await res.json();
      if (data.ok) {
        setStatus({
          type: "ok",
          text: "Test alert sent! Check your notifications in a second.",
        });
      } else {
        setStatus({
          type: "err",
          text: `Push server returned ${data.status}${data.detail ? `: ${data.detail}` : ""}`,
        });
      }
    } catch (err) {
      setStatus({
        type: "err",
        text: err.message || "Failed to send test notification.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExport = () => {
    const payload = {
      app: "smallsteps",
      version: 1,
      exportedAt: new Date().toISOString(),
      habits,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `smallsteps-backup-${getLocalDateKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatus({ type: "ok", text: `Exported ${habits.length} habits to JSON.` });
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : parsed?.habits;
      if (!Array.isArray(list)) {
        throw new Error("Invalid backup file format.");
      }
      const valid = list.filter((h) => h && typeof h.name === "string" && h.id);
      if (valid.length === 0) {
        throw new Error("No valid habits found in backup.");
      }
      onImportHabits(valid);
      setStatus({
        type: "ok",
        text: `Restored ${valid.length} habit${valid.length === 1 ? "" : "s"} from backup.`,
      });
    } catch (err) {
      setStatus({
        type: "err",
        text: err.message || "Could not read backup JSON.",
      });
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/[0.08] bg-[#141417] px-5 pt-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-zinc-50">Settings</h2>
            <p className="text-xs text-zinc-500">
              Web Push reminders & local JSON backup
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-zinc-400 hover:bg-white/[0.12]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Status feedback banner */}
        {status && (
          <div
            className={[
              "mb-4 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed",
              status.type === "ok"
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
                : status.type === "info"
                  ? "border-[#F59E0B]/40 bg-[#F59E0B]/10 text-amber-100"
                  : "border-red-500/40 bg-red-500/10 text-red-200",
            ].join(" ")}
          >
            {status.text}
          </div>
        )}

        {/* iOS Push Notifications Card */}
        <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-[#0F0F11] p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-[#F59E0B]" />
              <h3 className="text-sm font-semibold text-zinc-100">
                iOS Web Push
              </h3>
            </div>
            {settings.pushEnabled && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
                <CheckCircle2 className="h-3 w-3" />
                Active
              </span>
            )}
          </div>

          {isIOS && !isStandalone && (
            <p className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 p-2.5 text-[11px] leading-relaxed text-amber-100/90">
              Add SmallSteps to your Home Screen first (Safari Share → Add to Home
              Screen) and open it from the icon to register iOS push alerts.
            </p>
          )}

          <label className="block space-y-1">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Cloudflare Worker URL
            </span>
            <input
              type="url"
              value={settings.workerUrl}
              onChange={(e) => onUpdateSettings({ workerUrl: e.target.value })}
              placeholder="https://smallsteps-push-worker.your-subdomain.workers.dev"
              className="w-full rounded-xl border border-white/[0.09] bg-[#17171A] px-3 py-2 text-xs text-zinc-100 placeholder-zinc-600 focus:border-[#F59E0B]/70 focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              VAPID Public Key
            </span>
            <input
              type="text"
              value={settings.vapidPublicKey}
              onChange={(e) =>
                onUpdateSettings({ vapidPublicKey: e.target.value })
              }
              placeholder="Paste public key from `npx web-push generate-vapid-keys`"
              className="w-full rounded-xl border border-white/[0.09] bg-[#17171A] px-3 py-2 font-mono text-[11px] text-zinc-100 placeholder-zinc-600 focus:border-[#F59E0B]/70 focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Timezone
            </span>
            <input
              type="text"
              value={settings.timezone}
              onChange={(e) => onUpdateSettings({ timezone: e.target.value })}
              className="w-full rounded-xl border border-white/[0.09] bg-[#17171A] px-3 py-2 text-xs text-zinc-200 focus:border-[#F59E0B]/70 focus:outline-none"
            />
          </label>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={handleEnablePush}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-3 text-xs font-semibold text-[#0F0F11] transition-opacity disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
              {settings.pushEnabled
                ? "Sync Schedules"
                : "Enable Push Notifications"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleTestPush}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#17171A] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.2] disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5 text-[#F59E0B]" />
              Test
            </button>
          </div>

          {settings.lastSyncedAt && (
            <p className="text-[10px] text-zinc-500">
              Last synced: {new Date(settings.lastSyncedAt).toLocaleString()}
            </p>
          )}
        </section>

        {/* JSON Export / Import */}
        <section className="mt-4 space-y-3 rounded-2xl border border-white/[0.07] bg-[#0F0F11] p-4">
          <h3 className="text-sm font-semibold text-zinc-100">
            Backup & Restore
          </h3>
          <p className="text-xs text-zinc-400">
            Your completion history lives solely in this device&apos;s local
            storage. Save a JSON snapshot occasionally.
          </p>
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-[#17171A] text-xs font-medium text-zinc-100 hover:border-white/[0.2]"
            >
              <Download className="h-3.5 w-3.5 text-[#F59E0B]" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-[#17171A] text-xs font-medium text-zinc-100 hover:border-white/[0.2]"
            >
              <Upload className="h-3.5 w-3.5 text-[#F59E0B]" />
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </section>
      </div>
    </div>
  );
}
