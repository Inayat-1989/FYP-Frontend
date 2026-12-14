/**
 * Browser WebAuthn/FIDO2 helpers locked to the laptop's built-in platform fingerprint sensor
 * (Windows Hello Fingerprint / Touch ID) via authenticatorAttachment="platform",
 * transports=["internal"], and WebAuthn Level 3 hints=["client-device"].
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
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function base64urlToBuffer(value: string): ArrayBuffer {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = window.atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function bufferToBase64url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

interface RawCredentialDescriptor {
  id: string;
  type: PublicKeyCredentialType;
  transports?: AuthenticatorTransport[];
}

type ExtendedCreationOptions = PublicKeyCredentialCreationOptions & {
  hints?: string[];
};

type ExtendedRequestOptions = PublicKeyCredentialRequestOptions & {
  hints?: string[];
};

export async function performWebAuthnRegistration(
  optionsJson: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (!isWebAuthnSupported()) {
    throw new Error("Biometric fingerprint enrollment is not supported in this browser.");
  }

  const userObj = optionsJson.user as { id: string; name: string; displayName: string };
  const excludeList = Array.isArray(optionsJson.excludeCredentials)
    ? (optionsJson.excludeCredentials as RawCredentialDescriptor[]).map((cred) => ({
        ...cred,
        id: base64urlToBuffer(cred.id),
        transports: (cred.transports && cred.transports.length > 0 ? cred.transports : ["internal"]) as AuthenticatorTransport[],
      }))
    : [];

  const existingSelection = (optionsJson.authenticatorSelection as AuthenticatorSelectionCriteria | undefined) ?? {};
  const publicKey: ExtendedCreationOptions = {
    ...(optionsJson as unknown as PublicKeyCredentialCreationOptions),
    challenge: base64urlToBuffer(String(optionsJson.challenge)),
    user: {
      ...userObj,
      id: base64urlToBuffer(userObj.id),
    },
    authenticatorSelection: {
      ...existingSelection,
      authenticatorAttachment: "platform",
      userVerification: "required",
    },
    excludeCredentials: excludeList,
    hints: ["client-device"],
  };

  const credential = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null;
  if (!credential) {
    throw new Error("Fingerprint enrollment was cancelled or timed out.");
  }

  const response = credential.response as AuthenticatorAttestationResponse;
  return {
    id: credential.id,
    rawId: bufferToBase64url(credential.rawId),
    type: credential.type,
    response: {
      clientDataJSON: bufferToBase64url(response.clientDataJSON),
      attestationObject: bufferToBase64url(response.attestationObject),
      transports: typeof response.getTransports === "function" ? response.getTransports() : ["internal"],
    },
    clientExtensionResults: credential.getClientExtensionResults(),
  };
}

export async function performWebAuthnAuthentication(
  optionsJson: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (!isWebAuthnSupported()) {
    throw new Error("Biometric fingerprint verification is not supported in this browser.");
  }

  const allowList = Array.isArray(optionsJson.allowCredentials)
    ? (optionsJson.allowCredentials as RawCredentialDescriptor[]).map((cred) => ({
        ...cred,
        id: base64urlToBuffer(cred.id),
        transports: ["internal"] as AuthenticatorTransport[],
      }))
    : [];

  const publicKey: ExtendedRequestOptions = {
    ...(optionsJson as unknown as PublicKeyCredentialRequestOptions),
    challenge: base64urlToBuffer(String(optionsJson.challenge)),
    allowCredentials: allowList,
    userVerification: "required",
    hints: ["client-device"],
  };

  const assertion = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential | null;
  if (!assertion) {
    throw new Error("Fingerprint verification was cancelled or timed out.");
  }

  const response = assertion.response as AuthenticatorAssertionResponse;
  return {
    id: assertion.id,
    rawId: bufferToBase64url(assertion.rawId),
    type: assertion.type,
    response: {
      clientDataJSON: bufferToBase64url(response.clientDataJSON),
      authenticatorData: bufferToBase64url(response.authenticatorData),
      signature: bufferToBase64url(response.signature),
      userHandle: response.userHandle ? bufferToBase64url(response.userHandle) : null,
    },
    clientExtensionResults: assertion.getClientExtensionResults(),
  };
}
