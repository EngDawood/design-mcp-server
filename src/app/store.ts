/**
 * All state of the dashboard, in one SQLite Durable Object: API keys, usage
 * counts, logins. One object keeps every change atomic, which login limits
 * and usage counters need. Calls to it drop error classes, so methods return
 * null instead of throwing.
 */
import { DurableObject } from "cloudflare:workers";
import { randomCode, randomToken, sha256, Vault } from "./crypto.js";
import { KEY_PREFIX, USAGE_DAYS, type WorkerEnv } from "./env.js";

export interface KeySettings {
  name: string;
  /** ISO date, or null for never. */
  expiresAt: string | null;
  enabled: boolean;
}

export interface ApiKey extends KeySettings {
  id: string;
  /** Masked: only `keyToken` gives the whole key. */
  token: string;
  createdAt: string;
  lastUsedAt: string | null;
  requests30d: number;
  errors30d: number;
}

export interface UsageEvent {
  /** Id of an API key, "admin" or "anonymous". */
  keyId: string;
  tool: string;
  ok: boolean;
}

export interface Count { ok: number; errors: number }
export interface Usage {
  days: (Count & { day: string })[];
  tools: (Count & { id: string })[];
  keys: (Count & { id: string })[];
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const CODE_TTL = 10 * MINUTE;
const CODE_ATTEMPTS = 5;
const CODES_PER_EMAIL = 5; // per hour
const CODES_PER_IP = 3; // per CODE_TTL
const CODES_IN_TOTAL = 200; // per hour
const SESSION_TTL = 7 * DAY;

const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const now = () => new Date().toISOString();

export class Store extends DurableObject<WorkerEnv> {
  private prunedOn = "";
  // Awaiting crypto lets other requests in, so seal before a write and open after
  // a read; never in the middle of a read-change-write.
  private vault: Vault;

  constructor(ctx: DurableObject["ctx"], env: WorkerEnv) {
    super(ctx, env);
    this.vault = new Vault(env.ENCRYPTION_KEY);
    this.run(`CREATE TABLE IF NOT EXISTS keys (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, token TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
      masked TEXT NOT NULL, enabled INTEGER NOT NULL, expires_at TEXT, created_at TEXT NOT NULL, last_used_at TEXT)`);
    this.run(`CREATE TABLE IF NOT EXISTS usage (
      day TEXT NOT NULL, key_id TEXT NOT NULL, tool TEXT NOT NULL, ok INTEGER NOT NULL, errors INTEGER NOT NULL,
      PRIMARY KEY (day, key_id, tool))`);
    this.run(`CREATE TABLE IF NOT EXISTS login_codes (
      id TEXT PRIMARY KEY, code_hash TEXT NOT NULL, email TEXT NOT NULL, ip TEXT NOT NULL,
      attempts INTEGER NOT NULL, created_at INTEGER NOT NULL)`);
    this.run(`CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, subject TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)`);
  }

  private run(sql: string, ...args: (string | number | null)[]): any[] {
    return this.ctx.storage.sql.exec(sql, ...args).toArray();
  }

  // ---- API keys ----

  keys(): ApiKey[] {
    const recent = this.run("SELECT key_id, SUM(ok) AS ok, SUM(errors) AS errors FROM usage WHERE day >= ? GROUP BY key_id", dayOf(Date.now() - 29 * DAY));
    const usage = new Map<string, Count>(recent.map((r) => [r.key_id, r]));
    return this.run("SELECT * FROM keys ORDER BY created_at, id").map((r) => {
      const { ok, errors } = usage.get(r.id) ?? { ok: 0, errors: 0 };
      return {
        id: r.id, name: r.name, token: r.masked, enabled: Boolean(r.enabled), expiresAt: r.expires_at,
        createdAt: r.created_at, lastUsedAt: r.last_used_at, requests30d: ok + errors, errors30d: errors,
      };
    });
  }

  private async newToken() {
    const token = KEY_PREFIX + randomToken();
    const masked = `${token.slice(0, KEY_PREFIX.length + 4)}…${token.slice(-4)}`;
    return { token, masked, hash: await sha256(token), sealed: await this.vault.seal(token) };
  }

  async addKey(name: string, expiresAt: string | null): Promise<{ key: ApiKey; token: string }> {
    const t = await this.newToken();
    const id = crypto.randomUUID();
    this.run("INSERT INTO keys VALUES (?, ?, ?, ?, ?, 1, ?, ?, NULL)", id, name, t.sealed, t.hash, t.masked, expiresAt, now());
    return { key: this.keys().find((k) => k.id === id)!, token: t.token };
  }

  patchKey(id: string, p: Partial<KeySettings>): ApiKey | null {
    const [r] = this.run("SELECT * FROM keys WHERE id = ?", id);
    if (!r) return null;
    this.run("UPDATE keys SET name = ?, enabled = ?, expires_at = ? WHERE id = ?",
      p.name ?? r.name, p.enabled === undefined ? r.enabled : Number(p.enabled),
      p.expiresAt === undefined ? r.expires_at : p.expiresAt, id);
    return this.keys().find((k) => k.id === id)!;
  }

  /** Replaces the key; the old one stops working at once. */
  async regenerateKey(id: string): Promise<string | null> {
    const t = await this.newToken();
    const rows = this.run("UPDATE keys SET token = ?, token_hash = ?, masked = ? WHERE id = ? RETURNING id", t.sealed, t.hash, t.masked, id);
    return rows.length ? t.token : null;
  }

