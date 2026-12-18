import { getSpokenDigit, type TtsLanguage } from "./tts";
import type { ElectionVoterRecord, PreVotingGuidanceResponse } from "../api/voters";

export type BoothButtonAction =
  | "VERIFY_SUBMIT"
  | "SWITCH_TO_URDU"
  | "SWITCH_TO_ENGLISH"
  | "REPEAT"
  | "CLEAR"
  | "SIGN_OUT";

/**
 * Centralized bilingual (Natural Pakistani Urdu + English) Zero-Silence narration script registry.
 * Uses Urdu phonetic key names ("آر", "ٹیب", "اسکیپ", "انٹر") so ur-PK-UzmaNeural pronounces
 * every sentence cleanly and naturally without English-accent glitches.
 */

export function buildLoginDefaultNarration(
  lang: TtsLanguage,
  guidance: PreVotingGuidanceResponse | null,
): string {
  if (guidance) {
    return lang === "ur" ? guidance.tts_welcome_ur : guidance.tts_welcome_en;
  }
  if (lang === "ur") {
    return (
      "السلام علیکم! قومی ای ووٹنگ سسٹم میں خوش آمدید۔ " +
      "براہ کرم اپنا تیرہ ہندسوں کا شناختی کارڈ نمبر درج کریں اور انٹر بٹن دبائیں، تاکہ آپ کے فنگر پرنٹ کی تصدیق کی جا سکے۔ " +
      "انگریزی زبان کے لیے ٹیب، دوبارہ سننے کے لیے آر، اور نمبر مٹانے کے لیے اسکیپ بٹن دبائیں۔"
    );
  }
  return (
    "Voter Sign In screen. " +
    "Please enter your 13-digit CNIC number and press Enter to verify with your fingerprint. " +
    "Press Tab to switch to Urdu, R to repeat, or Escape to clear."
  );
}

export function buildVerifiedBoothDefaultNarration(
  lang: TtsLanguage,
  voter: ElectionVoterRecord,
): string {
  if (lang === "ur") {
    return (
      `السلام علیکم، ${voter.citizen_name}۔ آپ کی تصدیق کامیابی سے مکمل ہو چکی ہے اور آپ ووٹنگ بوتھ میں داخل ہو گئے ہیں۔ ` +
      `آپ کا قومی اسمبلی حلقہ ${voter.na_constituency_code} اور صوبائی اسمبلی حلقہ ${voter.pa_constituency_code} ہے۔ ` +
      "دوبارہ سننے کے لیے آر، انگریزی کے لیے ٹیب، یا بوتھ بند کرنے کے لیے سائن آؤٹ بٹن دبائیں۔"
    );
  }
  return (
    `Verified Voting Booth screen. Welcome ${voter.citizen_name}. ` +
    `Your National Assembly constituency is ${voter.na_constituency_code} and Provincial Assembly constituency is ${voter.pa_constituency_code}. ` +
    "Press R to repeat, Tab to switch to Urdu, or use Sign Out to close your session."
  );
}

export function buildDigitEchoScript(digit: string, totalEntered: number, lang: TtsLanguage): {
  digitClip: string;
  milestoneClip: string | null;
} {
  const digitClip = getSpokenDigit(digit, lang);
  let milestoneClip: string | null = null;

  if (totalEntered === 5) {
    milestoneClip = lang === "ur" ? "پانچ ہندسے مکمل ہو گئے۔" : "5 digits entered.";
  } else if (totalEntered === 12) {
    milestoneClip = lang === "ur" ? "بارہ ہندسے مکمل ہو گئے، ایک ہندسہ باقی ہے۔" : "12 digits entered, 1 digit remaining.";
  } else if (totalEntered === 13) {
    milestoneClip =
      lang === "ur"
        ? "تیرہ ہندسے مکمل ہو گئے، تصدیق کے لیے انٹر بٹن دبائیں۔"
        : "All 13 digits entered. Press Enter to verify and scan your fingerprint.";
  }

  return { digitClip, milestoneClip };
}

