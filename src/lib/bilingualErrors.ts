import type { TtsLanguage } from "@/accessibility/tts";
import { ApiError } from "@/api/client";

const URDU_SCRIPT_RE = /[\u0600-\u06FF]/;

const FRONTEND_ERROR_CATALOG: Record<string, { en: string; ur: string }> = {
  NETWORK_ERROR: {
    en: "Cannot connect to the server right now. Please try again in a moment.",
    ur: "اس وقت سرور سے رابطہ نہیں ہو سکا۔ براہ کرم لمحے بعد دوبارہ کوشش کریں۔",
  },
  CITIZEN_NOT_FOUND: {
    en: "This CNIC number was not found in the voter register. Please check your 13 digits and try again.",
    ur: "یہ شناختی کارڈ نمبر ووٹر ریکارڈ میں موجود نہیں ہے۔ براہ کرم اپنا تیرہ ہندسوں کا نمبر چیک کر کے دوبارہ درج کریں۔",
  },
  CITIZEN_NOT_DISABLED_MVP: {
    en: "Sorry, your CNIC is not registered as a visually impaired or eligible voter for this booth.",
    ur: "معذرت، آپ کا شناختی کارڈ بصارت سے محروم یا معذور ووٹر کے طور پر درج نہیں ہے، اس لیے آپ لاگ ان نہیں کر سکتے۔",
  },
  CITIZEN_DECEASED: {
    en: "This CNIC record is marked deceased and cannot be used to sign in.",
    ur: "یہ شناختی کارڈ ریکارڈ وفات شدہ کے طور پر درج ہے، اس لیے لاگ ان ممکن نہیں۔",
  },
  BIOMETRIC_NOT_ENROLLED: {
    en: "Your fingerprint is not enrolled yet. Please ask the polling officer to enroll your fingerprint.",
    ur: "آپ کا فنگر پرنٹ ابھی رجسٹر نہیں ہوا۔ براہ کرم پولنگ افسر سے اپنا فنگر پرنٹ رجسٹر کروائیں۔",
  },
  BIOMETRIC_VERIFICATION_FAILED: {
    en: "Your fingerprint could not be verified. Please place your finger firmly and try again.",
    ur: "آپ کے فنگر پرنٹ کی تصدیق نہ ہو سکی۔ براہ کرم اپنی انگلی اچھی طرح رکھ کر دوبارہ کوشش کریں۔",
  },
  NO_OPEN_ELECTION: {
    en: "No election is currently open for voting. Please wait for the polling officer.",
    ur: "اس وقت کوئی الیکشن ووٹنگ کے لیے کھلا نہیں ہے۔ براہ کرم پولنگ افسر کا انتظار کریں۔",
  },
  SESSION_EXPIRED: {
    en: "Your voting session has ended for security. Please sign in again.",
    ur: "حفاظت کی خاطر آپ کا ووٹنگ سیشن ختم ہو گیا ہے۔ براہ کرم دوبارہ لاگ ان کریں۔",
  },
  ALREADY_VOTED: {
    en: "Your vote has already been recorded for this assembly.",
    ur: "اس اسمبلی کے لیے آپ کا ووٹ پہلے ہی درج ہو چکا ہے۔",
  },
  BALLOT_ALREADY_AUTHORIZED: {
    en: "Your ballot for this assembly has already been issued.",
    ur: "اس اسمبلی کے لیے آپ کا بیلٹ پہلے ہی جاری ہو چکا ہے۔",
  },
  BALLOT_ALREADY_CAST: {
    en: "This ballot has already been cast.",
    ur: "یہ ووٹ پہلے ہی کاسٹ کیا جا چکا ہے۔",
  },
  RATE_LIMIT_EXCEEDED: {
    en: "Too many attempts were made. Please pause a moment and try again.",
    ur: "بہت زیادہ کوششیں کی گئی ہیں۔ براہ کرم تھوڑا انتظار کر کے دوبارہ کوشش کریں۔",
  },
  THROTTLED: {
    en: "Too many attempts were made. Please pause a moment and try again.",
    ur: "بہت زیادہ کوششیں کی گئی ہیں۔ براہ کرم تھوڑا انتظار کر کے دوبارہ کوشش کریں۔",
  },
  VALIDATION_ERROR: {
    en: "Some entered details are invalid. Please review and try again.",
    ur: "درج کی گئی معلومات درست نہیں ہیں۔ براہ کرم چیک کر کے دوبارہ کوشش کریں۔",
  },
};

