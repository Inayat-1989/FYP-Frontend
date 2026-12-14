import { Contrast, Gauge, LogOut, Mic, MicOff, Minus, Plus, SunDim, Volume1, Volume2, VolumeX } from "lucide-react";
import { motion } from "motion/react";
import type { SttStatus } from "@/accessibility/sttEngine";
import type { TtsLanguage } from "@/accessibility/tts";
import { AudioEqualizer } from "@/components/booth/AudioEqualizer";
import type { BoothBrightness, BoothTextScale, BoothTtsRate } from "@/context/BoothAccessibilityContext";
import { cn } from "@/lib/cn";
import { SPRING_INDICATOR } from "@/styles/motion";

export interface BoothHeaderProps {
  titleUr?: string;
  titleEn?: string;
  language: TtsLanguage;
  onLanguageChange: (lang: TtsLanguage) => void;
  highContrast: boolean;
  onToggleHighContrast: () => void;
  brightness?: BoothBrightness;
  onToggleBrightness?: () => void;
  textScale: BoothTextScale;
  onIncreaseTextScale: () => void;
  onDecreaseTextScale: () => void;
  ttsSpeaking: boolean;
  ttsRate: BoothTtsRate;
  onCycleTtsRate: () => void;
  volume: number;
  muted: boolean;
  onToggleMute: () => void;
  onIncreaseVolume: () => void;
  onDecreaseVolume: () => void;
  sttStatus: SttStatus;
  onToggleMic: () => void;
  onLogout?: () => void;
  loggingOut?: boolean;
}

function KeyHint({ children, dark }: { children: string; dark?: boolean }) {
  return (
    <kbd
      aria-hidden="true"
      className={cn(
        "hidden xl:inline-flex items-center justify-center rounded-[3px] px-1 py-0 text-[9.5px] font-semibold leading-4 tabular-nums",
        dark ? "bg-black/25 text-current" : "bg-white/15 text-white/90",
      )}
    >
      {children}
    </kbd>
  );
}