export function buildBackspaceScript(deletedDigit: string | null, lang: TtsLanguage): string {
  if (!deletedDigit) {
    return lang === "ur" ? "شناختی کارڈ خانہ پہلے سے خالی ہے۔" : "The CNIC box is already empty.";
  }
  const spoken = getSpokenDigit(deletedDigit, lang);
  return lang === "ur" ? `${spoken} ہٹا دیا گیا` : `Deleted ${spoken}`;
}

export function buildInvalidKeyScript(lang: TtsLanguage): string {
  return lang === "ur"
    ? "صرف صفر سے نو تک کے ہندسے درج کریں۔"
    : "Only numbers 0 to 9 are allowed in the CNIC box.";
}

export function buildCnicMaxLengthScript(lang: TtsLanguage): string {
  return lang === "ur"
    ? "تیرہ ہندسے پہلے ہی مکمل ہو چکے ہیں۔ تصدیق کے لیے انٹر بٹن دبائیں یا مٹانے کے لیے اسکیپ دبائیں۔"
    : "All 13 digits are already entered. Press Enter to verify or Escape to clear.";
}

export function buildEscClearScript(wasEmpty: boolean, lang: TtsLanguage): string {
  if (wasEmpty) {
    return lang === "ur"
      ? "شناختی کارڈ خانہ پہلے سے خالی ہے، براہ کرم اپنا تیرہ ہندسوں کا شناختی کارڈ نمبر درج کریں۔"
      : "The CNIC box is already empty. Please enter your 13-digit CNIC number.";
  }
  return lang === "ur"
    ? "شناختی کارڈ نمبر مٹا دیا گیا ہے۔ براہ کرم اپنا تیرہ ہندسوں کا شناختی کارڈ نمبر دوبارہ درج کریں۔"
    : "CNIC cleared. Please enter your 13-digit CNIC number again.";
}

export function buildButtonClickScript(action: BoothButtonAction, lang: TtsLanguage): string {
  switch (action) {
    case "VERIFY_SUBMIT":
      return lang === "ur"
        ? "تصدیق کا بٹن دبایا گیا، آپ کا شناختی کارڈ چیک کیا جا رہا ہے۔"
        : "Verify button pressed. Checking your CNIC in the voter registry.";
    case "SWITCH_TO_URDU":
      return "زبان اردو منتخب کر لی گئی ہے۔";
    case "SWITCH_TO_ENGLISH":
      return "Language switched to English.";
    case "REPEAT":
      return lang === "ur" ? "ہدایات دوبارہ سنائی جا رہی ہیں۔" : "Repeating guidance.";
    case "CLEAR":
      return lang === "ur" ? "مٹانے کا بٹن دبایا گیا۔" : "Clear button pressed.";
    case "SIGN_OUT":
      return lang === "ur" ? "ووٹنگ بوتھ بند کیا جا رہا ہے۔" : "Closing your voting booth session.";
  }
}

export function formatSpokenCnicDigits(rawDigits: string, lang: TtsLanguage): string {
  const digits = rawDigits.replace(/\D/g, "").slice(0, 13);
  if (!digits) return "";
  const sep = lang === "ur" ? "، " : ", ";
  const group1 = digits.slice(0, 5).split("").map((d) => getSpokenDigit(d, lang)).join(sep);
  const group2 = digits.slice(5, 12).split("").map((d) => getSpokenDigit(d, lang)).join(sep);
  const group3 = digits.slice(12, 13).split("").map((d) => getSpokenDigit(d, lang)).join(sep);
  return [group1, group2, group3].filter(Boolean).join(" — ");
}

/**
 * Stage 1 (One-Time Entry Welcome): Spoken once when entering the Login screen.
 */
export function buildLoginWelcomeOnceScript(
  lang: TtsLanguage,
  guidance: PreVotingGuidanceResponse | null,
): string {
  return buildLoginDefaultNarration(lang, guidance);
}

/**
 * Stage 2 (Repeating State-Aware Login Guidance):
 * - Empty: concise guidance asking the voter to enter/speak digits one by one and pause briefly.
 * - Partial (1..12 digits): reads back the ENTIRE entered CNIC digit-by-digit + remaining count.
 * - Complete (13 digits): reads back the full 13-digit CNIC and prompts to press Enter or say Confirm.
 */
