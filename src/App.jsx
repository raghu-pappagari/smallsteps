import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, RotateCcw, Settings } from "lucide-react";
import HabitCard from "./components/HabitCard";
import HabitModal from "./components/HabitModal";
import HeatmapModal from "./components/HeatmapModal";
import SettingsModal, {
  DEFAULT_VAPID_PUBLIC_KEY,
  DEFAULT_WORKER_URL,
  syncSchedulesWithWorker,
} from "./components/SettingsModal";
import {
  applyDayStatus,
  formatReadableDate,
  getBrowserTimezone,
  getDayStatus,
  getLastNDays,
  getLocalDateKey,
  isCompletedStatus,
  isScheduledDay,
  shiftDateKey,
} from "./utils/dates";

const HABITS_KEY = "atoms_habits_v1";
const INIT_KEY = "atoms_initialized_v1";
const SETTINGS_KEY = "atoms_settings_v1";

function buildStarterHabits() {
  const today = getLocalDateKey();
  const d = (offset) => shiftDateKey(today, offset);
  return [
    {
      id: "starter-read",
      name: "Read 20 pages",
      identity: "a lifelong reader",
      twoMin: "Read one page",
      cue: "After I put my phone on the charger",
      scheduleDays: [0, 1, 2, 3, 4, 5, 6],
      reminderEnabled: true,
      reminderTime: "21:30",
      reminderMatchesSchedule: true,
      reminderDays: [0, 1, 2, 3, 4, 5, 6],
      reminderMessage: "Time for your 2-minute read",
      dayLogs: {
        [d(-6)]: "full",
        [d(-5)]: "full",
        [d(-4)]: "mini",
        [d(-3)]: "full",
        [d(-2)]: "full",
      },
      completions: [d(-6), d(-5), d(-4), d(-3), d(-2)],
      createdAt: d(-14),
    },
    {
      id: "starter-strength",
      name: "Strength & mobility",
      identity: "someone who never skips the floor",
      twoMin: "5 slow pull-ups or dead hang",
      cue: "After morning water",
      scheduleDays: [1, 3, 5], // Mon / Wed / Fri
      reminderEnabled: false,
      reminderTime: "07:00",
      reminderMatchesSchedule: true,
      reminderDays: [1, 3, 5],
      reminderMessage: "Just grab the bar for 2 minutes",
      dayLogs: {
        [d(-5)]: "full",
        [d(-2)]: "mini",
      },
      completions: [d(-5), d(-2)],
      createdAt: d(-14),
    },
  ];
}

function loadInitialHabits() {
  try {
    const raw = localStorage.getItem(HABITS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
    if (!localStorage.getItem(INIT_KEY)) {
      const starters = buildStarterHabits();
      localStorage.setItem(INIT_KEY, "1");
      localStorage.setItem(HABITS_KEY, JSON.stringify(starters));
      return starters;
    }
  } catch {
    // Fallback below
  }
  return [];
}

function loadInitialSettings() {
  const defaults = {
    workerUrl: DEFAULT_WORKER_URL,
    vapidPublicKey: DEFAULT_VAPID_PUBLIC_KEY,
    timezone: getBrowserTimezone(),
    pushEnabled: false,
    lastSyncedAt: null,
  };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...defaults, ...JSON.parse(raw) };
  } catch {
    // Ignore parse error
  }
  return defaults;
}

