/** Who manages the server: somebody with ADMIN_TOKEN, or logged in to the dashboard. */
import { SERVER_NAME } from "../constants.js";
import { sha256 } from "./crypto.js";
import { type Background, errorMessage, HttpError, json, store, type WorkerEnv } from "./env.js";

const COOKIE = `__Host-${SERVER_NAME}`;
const SESSION_SECONDS = 7 * 24 * 60 * 60;
const MIN_ADMIN_TOKEN = 24;

export const adminEmails = (env: WorkerEnv) =>
  (env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

export const emailLoginReady = (env: WorkerEnv) => Boolean(env.EMAIL && env.LOGIN_FROM && adminEmails(env).length);

/** Too short a token could be guessed, so it does not count as one. */
const adminToken = (env: WorkerEnv) => {
  const token = env.ADMIN_TOKEN?.trim();
  return token && token.length >= MIN_ADMIN_TOKEN ? token : undefined;
};

export async function isAdminToken(given: string, env: WorkerEnv): Promise<boolean> {
  const expected = adminToken(env);
  // Comparing hashes, so timing says nothing about the token itself.
  return Boolean(expected) && (await sha256(given)) === (await sha256(expected!));
}

export const headerToken = (req: Request) =>
  req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? req.headers.get("x-api-key")?.trim();

export const sessionCookie = (req: Request) =>
  req.headers.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`))?.[1];

const setCookie = (value: string, maxAge: number) =>
  `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;

/** Browsers say where a request comes from; other sites may not act for the user. */
const sameOrigin = (req: Request) => {
  const site = req.headers.get("sec-fetch-site");
  return site ? site === "same-origin" : req.headers.get("origin") === new URL(req.url).origin;
};

const tokenSubject = async (env: WorkerEnv) => `token:${await sha256(adminToken(env) ?? "")}`;

/** The dashboard's API: a login session, or ADMIN_TOKEN as Bearer. API keys never qualify. */
export async function isManager(req: Request, env: WorkerEnv): Promise<boolean> {
  const token = headerToken(req);
  if (token) return isAdminToken(token, env);
  const cookie = sessionCookie(req);
  if (!cookie || (req.method !== "GET" && !sameOrigin(req))) return false;
  const subject = await store(env).sessionSubject(cookie);
  if (!subject) return false;
  // A session ends early when its email or token is no longer configured.
  if (subject.startsWith("email:")) return adminEmails(env).includes(subject.slice(6));
  return subject === (await tokenSubject(env));
}

const loggedIn = (session: string) =>
  json({ ok: true }, 200, { "set-cookie": setCookie(session, SESSION_SECONDS) });

async function sendCode(env: WorkerEnv, to: string, code: string): Promise<void> {
  const lines = [
    `Your ${SERVER_NAME} login code is ${code}`,
    "It works once, for 10 minutes. If you did not ask for it, ignore this email: the code is useless without the browser that requested it.",
  ];
  const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  try {
    await env.EMAIL!.send({
      to,
      from: { email: env.LOGIN_FROM!, name: SERVER_NAME },
      subject: `Your ${SERVER_NAME} login code`,
      text: lines.join("\n\n"),
      html: lines.map((l) => `<p>${escape(l).replace(code, `<b>${code}</b>`)}</p>`).join(""),
    });
  } catch (e) {
    console.error(`login email not sent: ${errorMessage(e)}`);
  }
}

/** /auth/*: login and logout of the dashboard. */
export async function handleAuth(req: Request, env: WorkerEnv, ctx: Background | undefined, path: string): Promise<Response> {
  if (path === "/auth/session" && req.method === "GET") {
    const problems = [
      !adminToken(env) && `ADMIN_TOKEN is missing or shorter than ${MIN_ADMIN_TOKEN} characters`,
      !env.ENCRYPTION_KEY && "ENCRYPTION_KEY is missing",
    ].filter(Boolean);
    return json({ loggedIn: await isManager(req, env), title: SERVER_NAME, emailLogin: emailLoginReady(env), problems });
  }
  if (req.method !== "POST") throw new HttpError("not found", 404);
  if (!sameOrigin(req)) throw new HttpError("cross-origin request refused", 403);
  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;

  switch (path) {
    case "/auth/email": {
      if (!emailLoginReady(env)) throw new HttpError("email login is not set up", 501);
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new HttpError("enter an email address");
      const login = await store(env).startLogin(email, req.headers.get("cf-connecting-ip") ?? "local");
      if (!login) throw new HttpError("too many codes requested; try again later", 429);
      // The answer is the same, and as fast, for an address that may not log in.
      if (adminEmails(env).includes(email)) ctx?.waitUntil(sendCode(env, email, login.code));
      return json({ id: login.id });
    }
    case "/auth/verify": {
      const email = await store(env).finishLogin(String(body.id ?? ""), String(body.code ?? "").replace(/\s/g, ""));
      if (!email || !adminEmails(env).includes(email)) throw new HttpError("wrong or expired code", 401);
      return loggedIn(await store(env).createSession(`email:${email}`));
    }
    case "/auth/token": {
      if (!(await isAdminToken(String(body.token ?? "").trim(), env))) throw new HttpError("wrong token", 401);
      return loggedIn(await store(env).createSession(await tokenSubject(env)));
    }
    case "/auth/logout": {
      const cookie = sessionCookie(req);
      if (cookie) await store(env).endSession(cookie);
      return json({ ok: true }, 200, { "set-cookie": setCookie("", 0) });
    }
  }
  throw new HttpError("not found", 404);
}