export function buildLoginRepeatingGuidanceScript(rawDigits: string, lang: TtsLanguage): string {
  const digits = rawDigits.replace(/\D/g, "").slice(0, 13);
  if (digits.length === 0) {
    return lang === "ur"
      ? "براہ کرم اپنا تیرہ ہندسوں کا شناختی کارڈ نمبر ایک ایک ہندسہ کر کے درج کریں یا بولیں، اور ہر ہندسے کے بعد تھوڑا رکیں۔"
      : "Please enter or speak your 13-digit CNIC one number at a time, and pause briefly between each digit.";
  }
  const spokenFull = formatSpokenCnicDigits(digits, lang);
  if (digits.length >= 13) {
    return lang === "ur"
      ? `آپ کا مکمل شناختی کارڈ نمبر درج ہو چکا ہے: ${spokenFull}۔ تصدیق کے لیے انٹر بٹن دبائیں یا ہاں بولیں، اور مٹانے کے لیے اسکیپ دبائیں۔`
      : `Your complete CNIC is entered: ${spokenFull}. Press Enter or say Confirm to verify, or press Escape to clear.`;
  }
  const remaining = 13 - digits.length;
  return lang === "ur"
    ? `آپ نے اب تک یہ شناختی کارڈ نمبر درج کیا ہے: ${spokenFull}۔ ${remaining} ہندسے باقی ہیں۔ براہ کرم اگلا ہندسہ درج کریں۔`
    : `So far you have entered: ${spokenFull}. ${remaining} digit${remaining === 1 ? "" : "s"} remaining. Please enter the next digit.`;
}

export function buildTypingIdleReminderScript(digitsEntered: number, lang: TtsLanguage, rawDigits = ""): string | null {
  if (rawDigits) {
    return buildLoginRepeatingGuidanceScript(rawDigits, lang);
  }
  if (digitsEntered === 13) {
    return lang === "ur"
      ? "آپ نے تیرہ ہندسے مکمل کر لیے ہیں۔ تصدیق کے لیے انٹر بٹن دبائیں۔"
      : "You have entered all 13 digits. Press Enter to verify and scan your fingerprint.";
  }
  if (digitsEntered > 0) {
    const remaining = 13 - digitsEntered;
    return lang === "ur"
      ? `اب تک ${digitsEntered} ہندسے درج ہو چکے ہیں، ${remaining} ہندسے باقی ہیں۔ براہ کرم باقی ہندسے درج کریں یا مٹانے کے لیے اسکیپ بٹن دبائیں۔`
      : `${digitsEntered} digits entered so far, ${remaining} digits remaining. Continue typing or press Escape to clear.`;
  }
  return null;
}

/**
 * Stage 2 (Repeating Concise Guidance) for all 6 authenticated voter booth screens.
 * Spoken repeatedly AFTER the one-time full screen welcome finishes.
 */
