import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// Changing these settings requires a new hash version.
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

function deriveKey(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, options, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  if (!password) throw new Error("Password cannot be empty.");

  const salt = randomBytes(16).toString("hex");
  const key = await deriveKey(password, salt);
  return `scrypt-v1:${salt}:${key.toString("hex")}`;
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  if (!password) return false;

  const parts = passwordHash.split(":");
  if (parts.length !== 3) return false;

  const [version, salt, storedKey] = parts;
  if (version !== "scrypt-v1") return false;
  if (!/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(storedKey)) {
    return false;
  }

  const key = await deriveKey(password, salt);
  return timingSafeEqual(key, Buffer.from(storedKey, "hex"));
}
