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

export function buildTypingIdleReminderScript(digitsEntered: number, lang: TtsLanguage): string | null {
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
