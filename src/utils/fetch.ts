/** The part of fetch providers use, so tests can substitute it. */
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Dependencies are accepted, not created. */
export interface FetchDeps {
  fetchFn?: FetchLike;
}

const TIMEOUT_MS = 10_000;

/**
 * A fetch that gives up after `ms`, body included. One source that hangs
 * must not hold up the results of all the others.
 */
export const fetchWithin =
  (ms: number): FetchLike =>
  async (input, init) => {
    const signal = AbortSignal.timeout(ms);
    try {
      return await fetch(input, { ...init, signal });
    } catch (e) {
      if (signal.aborted) throw new Error(`${new URL(input).host} gave no answer within ${ms / 1000} seconds`);
      throw e;
    }
  };

/** What every outgoing request uses unless a test injects its own. */
export const globalFetch: FetchLike = fetchWithin(TIMEOUT_MS);