  /** null when it cannot be decrypted. */
  async keyToken(id: string): Promise<string | null> {
    const [r] = this.run("SELECT token FROM keys WHERE id = ?", id);
    return r ? this.vault.open(r.token) : null;
  }

  deleteKey(id: string): boolean {
    return this.run("DELETE FROM keys WHERE id = ? RETURNING id", id).length > 0;
  }

  /** Id of the working key with this token, if any. */
  async findKey(token: string): Promise<string | null> {
    const [key] = this.run(
      "SELECT id FROM keys WHERE token_hash = ? AND enabled = 1 AND (expires_at IS NULL OR expires_at > ?)", await sha256(token), now());
    return key?.id ?? null;
  }

  // ---- usage ----

  record(events: UsageEvent[]): void {
    const today = dayOf(Date.now());
    this.ctx.storage.transactionSync(() => {
      for (const e of events) {
        this.run(
          `INSERT INTO usage VALUES (?, ?, ?, ?, ?)
            ON CONFLICT DO UPDATE SET ok = ok + excluded.ok, errors = errors + excluded.errors`,
          today, e.keyId, e.tool, e.ok ? 1 : 0, e.ok ? 0 : 1);
      }
      for (const id of new Set(events.map((e) => e.keyId))) this.run("UPDATE keys SET last_used_at = ? WHERE id = ?", now(), id);
    });
    if (this.prunedOn !== today) {
      this.run("DELETE FROM usage WHERE day < ?", dayOf(Date.now() - USAGE_DAYS * DAY));
      this.prunedOn = today;
    }
  }

  /** Counts for the last `days` days (UTC), every day present. */
  usage(days: number, keyId: string | null): Usage {
    const args = [dayOf(Date.now() - (days - 1) * DAY), keyId, keyId];
    const by = (column: "day" | "tool" | "key_id"): (Count & { id: string })[] =>
      this.run(
        `SELECT ${column} AS id, SUM(ok) AS ok, SUM(errors) AS errors FROM usage WHERE day >= ? AND (? IS NULL OR key_id = ?)
          GROUP BY ${column} ORDER BY SUM(ok) + SUM(errors) DESC, ${column}`, ...args);
    const perDay = new Map(by("day").map((r) => [r.id, r]));
    return {
      days: Array.from({ length: days }, (_, i) => {
        const day = dayOf(Date.now() - (days - 1 - i) * DAY);
        return { day, ok: perDay.get(day)?.ok ?? 0, errors: perDay.get(day)?.errors ?? 0 };
      }),
      tools: by("tool"),
      keys: by("key_id"),
    };
  }

  // ---- login ----

  /** A new login code, or null when too many were requested recently. */
  async startLogin(email: string, ip: string): Promise<{ id: string; code: string } | null> {
    const code = randomCode();
    const id = randomToken();
    const hash = await sha256(`${id}:${code}`);
    // No awaits from here on: the limit check and the insert must be one step.
    const t = Date.now();
    this.run("DELETE FROM login_codes WHERE created_at < ?", t - 60 * MINUTE);
    const [n] = this.run(
      "SELECT COUNT(*) AS total, COALESCE(SUM(email = ?), 0) AS email, COALESCE(SUM(ip = ? AND created_at > ?), 0) AS ip FROM login_codes",
      email, ip, t - CODE_TTL
    );
    if (n.total >= CODES_IN_TOTAL || n.email >= CODES_PER_EMAIL || n.ip >= CODES_PER_IP) return null;
    this.run("INSERT INTO login_codes VALUES (?, ?, ?, ?, 0, ?)", id, hash, email, ip, t);
    return { id, code };
  }

  /** The email of a correct code. A code works once and allows few attempts. */
  async finishLogin(id: string, code: string): Promise<string | null> {
    const hash = await sha256(`${id}:${code}`);
    const [row] = this.run(
      "UPDATE login_codes SET attempts = attempts + 1 WHERE id = ? AND created_at > ? RETURNING *",
      id, Date.now() - CODE_TTL
    );
    if (!row || row.attempts > CODE_ATTEMPTS || row.code_hash !== hash) return null;
    // Spent, but kept for the hourly limits.
    this.run("UPDATE login_codes SET attempts = ? WHERE id = ?", CODE_ATTEMPTS, id);
    return row.email;
  }

  async createSession(subject: string): Promise<string> {
    const token = randomToken();
    const hash = await sha256(token);
    this.run("DELETE FROM sessions WHERE expires_at < ?", Date.now());
    this.run("INSERT INTO sessions VALUES (?, ?, ?, ?)", hash, subject, Date.now(), Date.now() + SESSION_TTL);
    return token;
  }

  async sessionSubject(token: string): Promise<string | null> {
    const [row] = this.run(
      "SELECT subject FROM sessions WHERE token_hash = ? AND expires_at > ?", await sha256(token), Date.now());
    return row?.subject ?? null;
  }

  async endSession(token: string): Promise<void> {
    this.run("DELETE FROM sessions WHERE token_hash = ?", await sha256(token));
  }

  /** Every running login; `current` marks the one asking. */
  async sessions(token: string): Promise<{ subject: string; createdAt: string; current: boolean }[]> {
    const hash = await sha256(token);
    return this.run("SELECT * FROM sessions WHERE expires_at > ? ORDER BY created_at DESC", Date.now())
      .map((r) => ({ subject: r.subject, createdAt: new Date(r.created_at).toISOString(), current: r.token_hash === hash }));
  }

  async endOtherSessions(token: string): Promise<void> {
    this.run("DELETE FROM sessions WHERE token_hash <> ?", await sha256(token));
  }
}
