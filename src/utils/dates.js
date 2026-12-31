// src/utils/dates.js — Schedule-aware, two-tier (full/mini/skip) date & streak helpers

export const WEEKDAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"];
export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NAMES_FULL = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const MAX_WALK_DAYS = 3660;

export function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDateKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  // Anchor at local noon to stay immune to DST transitions
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function shiftDateKey(key, deltaDays) {
  const dt = parseDateKey(key);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateKey(dt);
}

export function formatReadableDate(key, includeYear = false) {
  const dt = parseDateKey(key);
  const base = `${WEEKDAY_LABELS[dt.getDay()]}, ${MONTH_NAMES[dt.getMonth()]} ${dt.getDate()}`;
  return includeYear ? `${base}, ${dt.getFullYear()}` : base;
}

export function formatMonthYear(year, monthIndex) {
  return `${MONTH_NAMES_FULL[monthIndex]} ${year}`;
}

// --- Schedule & Two-Tier Log Helpers ---

export function getScheduleDays(habit) {
  if (Array.isArray(habit?.scheduleDays) && habit.scheduleDays.length > 0) {
    return Array.from(
      new Set(habit.scheduleDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
    ).sort((a, b) => a - b);
  }
  return ALL_DAYS;
}

export function isScheduledDay(habit, dateKey) {
  const days = getScheduleDays(habit);
  if (days.length === 7) return true;
  return days.includes(parseDateKey(dateKey).getDay());
}

export function formatScheduleLabel(scheduleDays) {
  const days = Array.isArray(scheduleDays) && scheduleDays.length > 0
    ? Array.from(new Set(scheduleDays)).sort((a, b) => a - b)
    : ALL_DAYS;

  if (days.length === 7) return "Every day";
  const key = days.join(",");
  if (key === "1,2,3,4,5") return "Weekdays";
  if (key === "0,6") return "Weekends";
  return days.map((d) => WEEKDAY_LABELS[d].slice(0, d === 2 || d === 4 ? 2 : 1)).join(" · ");
}

export function getDayStatus(habit, dateKey) {
  const logVal = habit?.dayLogs?.[dateKey];
  if (logVal === "full" || logVal === "mini" || logVal === "skip") {
    return logVal;
  }
  if (Array.isArray(habit?.completions) && habit.completions.includes(dateKey)) {
    return "full";
  }
  return null;
}

export function isCompletedStatus(status) {
  return status === "full" || status === "mini";
}

// Losslessly updates dayLogs AND keeps legacy completions[] synced
export function applyDayStatus(habit, dateKey, status) {
  const nextLogs = {};

  if (Array.isArray(habit?.completions)) {
    for (const k of habit.completions) {
      if (typeof k === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k)) {
        nextLogs[k] = "full";
      }
    }
  }

  if (habit?.dayLogs && typeof habit.dayLogs === "object") {
    for (const [k, v] of Object.entries(habit.dayLogs)) {
      if (v === "full" || v === "mini" || v === "skip") {
        nextLogs[k] = v;
      } else {
        delete nextLogs[k];
      }
    }
  }

  if (status === "full" || status === "mini" || status === "skip") {
    nextLogs[dateKey] = status;
  } else {
    delete nextLogs[dateKey];
  }

  const completions = Object.keys(nextLogs)
    .filter((k) => nextLogs[k] === "full" || nextLogs[k] === "mini")
    .sort();

  return {
    ...habit,
    dayLogs: nextLogs,
    completions,
  };
}

export function getHabitStartKey(habit, fallbackKey = getLocalDateKey()) {
  const keys = [];
  if (typeof habit?.createdAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(habit.createdAt)) {
    keys.push(habit.createdAt);
  }
  if (Array.isArray(habit?.completions)) {
    for (const k of habit.completions) keys.push(k);
  }
  if (habit?.dayLogs && typeof habit.dayLogs === "object") {
    for (const [k, v] of Object.entries(habit.dayLogs)) {
      if (v === "full" || v === "mini" || v === "skip") keys.push(k);
    }
  }
  if (keys.length === 0) return fallbackKey;
  keys.sort();
  return keys[0];
}

// --- Calendar & Grid Generators ---

export function getMonthGrid(year, monthIndex, todayKey = getLocalDateKey(), startKey = null) {
  const firstDay = new Date(year, monthIndex, 1, 12, 0, 0, 0);
  const startWeekday = firstDay.getDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(year, monthIndex + 1, 0, 12, 0, 0, 0).getDate();

  const cells = [];
  for (let i = 0; i < startWeekday; i += 1) {
    cells.push(null);
  }

  for (let dayNum = 1; dayNum <= daysInMonth; dayNum += 1) {
    const dt = new Date(year, monthIndex, dayNum, 12, 0, 0, 0);
    const key = getLocalDateKey(dt);
    cells.push({
      key,
      dayNum,
      isToday: key === todayKey,
      isFuture: key > todayKey,
      isBeforeStart: Boolean(startKey && key < startKey),
    });
  }

  return cells;
}

export function getLastNDays(n = 7, todayKey = getLocalDateKey()) {
  const days = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const key = shiftDateKey(todayKey, -i);
    const dt = parseDateKey(key);
    days.push({
      key,
      dayLabel: WEEKDAY_SHORT[dt.getDay()],
      dayNum: dt.getDate(),
      isToday: key === todayKey,
    });
  }
  return days;
}

