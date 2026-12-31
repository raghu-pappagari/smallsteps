import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  LayoutGrid,
  Pause,
  Pencil,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import {
  WEEKDAY_LABELS,
  WEEKDAY_SHORT,
  computeHabitStats,
  formatMonthYear,
  formatReadableDate,
  formatScheduleLabel,
  getDayStatus,
  getHabitStartKey,
  getHeatmapWeeks,
  getMonthGrid,
  getScheduleDays,
  isScheduledDay,
  parseDateKey,
} from "../utils/dates";

export default function HeatmapModal({
  habit,
  todayKey,
  onSetDayStatus,
  onEdit,
  onClose,
}) {
  const todayDate = useMemo(() => parseDateKey(todayKey), [todayKey]);
  const todayYear = todayDate.getFullYear();
  const todayMonth = todayDate.getMonth();

  const [viewMode, setViewMode] = useState("calendar"); // "calendar" | "grid"
  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth, setViewMonth] = useState(todayMonth);
  const [selectedKey, setSelectedKey] = useState(todayKey);
  const gridScrollRef = useRef(null);

  useEffect(() => {
    if (!habit) return;
    setViewMode("calendar");
    setViewYear(todayYear);
    setViewMonth(todayMonth);
    setSelectedKey(todayKey);
  }, [habit?.id, todayYear, todayMonth, todayKey]);

  useEffect(() => {
    if (viewMode === "grid" && gridScrollRef.current) {
      gridScrollRef.current.scrollLeft = gridScrollRef.current.scrollWidth;
    }
  }, [viewMode, habit?.id]);

  const startKey = useMemo(
    () => (habit ? getHabitStartKey(habit, todayKey) : todayKey),
    [habit, todayKey]
  );

  const stats = useMemo(
    () => (habit ? computeHabitStats(habit, todayKey) : null),
    [habit, todayKey]
  );

  const monthCells = useMemo(
    () => getMonthGrid(viewYear, viewMonth, todayKey, startKey),
    [viewYear, viewMonth, todayKey, startKey]
  );

  const monthSummary = useMemo(() => {
    if (!habit) return { full: 0, mini: 0, skip: 0, missed: 0, rate: null };
    let full = 0;
    let mini = 0;
    let skip = 0;
    let missed = 0;

    for (const cell of monthCells) {
      if (!cell || cell.isFuture) continue;
      const st = getDayStatus(habit, cell.key);
      if (st === "full") full += 1;
      else if (st === "mini") mini += 1;
      else if (st === "skip") skip += 1;
      else if (!cell.isBeforeStart && cell.key < todayKey && isScheduledDay(habit, cell.key)) {
        missed += 1;
      }
    }

    const doneTotal = full + mini;
    const denom = doneTotal + missed;
    return {
      full,
      mini,
      skip,
      missed,
      rate: denom > 0 ? Math.round((doneTotal / denom) * 100) : null,
    };
  }, [habit, monthCells, todayKey]);

  const weeks = useMemo(() => getHeatmapWeeks(16, todayKey), [todayKey]);

  if (!habit || !stats) return null;

  const scheduleDays = getScheduleDays(habit);
  const isCurrentMonth = viewYear === todayYear && viewMonth === todayMonth;

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (isCurrentMonth) return;
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const jumpToToday = () => {
    setViewYear(todayYear);
    setViewMonth(todayMonth);
    setSelectedKey(todayKey);
  };

  const selectedStatus = getDayStatus(habit, selectedKey);
  const selectedIsFuture = selectedKey > todayKey;
  const selectedIsToday = selectedKey === todayKey;
  const selectedIsBeforeStart = selectedKey < startKey;
  const selectedIsScheduled = isScheduledDay(habit, selectedKey);

  let selectedStatusLabel = selectedIsScheduled ? "Not done yet" : "Off day";
  let selectedStatusTone = "text-zinc-400 bg-white/[0.06]";
  if (selectedStatus === "full") {
    selectedStatusLabel = "Full rep";
    selectedStatusTone = "text-[#0F0F11] bg-[#F59E0B]";
  } else if (selectedStatus === "mini") {
    selectedStatusLabel = "2-min win";
    selectedStatusTone = "text-[#FBBF24] bg-[#F59E0B]/20 border border-[#F59E0B]/45";
  } else if (selectedStatus === "skip") {
    selectedStatusLabel = "Rest / Skipped";
    selectedStatusTone = "text-sky-200 bg-sky-500/15 border border-sky-400/30";
  } else if (selectedIsBeforeStart) {
    selectedStatusLabel = "Before start";
    selectedStatusTone = "text-zinc-400 bg-white/[0.06]";
  } else if (!selectedIsScheduled) {
    selectedStatusLabel = "Unscheduled off-day";
    selectedStatusTone = "text-zinc-400 bg-white/[0.05]";
  } else if (selectedKey < todayKey) {
    selectedStatusLabel = "Missed";
    selectedStatusTone = "text-rose-300 bg-rose-500/15 border border-rose-400/25";
  }

  const toggleStatusButton = (target) => {
    const next = selectedStatus === target ? null : target;
    onSetDayStatus(habit.id, selectedKey, next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/[0.08] bg-[#141417] px-4 pt-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] shadow-2xl sm:rounded-3xl sm:px-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {habit.identity && (
              <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.06em] text-[#F59E0B]">
                I am becoming {habit.identity}
              </p>
            )}
            <h2 className="text-xl font-semibold tracking-tight text-zinc-50">
              {habit.name}
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              {formatScheduleLabel(scheduleDays)}
              {habit.cue ? ` • ${habit.cue}` : ""}
              {habit.twoMin ? ` • 2-min: ${habit.twoMin}` : ""}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => onEdit(habit)}
              aria-label="Edit habit"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-zinc-400 hover:bg-white/[0.12] hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Never Miss Twice Banner */}
        {stats.neverMissTwice && (
          <div className="mb-4 flex items-start gap-3 rounded-2xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#F59E0B]" />
            <div>
              <p className="text-sm font-semibold text-[#FBBF24]">
                Never Miss Twice
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-100/80">
                Your last scheduled day ({stats.lastMissedLabel}) slipped. Log
                even a 2-minute win today to protect the streak.
              </p>
            </div>
          </div>
        )}

        {stats.recoveredToday && (
          <div className="mb-4 flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <p className="text-sm font-semibold text-emerald-300">
                Momentum Protected
              </p>
              <p className="mt-0.5 text-xs text-emerald-100/80">
                {stats.lastMissedLabel} slipped and you showed up today anyway.
                That is the difference between a blip and a slide.
              </p>
            </div>
          </div>
        )}

        {/* Stats row */}
        <div className="mb-4 grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-white/[0.06] bg-[#0F0F11] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
              <Flame className="h-3.5 w-3.5 text-[#F59E0B]" />
              Streak
            </div>
            <p className="mt-1 text-2xl font-semibold text-zinc-50">
              {stats.currentStreak}
              <span className="ml-0.5 text-xs font-normal text-zinc-500">d</span>
            </p>
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-[#0F0F11] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
              <Trophy className="h-3.5 w-3.5 text-zinc-400" />
              Best
            </div>
            <p className="mt-1 text-2xl font-semibold text-zinc-50">
              {stats.bestStreak}
              <span className="ml-0.5 text-xs font-normal text-zinc-500">d</span>
            </p>
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-[#0F0F11] p-3">
            <div className="text-[11px] text-zinc-500">Total Reps</div>
            <p className="mt-1 text-2xl font-semibold text-zinc-50">
              {stats.totalReps}
              {stats.consistency30 !== null && (
                <span className="ml-1 text-xs font-normal text-zinc-500">
                  {stats.consistency30}%
                </span>
              )}
            </p>
            {stats.miniReps > 0 && (
              <p className="text-[10px] text-amber-300/75">
                {stats.fullReps} full · {stats.miniReps} 2-min
              </p>
            )}
          </div>
        </div>

        {/* History Card */}
        <div className="rounded-2xl border border-white/[0.07] bg-[#0F0F11] p-3.5">
          {/* View switcher */}
          <div className="mb-3.5 flex items-center justify-between gap-2">
            <div className="grid flex-1 grid-cols-2 rounded-xl bg-white/[0.05] p-1">
              <button
                type="button"
                onClick={() => setViewMode("calendar")}
                className={[
                  "inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors",
                  viewMode === "calendar"
                    ? "bg-[#1E1E22] text-zinc-50 shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200",
                ].join(" ")}
              >
                <Calendar className="h-3.5 w-3.5 text-[#F59E0B]" />
                Calendar
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={[
                  "inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors",
                  viewMode === "grid"
                    ? "bg-[#1E1E22] text-zinc-50 shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200",
                ].join(" ")}
              >
                <LayoutGrid className="h-3.5 w-3.5 text-[#F59E0B]" />
                16-Week Grid
              </button>
            </div>
          </div>

          {viewMode === "calendar" ? (
            <div>
              {/* Month Navigation */}
              <div className="mb-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={goPrevMonth}
                  aria-label="Previous month"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12] active:scale-95"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-zinc-100">
                    {formatMonthYear(viewYear, viewMonth)}
                  </span>
                  {!isCurrentMonth && (
                    <button
                      type="button"
                      onClick={jumpToToday}
                      className="rounded-md bg-[#F59E0B]/15 px-2 py-0.5 text-[10px] font-semibold text-[#FBBF24]"
                    >
                      Today
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={goNextMonth}
                  disabled={isCurrentMonth}
                  aria-label="Next month"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12] active:scale-95 disabled:opacity-25 disabled:hover:bg-white/[0.06]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {/* Monthly Summary */}
              <div className="mb-3 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] text-zinc-400">
                <span>
                  <strong className="font-semibold text-[#F59E0B]">
                    {monthSummary.full}
                  </strong>{" "}
                  full
                </span>
                <span className="text-zinc-700">•</span>
                <span>
                  <strong className="font-semibold text-amber-300">
                    {monthSummary.mini}
                  </strong>{" "}
                  2-min
                </span>
                {monthSummary.skip > 0 && (
                  <>
                    <span className="text-zinc-700">•</span>
                    <span>
                      <strong className="font-semibold text-sky-300">
                        {monthSummary.skip}
                      </strong>{" "}
                      rest
                    </span>
                  </>
                )}
                <span className="text-zinc-700">•</span>
                <span>
                  <strong className="font-semibold text-rose-300">
                    {monthSummary.missed}
                  </strong>{" "}
                  missed
                </span>
                {monthSummary.rate !== null && (
                  <>
                    <span className="text-zinc-700">•</span>
                    <span>
                      <strong className="font-semibold text-zinc-200">
                        {monthSummary.rate}%
                      </strong>
                    </span>
                  </>
                )}
              </div>

              {/* Weekday Column Headers */}
              <div className="mb-1.5 grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                {WEEKDAY_LABELS.map((day) => (
                  <span key={day}>{day.slice(0, 3)}</span>
                ))}
              </div>

              {/* Calendar Date Cells */}
              <div className="grid grid-cols-7 gap-1.5">
                {monthCells.map((cell, idx) => {
                  if (!cell) {
                    return <div key={`empty-${idx}`} aria-hidden="true" />;
                  }

                  const st = getDayStatus(habit, cell.key);
                  const scheduled = isScheduledDay(habit, cell.key);
                  const missed =
                    !st &&
                    !cell.isFuture &&
                    !cell.isToday &&
                    !cell.isBeforeStart &&
                    scheduled;
                  const isSelected = cell.key === selectedKey;

                  let cellClasses =
                    "bg-transparent text-zinc-600 active:scale-95";
                  if (cell.isFuture) {
                    cellClasses = "cursor-default bg-transparent text-zinc-700";
                  } else if (st === "full") {
                    cellClasses =
                      "bg-[#F59E0B] font-bold text-[#0F0F11] shadow-[0_0_10px_rgba(245,158,11,0.28)] active:scale-95";
                  } else if (st === "mini") {
                    cellClasses =
                      "border border-[#F59E0B]/80 bg-[#F59E0B]/22 font-semibold text-amber-200 active:scale-95";
                  } else if (st === "skip") {
                    cellClasses =
                      "border border-sky-400/30 bg-sky-500/12 font-medium text-sky-200 active:scale-95";
                  } else if (missed) {
                    cellClasses =
                      "border border-white/[0.09] bg-[#18181C] font-medium text-zinc-300 active:scale-95";
                  } else if (cell.isToday && scheduled) {
                    cellClasses =
                      "border border-white/[0.14] bg-[#1A1A1F] font-semibold text-zinc-100 active:scale-95";
                  }

                  return (
                    <button
                      key={cell.key}
                      type="button"
                      disabled={cell.isFuture}
                      aria-label={`${formatReadableDate(cell.key, true)}${
                        st === "full"
                          ? ", full rep"
                          : st === "mini"
                            ? ", 2-minute win"
                            : st === "skip"
                              ? ", rest day"
                              : missed
                                ? ", missed"
                                : cell.isFuture
                                  ? ", upcoming"
                                  : !scheduled
                                    ? ", off day"
                                    : ""
                      }`}
                      onClick={() => setSelectedKey(cell.key)}
                      className={[
                        "relative flex aspect-square min-h-[38px] w-full flex-col items-center justify-center rounded-xl text-[13px] transition-all",
                        cellClasses,
                        isSelected
                          ? "ring-2 ring-white ring-offset-2 ring-offset-[#0F0F11]"
                          : cell.isToday && st === "full"
                            ? "ring-2 ring-amber-200 ring-offset-1 ring-offset-[#0F0F11]"
                            : cell.isToday
                              ? "ring-1 ring-[#F59E0B]"
                              : "",
                      ].join(" ")}
                    >
                      <span className="leading-none">{cell.dayNum}</span>
                      {st === "mini" && (
                        <span
                          aria-hidden="true"
                          className="mt-1 h-[3px] w-2.5 rounded-full bg-[#F59E0B]"
                        />
                      )}
                      {st === "skip" && (
                        <span
                          aria-hidden="true"
                          className="mt-1 h-[2px] w-2.5 rounded-full bg-sky-300/80"
                        />
                      )}
                      {missed && (
                        <span
                          aria-hidden="true"
                          className="mt-1 h-1 w-1 rounded-full bg-rose-400/85"
                        />
                      )}
                      {cell.isToday && !st && scheduled && (
                        <span
                          aria-hidden="true"
                          className="mt-1 h-1 w-1 rounded-full bg-[#F59E0B]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="mt-3.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[10px] text-zinc-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px] bg-[#F59E0B]" />
                  Full
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px] border border-[#F59E0B]/80 bg-[#F59E0B]/25" />
                  2-min
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px] border border-sky-400/40 bg-sky-500/15" />
                  Rest
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="flex h-2.5 w-2.5 items-center justify-center rounded-[3px] border border-white/[0.15] bg-[#18181C]">
                    <span className="h-1 w-1 rounded-full bg-rose-400/85" />
                  </span>
                  Missed
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px] bg-white/[0.04]" />
                  Off-day
                </span>
              </div>
            </div>
          ) : (
            /* 16-Week Grid */
            <div>
              <div className="mb-2 flex items-center justify-between text-[11px] text-zinc-500">
                <span>Last 16 weeks</span>
                <span>Tap any square to inspect date</span>
              </div>

              <div
                ref={gridScrollRef}
                className="no-scrollbar overflow-x-auto pb-1 pr-3"
              >
                <div className="flex min-w-max gap-1">
                  <div className="mr-1.5 flex flex-col gap-1 pt-4 text-[9px] font-medium text-zinc-500">
                    {WEEKDAY_SHORT.map((letter, idx) => (
                      <span
                        key={idx}
                        className="flex h-4 w-3 items-center justify-center leading-none"
                      >
                        {letter}
                      </span>
                    ))}
                  </div>

                  {weeks.map((week, wIdx) => (
                    <div key={wIdx} className="flex flex-col gap-1">
                      <span className="h-3 overflow-visible whitespace-nowrap text-[9px] leading-3 text-zinc-400">
                        {week.monthLabel}
                      </span>
                      {week.days.map((day) => {
                        const st = getDayStatus(habit, day.key);
                        const isBefore = day.key < startKey;
                        const scheduled = isScheduledDay(habit, day.key);
                        const missed =
                          !st &&
                          !day.isFuture &&
                          !day.isToday &&
                          !isBefore &&
                          scheduled;
                        const isSelected = day.key === selectedKey;

                        let sqClass = "bg-white/[0.04] active:scale-90";
                        if (day.isFuture) {
                          sqClass = "cursor-default bg-transparent";
                        } else if (st === "full") {
                          sqClass =
                            "bg-[#F59E0B] shadow-[0_0_6px_rgba(245,158,11,0.3)] active:scale-90";
                        } else if (st === "mini") {
                          sqClass =
                            "bg-[#F59E0B]/35 ring-1 ring-inset ring-[#F59E0B]/85 active:scale-90";
                        } else if (st === "skip") {
                          sqClass =
                            "bg-sky-400/20 ring-1 ring-inset ring-sky-300/40 active:scale-90";
                        } else if (missed) {
                          sqClass = "bg-rose-400/22 active:scale-90";
                        }

                        return (
                          <button
                            key={day.key}
                            type="button"
                            disabled={day.isFuture}
                            aria-label={`${formatReadableDate(day.key, true)}${
                              st === "full"
                                ? ", full rep"
                                : st === "mini"
                                  ? ", 2-minute win"
                                  : st === "skip"
                                    ? ", rest day"
                                    : missed
                                      ? ", missed"
                                      : ""
                            }`}
                            onClick={() => setSelectedKey(day.key)}
                            className={[
                              "h-4 w-4 rounded-[4px] transition-all",
                              sqClass,
                              isSelected
                                ? "ring-2 ring-white ring-offset-1 ring-offset-[#0F0F11]"
                                : day.isToday && st !== "full"
                                  ? "ring-1 ring-[#F59E0B]"
                                  : day.isToday && st === "full"
                                    ? "ring-1 ring-amber-200"
                                    : "",
                            ].join(" ")}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-end gap-2.5 text-[10px] text-zinc-500">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-[2px] bg-white/[0.05]" />
                  Off
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-[2px] bg-rose-400/22" />
                  Missed
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-[2px] bg-sky-400/20 ring-1 ring-inset ring-sky-300/40" />
                  Rest
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-[2px] bg-[#F59E0B]/35 ring-1 ring-inset ring-[#F59E0B]/85" />
                  2-min
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-[2px] bg-[#F59E0B]" />
                  Full
                </span>
              </div>
            </div>
          )}

          {/* Selected Date Inspection & 3-State Control Bar */}
          <div className="mt-4 space-y-2.5 rounded-xl border border-white/[0.08] bg-[#16161A] p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <p className="truncate text-[13px] font-semibold text-zinc-100">
                  {formatReadableDate(selectedKey, true)}
                </p>
                {selectedIsToday && (
                  <span className="shrink-0 rounded bg-white/[0.08] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-zinc-300">
                    Today
                  </span>
                )}
              </div>
              <span
                className={[
                  "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                  selectedStatusTone,
                ].join(" ")}
              >
                {selectedStatusLabel}
              </span>
            </div>

            {!selectedIsFuture && (
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleStatusButton("full")}
                  className={[
                    "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-all active:scale-95",
                    selectedStatus === "full"
                      ? "border-[#F59E0B] bg-[#F59E0B] text-[#0F0F11]"
                      : "border-white/[0.09] bg-[#0F0F11] text-zinc-300 hover:border-[#F59E0B]/50",
                  ].join(" ")}
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                  Full
                </button>
                <button
                  type="button"
                  onClick={() => toggleStatusButton("mini")}
                  className={[
                    "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-all active:scale-95",
                    selectedStatus === "mini"
                      ? "border-[#F59E0B]/80 bg-[#F59E0B]/22 text-[#FBBF24]"
                      : "border-white/[0.09] bg-[#0F0F11] text-zinc-300 hover:border-[#F59E0B]/50",
                  ].join(" ")}
                >
                  <Zap className="h-3.5 w-3.5" />
                  2-min
                </button>
                <button
                  type="button"
                  onClick={() => toggleStatusButton("skip")}
                  className={[
                    "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-all active:scale-95",
                    selectedStatus === "skip"
                      ? "border-sky-400/50 bg-sky-500/18 text-sky-200"
                      : "border-white/[0.09] bg-[#0F0F11] text-zinc-300 hover:border-sky-400/40",
                  ].join(" ")}
                >
                  <Pause className="h-3.5 w-3.5" />
                  Rest
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
