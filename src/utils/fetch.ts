/** The part of fetch providers use, so tests can substitute it. */
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Dependencies are accepted, not created. */
export interface FetchDeps {
  fetchFn?: FetchLike;
}

/** Wrapped, because Workers reject the global fetch called as a method. */
export const globalFetch: FetchLike = (input, init) => fetch(input, init);