const DEFAULT_FALLBACK = {
  en: "Something went wrong. Please try again or ask the polling officer for help.",
  ur: "معذرت، عمل مکمل نہ ہو سکا۔ براہ کرم دوبارہ کوشش کریں یا پولنگ افسر سے مدد لیں۔",
};

/**
 * Single Source of Truth for bilingual voter-facing error resolution.
 * Guarantees Urdu mode ALWAYS returns genuine Urdu text so ur-PK-UzmaNeural never speaks English errors.
 */
export function resolveBilingualError(err: unknown, lang: TtsLanguage): string {
  if (err instanceof ApiError) {
    const details = err.details && typeof err.details === "object" ? (err.details as Record<string, unknown>) : null;
    const code = (err.code || "").toUpperCase();

    if (lang === "ur") {
      if (err.accessibleMessageUr && URDU_SCRIPT_RE.test(err.accessibleMessageUr)) {
        return err.accessibleMessageUr;
      }
      if (typeof details?.accessible_message_ur === "string" && URDU_SCRIPT_RE.test(details.accessible_message_ur)) {
        return details.accessible_message_ur;
      }
      if (FRONTEND_ERROR_CATALOG[code]) {
        return FRONTEND_ERROR_CATALOG[code].ur;
      }
      if (URDU_SCRIPT_RE.test(err.accessibleMessage)) {
        return err.accessibleMessage;
      }
      return DEFAULT_FALLBACK.ur;
    }

    if (err.accessibleMessageEn?.trim()) {
      return err.accessibleMessageEn.trim();
    }
    if (typeof details?.accessible_message_en === "string" && details.accessible_message_en.trim()) {
      return details.accessible_message_en.trim();
    }
    if (FRONTEND_ERROR_CATALOG[code]) {
      return FRONTEND_ERROR_CATALOG[code].en;
    }
    return err.accessibleMessage || DEFAULT_FALLBACK.en;
  }

  if (err instanceof DOMException) {
    if (err.name === "NotAllowedError" || err.name === "AbortError") {
      return lang === "ur"
        ? "فنگر پرنٹ کی تصدیق منسوخ ہو گئی یا وقت ختم ہو گیا۔ دوبارہ کوشش کرنے کے لیے انٹر دبائیں۔"
        : "Fingerprint verification was cancelled or timed out. Press Enter to try again.";
    }
    if (err.name === "InvalidStateError") {
      return lang === "ur"
        ? "یہ فنگر پرنٹ پہلے سے موجود ہے یا ڈیوائس تیار نہیں ہے۔ براہ کرم دوبارہ کوشش کریں۔"
        : "The fingerprint sensor is not ready. Please try again.";
    }
    if (err.name === "NotSupportedError") {
      return lang === "ur"
        ? "اس ڈیوائس پر فنگر پرنٹ سینسر دستیاب نہیں ہے۔ براہ کرم پولنگ افسر سے رابطہ کریں۔"
        : "Fingerprint sensor is not supported on this device. Please contact the polling officer.";
    }
  }

  if (err instanceof Error && err.message) {
    if (lang === "ur") {
      // Never pass raw English JS/browser Error messages to Urdu voice!
      return URDU_SCRIPT_RE.test(err.message) ? err.message : DEFAULT_FALLBACK.ur;
    }
    return err.message;
  }

  return lang === "ur" ? DEFAULT_FALLBACK.ur : DEFAULT_FALLBACK.en;
}
