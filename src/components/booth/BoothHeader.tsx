import {
  Contrast,
  Gauge,
  Headphones,
  LogOut,
  Mic,
  MicOff,
  Minus,
  Plus,
  Speaker,
  SunDim,
  Volume2,
  VolumeX,
} from "lucide-react";
import { motion } from "motion/react";
import { useId } from "react";
import type { SttBargeInMode, SttStatus } from "@/accessibility/sttEngine";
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
  bargeInMode?: SttBargeInMode;
  onToggleBargeInMode?: () => void;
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

/**
 * Authentic Pakistan Flag green-field emblem:
 * Deep civic green (#01411C) with 45°-tilted waxing white crescent and crisp 5-pointed star.
 */
function PakistanFlagEmblem({ highContrast }: { highContrast: boolean }) {
  const maskId = useId();
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] ring-1",
        highContrast
          ? "bg-[#FFD60A] text-black ring-[#FFD60A]"
          : "bg-[#01411C] text-white ring-white/25 shadow-xs",
      )}
    >
      <svg viewBox="0 0 32 32" className="size-6" fill="none" role="img" aria-hidden="true">
        <defs>
          <mask id={maskId}>
            <rect width="32" height="32" fill="black" />
            <circle cx="14.5" cy="17.2" r="9.2" fill="white" />
            <circle cx="17.0" cy="14.7" r="8.2" fill="black" />
          </mask>
        </defs>
        {/* Waxing crescent tilted cleanly toward upper-right cusp */}
        <rect width="32" height="32" fill="currentColor" mask={`url(#${maskId})`} />
        {/* Sharp 5-pointed heraldic star nestled along the 45° diagonal */}
        <polygon
          fill="currentColor"
          points="22.15,9.55 21.03,11.87 22.81,13.73 20.26,13.39 19.04,15.66 18.57,13.13 16.04,12.66 18.31,11.44 17.97,8.89 19.83,10.67"
        />
      </svg>
    </span>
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
  bargeInMode = "headphone_full_duplex",
  onToggleBargeInMode,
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
      dir="ltr"
      className={cn(
        "w-full overflow-x-clip border-b px-3 py-2 sm:px-5",
        highContrast
          ? "border-b-2 border-[#FFD60A] bg-black text-white"
          : "border-[var(--brand-header-border)] bg-brand-header text-brand-header-fg",
      )}
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2 xl:flex-row xl:items-center xl:justify-between xl:gap-3">
        {/* Brand Block: Never hidden or clipped at any viewport width; fixed LTR anchor so Urdu <-> EN never flips navbar */}
        <div className="flex shrink-0 items-center justify-between gap-2 xl:justify-start">
          <div className="flex shrink-0 items-center gap-2.5">
            <PakistanFlagEmblem highContrast={highContrast} />
            <h1
              dir={isUrdu ? "rtl" : "ltr"}
              title={isUrdu ? titleUr : titleEn}
              className={cn(
                "truncate whitespace-nowrap text-sm font-medium tracking-[-0.01em] max-w-[240px] sm:max-w-[320px] xl:w-[228px] xl:max-w-[228px]",
                isUrdu ? "font-urdu-text text-base leading-normal xl:text-right" : "font-display xl:text-left",
              )}
            >
              {isUrdu ? titleUr : titleEn}
            </h1>
          </div>

          {/* Mobile/Compact quick Language Switch on Row 1 when stacked below xl */}
          <div className="flex items-center gap-1.5 xl:hidden">
            <div
              role="group"
              aria-label="Language switch (Tab)"
              title="Switch Language (Tab)"
              className={cn(
                "inline-flex shrink-0 items-center rounded-[var(--radius-control)] p-0.5",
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
                      "ds-focus relative inline-flex h-7 w-[42px] items-center justify-center rounded-[4px] text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? highContrast
                          ? "text-black"
                          : "text-[#046A38]"
                        : "text-white/80 hover:text-white",
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId="booth-lang-active-pill-compact"
                        transition={SPRING_INDICATOR}
                        className={cn(
                          "absolute inset-0 rounded-[4px]",
                          highContrast ? "bg-[#FFD60A]" : "bg-white",
                        )}
                      />
                    ) : null}
                    <span
                      className={cn(
                        "relative z-10 whitespace-nowrap",
                        opt.code === "ur" && "font-urdu-text text-[12px] leading-none",
                      )}
                    >
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
            {onLogout ? (
              <button
                type="button"
                disabled={loggingOut}
                onClick={onLogout}
                aria-keyshortcuts="l"
                aria-label="Sign out of voting booth (L)"
                title="Sign Out (L)"
                className={cn(
                  "ds-focus inline-flex h-8 w-[84px] shrink-0 items-center justify-center gap-1 rounded-[var(--radius-control)] text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-50 cursor-pointer",
                  highContrast
                    ? "border border-[#FFD60A] bg-black text-[#FFD60A] hover:bg-[#FFD60A] hover:text-black"
                    : "bg-red-600/90 text-white hover:bg-red-600",
                )}
              >
                <LogOut className="size-3.5 shrink-0" />
                <span className={cn(isUrdu && "font-urdu-text text-xs leading-none")}>
                  {isUrdu ? "لاگ آؤٹ" : "Logout"}
                </span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Fixed-Width Zero-Shift Accessibility Controls Bar — wraps cleanly on small viewports, zero scrollbar */}
        <div
          dir="ltr"
          className="flex flex-wrap items-center justify-center gap-1.5 xl:flex-nowrap xl:justify-end"
        >
          {/* Mute (V) + Volume Down ([) / % / Volume Up (]) — strict fixed widths prevent any jump */}
          <div className={cn("inline-flex shrink-0 items-center rounded-[var(--radius-control)] p-0.5", groupWrap)}>
            <button
              type="button"
              onClick={onToggleMute}
              aria-pressed={muted}
              aria-keyshortcuts="v"
              aria-label={muted ? "Unmute voice guidance (V)" : "Mute voice guidance (V)"}
              title={muted ? "Unmute Voice (V)" : "Mute Voice (V)"}
              className={cn(
                "ds-focus inline-flex h-7 w-8 shrink-0 items-center justify-center gap-1 rounded-[4px] text-xs font-medium transition-colors cursor-pointer xl:w-[50px]",
                muted
                  ? highContrast
                    ? "bg-[#FFD60A] text-black"
                    : "bg-red-600 text-white"
                  : ghostBtn,
              )}
            >
              <span className="inline-flex size-4 shrink-0 items-center justify-center">
                {muted ? (
                  <VolumeX className="size-3.5" />
                ) : ttsSpeaking ? (
                  <AudioEqualizer active tone="inverted" />
                ) : (
                  <Volume2 className="size-3.5" />
                )}
              </span>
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
                "ds-focus inline-flex h-7 w-7 shrink-0 items-center justify-center gap-0.5 rounded-[4px] transition-colors disabled:opacity-35 cursor-pointer xl:w-10",
                ghostBtn,
              )}
            >
              <Minus className="size-3.5 shrink-0" />
              <KeyHint>[</KeyHint>
            </button>

            <span className="w-9 shrink-0 text-center text-[11px] font-medium tabular-nums text-white/90">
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
                "ds-focus inline-flex h-7 w-7 shrink-0 items-center justify-center gap-0.5 rounded-[4px] transition-colors disabled:opacity-35 cursor-pointer xl:w-10",
                ghostBtn,
              )}
            >
              <Plus className="size-3.5 shrink-0" />
              <KeyHint>]</KeyHint>
            </button>
          </div>

          {/* Speech Speed Cycle (S) — fixed width so 0.75x / 1x / 1.12x / 1.5x / 2x never shift neighbors */}
          <button
            type="button"
            onClick={onCycleTtsRate}
            aria-keyshortcuts="s"
            aria-label={`Speech speed ${ttsRate}x. Press S to change speed.`}
            title="Speech Speed (S) — 0.75x / 1x / 1.12x / 1.5x / 2x"
            className={cn(
              "ds-focus inline-flex h-8 w-[64px] shrink-0 items-center justify-center gap-1 rounded-[var(--radius-control)] text-xs font-medium tabular-nums transition-colors cursor-pointer xl:w-[82px]",
              groupWrap,
              ghostBtn,
            )}
          >
            <Gauge className="size-3.5 shrink-0 opacity-80" />
            <span className="w-[34px] text-center">{ttsRate}x</span>
            <KeyHint>S</KeyHint>
          </button>

          {/* Voice Microphone (M) — fixed width */}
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
              "ds-focus inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1 rounded-[var(--radius-control)] text-xs font-medium transition-colors cursor-pointer xl:w-[50px]",
              isMicActive
                ? highContrast
                  ? "bg-[#FFD60A] text-black"
                  : "bg-emerald-500 text-white"
                : cn(groupWrap, ghostBtn),
            )}
          >
            <span className="inline-flex size-4 shrink-0 items-center justify-center">
              {isMicActive ? (
                <Mic className={cn("size-3.5", sttStatus === "listening" && "animate-pulse")} />
              ) : (
                <MicOff className="size-3.5" />
              )}
            </span>
            <KeyHint dark={isMicActive && highContrast}>M</KeyHint>
          </button>

          {/* Interruptible Voice (Default) vs Speaker Echo-Safe Toggle (Alt+B) — fixed width */}
          {onToggleBargeInMode ? (
            <button
              type="button"
              onClick={onToggleBargeInMode}
              aria-pressed={bargeInMode === "headphone_full_duplex"}
              aria-keyshortcuts="Alt+b"
              aria-label={
                bargeInMode === "headphone_full_duplex"
                  ? "Interruptible voice mode active (default). Press Alt+B for speaker echo-safe mode."
                  : "Speaker echo-safe mode active. Press Alt+B to restore interruptible voice mode."
              }
              title={
                bargeInMode === "headphone_full_duplex"
                  ? "Interruptible Voice ON (Default — Alt+B for Speaker Echo-Safe)"
                  : "Speaker Echo-Safe ON (Alt+B for Interruptible Voice)"
              }
              className={cn(
                "ds-focus inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1 rounded-[var(--radius-control)] text-xs font-medium transition-colors cursor-pointer xl:w-[68px]",
                bargeInMode === "speaker_echo_safe"
                  ? highContrast
                    ? "bg-[#FFD60A] text-black"
                    : "bg-white/25 text-white"
                  : cn(groupWrap, ghostBtn),
              )}
            >
              <span className="inline-flex size-4 shrink-0 items-center justify-center">
                {bargeInMode === "headphone_full_duplex" ? (
                  <Headphones className="size-3.5" />
                ) : (
                  <Speaker className="size-3.5" />
                )}
              </span>
              <KeyHint dark={bargeInMode === "speaker_echo_safe" && highContrast}>Alt+B</KeyHint>
            </button>
          ) : null}

          {/* Text Zoom Out (-) / Scale / Zoom In (+) — fixed widths */}
          <div className={cn("inline-flex shrink-0 items-center rounded-[var(--radius-control)] p-0.5", groupWrap)}>
            <button
              type="button"
              onClick={onDecreaseTextScale}
              disabled={textScale <= 100}
              aria-keyshortcuts="-"
              aria-label="Decrease text size (-)"
              title="Zoom Out Text (-)"
              className={cn(
                "ds-focus inline-flex size-7 shrink-0 items-center justify-center rounded-[4px] transition-colors disabled:opacity-35 cursor-pointer",
                ghostBtn,
              )}
            >
              <Minus className="size-3.5" />
            </button>
            <span className="w-9 shrink-0 text-center text-[11px] font-medium tabular-nums text-white/90">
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
                "ds-focus inline-flex size-7 shrink-0 items-center justify-center rounded-[4px] transition-colors disabled:opacity-35 cursor-pointer",
                ghostBtn,
              )}
            >
              <Plus className="size-3.5" />
            </button>
          </div>

          {/* Screen Brightness Dimmer (B) — fixed width */}
          {onToggleBrightness ? (
            <button
              type="button"
              onClick={onToggleBrightness}
              aria-pressed={brightness === "dim"}
              aria-keyshortcuts="b"
              aria-label={brightness === "dim" ? "Restore normal screen brightness (B)" : "Dim screen brightness (B)"}
              title={brightness === "dim" ? "Screen Dimmed — Press B for normal" : "Dim Screen Brightness (B)"}
              className={cn(
                "ds-focus inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1 rounded-[var(--radius-control)] text-xs font-medium transition-colors cursor-pointer xl:w-[50px]",
                brightness === "dim"
                  ? highContrast
                    ? "bg-[#FFD60A] text-black"
                    : "bg-white/25 text-white"
                  : cn(groupWrap, ghostBtn),
              )}
            >
              <SunDim className="size-3.5 shrink-0" />
              <KeyHint dark={brightness === "dim" && highContrast}>B</KeyHint>
            </button>
          ) : null}

          {/* High Contrast Toggle (H) — fixed width */}
          <button
            type="button"
            onClick={onToggleHighContrast}
            aria-pressed={highContrast}
            aria-keyshortcuts="h"
            aria-label="Toggle high contrast mode (H)"
            title="High Contrast (H)"
            className={cn(
              "ds-focus inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1 rounded-[var(--radius-control)] text-xs font-medium transition-colors cursor-pointer xl:w-[50px]",
              highContrast ? "bg-[#FFD60A] text-black" : cn(groupWrap, ghostBtn),
            )}
          >
            <Contrast className="size-3.5 shrink-0" />
            <KeyHint dark={highContrast}>H</KeyHint>
          </button>

          {/* Desktop Animated Urdu <-> English Switch (Tab) — fixed 42px pills, only pill slides */}
          <div
            role="group"
            aria-label="Language switch (Tab)"
            title="Switch Language (Tab)"
            className={cn(
              "hidden shrink-0 items-center rounded-[var(--radius-control)] p-0.5 xl:inline-flex",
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
                    "ds-focus relative inline-flex h-7 w-[42px] items-center justify-center rounded-[4px] text-xs font-medium transition-colors cursor-pointer",
                    active
                      ? highContrast
                        ? "text-black"
                        : "text-[#046A38]"
                      : "text-white/80 hover:text-white",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="booth-lang-active-pill-desktop"
                      transition={SPRING_INDICATOR}
                      className={cn(
                        "absolute inset-0 rounded-[4px]",
                        highContrast ? "bg-[#FFD60A]" : "bg-white",
                      )}
                    />
                  ) : null}
                  <span
                    className={cn(
                      "relative z-10 whitespace-nowrap",
                      opt.code === "ur" && "font-urdu-text text-[12px] leading-none",
                    )}
                  >
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Desktop Logout Button when Authenticated (L) — fixed width */}
          {onLogout ? (
            <button
              type="button"
              disabled={loggingOut}
              onClick={onLogout}
              aria-keyshortcuts="l"
              aria-label="Sign out of voting booth (L)"
              title="Sign Out (L)"
              className={cn(
                "ds-focus hidden h-8 w-[104px] shrink-0 items-center justify-center gap-1 rounded-[var(--radius-control)] text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-50 cursor-pointer xl:inline-flex",
                highContrast
                  ? "border border-[#FFD60A] bg-black text-[#FFD60A] hover:bg-[#FFD60A] hover:text-black"
                  : "bg-red-600/90 text-white hover:bg-red-600",
              )}
            >
              <LogOut className="size-3.5 shrink-0" />
              <span className={cn("w-11 text-center", isUrdu && "font-urdu-text text-xs leading-none")}>
                {isUrdu ? "لاگ آؤٹ" : "Logout"}
              </span>
              <KeyHint>L</KeyHint>
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
