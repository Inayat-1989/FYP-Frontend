import {
  setActiveMuted,
  setActivePlaybackRate,
  setActiveVolume,
  speakText,
  stopSpeaking,
  type TtsLanguage,
} from "./tts";

export type TtsPriority = "CRITICAL" | "ACTION" | "AMBIENT";

export interface TtsQueueItem {
  id: number;
  text: string;
  lang: TtsLanguage;
  priority: TtsPriority;
  coalesceKey?: string;
}

export interface TtsEngineSnapshot {
  isSpeaking: boolean;
  autoplayWaiting: boolean;
  currentText: string;
  currentPriority: TtsPriority | null;
  queueLength: number;
  hasLatestContext: boolean;
}

type Listener = (snapshot: TtsEngineSnapshot) => void;

const DEFAULT_REPEAT_INTERVAL_MS = 5000;

/**
 * 3-Tier Priority Queue TTS Engine for Zero-Silence Accessible Voting.
 *
 * Priority tiers:
 * 1. CRITICAL — Errors, eligibility rejections, fingerprint prompts, Esc clear, Tab language switch.
 *    Immediately interrupts current audio, clears older queued items, and speaks right away.
 * 2. ACTION — Button clicks, digit echo, backspace echo, milestones, invalid key alerts, "Checking CNIC...".
 *    Interrupts AMBIENT guidance immediately for instant tactile responsiveness; queues cleanly behind
 *    CRITICAL items; coalesces rapid repeated keys (e.g. fast typing digits) so audio never lags behind.
 * 3. AMBIENT — Idle repeat loop (5 seconds after finishing). Repeats `latestContext` whenever an active
 *    status/error exists, otherwise speaks the page's structured 3-part `defaultMessage`.
 */
export class TtsQueueEngine {
  private criticalQueue: TtsQueueItem[] = [];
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
  private playbackRate = 1;
  private volume = 1;
  private muted = false;

  private listeners = new Set<Listener>();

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
      queueLength: this.criticalQueue.length + this.actionQueue.length,
      hasLatestContext: this.latestContext !== null,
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

  setRepeatEnabled(enabled: boolean): void {
    this.repeatEnabled = enabled;
    if (!enabled) {
      this.clearRepeatTimer();
    } else if (!this.isPlayingOrLoading && this.criticalQueue.length === 0 && this.actionQueue.length === 0) {
      this.scheduleRepeat();
    }
  }

  setPlaybackRate(rate: number): void {
    this.playbackRate = Math.min(2, Math.max(0.5, rate));
    setActivePlaybackRate(this.playbackRate);
  }

