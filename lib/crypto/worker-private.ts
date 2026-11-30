import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

function getKey(): Buffer {
  const raw = process.env.WORKER_DATA_ENCRYPTION_KEY;
  if (!raw || raw.length < 32) {
    throw new Error(
      "WORKER_DATA_ENCRYPTION_KEY must be set (32+ char secret)"
    );
  }
  return Buffer.from(raw.slice(0, 32), "utf8");
}

/** Encrypt plaintext → iv:ciphertext:tag (hex) */
export function encryptField(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const enc = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${enc.toString("hex")}:${tag.toString("hex")}`;
}

export function decryptField(payload: string): string {
  const [ivHex, dataHex, tagHex] = payload.split(":");
  if (!ivHex || !dataHex || !tagHex) throw new Error("Invalid cipher payload");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    getKey(),
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}

export function last4(value: string): string {
  const digits = value.replace(/\s/g, "");
  return digits.slice(-4);
}

export function maskAadhaar(lastFour: string | null): string {
  if (!lastFour) return "XXXX-XXXX-XXXX";
  return `XXXX-XXXX-${lastFour}`;
}

export function maskPan(lastFour: string | null): string {
  if (!lastFour) return "XXXXXXXXXX";
  return `XXXXXX${lastFour}`;
}

export function maskAccount(lastFour: string | null): string {
  if (!lastFour) return "****";
  return `****${lastFour}`;
}
