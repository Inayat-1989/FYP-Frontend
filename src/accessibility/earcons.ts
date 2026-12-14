/**
 * Subtle Web Audio API acoustic earcons for blind & visually impaired voter feedback.
 * Zero external audio files, zero network latency, gentle soft envelopes (< 140ms).
 */
export type EarconKind = "mic-open" | "mic-close" | "confirm" | "error" | "tick";

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = "sine",
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.01);
}

export function playEarcon(kind: EarconKind): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) {
      return;
    }

    switch (kind) {
      case "mic-open":
        // Gentle ascending two-note chime (D5 -> A5)
        scheduleTone(ctx, 587.33, 0, 0.075, 0.09, "sine");
        scheduleTone(ctx, 880, 0.065, 0.09, 0.08, "sine");
        break;
      case "mic-close":
        // Soft descending resolution (A5 -> E5)
        scheduleTone(ctx, 880, 0, 0.065, 0.07, "sine");
        scheduleTone(ctx, 659.25, 0.055, 0.08, 0.06, "sine");
        break;
      case "confirm":
        // Crisp civic emerald confirmation chord arpeggio (C5 -> E5 -> G5)
        scheduleTone(ctx, 523.25, 0, 0.07, 0.08, "sine");
        scheduleTone(ctx, 659.25, 0.05, 0.075, 0.08, "sine");
        scheduleTone(ctx, 783.99, 0.1, 0.11, 0.09, "sine");
        break;
      case "error":
        // Gentle low double-pulse (non-startling)
        scheduleTone(ctx, 260, 0, 0.08, 0.09, "triangle");
        scheduleTone(ctx, 220, 0.095, 0.1, 0.09, "triangle");
        break;
      case "tick":
        // Tactile keycap click
        scheduleTone(ctx, 1100, 0, 0.025, 0.035, "sine");
        break;
    }
  } catch {
    // Gracefully ignore audio context blocks
  }
}