  getPlaybackRate(): number {
    return this.playbackRate;
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0.1, Math.round(volume * 100) / 100));
    setActiveVolume(this.volume);
  }

  getVolume(): number {
    return this.volume;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    setActiveMuted(muted);
    if (muted) {
      this.clearRepeatTimer();
      this.criticalQueue = [];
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
   * Set the baseline 3-part default screen narration (spoken when queue & latestContext are empty).
   */
  setDefaultMessage(text: string, lang: TtsLanguage, options?: { speakIfIdle?: boolean }): void {
    if (this.muted) {
      return;
    }

    const cleaned = text.trim();
    if (!cleaned) {
      return;
    }
    this.defaultMessage = { text: cleaned, lang };
    if (
      options?.speakIfIdle &&
      !this.isPlayingOrLoading &&
      this.criticalQueue.length === 0 &&
      this.actionQueue.length === 0 &&
      !this.pausedForTyping
    ) {
      const target = this.latestContext ?? this.defaultMessage;
      this.playItem({
        id: this.nextId++,
        text: target.text,
        lang: target.lang,
        priority: "AMBIENT",
      });
    }
  }

  /**
   * Enqueue a spoken message at CRITICAL, ACTION, or AMBIENT priority.
   */
  enqueue(
    text: string,
    lang: TtsLanguage,
    options?: {
      priority?: TtsPriority;
      interrupt?: boolean;
      rememberAsLatest?: boolean;
      clearPreviousLatest?: boolean;
      coalesceKey?: string;
    },
  ): void {
    if (this.muted) {
      return;
    }

    const cleaned = text.trim();
    if (!cleaned) {
      return;
    }

    const priority: TtsPriority = options?.priority ?? (options?.interrupt ? "CRITICAL" : "ACTION");

    this.clearRepeatTimer();
    if (priority === "CRITICAL") {
      this.pausedForTyping = false;
      this.clearTypingResumeTimer();
    }

    if (options?.clearPreviousLatest) {
      this.latestContext = null;
    }
    if (options?.rememberAsLatest) {
      this.latestContext = { text: cleaned, lang };
    }

    const item: TtsQueueItem = {
      id: this.nextId++,
      text: cleaned,
      lang,
      priority,
      coalesceKey: options?.coalesceKey,
    };

    if (priority === "CRITICAL") {
      if (options?.interrupt !== false) {
        this.criticalQueue = [];
        this.actionQueue = [];
        this.pendingBlockedItem = null;
        this.isPlayingOrLoading = false;
        this.isSpeaking = false;
        this.activeItem = null;
        stopSpeaking();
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

    if (priority === "ACTION") {
      // Any newer interactive update with interrupt=true IMMEDIATELY stops whatever is currently
      // speaking (including older milestones, ambient loops, or prior alerts) and clears stale
      // pending ACTION items so the latest update starts immediately without waiting.
      if (options?.interrupt) {
        this.actionQueue = [];
        this.pendingBlockedItem = null;
        this.isPlayingOrLoading = false;
        this.isSpeaking = false;
        this.activeItem = null;
        stopSpeaking();
        this.playItem(item);
        return;
      }

      // If an AMBIENT repeat is currently speaking, interrupt it right away so follow-up actions feel instant.
      if (this.isPlayingOrLoading && this.activeItem?.priority === "AMBIENT") {
        this.pendingBlockedItem = null;
        this.isPlayingOrLoading = false;
        this.isSpeaking = false;
        this.activeItem = null;
        stopSpeaking();
      }

      // Coalesce stale pending items sharing the same coalesceKey.
      if (item.coalesceKey) {
        this.actionQueue = this.actionQueue.filter((q) => q.coalesceKey !== item.coalesceKey);
      }

      this.actionQueue.push(item);
      this.emit();
      if (!this.isPlayingOrLoading) {
        this.processNext();
      }
      return;
    }

    // AMBIENT
    if (!this.isPlayingOrLoading && this.criticalQueue.length === 0 && this.actionQueue.length === 0) {
      this.playItem(item);
    }
  }

  /**
   * Clear remembered latest status/error so subsequent repeats return to the page's default 3-part narration.
   */
  clearLatestContext(): void {
    this.latestContext = null;
    this.emit();
  }

  /**
   * Pause ambient repeat loop while voter is actively typing digits; automatically resume after 5s idle.
   */
  notifyUserTyping(idleReminder?: { text: string; lang: TtsLanguage } | null): void {
    this.pausedForTyping = true;
    this.clearRepeatTimer();
    this.clearTypingResumeTimer();
    this.typingResumeTimer = window.setTimeout(() => {
      this.pausedForTyping = false;
      if (this.isPlayingOrLoading || this.criticalQueue.length > 0 || this.actionQueue.length > 0) {
        return;
      }
      const nextMsg = idleReminder ?? this.latestContext ?? this.defaultMessage;
      if (nextMsg) {
        this.playItem({
          id: this.nextId++,
          text: nextMsg.text,
          lang: nextMsg.lang,
          priority: "AMBIENT",
        });
      }
    }, this.repeatIntervalMs);
  }

  /**
   * Immediately repeat the latest active message (or default 3-part screen narration if none is active).
   */
  repeatNow(): void {
    const target = this.latestContext ?? this.defaultMessage;
    if (!target) {
      return;
    }
    this.enqueue(target.text, target.lang, {
      priority: "CRITICAL",
      interrupt: true,
      rememberAsLatest: this.latestContext !== null,
    });
  }

  /**
   * Called on the first user gesture when browser autoplay blocked initial page-load audio.
   */
  unlockAutoplay(): void {
    if (!this.autoplayWaiting) {
      return;
    }
    this.autoplayWaiting = false;
    const queuedNext = this.criticalQueue.shift() ?? this.actionQueue.shift();
    const fallbackTarget = this.latestContext ?? this.defaultMessage;
    const item =
      queuedNext ??
      this.pendingBlockedItem ??
      (fallbackTarget
        ? { id: this.nextId++, text: fallbackTarget.text, lang: fallbackTarget.lang, priority: "AMBIENT" as const }
        : null);
    this.pendingBlockedItem = null;
    this.emit();
    if (item && !this.isPlayingOrLoading) {
      this.playItem(item);
    }
  }

  /**
   * Fully reset timers and audio on unmount.
   */
  destroy(): void {
    this.clearRepeatTimer();
    this.clearTypingResumeTimer();
    this.criticalQueue = [];
    this.actionQueue = [];
    this.latestContext = null;
    this.pendingBlockedItem = null;
    this.activeItem = null;
    this.isSpeaking = false;
    this.isPlayingOrLoading = false;
    this.autoplayWaiting = false;
    this.pausedForTyping = false;
    stopSpeaking();
    this.emit();
  }

  private processNext(): void {
    if (this.isPlayingOrLoading) {
      return;
    }
    const nextItem = this.criticalQueue.shift() ?? this.actionQueue.shift();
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
      if (
        !this.repeatEnabled ||
        this.pausedForTyping ||
        this.isPlayingOrLoading ||
        this.autoplayWaiting
      ) {
        return;
      }
      if (this.criticalQueue.length > 0 || this.actionQueue.length > 0) {
        this.processNext();
        return;
      }
      const repeatTarget = this.latestContext ?? this.defaultMessage;
      if (repeatTarget) {
        this.playItem({
          id: this.nextId++,
          text: repeatTarget.text,
          lang: repeatTarget.lang,
          priority: "AMBIENT",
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

    void speakText(item.text, {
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