export default function App() {
  const [todayKey, setTodayKey] = useState(() => getLocalDateKey());
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateKey());
  const [habits, setHabits] = useState(loadInitialHabits);
  const [settings, setSettings] = useState(loadInitialSettings);

  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState(null);
  const [heatmapHabitId, setHeatmapHabitId] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const syncTimerRef = useRef(null);

  // Register Service Worker early
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  // Keep todayKey fresh when returning to the app after midnight
  useEffect(() => {
    const refreshDate = () => {
      const next = getLocalDateKey();
      setTodayKey((prev) => {
        if (prev !== next) {
          setSelectedDate((sel) => (sel === prev ? next : sel));
          return next;
        }
        return prev;
      });
    };
    document.addEventListener("visibilitychange", refreshDate);
    window.addEventListener("focus", refreshDate);
    return () => {
      document.removeEventListener("visibilitychange", refreshDate);
      window.removeEventListener("focus", refreshDate);
    };
  }, []);

  // Persist habits & settings
  useEffect(() => {
    localStorage.setItem(HABITS_KEY, JSON.stringify(habits));
  }, [habits]);

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  // Silent debounced sync to Cloudflare Worker whenever schedules change
  const scheduleKey = useMemo(
    () =>
      JSON.stringify(
        habits.map((h) => [
          h.id,
          h.name,
          h.twoMin,
          h.reminderEnabled,
          h.reminderTime,
          h.reminderDays,
          h.reminderMessage,
        ])
      ),
    [habits]
  );

  useEffect(() => {
    if (!settings.pushEnabled || !settings.workerUrl) return;
    if (!("serviceWorker" in navigator)) return;

    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(async () => {
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (!sub) return;
        await syncSchedulesWithWorker({
          workerUrl: settings.workerUrl,
          habits,
          timezone: settings.timezone,
          subscription: sub,
        });
        setSettings((prev) => ({
          ...prev,
          lastSyncedAt: new Date().toISOString(),
        }));
      } catch {
        // Silent retry happens on next edit or manual Sync
      }
    }, 900);

    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [scheduleKey, settings.pushEnabled, settings.workerUrl, settings.timezone]);

  const weekDays = useMemo(() => getLastNDays(7, todayKey), [todayKey]);

  const daySummary = useMemo(() => {
    const due = habits.filter((h) => isScheduledDay(h, selectedDate));
    let full = 0;
    let mini = 0;
    let skip = 0;
    let bonusDone = 0;

    for (const h of habits) {
      const st = getDayStatus(h, selectedDate);
      const scheduled = isScheduledDay(h, selectedDate);
      if (scheduled) {
        if (st === "full") full += 1;
        else if (st === "mini") mini += 1;
        else if (st === "skip") skip += 1;
      } else if (isCompletedStatus(st)) {
        bonusDone += 1;
      }
    }

    return {
      dueCount: due.length,
      doneCount: full + mini,
      full,
      mini,
      skip,
      bonusDone,
    };
  }, [habits, selectedDate]);

  const heatmapHabit = useMemo(
    () => habits.find((h) => h.id === heatmapHabitId) || null,
    [habits, heatmapHabitId]
  );

  const handleSetDayStatus = (habitId, dateKey, status) => {
    setHabits((prev) =>
      prev.map((h) => (h.id === habitId ? applyDayStatus(h, dateKey, status) : h))
    );
  };

  const handleSaveHabit = (saved) => {
    setHabits((prev) => {
      const exists = prev.some((h) => h.id === saved.id);
      if (exists) {
        return prev.map((h) => (h.id === saved.id ? saved : h));
      }
      return [...prev, saved];
    });
  };

  const handleDeleteHabit = (id) => {
    setHabits((prev) => prev.filter((h) => h.id !== id));
    if (heatmapHabitId === id) setHeatmapHabitId(null);
  };

  const handleUpdateSettings = (patch) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleImportHabits = (imported) => {
    localStorage.setItem(INIT_KEY, "1");
    setHabits(imported);
  };

  const isViewingPast = selectedDate !== todayKey;

  return (
    <div className="min-h-dvh bg-[#0F0F11] text-zinc-100">
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 pt-[calc(env(safe-area-inset-top)+0.9rem)] pb-[calc(env(safe-area-inset-bottom)+6rem)]">
        {/* Header */}
        <header className="mb-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#F59E0B] shadow-[0_0_10px_rgba(245,158,11,0.8)]" />
              <h1 className="text-2xl font-bold tracking-tight text-zinc-50">
                SmallSteps
              </h1>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500">
              {daySummary.doneCount} of {daySummary.dueCount} scheduled done
              {isViewingPast ? ` · ${formatReadableDate(selectedDate)}` : ""}
              {daySummary.mini > 0 ? ` · ${daySummary.mini} 2-min` : ""}
              {daySummary.skip > 0 ? ` · ${daySummary.skip} rest` : ""}
              {daySummary.bonusDone > 0 ? ` · +${daySummary.bonusDone} bonus` : ""}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open Settings"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.08] bg-[#17171A] text-zinc-300 transition-colors hover:border-white/[0.16] active:scale-95"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingHabit(null);
                setHabitModalOpen(true);
              }}
              aria-label="Add Habit"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F59E0B] text-[#0F0F11] shadow-[0_0_16px_rgba(245,158,11,0.3)] transition-transform active:scale-95"
            >
              <Plus className="h-5 w-5" strokeWidth={2.5} />
            </button>
          </div>
        </header>

        {/* Schedule-Aware Horizontal 7-Day Strip */}
        <nav
          aria-label="Past 7 days"
          className="mb-4 grid grid-cols-7 gap-1.5 rounded-2xl border border-white/[0.06] bg-[#151518] p-1.5"
        >
          {weekDays.map((day) => {
            const active = day.key === selectedDate;
            const dueHabits = habits.filter((h) => isScheduledDay(h, day.key));
            const doneCount = dueHabits.filter((h) =>
              isCompletedStatus(getDayStatus(h, day.key))
            ).length;
            const resolvedCount = dueHabits.filter((h) => {
              const st = getDayStatus(h, day.key);
              return isCompletedStatus(st) || st === "skip";
            }).length;

            const allResolved = dueHabits.length > 0 && resolvedCount === dueHabits.length;
            const allSkipped = allResolved && doneCount === 0;
            const someDone = doneCount > 0 && !allResolved;

            let dotClass = active ? "bg-[#0F0F11]/20" : "bg-white/[0.08]";
            if (allResolved && !allSkipped) {
              dotClass = active ? "bg-[#0F0F11]" : "bg-[#F59E0B]";
            } else if (allSkipped) {
              dotClass = active ? "bg-[#0F0F11]/45" : "bg-sky-300/70";
            } else if (someDone) {
              dotClass = active ? "bg-[#0F0F11]/55" : "bg-[#F59E0B]/45";
            }

            return (
              <button
                key={day.key}
                type="button"
                onClick={() => setSelectedDate(day.key)}
                className={[
                  "flex flex-col items-center gap-1 rounded-xl py-2 transition-all active:scale-95",
                  active
                    ? "bg-[#F59E0B] text-[#0F0F11] shadow-[0_0_14px_rgba(245,158,11,0.28)]"
                    : "text-zinc-400 hover:bg-white/[0.05]",
                ].join(" ")}
              >
                <span
                  className={[
                    "text-[10px] font-semibold uppercase tracking-wide",
                    active ? "text-[#0F0F11]/75" : "text-zinc-500",
                  ].join(" ")}
                >
                  {day.dayLabel}
                </span>
                <span className="text-sm font-bold leading-none">
                  {day.dayNum}
                </span>
                <span className={`h-1.5 w-1.5 rounded-full transition-colors ${dotClass}`} />
              </button>
            );
          })}
        </nav>

        {/* Past-day context strip */}
        {isViewingPast && (
          <div className="mb-3 flex items-center justify-between rounded-xl border border-[#F59E0B]/25 bg-[#F59E0B]/10 px-3 py-2 text-xs text-amber-100">
            <span>Logging {formatReadableDate(selectedDate)}</span>
            <button
              type="button"
              onClick={() => setSelectedDate(todayKey)}
              className="inline-flex items-center gap-1 font-semibold text-[#FBBF24]"
            >
              <RotateCcw className="h-3 w-3" />
              Today
            </button>
          </div>
        )}

        {/* Habit Cards */}
        <main className="flex-1 space-y-3">
          {habits.length === 0 ? (
            <div className="mt-10 rounded-3xl border border-dashed border-white/[0.1] bg-[#141417]/60 px-6 py-12 text-center">
              <div className="mx-auto mb-3 h-8 w-8 rounded-full border-2 border-[#F59E0B]/60 bg-[#F59E0B]/10" />
              <p className="text-base font-medium text-zinc-200">
                No habits yet
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Start ridiculously small. Tap + to create your first identity
                habit.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingHabit(null);
                  setHabitModalOpen(true);
                }}
                className="mt-5 rounded-xl bg-[#F59E0B] px-5 py-2.5 text-sm font-semibold text-[#0F0F11]"
              >
                Add First Habit
              </button>
            </div>
          ) : (
            habits.map((habit) => (
              <HabitCard
                key={habit.id}
                habit={habit}
                selectedDate={selectedDate}
                todayKey={todayKey}
                onSetDayStatus={handleSetDayStatus}
                onOpenHeatmap={(h) => setHeatmapHabitId(h.id)}
              />
            ))
          )}
        </main>
      </div>

      {/* Modals */}
      <HabitModal
        open={habitModalOpen}
        initialHabit={editingHabit}
        onSave={handleSaveHabit}
        onDelete={handleDeleteHabit}
        onClose={() => setHabitModalOpen(false)}
      />

      <HeatmapModal
        habit={heatmapHabit}
        todayKey={todayKey}
        onSetDayStatus={handleSetDayStatus}
        onEdit={(h) => {
          setHeatmapHabitId(null);
          setEditingHabit(h);
          setHabitModalOpen(true);
        }}
        onClose={() => setHeatmapHabitId(null)}
      />

      <SettingsModal
        open={settingsOpen}
        habits={habits}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onImportHabits={handleImportHabits}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
