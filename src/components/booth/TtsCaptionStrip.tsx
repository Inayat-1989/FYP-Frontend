import { Volume2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { TtsLanguage } from "@/accessibility/tts";
import type { TtsPriority } from "@/accessibility/ttsEngine";
import { AudioEqualizer } from "@/components/booth/AudioEqualizer";
import { cn } from "@/lib/cn";
import { TRANSITION_FAST } from "@/styles/motion";

export interface TtsCaptionStripProps {
  text: string;
  isSpeaking: boolean;
  priority: TtsPriority | null;
  language: TtsLanguage;
  interimVoiceTranscript?: string;
  className?: string;
}

export function TtsCaptionStrip({
  text,
  isSpeaking,
  priority,
  language,
  interimVoiceTranscript,
  className,
}: TtsCaptionStripProps) {
  const isUrdu = language === "ur";
  const displayText =
    interimVoiceTranscript?.trim() ||
    text.trim() ||
    (isUrdu
      ? "آواز کی رہنمائی تیار ہے۔ دہرانے کے لیے R دبائیں۔"
      : "Audio guidance ready. Press R anytime to repeat the current instruction.");

  const isMicTranscript = Boolean(interimVoiceTranscript?.trim());

  const dotColor = isMicTranscript
    ? "bg-info"
    : priority === "CRITICAL"
      ? "bg-danger"
      : isSpeaking
        ? "bg-brand"
        : "bg-ink-muted/50";

  return (
    <div
      role="status"
      aria-live="polite"
      dir={isUrdu ? "rtl" : "ltr"}
      className={cn(
        "flex items-center gap-2.5 rounded-[var(--radius-control)] border border-hairline bg-subtle/60 px-3.5 py-2 transition-colors",
        isSpeaking && "border-brand-soft-border bg-brand-soft/45",
        className,
      )}
    >
      <span className="flex shrink-0 items-center gap-2">
        {isSpeaking ? (
          <AudioEqualizer active tone="brand" />
        ) : (
          <Volume2 className="size-3.5 text-brand" aria-hidden="true" />
        )}
        <span className={cn("size-1.5 rounded-full", dotColor)} aria-hidden="true" />
      </span>

      <div className="min-w-0 flex-1 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.p
            key={displayText}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={TRANSITION_FAST}
            className={cn(
              "line-clamp-2 text-xs text-ink-secondary",
              isSpeaking && "text-ink",
              isUrdu && "font-urdu-text text-sm leading-relaxed",
            )}
          >
            {displayText}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}
