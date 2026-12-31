import { useEffect, useState } from "react";
import { Bell, BellOff, Calendar, Trash2, X } from "lucide-react";
import { WEEKDAY_SHORT, getLocalDateKey, getScheduleDays } from "../utils/dates";

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

const EMPTY_FORM = {
  name: "",
  identity: "",
  twoMin: "",
  cue: "",
  scheduleDays: ALL_DAYS,
  reminderEnabled: true,
  reminderTime: "08:00",
  reminderMatchesSchedule: true,
  reminderDays: ALL_DAYS,
  reminderMessage: "",
};

function sameDaySet(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  const sa = [...new Set(a)].sort((x, y) => x - y).join(",");
  const sb = [...new Set(b)].sort((x, y) => x - y).join(",");
  return sa === sb;
}

export default function HabitModal({ open, initialHabit, onSave, onDelete, onClose }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    if (initialHabit) {
      const schedDays = getScheduleDays(initialHabit);
      const remDays =
        Array.isArray(initialHabit.reminderDays) && initialHabit.reminderDays.length > 0
          ? [...new Set(initialHabit.reminderDays)].sort((a, b) => a - b)
          : schedDays;
      const matches =
        typeof initialHabit.reminderMatchesSchedule === "boolean"
          ? initialHabit.reminderMatchesSchedule
          : sameDaySet(schedDays, remDays);

      setForm({
        name: initialHabit.name || "",
        identity: initialHabit.identity || "",
        twoMin: initialHabit.twoMin || "",
        cue: initialHabit.cue || "",
        scheduleDays: schedDays,
        reminderEnabled: Boolean(initialHabit.reminderEnabled),
        reminderTime: initialHabit.reminderTime || "08:00",
        reminderMatchesSchedule: matches,
        reminderDays: remDays,
        reminderMessage: initialHabit.reminderMessage || "",
      });
    } else {
      setForm(EMPTY_FORM);
    }
  }, [open, initialHabit]);

  if (!open) return null;

  const toggleScheduleDay = (dayIdx) => {
    setForm((prev) => {
      const exists = prev.scheduleDays.includes(dayIdx);
      // Keep at least 1 scheduled day selected
      if (exists && prev.scheduleDays.length === 1) return prev;
      const nextDays = exists
        ? prev.scheduleDays.filter((d) => d !== dayIdx)
        : [...prev.scheduleDays, dayIdx].sort((a, b) => a - b);
      return {
        ...prev,
        scheduleDays: nextDays,
        reminderDays: prev.reminderMatchesSchedule ? nextDays : prev.reminderDays,
      };
    });
  };

  const applySchedulePreset = (days) => {
    setForm((prev) => ({
      ...prev,
      scheduleDays: days,
      reminderDays: prev.reminderMatchesSchedule ? days : prev.reminderDays,
    }));
  };

  const toggleReminderDay = (dayIdx) => {
    setForm((prev) => {
      const exists = prev.reminderDays.includes(dayIdx);
      if (exists && prev.reminderDays.length === 1) return prev;
      const nextDays = exists
        ? prev.reminderDays.filter((d) => d !== dayIdx)
        : [...prev.reminderDays, dayIdx].sort((a, b) => a - b);
      return { ...prev, reminderDays: nextDays };
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanName = form.name.trim();
    if (!cleanName) return;

    const cleanTwoMin = form.twoMin.trim();
    const fallbackMessage = cleanTwoMin
      ? `Time for your 2-min version: ${cleanTwoMin}`
      : `Time for ${cleanName}`;

    const finalScheduleDays =
      form.scheduleDays.length > 0 ? form.scheduleDays : ALL_DAYS;
    const finalReminderDays = form.reminderMatchesSchedule
      ? finalScheduleDays
      : form.reminderDays.length > 0
        ? form.reminderDays
        : finalScheduleDays;

    onSave({
      ...(initialHabit || {}),
      id:
        initialHabit?.id ||
        (typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `habit-${Date.now()}`),
      name: cleanName,
      identity: form.identity.trim().replace(/^I am becoming\s+/i, ""),
      twoMin: cleanTwoMin,
      cue: form.cue.trim(),
      scheduleDays: finalScheduleDays,
      reminderEnabled: form.reminderEnabled,
      reminderTime: form.reminderTime || "08:00",
      reminderMatchesSchedule: form.reminderMatchesSchedule,
      reminderDays: finalReminderDays,
      reminderMessage: form.reminderMessage.trim() || fallbackMessage,
      completions: initialHabit?.completions || [],
      ...(initialHabit?.dayLogs ? { dayLogs: initialHabit.dayLogs } : {}),
      createdAt: initialHabit?.createdAt || getLocalDateKey(),
    });
    onClose();
  };

  const handleDeleteClick = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    onDelete(initialHabit.id);
    onClose();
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
        {/* Header */}
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-zinc-50">
              {initialHabit ? "Edit Habit" : "New Atomic Habit"}
            </h2>
            <p className="text-xs text-zinc-500">
              Start with who you want to become, then shrink it to 2 minutes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-zinc-400 hover:bg-white/[0.1] hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Identity */}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium uppercase tracking-wider text-[#F59E0B]">
              Identity — I am becoming...
            </span>
            <input
              type="text"
              value={form.identity}
              onChange={(e) => setForm({ ...form, identity: e.target.value })}
              placeholder="a lifelong reader"
              className="w-full rounded-xl border border-white/[0.09] bg-[#0F0F11] px-3.5 py-2.5 text-[15px] text-zinc-100 placeholder-zinc-600 focus:border-[#F59E0B]/70 focus:outline-none"
            />
          </label>

          {/* Action */}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Action *
            </span>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Read 20 pages"
              className="w-full rounded-xl border border-white/[0.09] bg-[#0F0F11] px-3.5 py-2.5 text-[15px] text-zinc-100 placeholder-zinc-600 focus:border-[#F59E0B]/70 focus:outline-none"
            />
          </label>

          {/* 2-minute version */}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              2-Minute Version
            </span>
            <input
              type="text"
              value={form.twoMin}
              onChange={(e) => setForm({ ...form, twoMin: e.target.value })}
              placeholder="Read one page before closing my eyes"
              className="w-full rounded-xl border border-white/[0.09] bg-[#0F0F11] px-3.5 py-2.5 text-[15px] text-zinc-100 placeholder-zinc-600 focus:border-[#F59E0B]/70 focus:outline-none"
            />
          </label>

          {/* Cue / Habit Stack */}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Cue (or stack after an existing habit)
            </span>
            <input
              type="text"
              value={form.cue}
              onChange={(e) => setForm({ ...form, cue: e.target.value })}
              placeholder="After I set my phone on the charger"
              className="w-full rounded-xl border border-white/[0.09] bg-[#0F0F11] px-3.5 py-2.5 text-[15px] text-zinc-100 placeholder-zinc-600 focus:border-[#F59E0B]/70 focus:outline-none"
            />
          </label>

          {/* Scheduled Days (Controls Missed & Never Miss Twice) */}
          <div className="space-y-2.5 rounded-2xl border border-white/[0.07] bg-[#0F0F11]/80 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#F59E0B]" />
                <span className="text-sm font-medium text-zinc-200">
                  Scheduled Days
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => applySchedulePreset(ALL_DAYS)}
                  className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-zinc-300 hover:bg-white/[0.12]"
                >
                  Daily
                </button>
                <button
                  type="button"
                  onClick={() => applySchedulePreset([1, 2, 3, 4, 5])}
                  className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-zinc-300 hover:bg-white/[0.12]"
                >
                  M-F
                </button>
                <button
                  type="button"
                  onClick={() => applySchedulePreset([1, 3, 5])}
                  className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-zinc-300 hover:bg-white/[0.12]"
                >
                  M/W/F
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAY_SHORT.map((label, idx) => {
                const active = form.scheduleDays.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => toggleScheduleDay(idx)}
                    className={[
                      "flex h-9 items-center justify-center rounded-xl text-xs font-semibold transition-colors",
                      active
                        ? "bg-[#F59E0B] text-[#0F0F11]"
                        : "bg-white/[0.06] text-zinc-400 hover:bg-white/[0.1]",
                    ].join(" ")}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-zinc-500">
              Unselected days are off-days and won&apos;t count as missed or break your streak.
            </p>
          </div>

          {/* Reminder section */}
          <div className="space-y-3 rounded-2xl border border-white/[0.07] bg-[#0F0F11]/80 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {form.reminderEnabled ? (
                  <Bell className="h-4 w-4 text-[#F59E0B]" />
                ) : (
                  <BellOff className="h-4 w-4 text-zinc-500" />
                )}
                <span className="text-sm font-medium text-zinc-200">
                  Push Reminder
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={form.reminderEnabled}
                onClick={() =>
                  setForm({ ...form, reminderEnabled: !form.reminderEnabled })
                }
                className={[
                  "relative h-7 w-12 rounded-full transition-colors",
                  form.reminderEnabled ? "bg-[#F59E0B]" : "bg-zinc-700",
                ].join(" ")}
              >
                <span
                  className={[
                    "absolute top-1 h-5 w-5 rounded-full bg-[#0F0F11] transition-transform",
                    form.reminderEnabled ? "left-6" : "left-1",
                  ].join(" ")}
                />
              </button>
            </div>

            {form.reminderEnabled && (
              <div className="space-y-3 pt-1">
                {/* Exact time */}
                <label className="flex items-center justify-between gap-3">
                  <span className="text-xs text-zinc-400">Time (HH:MM)</span>
                  <input
                    type="time"
                    value={form.reminderTime}
                    onChange={(e) =>
                      setForm({ ...form, reminderTime: e.target.value })
                    }
                    className="min-w-0 rounded-xl border border-white/[0.1] bg-[#17171A] px-3 py-1.5 text-sm font-medium text-zinc-100 focus:border-[#F59E0B]/70 focus:outline-none"
                  />
                </label>

                {/* Sync reminder days with scheduled days */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-400">Remind on</span>
                    <div className="inline-flex rounded-lg bg-white/[0.06] p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            reminderMatchesSchedule: true,
                            reminderDays: prev.scheduleDays,
                          }))
                        }
                        className={[
                          "rounded-md px-2 py-0.5 font-medium transition-colors",
                          form.reminderMatchesSchedule
                            ? "bg-[#232329] text-zinc-100"
                            : "text-zinc-400",
                        ].join(" ")}
                      >
                        Same as schedule
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            reminderMatchesSchedule: false,
                          }))
                        }
                        className={[
                          "rounded-md px-2 py-0.5 font-medium transition-colors",
                          !form.reminderMatchesSchedule
                            ? "bg-[#232329] text-zinc-100"
                            : "text-zinc-400",
                        ].join(" ")}
                      >
                        Custom
                      </button>
                    </div>
                  </div>

                  {!form.reminderMatchesSchedule && (
                    <div className="grid grid-cols-7 gap-1.5">
                      {WEEKDAY_SHORT.map((label, idx) => {
                        const active = form.reminderDays.includes(idx);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => toggleReminderDay(idx)}
                            className={[
                              "flex h-9 items-center justify-center rounded-xl text-xs font-semibold transition-colors",
                              active
                                ? "bg-[#F59E0B] text-[#0F0F11]"
                                : "bg-white/[0.06] text-zinc-400 hover:bg-white/[0.1]",
                            ].join(" ")}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Custom message */}
                <label className="block space-y-1">
                  <span className="text-xs text-zinc-400">
                    Notification Message
                  </span>
                  <input
                    type="text"
                    value={form.reminderMessage}
                    onChange={(e) =>
                      setForm({ ...form, reminderMessage: e.target.value })
                    }
                    placeholder="Time for your 2-minute read"
                    className="w-full rounded-xl border border-white/[0.09] bg-[#17171A] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-[#F59E0B]/70 focus:outline-none"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-2">
            {initialHabit && (
              <button
                type="button"
                onClick={handleDeleteClick}
                className={[
                  "inline-flex h-12 items-center justify-center gap-1.5 rounded-xl border px-4 text-sm font-medium transition-colors",
                  confirmDelete
                    ? "border-red-500/60 bg-red-500/20 text-red-300"
                    : "border-white/[0.08] bg-white/[0.04] text-zinc-400 hover:text-red-400",
                ].join(" ")}
              >
                <Trash2 className="h-4 w-4" />
                {confirmDelete ? "Confirm" : "Delete"}
              </button>
            )}
            <button
              type="submit"
              className="h-12 flex-1 rounded-xl bg-[#F59E0B] text-sm font-semibold text-[#0F0F11] transition-transform active:scale-[0.98]"
            >
              {initialHabit ? "Save Changes" : "Create Habit"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