export function getHeatmapWeeks(weekCount = 16, todayKey = getLocalDateKey()) {
  const today = parseDateKey(todayKey);
  const currentDayOfWeek = today.getDay(); // 0=Sun..6=Sat
  const endOfThisWeek = shiftDateKey(todayKey, 6 - currentDayOfWeek);
  const startKey = shiftDateKey(endOfThisWeek, -(weekCount * 7 - 1));

  const weeks = [];
  let cursor = startKey;

  for (let w = 0; w < weekCount; w += 1) {
    const days = [];
    let monthLabel = "";

    for (let d = 0; d < 7; d += 1) {
      const dt = parseDateKey(cursor);
      if (!monthLabel && (dt.getDate() === 1 || (w === 0 && d === 0 && dt.getDate() <= 24))) {
        monthLabel = MONTH_NAMES[dt.getMonth()];
      }
      days.push({
        key: cursor,
        dayNum: dt.getDate(),
        isFuture: cursor > todayKey,
        isToday: cursor === todayKey,
      });
      cursor = shiftDateKey(cursor, 1);
    }

    weeks.push({ monthLabel, days });
  }

  return weeks;
}

// --- Stats & Never Miss Twice (Schedule-Aware + Two-Tier + Skip-Safe) ---

export function computeHabitStats(habit, todayKey = getLocalDateKey()) {
  const startKey = getHabitStartKey(habit, todayKey);
  const minBound = shiftDateKey(todayKey, -MAX_WALK_DAYS);
  const effectiveStart = startKey < minBound ? minBound : startKey;

  let fullReps = 0;
  let miniReps = 0;
  let skipDays = 0;
  let bestStreak = 0;
  let run = 0;

  let cursor = effectiveStart;
  let steps = 0;
  while (cursor <= todayKey && steps < MAX_WALK_DAYS + 2) {
    const status = getDayStatus(habit, cursor);
    if (status === "full") {
      fullReps += 1;
      run += 1;
      if (run > bestStreak) bestStreak = run;
    } else if (status === "mini") {
      miniReps += 1;
      run += 1;
      if (run > bestStreak) bestStreak = run;
    } else if (status === "skip" || !isScheduledDay(habit, cursor)) {
      if (status === "skip") skipDays += 1;
      // Rest days and unscheduled off-days bridge streaks cleanly
    } else if (cursor < todayKey) {
      run = 0;
    }
    cursor = shiftDateKey(cursor, 1);
    steps += 1;
  }

  // Current streak walks backwards from today; today unlogged, rest, and off-days bridge
  let currentStreak = 0;
  cursor = todayKey;
  steps = 0;
  while (cursor >= effectiveStart && steps < MAX_WALK_DAYS + 2) {
    const status = getDayStatus(habit, cursor);
    if (isCompletedStatus(status)) {
      currentStreak += 1;
    } else if (cursor === todayKey || status === "skip" || !isScheduledDay(habit, cursor)) {
      // Keep streak alive across off-days, rest days, or today before finishing
    } else {
      break;
    }
    cursor = shiftDateKey(cursor, -1);
    steps += 1;
  }

  const todayStatus = getDayStatus(habit, todayKey);
  const isScheduledToday = isScheduledDay(habit, todayKey);
  const doneToday = isCompletedStatus(todayStatus);
  const skippedToday = todayStatus === "skip";

  // Find the most recent required scheduled day strictly before today (excluding Rest/Skip)
  let lastRequiredKey = null;
  let lastRequiredStatus = null;
  cursor = shiftDateKey(todayKey, -1);
  steps = 0;
  while (cursor >= effectiveStart && steps < 60) {
    if (isScheduledDay(habit, cursor)) {
      const st = getDayStatus(habit, cursor);
      if (st !== "skip") {
        lastRequiredKey = cursor;
        lastRequiredStatus = st;
        break;
      }
    }
    cursor = shiftDateKey(cursor, -1);
    steps += 1;
  }

  const yesterdayKey = shiftDateKey(todayKey, -1);
  const missedLastRequired = Boolean(lastRequiredKey && !isCompletedStatus(lastRequiredStatus));
  const lastMissedLabel = missedLastRequired
    ? lastRequiredKey === yesterdayKey
      ? "Yesterday"
      : formatReadableDate(lastRequiredKey)
    : null;

  // Trigger Never Miss Twice only on an active scheduled day that isn't finished or skipped
  const neverMissTwice = missedLastRequired && isScheduledToday && !doneToday && !skippedToday;
  const recoveredToday = missedLastRequired && doneToday;

  // 30-day consistency rate (excludes future, pre-start, off-days, skips, and unlogged today)
  let hits30 = 0;
  let required30 = 0;
  for (let i = 0; i < 30; i += 1) {
    const k = shiftDateKey(todayKey, -i);
    if (k < startKey) break;
    const st = getDayStatus(habit, k);
    if (isCompletedStatus(st)) {
      hits30 += 1;
      required30 += 1;
    } else if (k < todayKey && st !== "skip" && isScheduledDay(habit, k)) {
      required30 += 1;
    }
  }

  return {
    fullReps,
    miniReps,
    skipDays,
    totalReps: fullReps + miniReps,
    currentStreak,
    bestStreak,
    todayStatus,
    isScheduledToday,
    doneToday,
    skippedToday,
    neverMissTwice,
    recoveredToday,
    lastMissedKey: missedLastRequired ? lastRequiredKey : null,
    lastMissedLabel,
    consistency30: required30 > 0 ? Math.round((hits30 / required30) * 100) : null,
  };
}

export function getBrowserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Los_Angeles";
  } catch {
    return "America/Los_Angeles";
  }
}

export function formatTime12h(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return hhmm || "";
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${period}`;
}
