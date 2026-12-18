import {
  setActiveMuted,
  setActivePlaybackRate,
  setActiveVolume,
  speakText,
  stopSpeaking,
  type TtsLanguage,
} from "./tts";

/**
 * 4-Priority x 3-Persistence Speech Dispatcher (EVOT-88).
 *
 * Priorities (strict numeric rank, lower = higher precedence):
 *  - P0_CRITICAL (alias "CRITICAL"): Fatal errors, lockout, vote cast confirmation, logout, explicit repeat.
 *  - P1_URGENT: Session timeout warnings, biometric prompts. Defaults to REQUEUE_ON_PREEMPT so a P0
 *    interruption pauses it and automatically resumes it once P0 finishes — it never vanishes.
 *  - P2_ACTION (alias "ACTION"): Button clicks, digit echo, selection feedback. Defaults to EPHEMERAL.
 *  - P3_AMBIENT (alias "AMBIENT"): Idle screen narration / repeat loop.
 */
export type TtsPriority =
  | "P0_CRITICAL"
  | "P1_URGENT"
  | "P2_ACTION"
  | "P3_AMBIENT"
  | "CRITICAL"
  | "ACTION"
  | "AMBIENT";

export type CanonicalTtsPriority = "P0_CRITICAL" | "P1_URGENT" | "P2_ACTION" | "P3_AMBIENT";

export type TtsPersistence = "EPHEMERAL" | "REQUEUE_ON_PREEMPT" | "PERSISTENT_CONTEXT";

export interface TtsQueueItem {
  id: number;
  text: string;
  lang: TtsLanguage;
  priority: CanonicalTtsPriority;
  persistence: TtsPersistence;
  coalesceKey?: string;
  requeueCount: number;
  nonInterruptible?: boolean;
}

export interface TtsEngineSnapshot {
  isSpeaking: boolean;
  autoplayWaiting: boolean;
  currentText: string;
  currentPriority: CanonicalTtsPriority | null;
  queueLength: number;
  urgentQueueLength: number;
  hasLatestContext: boolean;
  activeNonInterruptible: boolean;
}

type Listener = (snapshot: TtsEngineSnapshot) => void;

export interface TtsAudioDriver {
  speak: typeof speakText;
  stop: typeof stopSpeaking;
  setRate: typeof setActivePlaybackRate;
  setVolume: typeof setActiveVolume;
  setMuted: typeof setActiveMuted;
}

const DEFAULT_REPEAT_INTERVAL_MS = 5000;
const MAX_PREEMPT_REQUEUES = 1;

export function normalizePriority(priority?: TtsPriority): CanonicalTtsPriority {
  switch (priority) {
    case "P0_CRITICAL":
    case "CRITICAL":
      return "P0_CRITICAL";
    case "P1_URGENT":
      return "P1_URGENT";
    case "P3_AMBIENT":
    case "AMBIENT":
      return "P3_AMBIENT";
    case "P2_ACTION":
    case "ACTION":
    default:
      return "P2_ACTION";
  }
}

export function priorityRank(priority: CanonicalTtsPriority): number {
  switch (priority) {
    case "P0_CRITICAL":
      return 0;
    case "P1_URGENT":
      return 1;
    case "P2_ACTION":
      return 2;
    case "P3_AMBIENT":
      return 3;
  }
}

function defaultPersistenceFor(priority: CanonicalTtsPriority, rememberAsLatest?: boolean): TtsPersistence {
  if (rememberAsLatest) return "PERSISTENT_CONTEXT";
  if (priority === "P1_URGENT") return "REQUEUE_ON_PREEMPT";
  return "EPHEMERAL";
}

export class TtsQueueEngine {
  private criticalQueue: TtsQueueItem[] = [];
  private urgentQueue: TtsQueueItem[] = [];
  private actionQueue: TtsQueueItem[] = [];

  private defaultMessage: { text: string; lang: TtsLanguage } | null = null;
  private latestContext: { text: string; lang: TtsLanguage } | null = null;
  private pendingBlockedItem: TtsQueueItem | null = null;

