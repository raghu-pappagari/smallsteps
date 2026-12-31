// src/utils/audio.js — Subtle Web Audio completion chime (iOS Safari safe)

let audioCtx = null;

function getContext() {
  if (typeof window === "undefined") return null;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  return audioCtx;
}

// Call inside onPointerDown so iOS Safari unlocks audio before the 700ms hold finishes
export function unlockAudio() {
  try {
    const ctx = getContext();
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  } catch {
    // Audio unavailable; ignore silently
  }
}

export function playAtomComplete() {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(25);
    }

    const ctx = getContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;

    // Tactile soft pop (fundamental)
    const popOsc = ctx.createOscillator();
    const popGain = ctx.createGain();
    popOsc.type = "sine";
    popOsc.frequency.setValueAtTime(340, now);
    popOsc.frequency.exponentialRampToValueAtTime(660, now + 0.09);

    popGain.gain.setValueAtTime(0.001, now);
    popGain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    popOsc.connect(popGain);
    popGain.connect(ctx.destination);
    popOsc.start(now);
    popOsc.stop(now + 0.24);

    // Subtle warm fifth overtone chime
    const chimeOsc = ctx.createOscillator();
    const chimeGain = ctx.createGain();
    chimeOsc.type = "triangle";
    chimeOsc.frequency.setValueAtTime(990, now + 0.045);

    chimeGain.gain.setValueAtTime(0.001, now + 0.045);
    chimeGain.gain.linearRampToValueAtTime(0.055, now + 0.065);
    chimeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    chimeOsc.connect(chimeGain);
    chimeGain.connect(ctx.destination);
    chimeOsc.start(now + 0.045);
    chimeOsc.stop(now + 0.36);
  } catch {
    // Ignore audio errors cleanly
  }
}
