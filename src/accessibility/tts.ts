export interface TtsMetadata {
  tts_label: string;
  accessible_description?: string;
  confirmation_prompt?: string;
}

/**
 * Speak accessible text via the browser Web Speech API when available.
 * Core MVP uses backend TTS metadata; Sprint 8+ expands full interactive TTS/STT.
 */
export function speakText(text: string, lang = "en-US"): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text.trim()) {
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  utterance.rate = 0.95;
  window.speechSynthesis.speak(utterance);
}

export function speakCandidateMetadata(meta: TtsMetadata): void {
  const parts = [meta.tts_label, meta.accessible_description, meta.confirmation_prompt].filter(
    Boolean,
  );
  speakText(parts.join(". "));
}