export function buildAuthenticatedRepeatingGuidanceScript(params: {
  step: "DASHBOARD" | "NA_BALLOT" | "NA_CONFIRM" | "PA_BALLOT" | "PA_CONFIRM" | "FINAL_REVIEW" | "RECEIPT";
  lang: TtsLanguage;
  candidateCount?: number;
  selectedCandidate?: BallotCandidateSpeechInput | null;
  naDone?: boolean;
  paDone?: boolean;
}): string {
  const { step, lang, candidateCount = 0, selectedCandidate, naDone, paDone } = params;
  if (step === "DASHBOARD") {
    if (naDone && paDone) {
      return lang === "ur"
        ? "آپ کے دونوں ووٹ محفوظ ہو چکے ہیں۔ باہر نکلنے کے لیے انٹر یا ایل دبائیں۔"
        : "Both votes are recorded. Press Enter or L to sign out.";
    }
    return lang === "ur"
      ? "ووٹنگ شروع کرنے کے لیے انٹر دبائیں یا ووٹ دیں بولیں۔ مدد کے لیے ایف ون دبائیں۔"
      : "Press Enter or say Vote Now to begin voting. Press F1 anytime for help.";
  }
  if (step === "NA_BALLOT" || step === "PA_BALLOT") {
    const labelUr = step === "NA_BALLOT" ? "قومی اسمبلی" : "صوبائی اسمبلی";
    const labelEn = step === "NA_BALLOT" ? "National Assembly" : "Provincial Assembly";
    if (selectedCandidate) {
      const nameUr = selectedCandidate.fullNameUr || selectedCandidate.fullNameEn;
      return lang === "ur"
        ? `${labelUr} میں نمبر ${selectedCandidate.displayNumber}، ${nameUr} منتخب ہے۔ تصدیق کے لیے انٹر دبائیں یا دوسرا نمبر بولیں۔`
        : `${labelEn} option ${selectedCandidate.displayNumber}, ${selectedCandidate.fullNameEn}, is selected. Press Enter to confirm or pick another number.`;
    }
    return lang === "ur"
      ? `${labelUr} کے لیے 1 سے ${candidateCount} تک کوئی نمبر بولیں یا کی بورڈ پر دبائیں۔ فہرست دوبارہ سننے کے لیے آر دبائیں۔`
      : `Speak or press a number from 1 to ${candidateCount} for ${labelEn}. Press R to hear the candidates again.`;
  }
  if (step === "NA_CONFIRM" || step === "PA_CONFIRM") {
    return lang === "ur"
      ? "اس انتخاب کی تصدیق کے لیے انٹر دبائیں یا ہاں بولیں، یا تبدیلی کے لیے اسکیپ دبائیں۔"
      : "Press Enter or say Yes to confirm this choice, or press Escape to change.";
  }
  if (step === "FINAL_REVIEW") {
    return lang === "ur"
      ? "اپنا خفیہ ووٹ حتمی طور پر کاسٹ کرنے کے لیے انٹر دبائیں یا تصدیق بولیں، یا واپس جانے کے لیے اسکیپ دبائیں۔"
      : "Press Enter or say Confirm to cast your secret ballot, or press Escape to go back.";
  }
  return lang === "ur"
    ? "آپ کا ووٹ کامیابی سے محفوظ ہو چکا ہے۔ فوراً لاگ آؤٹ کرنے کے لیے انٹر یا ایل دبائیں۔"
    : "Your vote is safely recorded. Press Enter or L to sign out immediately.";
}

export interface BallotCandidateSpeechInput {
  displayNumber: number;
  fullNameEn: string;
  fullNameUr: string;
  partyNameEn: string;
  partyNameUr: string;
  symbolNameEn: string;
  symbolNameUr: string;
}

export function buildVoterDashboardNarration(params: {
  lang: TtsLanguage;
  electionTitleEn: string;
  electionTitleUr: string;
  naCode: string;
  paCode: string;
  naDone: boolean;
  paDone: boolean;
}): string {
  const { lang, electionTitleEn, electionTitleUr, naCode, paCode, naDone, paDone } = params;
  if (naDone && paDone) {
    return lang === "ur"
      ? "آپ قومی اسمبلی اور صوبائی اسمبلی دونوں کے ووٹ پہلے ہی ڈال چکے ہیں۔ دس سیکنڈ میں خودکار لاگ آؤٹ ہو جائے گا، یا فوراً نکلنے کے لیے انٹر یا ایل دبائیں۔"
      : "You have already cast both your National Assembly and Provincial Assembly votes. Signing out automatically in 10 seconds, or press Enter or L to sign out immediately.";
  }
  if (lang === "ur") {
    return `خوش آمدید۔ ${electionTitleUr}۔ آپ کے حلقے ${naCode} اور ${paCode} ہیں۔ ووٹنگ شروع کرنے کے لیے انٹر دبائیں یا ووٹ دیں بولیں۔ سننے کے لیے آر دبائیں اور مدد کے لیے ایف ون دبائیں۔`;
  }
  return `Welcome to ${electionTitleEn}. Your constituencies are ${naCode} and ${paCode}. Press Enter or say Vote Now to begin voting. Press R to repeat or F1 for help.`;
}