  private activeItem: TtsQueueItem | null = null;
  private isSpeaking = false;
  private isPlayingOrLoading = false;
  private autoplayWaiting = false;
  private pausedForTyping = false;
  private repeatEnabled = true;

  private nextId = 1;
  private repeatTimer: number | null = null;
  private typingResumeTimer: number | null = null;
  private repeatIntervalMs = DEFAULT_REPEAT_INTERVAL_MS;
  private playbackRate = 1.12;
  private volume = 1;
  private muted = false;

  private listeners = new Set<Listener>();
  private readonly driver: TtsAudioDriver;

  constructor(driver?: Partial<TtsAudioDriver>) {
    this.driver = {
      speak: driver?.speak ?? speakText,
      stop: driver?.stop ?? stopSpeaking,
      setRate: driver?.setRate ?? setActivePlaybackRate,
      setVolume: driver?.setVolume ?? setActiveVolume,
      setMuted: driver?.setMuted ?? setActiveMuted,
    };
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): TtsEngineSnapshot {
    return {
      isSpeaking: this.isSpeaking,
      autoplayWaiting: this.autoplayWaiting,
      currentText: this.activeItem?.text ?? "",
      currentPriority: this.activeItem?.priority ?? null,
      queueLength: this.criticalQueue.length + this.urgentQueue.length + this.actionQueue.length,
      urgentQueueLength: this.urgentQueue.length,
      hasLatestContext: this.latestContext !== null,
      activeNonInterruptible: Boolean(this.activeItem?.nonInterruptible),
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private clearRepeatTimer(): void {
    if (this.repeatTimer !== null) {
      window.clearTimeout(this.repeatTimer);
      this.repeatTimer = null;
    }
  }

  private clearTypingResumeTimer(): void {
    if (this.typingResumeTimer !== null) {
      window.clearTimeout(this.typingResumeTimer);
      this.typingResumeTimer = null;
    }
  }

  private hasQueuedWork(): boolean {
    return this.criticalQueue.length > 0 || this.urgentQueue.length > 0 || this.actionQueue.length > 0;
  }

  private shiftHighestPriority(): TtsQueueItem | undefined {
    return this.criticalQueue.shift() ?? this.urgentQueue.shift() ?? this.actionQueue.shift();
  }

  private pushFrontForLane(item: TtsQueueItem): void {
    if (item.priority === "P0_CRITICAL") {
      this.criticalQueue.unshift(item);
    } else if (item.priority === "P1_URGENT") {
      this.urgentQueue.unshift(item);
    } else if (item.priority === "P2_ACTION") {
      this.actionQueue.unshift(item);
    }
  }

  /**
   * If the currently playing item is REQUEUE_ON_PREEMPT and is being preempted by a strictly
   * higher priority item, push it back to the front of its own lane so it resumes automatically.
   */
  private preservePreemptedActiveIfNeeded(incomingPriority: CanonicalTtsPriority): void {
    const active = this.activeItem;
    if (!active || !this.isPlayingOrLoading) {
      return;
    }
    const incomingRank = priorityRank(incomingPriority);
    const activeRank = priorityRank(active.priority);
    if (
      incomingRank < activeRank &&
      active.persistence === "REQUEUE_ON_PREEMPT" &&
      active.requeueCount < MAX_PREEMPT_REQUEUES
    ) {
      this.pushFrontForLane({
        ...active,
        requeueCount: active.requeueCount + 1,
      });
    }
  }

  setRepeatEnabled(enabled: boolean): void {
    this.repeatEnabled = enabled;
    if (!enabled) {
      this.clearRepeatTimer();
    } else if (!this.isPlayingOrLoading && !this.hasQueuedWork()) {
      this.scheduleRepeat();
    }
  }

  setPlaybackRate(rate: number): void {
    this.playbackRate = Math.min(2, Math.max(0.5, rate));
    this.driver.setRate(this.playbackRate);
  }

  getPlaybackRate(): number {
    return this.playbackRate;
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0.1, Math.round(volume * 100) / 100));
    this.driver.setVolume(this.volume);
  }

