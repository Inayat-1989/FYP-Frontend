import { CheckCircle2, Circle, Volume2 } from "lucide-react";
import { motion } from "motion/react";
import type { TtsLanguage } from "@/accessibility/tts";
import type { AssemblyType, NumberedBallotCandidate } from "@/api/voting";
import { BallotActionBar } from "@/components/booth/BallotActionBar";
import { ElectoralSymbolBadge, PartyFlagBadge } from "@/components/booth/CandidateVisuals";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { cardFadeVariants } from "@/styles/motion";

export interface BallotSelectionViewProps {
  language: TtsLanguage;
  highContrast: boolean;
  assemblyType: AssemblyType;
  constituencyCode: string;
  constituencyName: string;
  constituencyNameUr: string;
  candidates: NumberedBallotCandidate[];
  selectedCandidateId: string | null;
  speakingIndex: number | null;
  confirming: boolean;
  onSelectCandidate: (candidate: NumberedBallotCandidate) => void;
  onPrimaryAction: () => void;
  onBack: () => void;
  onRepeat: () => void;
}

export function BallotSelectionView({
  language,
  highContrast,
  assemblyType,
  constituencyCode,
  constituencyName,
  constituencyNameUr,
  candidates,
  selectedCandidateId,
  speakingIndex,
  confirming,
  onSelectCandidate,
  onPrimaryAction,
  onBack,
  onRepeat,
}: BallotSelectionViewProps) {
  const isUrdu = language === "ur";
  const selectedCandidate = candidates.find((c) => c.id === selectedCandidateId) ?? null;
  // Adaptive layout per /grill-me: cards when <= 4 candidates fit cleanly on screen; crisp radio rows when more
  const useCardGrid = candidates.length > 0 && candidates.length <= 4;

  const assemblyTitle =
    assemblyType === "NATIONAL"
      ? isUrdu
        ? "قومی اسمبلی بیلٹ پیپر"
        : "National Assembly Ballot"
      : isUrdu
        ? "صوبائی اسمبلی بیلٹ پیپر"
        : "Provincial Assembly Ballot";

  return (
    <motion.section
      key={`${assemblyType}-${confirming ? "confirm" : "select"}`}
      variants={cardFadeVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="flex w-full flex-col gap-4"
    >
      {/* Ballot Header Card */}
      <div
        className={cn(
          "rounded-[var(--radius-card)] border p-5",
          highContrast
            ? "border-2 border-white bg-black text-white"
            : "border-hairline bg-card text-ink shadow-[var(--shadow-card)]",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Badge tone="brand" className="tabular-nums">
                {constituencyCode}
              </Badge>
              <span className={cn("text-xs text-ink-muted", isUrdu && "font-urdu-text text-sm")}>
                {isUrdu ? constituencyNameUr || constituencyName : constituencyName}
              </span>
            </div>
            <h2 className={cn("mt-1.5 text-xl font-semibold text-ink", isUrdu && "font-urdu-text text-2xl")}>
              {confirming
                ? isUrdu
                  ? `${assemblyTitle} — انتخاب کی تصدیق`
                  : `${assemblyTitle} — Confirm Choice`
                : assemblyTitle}
            </h2>
          </div>

          <Badge tone={confirming ? "brand" : selectedCandidate ? "amber" : "neutral"} className={cn(isUrdu && "font-urdu-text text-xs")}>
            {confirming
              ? isUrdu
                ? "تصدیق کا مرحلہ (ابھی کاسٹ نہیں)"
                : "Confirming (Not Cast Yet)"
              : selectedCandidate
                ? isUrdu
                  ? `ڈرافٹ: نمبر ${selectedCandidate.display_number}`
                  : `Draft: #${selectedCandidate.display_number}`
                : isUrdu
                  ? `${candidates.length} امیدوار`
                  : `${candidates.length} Candidates`}
          </Badge>
        </div>

        {/* Dedicated Single-Assembly Confirmation Panel (Draft -> Confirmed, NOT Cast yet) */}
        {confirming && selectedCandidate ? (
          <div
            role="region"
            aria-label="Confirm candidate choice"
            className={cn(
              "mt-5 rounded-[var(--radius-card)] border p-5",
              highContrast
                ? "border-2 border-[#FFD60A] bg-[#FFD60A]/10 text-white"
                : "border-brand bg-brand-soft/60 text-ink",
            )}
          >
            <p className={cn("text-xs font-medium text-brand", isUrdu && "font-urdu-text text-sm")}>
              {isUrdu
                ? "کیا یہ آپ کا درست انتخاب ہے؟ (ووٹ ابھی کاسٹ نہیں ہوگا، آپ بعد میں تبدیل بھی کر سکتے ہیں)"
                : "Is this your chosen candidate? (Your vote is not cast yet — you can still go back and change it.)"}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-4">
              <span
                className={cn(
                  "flex size-12 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-xl font-semibold tabular-nums",
                  highContrast ? "bg-[#FFD60A] text-black" : "bg-brand text-brand-fg",
                )}
              >
                {selectedCandidate.display_number}
              </span>

              <ElectoralSymbolBadge
                symbolName={selectedCandidate.symbol_name}
                symbolImageUrl={selectedCandidate.symbol_image_url}
                highContrast={highContrast}
                selected
              />

              <div className="min-w-0 flex-1 space-y-1">
                <div className={cn("text-lg font-semibold text-ink", isUrdu && "font-urdu-text text-2xl")}>
                  {isUrdu ? selectedCandidate.full_name_ur || selectedCandidate.full_name : selectedCandidate.full_name}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm text-ink-secondary">
                  <PartyFlagBadge
                    partyName={selectedCandidate.party_name}
                    flagImageUrl={selectedCandidate.party_flag_url}
                    highContrast={highContrast}
                  />
                  <span className={cn(isUrdu && "font-urdu-text text-base")}>
                    {isUrdu ? selectedCandidate.party_name_ur || selectedCandidate.party_name : selectedCandidate.party_name}
                  </span>
                  <span className="text-ink-muted">•</span>
                  <span className={cn("font-medium text-ink", isUrdu && "font-urdu-text text-base")}>
                    {isUrdu ? selectedCandidate.symbol_name_ur || selectedCandidate.symbol_name : selectedCandidate.symbol_name}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Randomized Candidate List (Adaptive Card Grid for <=4 or Radio Rows for >4) */
          <div
            role="radiogroup"
            aria-label={assemblyTitle}
            className={cn("mt-5", useCardGrid ? "grid gap-3 sm:grid-cols-2" : "flex flex-col gap-2.5")}
          >
            {candidates.length === 0 ? (
              <div className="rounded-[var(--radius-control)] border border-hairline bg-subtle p-6 text-center text-sm text-ink-muted">
                {isUrdu ? "اس حلقے میں کوئی منظور شدہ امیدوار موجود نہیں ہے۔" : "No approved candidates found for this constituency."}
              </div>
            ) : (
              candidates.map((candidate, idx) => {
                const isSelected = candidate.id === selectedCandidateId;
                const isSpeaking = speakingIndex === idx;
                return (
                  <button
                    key={candidate.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => onSelectCandidate(candidate)}
                    className={cn(
                      "ds-focus group flex w-full items-center gap-3.5 rounded-[var(--radius-card)] border p-3.5 text-start transition-all cursor-pointer",
                      highContrast
                        ? isSelected
                          ? "border-2 border-[#FFD60A] bg-[#FFD60A]/15 text-white"
                          : isSpeaking
                            ? "border-2 border-white bg-white/10 text-white"
                            : "border-white/50 bg-black text-white hover:border-[#FFD60A]"
                        : isSelected
                          ? "border-brand bg-brand-soft/70 ring-1 ring-brand"
                          : isSpeaking
                            ? "border-brand/60 bg-subtle ring-1 ring-brand/30"
                            : "border-hairline bg-card hover:border-border-strong hover:bg-subtle/50",
                    )}
                  >
                    {/* Radio Indicator + Randomized Ballot Number */}
                    <div className="flex shrink-0 items-center gap-2.5">
                      {isSelected ? (
                        <CheckCircle2 className={cn("size-5", highContrast ? "text-[#FFD60A]" : "text-brand")} />
                      ) : (
                        <Circle className="size-5 text-ink-muted group-hover:text-ink-secondary" />
                      )}
                      <span
                        className={cn(
                          "flex size-10 items-center justify-center rounded-[var(--radius-control)] text-lg font-semibold tabular-nums",
                          highContrast
                            ? isSelected
                              ? "bg-[#FFD60A] text-black"
                              : "border border-white text-white"
                            : isSelected
                              ? "bg-brand text-brand-fg"
                              : "border border-hairline bg-subtle text-ink",
                        )}
                      >
                        {candidate.display_number}
                      </span>
                    </div>

                    {/* Candidate Name + Party + Flag */}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "truncate text-base font-semibold text-ink",
                            isUrdu && "font-urdu-text text-xl leading-normal",
                          )}
                        >
                          {isUrdu ? candidate.full_name_ur || candidate.full_name : candidate.full_name}
                        </span>
                        {isSpeaking ? (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-[var(--radius-control)] px-1.5 py-0.5 text-[10px] font-medium",
                              highContrast ? "bg-[#FFD60A] text-black" : "bg-brand text-brand-fg",
                            )}
                          >
                            <Volume2 className="size-3" />
                            <span>{isUrdu ? "سنیں" : "Reading"}</span>
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                        <PartyFlagBadge
                          partyName={candidate.party_name}
                          flagImageUrl={candidate.party_flag_url}
                          highContrast={highContrast}
                        />
                        <span className={cn("truncate", isUrdu && "font-urdu-text text-sm")}>
                          {isUrdu ? candidate.party_name_ur || candidate.party_name : candidate.party_name}
                        </span>
                        <span className="text-ink-muted">•</span>
                        <span className={cn("font-medium text-ink", isUrdu && "font-urdu-text text-sm")}>
                          {isUrdu ? candidate.symbol_name_ur || candidate.symbol_name : candidate.symbol_name}
                        </span>
                      </div>
                    </div>

                    {/* Electoral Symbol Visual */}
                    <ElectoralSymbolBadge
                      symbolName={candidate.symbol_name}
                      symbolImageUrl={candidate.symbol_image_url}
                      highContrast={highContrast}
                      selected={isSelected}
                    />
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Sticky Bottom Action Bar */}
      <BallotActionBar
        language={language}
        highContrast={highContrast}
        backLabelEn={confirming ? "Change Choice" : "Back"}
        backLabelUr={confirming ? "انتخاب تبدیل کریں" : "واپس"}
        onBack={onBack}
        onRepeat={onRepeat}
        primaryLabelEn={
          confirming
            ? assemblyType === "NATIONAL"
              ? "Confirm NA & Continue to PA"
              : "Confirm PA & Review Both"
            : "Continue"
        }
        primaryLabelUr={
          confirming
            ? assemblyType === "NATIONAL"
              ? "قومی اسمبلی تصدیق کریں اور آگے بڑھیں"
              : "صوبائی اسمبلی تصدیق کریں اور جائزہ لیں"
            : "آگے بڑھیں"
        }
        primaryDisabled={!selectedCandidate}
        onPrimary={onPrimaryAction}
      />
    </motion.section>
  );
}
