import { useEffect, useState } from "react";
import { speakText } from "../../accessibility/tts";
import { isPlatformAuthenticatorAvailable } from "../../accessibility/webauthn";

export function GuidedPreVotingPage() {
  const [sensorReady, setSensorReady] = useState<boolean | null>(null);

  useEffect(() => {
    void isPlatformAuthenticatorAvailable().then(setSensorReady);
  }, []);

  return (
    <main
      aria-label="Guided Pre-Voting Fingerprint Verification"
      style={{ maxWidth: 720, margin: "2rem auto", padding: "0 1rem", fontFamily: "system-ui" }}
    >
      <h1>Accessible Voting Booth — Guided Entry</h1>
      <p>
        Place your finger on the laptop fingerprint sensor to sign in directly, or enter your CNIC
        first and verify with your fingerprint.
      </p>
      <p role="status">
        Platform fingerprint sensor:{" "}
        <strong>
          {sensorReady === null
            ? "Checking..."
            : sensorReady
              ? "Available (WebAuthn ready)"
              : "Unavailable on this browser"}
        </strong>
      </p>
      <button
        type="button"
        onClick={() =>
          speakText(
            "Welcome to the accessible voting booth. Place your finger on the scanner or enter your CNIC to begin.",
          )
        }
      >
        Test Voice Guidance (Web Speech API)
      </button>
    </main>
  );
}
