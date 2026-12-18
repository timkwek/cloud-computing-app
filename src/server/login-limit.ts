const attempts = new Map<string, { count: number; expiresAt: number }>();
const windowMs = 15 * 60 * 1000;
const maxAttempts = 10;

// Each application instance keeps its own counters.
export function allowLoginAttempt(username: string): boolean {
  const now = Date.now();
  for (const [key, entry] of attempts) {
    if (entry.expiresAt <= now) attempts.delete(key);
  }

  const entry = attempts.get(username);
  if (entry) {
    if (entry.count >= maxAttempts) {
      return false;
    }
    entry.count++;
    return true;
  }

  if (attempts.size >= 1000) {
    return false;
  }
  attempts.set(username, { count: 1, expiresAt: now + windowMs });
  return true;
}