  getVolume(): number {
    return this.volume;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.driver.setMuted(muted);
    if (muted) {
      this.clearRepeatTimer();
      this.criticalQueue = [];
      this.urgentQueue = [];
      this.actionQueue = [];
      this.isSpeaking = false;
      this.isPlayingOrLoading = false;
      this.activeItem = null;
      this.emit();
    } else if (this.repeatEnabled && !this.isPlayingOrLoading) {
      this.scheduleRepeat();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  /**
   * Immediately cut off current playback when the voter barges in by speaking (Headphone Full-Duplex STT).
   * Respects `nonInterruptible` single-digit echoes so the voter always hears every entered digit in full,
   * while allowing barge-in to cut off idle full-CNIC read-backs and ambient guidance immediately.
   */
  bargeInStop(): void {
    if (this.activeItem?.nonInterruptible && this.isPlayingOrLoading) {
      return;
    }
    this.clearRepeatTimer();
    this.actionQueue = this.actionQueue.filter((q) => q.nonInterruptible);
    this.pendingBlockedItem = null;
    this.isSpeaking = false;
    this.isPlayingOrLoading = false;
    this.activeItem = null;
    this.driver.stop();
    this.emit();
    if (this.hasQueuedWork()) {
      this.processNext();
    }
  }

  setDefaultMessage(text: string, lang: TtsLanguage, options?: { speakIfIdle?: boolean }): void {
    if (this.muted) {
      return;
    }

    const cleaned = text.trim();
    if (!cleaned) {
      return;
    }
    this.defaultMessage = { text: cleaned, lang };
    if (options?.speakIfIdle && !this.isPlayingOrLoading && !this.hasQueuedWork() && !this.pausedForTyping) {
      const target = this.latestContext ?? this.defaultMessage;
      this.playItem({
        id: this.nextId++,
        text: target.text,
        lang: target.lang,
        priority: "P3_AMBIENT",
        persistence: "EPHEMERAL",
        requeueCount: 0,
      });
    }
  }

  enqueue(
    text: string,
    lang: TtsLanguage,
    options?: {
      priority?: TtsPriority;
      persistence?: TtsPersistence;
      interrupt?: boolean;
      rememberAsLatest?: boolean;
      clearPreviousLatest?: boolean;
      coalesceKey?: string;
      nonInterruptible?: boolean;
    },
  ): void {
    if (this.muted) {
      return;
    }

    const cleaned = text.trim();
    if (!cleaned) {
      return;
    }

    const priority = normalizePriority(options?.priority ?? (options?.interrupt ? "P0_CRITICAL" : "P2_ACTION"));
    const persistence = options?.persistence ?? defaultPersistenceFor(priority, options?.rememberAsLatest);

    this.clearRepeatTimer();
    if (priority === "P0_CRITICAL" || priority === "P1_URGENT") {
      this.pausedForTyping = false;
      this.clearTypingResumeTimer();
    }

    if (options?.clearPreviousLatest) {
      this.latestContext = null;
    }
    if (options?.rememberAsLatest || persistence === "PERSISTENT_CONTEXT") {
      this.latestContext = { text: cleaned, lang };
    }

    const item: TtsQueueItem = {
      id: this.nextId++,
      text: cleaned,
      lang,
      priority,
      persistence,
      coalesceKey: options?.coalesceKey,
      requeueCount: 0,
      nonInterruptible: Boolean(options?.nonInterruptible),
    };

    if (priority === "P0_CRITICAL") {
      if (options?.interrupt !== false) {
        // Preserve any active P1_URGENT REQUEUE_ON_PREEMPT alert so it resumes right after P0 finishes!
        this.preservePreemptedActiveIfNeeded("P0_CRITICAL");
        // Drop stale P0 & ephemeral P2 items, but keep non-ephemeral P1_URGENT queue intact
        this.criticalQueue = [];
        this.actionQueue = [];
        this.pendingBlockedItem = null;
        this.isPlayingOrLoading = false;
        this.isSpeaking = false;
        this.activeItem = null;
        this.driver.stop();
        this.playItem(item);
        return;
      }
      this.criticalQueue.push(item);
      this.emit();
      if (!this.isPlayingOrLoading) {
        this.processNext();
      }
      return;
    }

    if (priority === "P1_URGENT") {
      // Coalesce stale urgent alerts sharing the same coalesceKey (e.g. older session timer ticks)
      if (item.coalesceKey) {
        this.urgentQueue = this.urgentQueue.filter((q) => q.coalesceKey !== item.coalesceKey);
      }
      // Interrupt lower-priority (P2_ACTION / P3_AMBIENT) immediately; queue politely behind active P0_CRITICAL
      const activeRank = this.activeItem ? priorityRank(this.activeItem.priority) : 99;
      if (this.isPlayingOrLoading && activeRank > priorityRank("P1_URGENT")) {
        this.actionQueue = [];
        this.pendingBlockedItem = null;
        this.isPlayingOrLoading = false;
        this.isSpeaking = false;
        this.activeItem = null;
        this.driver.stop();
        this.playItem(item);
        return;
      }
      this.urgentQueue.push(item);
      this.emit();
      if (!this.isPlayingOrLoading) {
        this.processNext();
      }
      return;
    }

    if (priority === "P2_ACTION") {
      const activeRank = this.activeItem ? priorityRank(this.activeItem.priority) : 99;
      const activeProtected = Boolean(this.activeItem?.nonInterruptible && this.isPlayingOrLoading);
      // Never cut off a nonInterruptible single-digit echo or an active P0/P1 alert!
      if (options?.interrupt && !activeProtected && activeRank >= priorityRank("P2_ACTION")) {
        this.actionQueue = [];
        this.pendingBlockedItem = null;
        this.isPlayingOrLoading = false;
        this.isSpeaking = false;
        this.activeItem = null;
        this.driver.stop();
        this.playItem(item);
        return;
      }

      if (this.isPlayingOrLoading && this.activeItem?.priority === "P3_AMBIENT") {
        this.pendingBlockedItem = null;
        this.isPlayingOrLoading = false;
        this.isSpeaking = false;
        this.activeItem = null;
        this.driver.stop();
      }

      if (item.coalesceKey && !item.nonInterruptible) {
        this.actionQueue = this.actionQueue.filter((q) => q.coalesceKey !== item.coalesceKey);
      }
      this.actionQueue.push(item);
      this.emit();
      if (!this.isPlayingOrLoading) {
        this.processNext();
      }
      return;
    }

    // P3_AMBIENT
    if (!this.isPlayingOrLoading && !this.hasQueuedWork()) {
      this.playItem(item);
    }
  }

  clearLatestContext(): void {
    this.latestContext = null;
    this.emit();
  }

  notifyUserTyping(idleReminder?: { text: string; lang: TtsLanguage } | null, delayMs = 2500): void {
    this.pausedForTyping = true;
    this.clearRepeatTimer();
    this.clearTypingResumeTimer();
    this.typingResumeTimer = window.setTimeout(() => {
      this.pausedForTyping = false;
      if (this.isPlayingOrLoading || this.hasQueuedWork()) {
        // Re-arm once active non-interruptible digit queue finishes
        if (idleReminder) {
          this.notifyUserTyping(idleReminder, 1200);
        }
        return;
      }
      const nextMsg = idleReminder ?? this.latestContext ?? this.defaultMessage;
      if (nextMsg) {
        this.playItem({
          id: this.nextId++,
          text: nextMsg.text,
          lang: nextMsg.lang,
          priority: "P3_AMBIENT",
          persistence: "EPHEMERAL",
          requeueCount: 0,
          nonInterruptible: false,
        });
      }
    }, delayMs);
  }

  repeatNow(): void {
    const target = this.latestContext ?? this.defaultMessage;
    if (!target) {
      return;
    }
    this.enqueue(target.text, target.lang, {
      priority: "P0_CRITICAL",
      persistence: this.latestContext !== null ? "PERSISTENT_CONTEXT" : "EPHEMERAL",
      interrupt: true,
      rememberAsLatest: this.latestContext !== null,
    });
  }

  unlockAutoplay(): void {
    if (!this.autoplayWaiting) {
      return;
    }
    this.autoplayWaiting = false;
    const queuedNext = this.shiftHighestPriority();
    const fallbackTarget = this.latestContext ?? this.defaultMessage;
    const item =
      queuedNext ??
      this.pendingBlockedItem ??
      (fallbackTarget
        ? {
            id: this.nextId++,
            text: fallbackTarget.text,
            lang: fallbackTarget.lang,
            priority: "P3_AMBIENT" as const,
            persistence: "EPHEMERAL" as const,
            requeueCount: 0,
          }
        : null);
    this.pendingBlockedItem = null;
    this.emit();
    if (item && !this.isPlayingOrLoading) {
      this.playItem(item);
    }
  }

  destroy(): void {
    this.clearRepeatTimer();
    this.clearTypingResumeTimer();
    this.criticalQueue = [];
    this.urgentQueue = [];
    this.actionQueue = [];
    this.latestContext = null;
    this.pendingBlockedItem = null;
    this.activeItem = null;
    this.isSpeaking = false;
    this.isPlayingOrLoading = false;
    this.autoplayWaiting = false;
    this.pausedForTyping = false;
    this.driver.stop();
    this.emit();
  }

  private processNext(): void {
    if (this.isPlayingOrLoading) {
      return;
    }
    const nextItem = this.shiftHighestPriority();
    if (nextItem) {
      this.emit();
      this.playItem(nextItem);
      return;
    }
    this.activeItem = null;
    this.emit();
    this.scheduleRepeat();
  }

  private scheduleRepeat(): void {
    this.clearRepeatTimer();
    if (!this.repeatEnabled || this.pausedForTyping || this.autoplayWaiting) {
      return;
    }
    const target = this.latestContext ?? this.defaultMessage;
    if (!target) {
      return;
    }
    this.repeatTimer = window.setTimeout(() => {
      if (!this.repeatEnabled || this.pausedForTyping || this.isPlayingOrLoading || this.autoplayWaiting) {
        return;
      }
      if (this.hasQueuedWork()) {
        this.processNext();
        return;
      }
      const repeatTarget = this.latestContext ?? this.defaultMessage;
      if (repeatTarget) {
        this.playItem({
          id: this.nextId++,
          text: repeatTarget.text,
          lang: repeatTarget.lang,
          priority: "P3_AMBIENT",
          persistence: "EPHEMERAL",
          requeueCount: 0,
        });
      }
    }, this.repeatIntervalMs);
  }

  private playItem(item: TtsQueueItem): void {
    if (this.muted) {
      this.isSpeaking = false;
      this.isPlayingOrLoading = false;
      this.activeItem = null;
      this.emit();
      return;
    }
    this.clearRepeatTimer();
    this.isPlayingOrLoading = true;
    this.activeItem = item;
    this.emit();

    void this.driver.speak(item.text, {
      lang: item.lang,
      rate: this.playbackRate,
      volume: this.volume,
      muted: this.muted,
      onStart: () => {
        this.autoplayWaiting = false;
        this.pendingBlockedItem = null;
        this.isSpeaking = true;
        this.emit();
      },
      onEnd: () => {
        this.isSpeaking = false;
        this.isPlayingOrLoading = false;
        this.emit();
        this.processNext();
      },
      onBlocked: () => {
        this.isSpeaking = false;
        this.isPlayingOrLoading = false;
        this.autoplayWaiting = true;
        this.pendingBlockedItem = item;
        this.emit();
      },
      onError: () => {
        this.isSpeaking = false;
        this.isPlayingOrLoading = false;
        this.emit();
        this.processNext();
      },
    });
  }
}