export function buildBallotIntroNarration(params: {
  lang: TtsLanguage;
  assemblyType: "NATIONAL" | "PROVINCIAL";
  constituencyCode: string;
  candidateCount: number;
}): string {
  const { lang, assemblyType, constituencyCode, candidateCount } = params;
  if (lang === "ur") {
    const label = assemblyType === "NATIONAL" ? "قومی اسمبلی" : "صوبائی اسمبلی";
    return `${label} حلقہ ${constituencyCode} کا بیلٹ پیپر۔ کل ${candidateCount} امیدوار ترتیب سے سنائے جائیں گے۔ کسی بھی وقت امیدوار کا نمبر بولیں یا کی بورڈ پر نمبر دبائیں۔`;
  }
  const label = assemblyType === "NATIONAL" ? "National Assembly" : "Provincial Assembly";
  return `${label} ballot for constituency ${constituencyCode}. ${candidateCount} candidates will be read in randomized order. Speak a number or press keys 1 through ${candidateCount} at any time to select.`;
}

export function buildCandidateFullReadout(candidate: BallotCandidateSpeechInput, lang: TtsLanguage): string {
  if (lang === "ur") {
    const name = candidate.fullNameUr || candidate.fullNameEn;
    const party = candidate.partyNameUr || candidate.partyNameEn || "آزاد امیدوار";
    const symbol = candidate.symbolNameUr || candidate.symbolNameEn;
    return `نمبر ${candidate.displayNumber}۔ امیدوار ${name}۔ جماعت ${party}۔ انتخابی نشان ${symbol}۔`;
  }
  const party = candidate.partyNameEn || "Independent";
  return `Number ${candidate.displayNumber}. Candidate ${candidate.fullNameEn}. Party: ${party}. Electoral symbol: ${candidate.symbolNameEn}.`;
}

export function buildCandidateSelectedDraftScript(
  candidate: BallotCandidateSpeechInput,
  assemblyType: "NATIONAL" | "PROVINCIAL",
  lang: TtsLanguage,
): string {
  if (lang === "ur") {
    const label = assemblyType === "NATIONAL" ? "قومی اسمبلی" : "صوبائی اسمبلی";
    const name = candidate.fullNameUr || candidate.fullNameEn;
    const party = candidate.partyNameUr || candidate.partyNameEn || "آزاد امیدوار";
    const symbol = candidate.symbolNameUr || candidate.symbolNameEn;
    return `${label} کے لیے نمبر ${candidate.displayNumber}، ${name}، جماعت ${party}، نشان ${symbol} منتخب کیا گیا ہے۔ اس انتخاب کی تصدیق کے لیے انٹر دبائیں یا ہاں بولیں، یا تبدیلی کے لیے دوسرا نمبر منتخب کریں۔`;
  }
  const label = assemblyType === "NATIONAL" ? "National Assembly" : "Provincial Assembly";
  return `Selected number ${candidate.displayNumber} for ${label}: ${candidate.fullNameEn}, ${candidate.partyNameEn || "Independent"}, symbol ${candidate.symbolNameEn}. Press Enter or say Confirm to lock this choice, or pick another number to change.`;
}

export function buildAssemblyConfirmPrompt(
  candidate: BallotCandidateSpeechInput,
  assemblyType: "NATIONAL" | "PROVINCIAL",
  lang: TtsLanguage,
): string {
  if (lang === "ur") {
    const label = assemblyType === "NATIONAL" ? "قومی اسمبلی" : "صوبائی اسمبلی";
    const nextHint =
      assemblyType === "NATIONAL"
        ? "آگے صوبائی اسمبلی کے ووٹ پر جانے کے لیے انٹر دبائیں یا ہاں بولیں"
        : "حتمی جائزے پر جانے کے لیے انٹر دبائیں یا ہاں بولیں";
    const name = candidate.fullNameUr || candidate.fullNameEn;
    const party = candidate.partyNameUr || candidate.partyNameEn || "آزاد امیدوار";
    const symbol = candidate.symbolNameUr || candidate.symbolNameEn;
    return `${label} کی تصدیق: نمبر ${candidate.displayNumber}، ${name}، جماعت ${party}، نشان ${symbol}۔ یہ ووٹ ابھی کاسٹ نہیں ہوگا۔ ${nextHint}۔ واپس جانے کے لیے اسکیپ دبائیں۔`;
  }
  const label = assemblyType === "NATIONAL" ? "National Assembly" : "Provincial Assembly";
  const nextHint =
    assemblyType === "NATIONAL"
      ? "Press Enter or say Yes to confirm and continue to Provincial Assembly"
      : "Press Enter or say Yes to confirm and continue to Final Review";
  return `Confirm ${label} selection: Number ${candidate.displayNumber}, ${candidate.fullNameEn}, ${candidate.partyNameEn || "Independent"}, symbol ${candidate.symbolNameEn}. Your vote is not cast yet. ${nextHint}, or press Escape to change.`;
}

