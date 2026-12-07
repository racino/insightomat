import { cookies, headers } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { connectDb } from "@/lib/db";
import { fail } from "@/lib/http";
import { hashApiKey } from "@/lib/keys";
import { LANG_COOKIE, normalizeLocale, translate } from "@/lib/locale";
import { ApiKey, Membership, Session, Team, User } from "@/models";

const COOKIE = "ankiety_session";
const MAX_AGE = 60 * 60 * 24 * 30;
const SEEN_GAP_MS = 15 * 60 * 1000;

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("Brak AUTH_SECRET");
  return new TextEncoder().encode(value);
}

export function publicUser(user) {
  return { id: String(user._id), name: user.name, email: user.email, locale: normalizeLocale(user.locale) };
}

export async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

export async function checkPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

async function signSession(session) {
  return new SignJWT({ uid: String(session.userId), sid: String(session._id) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret());
}

async function writeCookie(token) {
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function createSession(userId, teamId) {
  await connectDb();
  const session = await Session.create({
    userId,
    activeTeamId: teamId,
    expiresAt: new Date(Date.now() + MAX_AGE * 1000),
    lastSeenAt: new Date(),
  });
  await writeCookie(await signSession(session));
  return session;
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    try {
      const { payload } = await jwtVerify(token, secret());
      await connectDb();
      await Session.deleteOne({ _id: payload.sid });
    } catch {
      // Wygasły token i tak zdejmujemy z przeglądarki.
    }
  }
  jar.set(COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export async function setActiveTeam(sessionId, teamId) {
  await connectDb();
  await Session.updateOne({ _id: sessionId }, { activeTeamId: teamId });
}

async function bearerToken() {
  try {
    const headerStore = await headers();
    const header = headerStore.get("authorization") || "";
    const match = /^Bearer\s+(ak_[A-Za-z0-9_-]+)$/i.exec(header.trim());
    return match ? match[1] : "";
  } catch {
    return "";
  }
}

async function membershipContext(user, preferredTeamId, { session = null, apiKeyId = null } = {}) {
  const memberships = await Membership.find({ userId: user._id }).lean();
  if (!memberships.length) return null;
  const teams = await Team.find({ _id: { $in: memberships.map((item) => item.teamId) } }).lean();
  const teamById = new Map(teams.map((team) => [String(team._id), team]));
  const available = memberships
    .map((item) => {
      const team = teamById.get(String(item.teamId));
      if (!team) return null;
      return { id: String(team._id), name: team.name, role: item.role };
    })
    .filter(Boolean);
  if (!available.length) return null;
  let active = available.find((item) => item.id === String(preferredTeamId || ""));
  if (!active) {
    if (apiKeyId) return null;
    active = available[0];
    if (session) {
      session.activeTeamId = active.id;
      await session.save();
    }
  }
  return {
    user: publicUser(user),
    sessionId: session ? String(session._id) : null,
    apiKeyId,
    teamId: active.id,
    role: active.role,
    teamName: active.name,
    teams: available,
  };
}

async function sessionFromApiKey(token) {
  await connectDb();
  const key = await ApiKey.findOne({ hash: hashApiKey(token) });
  if (!key) return null;
  const user = await User.findById(key.userId).lean();
  if (!user) return null;
  const ctx = await membershipContext(user, key.teamId, { apiKeyId: String(key._id) });
  if (!ctx) return null;
  await ApiKey.updateOne({ _id: key._id }, { lastUsedAt: new Date() });
  return ctx;
}

export async function getSession() {
  const apiKey = await bearerToken();
  if (apiKey) return sessionFromApiKey(apiKey);
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  let payload;
  try {
    payload = (await jwtVerify(token, secret())).payload;
  } catch {
    return null;
  }
  await connectDb();
  const session = await Session.findById(payload.sid);
  if (!session || session.expiresAt < new Date()) return null;
  const seenCutoff = new Date(Date.now() - SEEN_GAP_MS);
  await Session.updateOne(
    { _id: session._id, $or: [{ lastSeenAt: null }, { lastSeenAt: { $lt: seenCutoff } }] },
    { $set: { lastSeenAt: new Date() } },
  );
  const user = await User.findById(session.userId).lean();
  if (!user) return null;
  return membershipContext(user, session.activeTeamId, { session });
}

export function configMessage(error) {
  const text = error?.message || "";
  if (
    text.includes("MONGODB_URI") ||
    text.includes("AUTH_SECRET") ||
    text.includes("Poczta nie jest skonfigurowana") ||
    text.includes("Mail is not configured")
  ) {
    return text;
  }
  return "";
}

async function callerLocale(user) {
  if (user?.locale) return normalizeLocale(user.locale);
  try {
    const jar = await cookies();
    return normalizeLocale(jar.get(LANG_COOKIE)?.value);
  } catch {
    return normalizeLocale("");
  }
}

export async function guard(roles) {
  try {
    const ctx = await getSession();
    const locale = await callerLocale(ctx?.user);
    if (!ctx) return { response: fail(translate(locale, "Sign in required"), 401) };
    if (roles && !roles.includes(ctx.role)) return { response: fail(translate(locale, "You do not have access"), 403) };
    return { ctx };
  } catch (error) {
    const locale = await callerLocale(null);
    return { response: fail(configMessage(error) || translate(locale, "Could not connect to the database"), 500) };
  }
}

export const WRITE_ROLES = ["owner", "editor"];
