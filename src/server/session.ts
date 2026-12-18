import "server-only";
import { randomBytes } from "node:crypto";
import { getIronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";
import { usernameSchema } from "../lib/schemas/user";
import { loadConfig } from "./config";

const sessionLifetime = 8 * 60 * 60;

type SessionData = {
  username?: string;
  expiresAt?: number;
  csrfToken?: string;
};

export async function getSession() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must contain at least 32 characters.");
  }

  const origin = new URL(loadConfig().appOrigin);
  const options: SessionOptions = {
    password: secret,
    cookieName: "clout_session",
    ttl: sessionLifetime,
    cookieOptions: {
      httpOnly: true,
      secure: origin.protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: sessionLifetime
    }
  };
  return getIronSession<SessionData>(await cookies(), options);
}

export async function createSession(username: string) {
  const session = await getSession();
  session.username = usernameSchema.parse(username);
  session.expiresAt = Date.now() + sessionLifetime * 1000;
  session.csrfToken = randomBytes(32).toString("hex");
  await session.save();
  return session.csrfToken;
}

export async function destroySession() {
  const session = await getSession();
  session.destroy();
}