export function buildFinalCombinedReviewScript(params: {
  lang: TtsLanguage;
  naCandidate: BallotCandidateSpeechInput | null;
  paCandidate: BallotCandidateSpeechInput | null;
  naAlreadyCast: boolean;
  paAlreadyCast: boolean;
}): string {
  const { lang, naCandidate, paCandidate, naAlreadyCast, paAlreadyCast } = params;
  if (lang === "ur") {
    const parts: string[] = ["حتمی تصدیق۔"];
    if (naAlreadyCast) {
      parts.push("قومی اسمبلی کا ووٹ پہلے ہی کاسٹ ہو چکا ہے۔");
    } else if (naCandidate) {
      parts.push(
        `قومی اسمبلی کے لیے امیدوار ${naCandidate.fullNameUr || naCandidate.fullNameEn}، جماعت ${naCandidate.partyNameUr || naCandidate.partyNameEn}، نشان ${naCandidate.symbolNameUr || naCandidate.symbolNameEn}۔`,
      );
    }
    if (paAlreadyCast) {
      parts.push("صوبائی اسمبلی کا ووٹ پہلے ہی کاسٹ ہو چکا ہے۔");
    } else if (paCandidate) {
      parts.push(
        `صوبائی اسمبلی کے لیے امیدوار ${paCandidate.fullNameUr || paCandidate.fullNameEn}، جماعت ${paCandidate.partyNameUr || paCandidate.partyNameEn}، نشان ${paCandidate.symbolNameUr || paCandidate.symbolNameEn}۔`,
      );
    }
    parts.push("کیا آپ اپنا حتمی ووٹ کاسٹ کرنا چاہتے ہیں؟ کاسٹ کرنے کے لیے انٹر دبائیں یا ہاں بولیں، یا تبدیلی کے لیے اسکیپ دبائیں۔");
    return parts.join(" ");
  }

  const parts: string[] = ["Final review."];
  if (naAlreadyCast) {
    parts.push("Your National Assembly vote is already cast.");
  } else if (naCandidate) {
    parts.push(
      `For National Assembly: ${naCandidate.fullNameEn}, ${naCandidate.partyNameEn || "Independent"}, symbol ${naCandidate.symbolNameEn}.`,
    );
  }
  if (paAlreadyCast) {
    parts.push("Your Provincial Assembly vote is already cast.");
  } else if (paCandidate) {
    parts.push(
      `For Provincial Assembly: ${paCandidate.fullNameEn}, ${paCandidate.partyNameEn || "Independent"}, symbol ${paCandidate.symbolNameEn}.`,
    );
  }
  parts.push("Confirm to cast your anonymous ballot? Press Enter or say Yes to cast, or press Escape to go back and change.");
  return parts.join(" ");
}

export function buildVoteCastSuccessScript(lang: TtsLanguage): string {
  return lang === "ur"
    ? "شکریہ۔ آپ کا قومی اور صوبائی اسمبلی کا ووٹ مکمل رازداری کے ساتھ کامیابی سے کاسٹ ہو چکا ہے۔ حفاظتی وجوہات کی بنا پر دس سیکنڈ میں خودکار لاگ آؤٹ ہو جائے گا، یا فوراً باہر نکلنے کے لیے انٹر دبائیں۔"
    : "Thank you. Your National Assembly and Provincial Assembly votes have been cast securely and anonymously. You will be signed out automatically in 10 seconds, or press Enter to exit now.";
}
