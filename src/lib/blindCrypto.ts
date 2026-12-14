/**
 * Client-side 2048-bit RSA Blind-Signature Cryptography (ADR-012)
 *
 * Matches `backend/blind_crypto/services.py` byte-for-byte:
 * - Domain prefix: `EVOTING_BLIND_BALLOT_V1:`
 * - Token: 256-bit (32 bytes = 64 lowercase hex chars)
 * - Blinding:   m' = (H(token) * r^e) mod n
 * - Unblinding: s  = (s' * r^-1) mod n
 *
 * Runs 100% in-memory in the browser using native BigInt + Web Crypto API.
 */

const BLIND_DOMAIN_PREFIX = new TextEncoder().encode("EVOTING_BLIND_BALLOT_V1:");

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().replace(/^0x/i, "");
  if (clean.length % 2 !== 0) {
    throw new Error("Invalid hex length.");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  return BigInt(`0x${bytesToHex(bytes) || "0"}`);
}

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
  if (modulus === 1n) return 0n;
  let result = 1n;
  let b = ((base % modulus) + modulus) % modulus;
  let e = exponent;
  while (e > 0n) {
    if ((e & 1n) === 1n) {
      result = (result * b) % modulus;
    }
    e >>= 1n;
    b = (b * b) % modulus;
  }
  return result;
}

function modInverse(a: bigint, modulus: bigint): bigint {
  let t = 0n;
  let newT = 1n;
  let r = modulus;
  let newR = ((a % modulus) + modulus) % modulus;

  while (newR !== 0n) {
    const quotient = r / newR;
    [t, newT] = [newT, t - quotient * newT];
    [r, newR] = [newR, r - quotient * newR];
  }
  if (r > 1n) {
    throw new Error("Blinding factor is not invertible modulo n.");
  }
  if (t < 0n) {
    t += modulus;
  }
  return t;
}

function randomBigIntBelow(limit: bigint): bigint {
  const byteLen = Math.ceil(limit.toString(16).length / 2);
  const buf = new Uint8Array(byteLen);
  while (true) {
    window.crypto.getRandomValues(buf);
    const val = bytesToBigInt(buf);
    if (val < limit) return val;
  }
}

export function generateRandomBallotToken(): string {
  const bytes = new Uint8Array(32);
  window.crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export async function hashTokenToBigInt(tokenHex: string, modulusN: bigint): Promise<bigint> {
  const tokenBytes = hexToBytes(tokenHex);
  const combined = new Uint8Array(BLIND_DOMAIN_PREFIX.length + tokenBytes.length);
  combined.set(BLIND_DOMAIN_PREFIX, 0);
  combined.set(tokenBytes, BLIND_DOMAIN_PREFIX.length);

  const digestBuf = await window.crypto.subtle.digest("SHA-256", combined);
  const digestBytes = new Uint8Array(digestBuf);
  let msgInt = bytesToBigInt(digestBytes) % modulusN;
  if (msgInt <= 1n) {
    msgInt += 2n;
  }
  return msgInt;
}

export interface BlindTokenParams {
  tokenHex: string;
  publicModulusHex: string;
  publicExponent: number;
}

export interface BlindedTokenResult {
  blindedTokenHex: string;
  blindingFactorHex: string;
}

export async function blindBallotToken({
  tokenHex,
  publicModulusHex,
  publicExponent,
}: BlindTokenParams): Promise<BlindedTokenResult> {
  const n = BigInt(`0x${publicModulusHex.trim()}`);
  const e = BigInt(publicExponent);
  const m = await hashTokenToBigInt(tokenHex, n);

  let r = 2n;
  while (true) {
    r = randomBigIntBelow(n - 3n) + 2n;
    if (gcd(r, n) === 1n) break;
  }

  const rPowE = modPow(r, e, n);
  const blinded = (m * rPowE) % n;
  return {
    blindedTokenHex: blinded.toString(16),
    blindingFactorHex: r.toString(16),
  };
}

export interface UnblindSignatureParams {
  blindedSignatureHex: string;
  blindingFactorHex: string;
  publicModulusHex: string;
}

export function unblindBallotSignature({
  blindedSignatureHex,
  blindingFactorHex,
  publicModulusHex,
}: UnblindSignatureParams): string {
  const n = BigInt(`0x${publicModulusHex.trim()}`);
  const r = BigInt(`0x${blindingFactorHex.trim()}`);
  const sPrime = BigInt(`0x${blindedSignatureHex.trim()}`);
  const rInv = modInverse(r, n);
  const unblinded = (sPrime * rInv) % n;
  return unblinded.toString(16);
}

/**
 * Cryptographically uniform Fisher-Yates shuffle using Web Crypto API.
 * Used for per-session randomized candidate numbering (1..N).
 */
export function cryptoShuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const randBuf = new Uint32Array(1);
    window.crypto.getRandomValues(randBuf);
    const j = randBuf[0] % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
