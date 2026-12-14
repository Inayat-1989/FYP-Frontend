import { Contrast, Gauge, Mic, MicOff, Minus, Plus, Volume1, Volume2, VolumeX } from "lucide-react";
import { motion } from "motion/react";
import type { SttStatus } from "@/accessibility/sttEngine";
import type { TtsLanguage } from "@/accessibility/tts";
import { AudioEqualizer } from "@/components/booth/AudioEqualizer";
import type { BoothTextScale, BoothTtsRate } from "@/context/BoothAccessibilityContext";
import { cn } from "@/lib/cn";
import { SPRING_INDICATOR } from "@/styles/motion";

export interface BoothHeaderProps {
  titleUr?: string;
  titleEn?: string;
  language: TtsLanguage;
  onLanguageChange: (lang: TtsLanguage) => void;
  highContrast: boolean;
  onToggleHighContrast: () => void;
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
}

export function BoothHeader({
  titleUr = "قومی ای ووٹنگ سسٹم",
  titleEn = "National E-Voting System",
  language,
  onLanguageChange,
  highContrast,
  onToggleHighContrast,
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
}: BoothHeaderProps) {
  const isUrdu = language === "ur";
  const isMicActive = sttStatus === "listening" || sttStatus === "paused_for_tts" || sttStatus === "processing";
  const volumePct = Math.round(volume * 100);

  const ghostBtn = highContrast
    ? "text-white hover:bg-white/15 border border-transparent hover:border-[#FFD60A]"
    : "text-white/90 hover:text-white hover:bg-white/12";

  const groupWrap = highContrast
    ? "border border-white/40 bg-black"
    : "bg-black/15";

  return (
    <header
      className={cn(
        "w-full border-b px-4 py-2 sm:px-6",
        highContrast
          ? "border-b-2 border-[#FFD60A] bg-black text-white"
          : "border-[var(--brand-header-border)] bg-brand-header text-brand-header-fg",
      )}
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2.5">
        {/* Clean Minimal Brand */}
        <div className="flex items-center gap-2.5">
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
              "text-sm font-medium tracking-[-0.01em]",
              isUrdu ? "font-urdu-text text-base leading-normal" : "font-display",
            )}
          >
            {isUrdu ? titleUr : titleEn}
          </h1>
        </div>

        {/* Accessible Audio, Volume, Speed, Mic, Zoom & Language Controls */}
        <div dir="ltr" className="flex flex-wrap items-center gap-1.5">
          {/* Mute + Volume Down / Up Cluster */}
          <div className={cn("inline-flex items-center rounded-[var(--radius-control)] p-0.5", groupWrap)}>
            <button
              type="button"
              onClick={onToggleMute}
              aria-pressed={muted}
              aria-label={muted ? "Unmute voice guidance" : "Mute voice guidance"}
              title={muted ? "Unmute Voice" : "Mute Voice"}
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
            </button>

            <button
              type="button"
              onClick={onDecreaseVolume}
              disabled={volumePct <= 20}
              aria-label="Decrease voice volume"
              title="Volume Down"
              className={cn(
                "ds-focus inline-flex size-7 items-center justify-center rounded-[4px] transition-colors disabled:opacity-35 cursor-pointer",
                ghostBtn,
              )}
            >
              <Volume1 className="size-3.5" />
            </button>

            <span className="min-w-9 text-center text-[11px] font-medium tabular-nums text-white/90">
              {muted ? "0%" : `${volumePct}%`}
            </span>

            <button
              type="button"
              onClick={onIncreaseVolume}
              disabled={!muted && volumePct >= 100}
              aria-label="Increase voice volume"
              title="Volume Up"
              className={cn(
                "ds-focus inline-flex size-7 items-center justify-center rounded-[4px] transition-colors disabled:opacity-35 cursor-pointer",
                ghostBtn,
              )}
            >
              <Plus className="size-3.5" />
            </button>
          </div>

          {/* 4-Step Playback Speed (0.5x / 1x / 1.5x / 2x) */}
          <button
            type="button"
            onClick={onCycleTtsRate}
            aria-label={`Speech speed ${ttsRate}x. Click to change speed.`}
            title="Speech Speed (0.5x / 1x / 1.5x / 2x)"
            className={cn(
              "ds-focus inline-flex h-8 items-center gap-1 rounded-[var(--radius-control)] px-2 text-xs font-medium tabular-nums transition-colors cursor-pointer",
              groupWrap,
              ghostBtn,
            )}
          >
            <Gauge className="size-3.5 opacity-80" />
            <span>{ttsRate}x</span>
          </button>

          {/* Default-On Half-Duplex STT Microphone Toggle (M) */}
          <button
            type="button"
            onClick={onToggleMic}
            aria-pressed={isMicActive}
            aria-label={isMicActive ? "Pause voice microphone (M)" : "Resume voice microphone (M)"}
            title={
              sttStatus === "paused_for_tts"
                ? "Mic Active (auto-paused while voice speaks)"
                : isMicActive
                  ? "Mic Active — Click or press M to pause"
                  : "Mic Paused — Click or press M to enable"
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
          </button>

          {/* Text Zoom Out / Scale / Zoom In */}
          <div className={cn("inline-flex items-center rounded-[var(--radius-control)] p-0.5", groupWrap)}>
            <button
              type="button"
              onClick={onDecreaseTextScale}
              disabled={textScale <= 100}
              aria-label="Decrease text size"
              title="Zoom Out Text"
              className={cn(
                "ds-focus inline-flex size-7 items-center justify-center rounded-[4px] transition-colors disabled:opacity-35 cursor-pointer",
                ghostBtn,
              )}
            >
              <Minus className="size-3.5" />
            </button>
            <span className="min-w-10 text-center text-[11px] font-medium tabular-nums text-white/90">
              {textScale}%
            </span>
            <button
              type="button"
              onClick={onIncreaseTextScale}
              disabled={textScale >= 150}
              aria-label="Increase text size"
              title="Zoom In Text"
              className={cn(
                "ds-focus inline-flex size-7 items-center justify-center rounded-[4px] transition-colors disabled:opacity-35 cursor-pointer",
                ghostBtn,
              )}
            >
              <Plus className="size-3.5" />
            </button>
          </div>

          {/* High Contrast Toggle (H) */}
          <button
            type="button"
            onClick={onToggleHighContrast}
            aria-pressed={highContrast}
            aria-label="Toggle high contrast mode (H)"
            title="High Contrast (H)"
            className={cn(
              "ds-focus inline-flex size-8 items-center justify-center rounded-[var(--radius-control)] transition-colors cursor-pointer",
              highContrast ? "bg-[#FFD60A] text-black" : cn(groupWrap, ghostBtn),
            )}
          >
            <Contrast className="size-3.5" />
          </button>

          {/* Animated Urdu <-> English Switch */}
          <div
            role="group"
            aria-label="Language switch"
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
        </div>
      </div>
    </header>
  );
}