export function BoothHeader({
  titleUr = "قومی ای ووٹنگ سسٹم",
  titleEn = "National E-Voting System",
  language,
  onLanguageChange,
  highContrast,
  onToggleHighContrast,
  brightness = "normal",
  onToggleBrightness,
  textScale,
  onIncreaseTextScale,
  onDecreaseTextScale,
  ttsSpeaking,
  ttsRate,
  onCycleTtsRate,
  volume,
  muted,
  onToggleMute,
  onIncreaseVolume,
  onDecreaseVolume,
  sttStatus,
  onToggleMic,
  onLogout,
  loggingOut = false,
}: BoothHeaderProps) {
  const isUrdu = language === "ur";
  const isMicActive = sttStatus === "listening" || sttStatus === "paused_for_tts" || sttStatus === "processing";
  const volumePct = Math.round(volume * 100);

  const ghostBtn = highContrast
    ? "text-white hover:bg-white/15 border border-transparent hover:border-[#FFD60A]"
    : "text-white/90 hover:text-white hover:bg-white/12";

  const groupWrap = highContrast ? "border border-white/40 bg-black" : "bg-black/15";

  return (
    <header
      className={cn(
        "w-full border-b px-4 py-2 sm:px-6",
        highContrast
          ? "border-b-2 border-[#FFD60A] bg-black text-white"
          : "border-[var(--brand-header-border)] bg-brand-header text-brand-header-fg",
      )}
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
        {/* Clean Minimal Brand */}
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-control)]",
              highContrast ? "bg-[#FFD60A] text-black" : "bg-white/14 text-white",
            )}
          >
            <svg viewBox="0 0 24 24" className="size-4 fill-current">
              <path d="M14.5 4.2a7.8 7.8 0 1 0 5 13.8A6.5 6.5 0 1 1 14.5 4.2Z" />
              <circle cx="17.2" cy="8.6" r="1.4" />
            </svg>
          </span>
          <h1
            className={cn(
              "truncate text-sm font-medium tracking-[-0.01em]",
              isUrdu ? "font-urdu-text text-base leading-normal" : "font-display",
            )}
          >
            {isUrdu ? titleUr : titleEn}
          </h1>
        </div>

        {/* Complete Blind-First Accessibility Bar (Every Control Has Keyboard + Voice + Button Parity) */}
        <div dir="ltr" className="flex flex-wrap items-center gap-1.5">
          {/* Mute (V) + Volume Down ([) / Up (]) */}
          <div className={cn("inline-flex items-center rounded-[var(--radius-control)] p-0.5", groupWrap)}>
            <button
              type="button"
              onClick={onToggleMute}
              aria-pressed={muted}
              aria-keyshortcuts="v"
              aria-label={muted ? "Unmute voice guidance (V)" : "Mute voice guidance (V)"}
              title={muted ? "Unmute Voice (V)" : "Mute Voice (V)"}
              className={cn(
                "ds-focus inline-flex h-7 items-center gap-1 rounded-[4px] px-2 text-xs font-medium transition-colors cursor-pointer",
                muted
                  ? highContrast
                    ? "bg-[#FFD60A] text-black"
                    : "bg-red-600 text-white"
                  : ghostBtn,
              )}
            >
              {muted ? (
                <VolumeX className="size-3.5" />
              ) : ttsSpeaking ? (
                <AudioEqualizer active tone="inverted" />
              ) : (
                <Volume2 className="size-3.5" />
              )}
              <span className="hidden md:inline">{muted ? "Muted" : "Voice"}</span>
              <KeyHint dark={muted && highContrast}>V</KeyHint>
            </button>

            <button
              type="button"
              onClick={onDecreaseVolume}
              disabled={volumePct <= 20}
              aria-keyshortcuts="["
              aria-label="Decrease voice volume ([)"
              title="Volume Down ([)"
              className={cn(
                "ds-focus inline-flex h-7 items-center gap-0.5 rounded-[4px] px-1.5 transition-colors disabled:opacity-35 cursor-pointer",
                ghostBtn,
              )}
            >
              <Volume1 className="size-3.5" />
              <KeyHint>[</KeyHint>
            </button>

            <span className="min-w-8 text-center text-[11px] font-medium tabular-nums text-white/90">
              {muted ? "0%" : `${volumePct}%`}
            </span>

            <button
              type="button"
              onClick={onIncreaseVolume}
              disabled={!muted && volumePct >= 100}
              aria-keyshortcuts="]"
              aria-label="Increase voice volume (])"
              title="Volume Up (])"
              className={cn(
                "ds-focus inline-flex h-7 items-center gap-0.5 rounded-[4px] px-1.5 transition-colors disabled:opacity-35 cursor-pointer",
                ghostBtn,
              )}
            >
              <Plus className="size-3.5" />
              <KeyHint>]</KeyHint>
            </button>
          </div>

          {/* Speech Speed Cycle (S) */}
          <button
            type="button"
            onClick={onCycleTtsRate}
            aria-keyshortcuts="s"
            aria-label={`Speech speed ${ttsRate}x. Press S to change speed.`}
            title="Speech Speed (S) — 0.5x / 1x / 1.5x / 2x"
            className={cn(
              "ds-focus inline-flex h-8 items-center gap-1 rounded-[var(--radius-control)] px-2 text-xs font-medium tabular-nums transition-colors cursor-pointer",
              groupWrap,
              ghostBtn,
            )}
          >
            <Gauge className="size-3.5 opacity-80" />
            <span>{ttsRate}x</span>
            <KeyHint>S</KeyHint>
          </button>

          {/* Echo-Safe Half-Duplex Microphone (M) */}
          <button
            type="button"
            onClick={onToggleMic}
            aria-pressed={isMicActive}
            aria-keyshortcuts="m"
            aria-label={isMicActive ? "Pause voice microphone (M)" : "Resume voice microphone (M)"}
            title={
              sttStatus === "paused_for_tts"
                ? "Mic Active (auto-paused while voice speaks) — Press M to pause"
                : isMicActive
                  ? "Mic Active — Press M to pause"
                  : "Mic Paused — Press M to enable"
            }
            className={cn(
              "ds-focus inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] px-2 text-xs font-medium transition-colors cursor-pointer",
              isMicActive
                ? highContrast
                  ? "bg-[#FFD60A] text-black"
                  : "bg-emerald-500 text-white"
                : cn(groupWrap, ghostBtn),
            )}
          >
            {isMicActive ? (
              <Mic className={cn("size-3.5", sttStatus === "listening" && "animate-pulse")} />
            ) : (
              <MicOff className="size-3.5" />
            )}
            <span className="hidden lg:inline">
              {sttStatus === "paused_for_tts" ? "Mic Ready" : isMicActive ? "Mic On" : "Mic Off"}
            </span>
            <KeyHint dark={isMicActive && highContrast}>M</KeyHint>
          </button>

          {/* Text Zoom Out (-) / Scale / Zoom In (+) */}
          <div className={cn("inline-flex items-center rounded-[var(--radius-control)] p-0.5", groupWrap)}>
            <button
              type="button"
              onClick={onDecreaseTextScale}
              disabled={textScale <= 100}
              aria-keyshortcuts="-"
              aria-label="Decrease text size (-)"
              title="Zoom Out Text (-)"
              className={cn(
                "ds-focus inline-flex size-7 items-center justify-center rounded-[4px] transition-colors disabled:opacity-35 cursor-pointer",
                ghostBtn,
              )}
            >
              <Minus className="size-3.5" />
            </button>
            <span className="min-w-9 text-center text-[11px] font-medium tabular-nums text-white/90">
              {textScale}%
            </span>
            <button
              type="button"
              onClick={onIncreaseTextScale}
              disabled={textScale >= 150}
              aria-keyshortcuts="+"
              aria-label="Increase text size (+)"
              title="Zoom In Text (+)"
              className={cn(
                "ds-focus inline-flex size-7 items-center justify-center rounded-[4px] transition-colors disabled:opacity-35 cursor-pointer",
                ghostBtn,
              )}
            >
              <Plus className="size-3.5" />
            </button>
          </div>

          {/* Screen Brightness Dimmer (B) */}
          {onToggleBrightness ? (
            <button
              type="button"
              onClick={onToggleBrightness}
              aria-pressed={brightness === "dim"}
              aria-keyshortcuts="b"
              aria-label={brightness === "dim" ? "Restore normal screen brightness (B)" : "Dim screen brightness (B)"}
              title={brightness === "dim" ? "Screen Dimmed — Press B for normal" : "Dim Screen Brightness (B)"}
              className={cn(
                "ds-focus inline-flex h-8 items-center gap-1 rounded-[var(--radius-control)] px-2 text-xs font-medium transition-colors cursor-pointer",
                brightness === "dim"
                  ? highContrast
                    ? "bg-[#FFD60A] text-black"
                    : "bg-white/25 text-white"
                  : cn(groupWrap, ghostBtn),
              )}
            >
              <SunDim className="size-3.5" />
              <KeyHint dark={brightness === "dim" && highContrast}>B</KeyHint>
            </button>
          ) : null}

          {/* High Contrast Toggle (H) */}
          <button
            type="button"
            onClick={onToggleHighContrast}
            aria-pressed={highContrast}
            aria-keyshortcuts="h"
            aria-label="Toggle high contrast mode (H)"
            title="High Contrast (H)"
            className={cn(
              "ds-focus inline-flex h-8 items-center gap-1 rounded-[var(--radius-control)] px-2 text-xs font-medium transition-colors cursor-pointer",
              highContrast ? "bg-[#FFD60A] text-black" : cn(groupWrap, ghostBtn),
            )}
          >
            <Contrast className="size-3.5" />
            <KeyHint dark={highContrast}>H</KeyHint>
          </button>

          {/* Animated Urdu <-> English Switch (Tab) */}
          <div
            role="group"
            aria-label="Language switch (Tab)"
            title="Switch Language (Tab)"
            className={cn(
              "inline-flex items-center rounded-[var(--radius-control)] p-0.5",
              highContrast ? "border border-[#FFD60A] bg-black" : "bg-black/20",
            )}
          >
            {(
              [
                { code: "ur" as const, label: "اردو" },
                { code: "en" as const, label: "EN" },
              ] as const
            ).map((opt) => {
              const active = language === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => onLanguageChange(opt.code)}
                  aria-pressed={active}
                  aria-keyshortcuts="Tab"
                  className={cn(
                    "ds-focus relative rounded-[4px] px-2.5 py-0.5 text-xs font-medium transition-colors cursor-pointer",
                    active
                      ? highContrast
                        ? "text-black"
                        : "text-[#046A38]"
                      : "text-white/80 hover:text-white",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="booth-lang-active-pill"
                      transition={SPRING_INDICATOR}
                      className={cn(
                        "absolute inset-0 rounded-[4px]",
                        highContrast ? "bg-[#FFD60A]" : "bg-white",
                      )}
                    />
                  ) : null}
                  <span
                    className={cn(
                      "relative z-10",
                      opt.code === "ur" && "font-urdu-text leading-snug text-[13px]",
                    )}
                  >
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Explicit Always-Available Logout Button when Authenticated (L) */}
          {onLogout ? (
            <button
              type="button"
              disabled={loggingOut}
              onClick={onLogout}
              aria-keyshortcuts="l"
              aria-label="Sign out of voting booth (L)"
              title="Sign Out (L)"
              className={cn(
                "ds-focus inline-flex h-8 items-center gap-1 rounded-[var(--radius-control)] px-2.5 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer",
                highContrast
                  ? "border border-[#FFD60A] bg-black text-[#FFD60A] hover:bg-[#FFD60A] hover:text-black"
                  : "bg-red-600/90 text-white hover:bg-red-600",
              )}
            >
              <LogOut className="size-3.5" />
              <span className="hidden sm:inline">{isUrdu ? "لاگ آؤٹ" : "Logout"}</span>
              <KeyHint>L</KeyHint>
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
