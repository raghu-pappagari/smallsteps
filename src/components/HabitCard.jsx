import {
  AlertTriangle,
  Bell,
  Calendar,
  Flame,
  Pause,
  Sparkles,
  Zap,
} from "lucide-react";
import AtomButton from "./AtomButton";
import { playAtomComplete, unlockAudio } from "../utils/audio";
import {
  computeHabitStats,
  formatScheduleLabel,
  formatTime12h,
  getDayStatus,
  getScheduleDays,
  isCompletedStatus,
  isScheduledDay,
} from "../utils/dates";

export default function HabitCard({
  habit,
  selectedDate,
  todayKey,
  onSetDayStatus,
  onOpenHeatmap,
}) {
  const status = getDayStatus(habit, selectedDate);
  const isDone = isCompletedStatus(status);
  const isSkip = status === "skip";
  const isScheduled = isScheduledDay(habit, selectedDate);
  const scheduleDays = getScheduleDays(habit);
  const stats = computeHabitStats(habit, todayKey);
  const isViewingToday = selectedDate === todayKey;

  const handleQuickMini = (e) => {
    e.stopPropagation();
    unlockAudio();
    if (status === "mini") {
      onSetDayStatus(habit.id, selectedDate, null);
    } else {
      playAtomComplete();
      onSetDayStatus(habit.id, selectedDate, "mini");
    }
  };

  const handleQuickSkip = (e) => {
    e.stopPropagation();
    onSetDayStatus(habit.id, selectedDate, status === "skip" ? null : "skip");
  };

  let buttonCaption = "Hold";
  if (status === "full") buttonCaption = "Tap undo";
  else if (status === "mini") buttonCaption = "Hold full";
  else if (status === "skip") buttonCaption = "Rest day";

  const cardTone =
    status === "full"
      ? "border-[#F59E0B]/30 bg-[#17171A] shadow-[0_0_0_1px_rgba(245,158,11,0.08)]"
      : status === "mini"
        ? "border-[#F59E0B]/25 bg-[#171614]"
        : status === "skip"
          ? "border-sky-400/20 bg-[#14171A]"
          : stats.neverMissTwice && isViewingToday
            ? "border-[#F59E0B]/45 bg-[#191614]"
            : !isScheduled
              ? "border-white/[0.05] bg-[#141417]"
              : "border-white/[0.07] bg-[#17171A] hover:border-white/[0.14]";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpenHeatmap(habit)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenHeatmap(habit);
        }
      }}
      className={[
        "group relative flex items-center gap-3.5 rounded-2xl border p-4 transition-all duration-200 active:scale-[0.99]",
        cardTone,
      ].join(" ")}
    >
      {/* Left Content */}
      <div className="min-w-0 flex-1 space-y-1.5">
        {/* Identity line */}
        {habit.identity && (
          <p className="truncate text-[11px] font-medium uppercase tracking-[0.06em] text-[#F59E0B]/85">
            I am becoming {habit.identity}
          </p>
        )}

        {/* Action Title */}
        <h3
          className={[
            "truncate text-[17px] font-semibold tracking-tight transition-colors",
            isDone
              ? "text-zinc-300"
              : isSkip || !isScheduled
                ? "text-zinc-400"
                : "text-zinc-50",
          ].join(" ")}
        >
          {habit.name}
        </h3>

        {/* Cue or 2-minute version */}
        {(habit.cue || habit.twoMin) && (
          <p className="line-clamp-2 text-[13px] leading-snug text-zinc-400">
            {habit.cue ? <span>{habit.cue}</span> : null}
            {habit.cue && habit.twoMin ? (
              <span className="mx-1.5 text-zinc-600">•</span>
            ) : null}
            {habit.twoMin ? (
              <span className="text-zinc-300/80">2-min: {habit.twoMin}</span>
            ) : null}
          </p>
        )}

        {/* Metadata pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span
            className={[
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
              stats.currentStreak > 0
                ? "bg-[#F59E0B]/15 text-[#F59E0B]"
                : "bg-white/[0.05] text-zinc-500",
            ].join(" ")}
          >
            <Flame className="h-3 w-3" />
            {stats.currentStreak}d
          </span>

          {scheduleDays.length < 7 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2 py-0.5 text-[11px] text-zinc-400">
              <Calendar className="h-3 w-3 text-zinc-500" />
              {formatScheduleLabel(scheduleDays)}
            </span>
          )}

          {habit.reminderEnabled && habit.reminderTime && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2 py-0.5 text-[11px] text-zinc-400">
              <Bell className="h-3 w-3 text-zinc-500" />
              {formatTime12h(habit.reminderTime)}
            </span>
          )}

          {!isScheduled && !status && (
            <span className="inline-flex items-center rounded-full bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-500">
              Off day
            </span>
          )}

          {isViewingToday && stats.neverMissTwice && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-2 py-0.5 text-[11px] font-medium text-[#FBBF24]">
              <AlertTriangle className="h-3 w-3" />
              Never Miss Twice
            </span>
          )}

          {isViewingToday && stats.recoveredToday && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
              <Sparkles className="h-3 w-3" />
              Back on track
            </span>
          )}
        </div>

        {/* Quick 1-tap 2-min & Rest controls (hidden once Full rep is logged) */}
        {status !== "full" && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={handleQuickMini}
              className={[
                "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors active:scale-95",
                status === "mini"
                  ? "border-[#F59E0B]/50 bg-[#F59E0B]/15 text-[#FBBF24]"
                  : "border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:border-[#F59E0B]/40 hover:text-amber-200",
              ].join(" ")}
            >
              <Zap className="h-3 w-3" />
              {status === "mini" ? "2-min done" : "2-min win"}
            </button>

            {(isScheduled || status === "skip") && (
              <button
                type="button"
                onClick={handleQuickSkip}
                className={[
                  "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors active:scale-95",
                  status === "skip"
                    ? "border-sky-400/40 bg-sky-500/15 text-sky-200"
                    : "border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:border-sky-400/35 hover:text-sky-200",
                ].join(" ")}
              >
                <Pause className="h-3 w-3" />
                {status === "skip" ? "Rest logged" : "Rest"}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Right Press-and-Hold Atom Button */}
      <div className="flex flex-col items-center gap-1">
        <AtomButton
          status={status}
          ariaLabel={
            status === "full"
              ? `Undo ${habit.name}`
              : status === "mini"
                ? `Hold to upgrade ${habit.name} to full rep, or tap to undo`
                : status === "skip"
                  ? `Hold to complete ${habit.name}, or tap to clear rest day`
                  : `Hold to complete ${habit.name}`
          }
          onCompleteFull={() => onSetDayStatus(habit.id, selectedDate, "full")}
          onClear={() => onSetDayStatus(habit.id, selectedDate, null)}
        />
        <span className="text-[10px] tracking-wide text-zinc-500">
          {buttonCaption}
        </span>
      </div>
    </div>
  );
}
