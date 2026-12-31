import { useEffect, useRef, useState } from "react";
import { Check, Pause } from "lucide-react";
import { playAtomComplete, unlockAudio } from "../utils/audio";

const HOLD_DURATION_MS = 700;
const TAP_UNDO_THRESHOLD_MS = 240;
const VISUAL_DELAY_MS = 140;
const SIZE = 54;
const STROKE = 3.5;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function AtomButton({
  status = null, // "full" | "mini" | "skip" | null
  onCompleteFull,
  onClear,
  ariaLabel,
}) {
  const [progress, setProgress] = useState(0);
  const [pressing, setPressing] = useState(false);
  const [bursting, setBursting] = useState(false);

  const rafRef = useRef(null);
  const startTimeRef = useRef(0);
  const completedThisHoldRef = useRef(false);
  const burstTimeoutRef = useRef(null);

  const isFull = status === "full";
  const isMini = status === "mini";
  const isSkip = status === "skip";

  const cancelHold = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setPressing(false);
    setProgress(0);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (burstTimeoutRef.current) clearTimeout(burstTimeoutRef.current);
    };
  }, []);

  const tick = (now) => {
    const elapsed = now - startTimeRef.current;

    if (isMini || isSkip) {
      // Wait briefly before filling so quick tap-to-undo doesn't flicker
      if (elapsed > VISUAL_DELAY_MS) {
        const visualPct = Math.min(
          1,
          (elapsed - VISUAL_DELAY_MS) / (HOLD_DURATION_MS - VISUAL_DELAY_MS)
        );
        setProgress(visualPct);
      }
    } else {
      setProgress(Math.min(1, elapsed / HOLD_DURATION_MS));
    }

    if (elapsed >= HOLD_DURATION_MS) {
      completedThisHoldRef.current = true;
      cancelHold();
      setBursting(true);
      playAtomComplete();
      onCompleteFull();
      burstTimeoutRef.current = setTimeout(() => setBursting(false), 560);
      return;
    }

    rafRef.current = requestAnimationFrame(tick);
  };

  const handlePointerDown = (e) => {
    e.stopPropagation();
    unlockAudio();
    completedThisHoldRef.current = false;
    startTimeRef.current = performance.now();

    if (isFull) {
      return;
    }

    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore pointer capture errors
    }

    setPressing(true);
    rafRef.current = requestAnimationFrame(tick);
  };

  const handlePointerUp = (e) => {
    e.stopPropagation();
    const elapsed = performance.now() - startTimeRef.current;

    if (isFull && !completedThisHoldRef.current) {
      onClear();
      return;
    }

    if ((isMini || isSkip) && !completedThisHoldRef.current && elapsed < TAP_UNDO_THRESHOLD_MS) {
      cancelHold();
      onClear();
      return;
    }

    cancelHold();
  };

  const handlePointerCancel = (e) => {
    e.stopPropagation();
    cancelHold();
  };

  // Ring arc math
  let ringRatio = progress;
  if (isFull) {
    ringRatio = 1;
  } else if (isMini) {
    ringRatio = pressing ? 0.5 + progress * 0.5 : 0.5;
  } else if (isSkip) {
    ringRatio = pressing ? progress : 0;
  }

  const strokeDashoffset = CIRCUMFERENCE * (1 - ringRatio);
  const showActiveRing = isFull || isMini || pressing;

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-pressed={isFull || isMini}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerCancel}
      className={[
        "relative flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full",
        "select-none touch-none cursor-pointer outline-none transition-transform duration-150",
        pressing ? "scale-95" : "scale-100",
        bursting ? "animate-atom-pop" : "",
      ].join(" ")}
    >
      {/* Celebratory outer glow burst on full completion */}
      {bursting && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#F59E0B] bg-[#F59E0B]/20 animate-atom-burst"
        />
      )}

      {/* Ambient halo */}
      <span
        aria-hidden="true"
        className={[
          "pointer-events-none absolute inset-1 rounded-full transition-all duration-300",
          isFull
            ? "bg-[#F59E0B]/18 shadow-[0_0_22px_rgba(245,158,11,0.4)]"
            : isMini
              ? "bg-[#F59E0B]/10 shadow-[0_0_14px_rgba(245,158,11,0.22)]"
              : isSkip
                ? "bg-sky-400/10"
                : pressing
                  ? "bg-[#F59E0B]/10 shadow-[0_0_16px_rgba(245,158,11,0.25)]"
                  : "bg-zinc-900/80",
        ].join(" ")}
      />

      {/* SVG Progress Ring */}
      <svg
        width={SIZE}
        height={SIZE}
        className="pointer-events-none absolute inset-0 -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke={isSkip && !pressing ? "rgba(125,211,252,0.35)" : "rgba(255,255,255,0.12)"}
          strokeDasharray={isSkip && !pressing ? "5 4" : undefined}
          strokeWidth={STROKE}
        />
        {showActiveRing && (
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            stroke="#F59E0B"
            strokeOpacity={isMini && !pressing ? 0.85 : 1}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={strokeDashoffset}
          />
        )}
      </svg>

      {/* Center icon / nucleus */}
      <span className="relative z-10 flex items-center justify-center">
        {isFull ? (
          <Check className="h-5 w-5 text-[#F59E0B]" strokeWidth={2.75} />
        ) : isMini && !pressing ? (
          <span className="text-[11px] font-bold tracking-tight text-[#FBBF24]">
            2m
          </span>
        ) : isSkip && !pressing ? (
          <Pause className="h-4 w-4 text-sky-300/90" strokeWidth={2.25} />
        ) : (
          <span
            className="rounded-full transition-all duration-150"
            style={{
              width: pressing ? `${10 + progress * 10}px` : "10px",
              height: pressing ? `${10 + progress * 10}px` : "10px",
              backgroundColor: pressing ? "#F59E0B" : "rgba(245, 158, 11, 0.45)",
              boxShadow: pressing ? "0 0 12px rgba(245,158,11,0.75)" : "none",
            }}
          />
        )}
      </span>
    </button>
  );
}
