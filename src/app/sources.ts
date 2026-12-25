/** The state of the sources, through the Provider seam only. */
import { buildProviders } from "../server.js";
import { getProviderInfo } from "../tools/list-providers.js";
import { errorMessage, HttpError, type WorkerEnv } from "./env.js";

export function listSources(env: WorkerEnv) {
  return buildProviders(env).map((p) => {
    const info = getProviderInfo(p.name);
    return {
      name: p.name,
      available: p.available,
      description: p.description ?? info.description,
      types: info.types,
      note: p.note ?? null,
      // A source that is off although it takes no key is one that has to be opted into.
      needs: info.envVar ?? (p.available ? null : "EXPERIMENTAL_PROVIDERS"),
      keyUrl: info.keyUrl ?? null,
    };
  });
}

const WORDS = ["home", "star", "music", "camera", "coffee", "book", "heart", "cloud", "phone", "tree", "sun", "car"];
let tests = 0;

/**
 * Asks the source for something ordinary. Providers cache results by query
 * and limit in this isolate, so each test here uses a pair not used before.
 */
export async function testSource(env: WorkerEnv, name: string) {
  const provider = buildProviders(env).find((p) => p.name === name);
  if (!provider) throw new HttpError("source not found", 404);
  if (!provider.available) throw new HttpError(`${name} is not set up`, 409);
  const query = WORDS[tests % WORDS.length]!;
  const limit = 1 + (Math.floor(tests++ / WORDS.length) % 20);
  const started = Date.now();
  const outcome = await provider.search({ query, limit }).then(
    ({ assets }) => ({ ok: true as const, found: assets.length }),
    (e) => ({ ok: false as const, error: errorMessage(e) }),
  );
  return { ...outcome, query, ms: Date.now() - started };
}
