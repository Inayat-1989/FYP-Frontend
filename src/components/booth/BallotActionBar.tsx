import { ArrowLeft, ArrowRight, CheckCircle2, Volume2 } from "lucide-react";
import type { TtsLanguage } from "@/accessibility/tts";
import { Button } from "@/components/ui/Button";
import { Kbd } from "@/components/ui/Kbd";
import { cn } from "@/lib/cn";

export interface BallotActionBarProps {
  language: TtsLanguage;
  highContrast?: boolean;
  backLabelEn?: string;
  backLabelUr?: string;
  onBack?: () => void;
  showBack?: boolean;
  onRepeat: () => void;
  primaryLabelEn: string;
  primaryLabelUr: string;
  onPrimary: () => void;
  primaryDisabled?: boolean;
  primaryLoading?: boolean;
  primaryVariant?: "primary" | "success";
}

export function BallotActionBar({
  language,
  highContrast = false,
  backLabelEn = "Back",
  backLabelUr = "واپس",
  onBack,
  showBack = true,
  onRepeat,
  primaryLabelEn,
  primaryLabelUr,
  onPrimary,
  primaryDisabled = false,
  primaryLoading = false,
  primaryVariant = "primary",
}: BallotActionBarProps) {
  const isUrdu = language === "ur";

  return (
    <div
      className={cn(
        "sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-[var(--radius-card)] border px-4 py-3",
        highContrast
          ? "border-2 border-[#FFD60A] bg-black text-white"
          : "border-hairline bg-card/95 shadow-[var(--shadow-md)] backdrop-blur-sm",
      )}
    >
      <div className="flex items-center gap-2">
        {showBack && onBack ? (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={onBack}
            leftIcon={isUrdu ? <ArrowRight /> : <ArrowLeft />}
            rightIcon={<Kbd>Esc</Kbd>}
            className={cn(isUrdu && "font-urdu-text text-base")}
          >
            {isUrdu ? backLabelUr : backLabelEn}
          </Button>
        ) : null}

        <Button
          type="button"
          variant="secondary"
          size="lg"
          onClick={onRepeat}
          leftIcon={<Volume2 />}
          rightIcon={<Kbd>R</Kbd>}
          className={cn(isUrdu && "font-urdu-text text-base")}
        >
          {isUrdu ? "دوبارہ سنیں" : "Repeat"}
        </Button>
      </div>

      <Button
        type="button"
        variant="primary"
        size="lg"
        disabled={primaryDisabled}
        loading={primaryLoading}
        onClick={onPrimary}
        leftIcon={<CheckCircle2 />}
        rightIcon={<Kbd>Enter</Kbd>}
        className={cn(
          "max-w-full sm:min-w-[180px]",
          isUrdu && "font-urdu-text text-base",
          primaryVariant === "success" && !highContrast && "bg-brand hover:bg-brand-hover",
        )}
      >
        {isUrdu ? primaryLabelUr : primaryLabelEn}
      </Button>
    </div>
  );
}
