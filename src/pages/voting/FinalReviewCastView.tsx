import { AlertCircle, CheckCircle2, Edit3, Lock, ShieldCheck } from "lucide-react";
import { motion } from "motion/react";
import type { TtsLanguage } from "@/accessibility/tts";
import type { NumberedBallotCandidate } from "@/api/voting";
import { BallotActionBar } from "@/components/booth/BallotActionBar";
import { ElectoralSymbolBadge, PartyFlagBadge } from "@/components/booth/CandidateVisuals";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { cardFadeVariants } from "@/styles/motion";

export interface FinalReviewCastViewProps {
  language: TtsLanguage;
  highContrast: boolean;
  naConstituencyCode: string;
  paConstituencyCode: string;
  naCandidate: NumberedBallotCandidate | null;
  paCandidate: NumberedBallotCandidate | null;
  naAlreadyCast: boolean;
  paAlreadyCast: boolean;
  casting: boolean;
  castingStageText: string | null;
  errorText: string | null;
  onEditNA: () => void;
  onEditPA: () => void;
  onBack: () => void;
  onRepeat: () => void;
  onCastFinal: () => void;
}

export function FinalReviewCastView({
  language,
  highContrast,
  naConstituencyCode,
  paConstituencyCode,
  naCandidate,
  paCandidate,
  naAlreadyCast,
  paAlreadyCast,
  casting,
  castingStageText,
  errorText,
  onEditNA,
  onEditPA,
  onBack,
  onRepeat,
  onCastFinal,
}: FinalReviewCastViewProps) {
  const isUrdu = language === "ur";
  const canCast =
    !casting &&
    ((naAlreadyCast || Boolean(naCandidate)) && (paAlreadyCast || Boolean(paCandidate))) &&
    !(naAlreadyCast && paAlreadyCast);

  return (
    <motion.section
      key="final-review"
      variants={cardFadeVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="flex w-full flex-col gap-4"
    >
      <div
        className={cn(
          "rounded-[var(--radius-card)] border p-6",
          highContrast
            ? "border-2 border-white bg-black text-white"
            : "border-hairline bg-card text-ink shadow-[var(--shadow-card)]",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-brand">
              <ShieldCheck className="size-4" />
              <span className={cn(isUrdu && "font-urdu-text text-sm")}>
                {isUrdu ? "حتمی مرحلہ — خفیہ ووٹنگ" : "Final Step — Anonymous Ballot Casting"}
              </span>
            </div>
            <h2 className={cn("mt-1 text-xl font-semibold text-ink", isUrdu && "font-urdu-text text-2xl")}>
              {isUrdu ? "اپنے دونوں ووٹوں کی حتمی تصدیق کریں" : "Confirm Both Votes Before Casting"}
            </h2>
          </div>
          <Badge tone="brand" className={cn(isUrdu && "font-urdu-text text-xs")}>
            {isUrdu ? "ابھی کاسٹ نہیں ہوا" : "Ready to Cast"}
          </Badge>
        </div>

        {/* Side-by-Side Confirmed NA & PA Cards */}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {/* National Assembly Summary */}
          <div
            className={cn(
              "flex flex-col justify-between rounded-[var(--radius-card)] border p-4",
              highContrast ? "border-white/70 bg-black" : "border-hairline bg-subtle/40",
            )}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className={cn("text-xs font-medium text-ink-muted", isUrdu && "font-urdu-text text-sm")}>
                  {isUrdu ? `قومی اسمبلی (${naConstituencyCode})` : `National Assembly (${naConstituencyCode})`}
                </span>
                <Badge tone={naAlreadyCast ? "emerald" : "brand"} className={cn(isUrdu && "font-urdu-text text-xs")}>
                  {naAlreadyCast ? (isUrdu ? "پہلے کاسٹ" : "Already Cast") : isUrdu ? "تصدیق شدہ" : "Confirmed"}
                </Badge>
              </div>

              {naAlreadyCast ? (
                <div className="mt-4 flex items-center gap-2 text-sm text-success">
                  <CheckCircle2 className="size-4 shrink-0" />
                  <span className={cn(isUrdu && "font-urdu-text text-base")}>
                    {isUrdu ? "قومی اسمبلی کا ووٹ پہلے ہی کاسٹ ہو چکا ہے۔" : "National Assembly vote already cast."}
                  </span>
                </div>
              ) : naCandidate ? (
                <div className="mt-4 flex items-center gap-3">
                  <ElectoralSymbolBadge
                    symbolName={naCandidate.symbol_name}
                    symbolImageUrl={naCandidate.symbol_image_url}
                    highContrast={highContrast}
                    selected
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className={cn("truncate text-base font-semibold text-ink", isUrdu && "font-urdu-text text-xl")}>
                      {isUrdu ? naCandidate.full_name_ur || naCandidate.full_name : naCandidate.full_name}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-secondary">
                      <PartyFlagBadge
                        partyName={naCandidate.party_name}
                        flagImageUrl={naCandidate.party_flag_url}
                        highContrast={highContrast}
                      />
                      <span className={cn(isUrdu && "font-urdu-text text-sm")}>
                        {isUrdu ? naCandidate.party_name_ur || naCandidate.party_name : naCandidate.party_name}
                      </span>
                      <span>•</span>
                      <span className={cn("font-medium text-ink", isUrdu && "font-urdu-text text-sm")}>
                        {isUrdu ? naCandidate.symbol_name_ur || naCandidate.symbol_name : naCandidate.symbol_name}
                      </span>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {!naAlreadyCast ? (
              <div className="mt-4 border-t border-hairline pt-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={casting}
                  onClick={onEditNA}
                  leftIcon={<Edit3 />}
                  className={cn(isUrdu && "font-urdu-text text-sm")}
                >
                  {isUrdu ? "قومی اسمبلی انتخاب تبدیل کریں" : "Change NA Choice"}
                </Button>
              </div>
            ) : null}
          </div>

          {/* Provincial Assembly Summary */}
          <div
            className={cn(
              "flex flex-col justify-between rounded-[var(--radius-card)] border p-4",
              highContrast ? "border-white/70 bg-black" : "border-hairline bg-subtle/40",
            )}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className={cn("text-xs font-medium text-ink-muted", isUrdu && "font-urdu-text text-sm")}>
                  {isUrdu ? `صوبائی اسمبلی (${paConstituencyCode})` : `Provincial Assembly (${paConstituencyCode})`}
                </span>
                <Badge tone={paAlreadyCast ? "emerald" : "brand"} className={cn(isUrdu && "font-urdu-text text-xs")}>
                  {paAlreadyCast ? (isUrdu ? "پہلے کاسٹ" : "Already Cast") : isUrdu ? "تصدیق شدہ" : "Confirmed"}
                </Badge>
              </div>

              {paAlreadyCast ? (
                <div className="mt-4 flex items-center gap-2 text-sm text-success">
                  <CheckCircle2 className="size-4 shrink-0" />
                  <span className={cn(isUrdu && "font-urdu-text text-base")}>
                    {isUrdu ? "صوبائی اسمبلی کا ووٹ پہلے ہی کاسٹ ہو چکا ہے۔" : "Provincial Assembly vote already cast."}
                  </span>
                </div>
              ) : paCandidate ? (
                <div className="mt-4 flex items-center gap-3">
                  <ElectoralSymbolBadge
                    symbolName={paCandidate.symbol_name}
                    symbolImageUrl={paCandidate.symbol_image_url}
                    highContrast={highContrast}
                    selected
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className={cn("truncate text-base font-semibold text-ink", isUrdu && "font-urdu-text text-xl")}>
                      {isUrdu ? paCandidate.full_name_ur || paCandidate.full_name : paCandidate.full_name}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-secondary">
                      <PartyFlagBadge
                        partyName={paCandidate.party_name}
                        flagImageUrl={paCandidate.party_flag_url}
                        highContrast={highContrast}
                      />
                      <span className={cn(isUrdu && "font-urdu-text text-sm")}>
                        {isUrdu ? paCandidate.party_name_ur || paCandidate.party_name : paCandidate.party_name}
                      </span>
                      <span>•</span>
                      <span className={cn("font-medium text-ink", isUrdu && "font-urdu-text text-sm")}>
                        {isUrdu ? paCandidate.symbol_name_ur || paCandidate.symbol_name : paCandidate.symbol_name}
                      </span>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {!paAlreadyCast ? (
              <div className="mt-4 border-t border-hairline pt-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={casting}
                  onClick={onEditPA}
                  leftIcon={<Edit3 />}
                  className={cn(isUrdu && "font-urdu-text text-sm")}
                >
                  {isUrdu ? "صوبائی اسمبلی انتخاب تبدیل کریں" : "Change PA Choice"}
                </Button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Cryptographic Casting Progress Banner */}
        {casting && castingStageText ? (
          <div
            role="status"
            className={cn(
              "mt-5 flex items-center gap-3 rounded-[var(--radius-control)] border px-4 py-3 text-sm font-medium",
              highContrast ? "border-[#FFD60A] bg-black text-[#FFD60A]" : "border-brand bg-brand-soft text-brand",
            )}
          >
            <Lock className="size-4 shrink-0 animate-pulse" />
            <span className={cn(isUrdu && "font-urdu-text text-base")}>{castingStageText}</span>
          </div>
        ) : null}

        {/* Clean Plain-Language Error Banner */}
        {errorText ? (
          <div
            role="alert"
            className={cn(
              "mt-5 flex items-start gap-2.5 rounded-[var(--radius-control)] border px-4 py-3 text-sm",
              highContrast ? "border-2 border-[#FFD60A] bg-black text-white" : "border-danger/30 bg-danger-soft text-danger",
            )}
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span className={cn(isUrdu && "font-urdu-text text-base")}>{errorText}</span>
          </div>
        ) : null}
      </div>

      <BallotActionBar
        language={language}
        highContrast={highContrast}
        backLabelEn="Go Back"
        backLabelUr="واپس جائیں"
        onBack={onBack}
        onRepeat={onRepeat}
        primaryLabelEn="Cast Both Votes Now"
        primaryLabelUr="دونوں ووٹ کاسٹ کریں"
        primaryDisabled={!canCast}
        primaryLoading={casting}
        primaryVariant="success"
        onPrimary={onCastFinal}
      />
    </motion.section>
  );
}
