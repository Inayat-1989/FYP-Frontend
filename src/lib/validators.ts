/**
 * Centralized Strict Frontend Input Sanitization & Validation Utilities
 * Enforces field-level constraints across every Admin form so invalid characters,
 * oversized inputs, or malformed CNICs/emails/PINs/dates are blocked immediately.
 */

export const PAKISTAN_PROVINCES = [
  "Punjab",
  "Sindh",
  "Khyber Pakhtunkhwa",
  "Balochistan",
  "Islamabad Capital Territory",
  "Gilgit-Baltistan",
  "Azad Jammu and Kashmir",
] as const;

export const MAX_CSV_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export function sanitizeCnicDigits(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 13);
}

export function formatCnicMasked(rawOrDigits: string): string {
  const digits = sanitizeCnicDigits(rawOrDigits);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

export function sanitizeEnglishName(raw: string, maxLen = 120): string {
  return raw
    .replace(/[^A-Za-z\s.'-]/g, "")
    .replace(/\s{2,}/g, " ")
    .slice(0, maxLen);
}

export function sanitizeUrduText(raw: string, maxLen = 120): string {
  // Allow Urdu/Arabic Unicode block + whitespace + ZWNJ/ZWJ + Urdu punctuation
  return raw
    .replace(/[^\u0600-\u06FF\u200C\u200D\s\-()]/g, "")
    .replace(/\s{2,}/g, " ")
    .slice(0, maxLen);
}

export function sanitizeLocationName(raw: string, maxLen = 80): string {
  return raw
    .replace(/[^A-Za-z\s.'-]/g, "")
    .replace(/\s{2,}/g, " ")
    .slice(0, maxLen);
}

export function sanitizeElectionCode(raw: string, maxLen = 40): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, maxLen);
}

export function sanitizeUsername(raw: string): string {
  return raw.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 40);
}

export function sanitizePinDigits(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 8);
}

export function sanitizePositiveIntString(raw: string, maxDigits = 6): string {
  const digits = raw.replace(/\D/g, "").slice(0, maxDigits);
  if (!digits) return "";
  const stripped = digits.replace(/^0+/, "");
  return stripped;
}

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 120) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function validateCsvFile(file: File | null): string | null {
  if (!file) return "Please select a .csv file.";
  if (!file.name.toLowerCase().endsWith(".csv")) {
    return "Only .csv files are accepted.";
  }
  if (file.size === 0) {
    return "The selected CSV file is empty.";
  }
  if (file.size > MAX_CSV_FILE_BYTES) {
    return "CSV file exceeds the 10 MB maximum size limit.";
  }
  return null;
}

export const MAX_MEDIA_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MEDIA_EXTS = [".png", ".jpg", ".jpeg", ".webp", ".svg"];

export function validateElectoralMediaFile(file: File | null): string | null {
  if (!file) return null;
  const lower = file.name.toLowerCase();
  if (!ALLOWED_MEDIA_EXTS.some((ext) => lower.endsWith(ext))) {
    return "Only PNG, JPEG, WEBP, or SVG image files are accepted.";
  }
  if (file.size === 0) {
    return "The selected image file is empty.";
  }
  if (file.size > MAX_MEDIA_FILE_BYTES) {
    return "Image file exceeds the 2 MB maximum size limit.";
  }
  return null;
}
