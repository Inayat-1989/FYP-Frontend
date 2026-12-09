/**
 * Browser WebAuthn/FIDO2 helper stubs for laptop fingerprint authentication.
 * Supports discoverable Fingerprint-first and targeted CNIC-first flows (ADR-011).
 */

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    typeof navigator.credentials !== "undefined"
  );
}

export async function isPlatformAuthenticatorAvailable(): Promise<boolean> {
  if (!isWebAuthnSupported()) {
    return false;
  }
  return window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
}
