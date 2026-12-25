/**
 * Provider configuration, built from the Worker env on every request.
 *
 * Adapted from asset-finder-mcp's config.ts (MIT, Erfangit23), which read
 * process.env once at stdio startup. On Workers there is no process env at
 * module scope: env arrives per request, so loadConfig takes it as an
 * argument (dependencies are accepted, not created).
 */
import type { ProviderConfig, ProviderEnv } from "./types.js";

/**
 * Loads provider configuration from environment variables.
 * All API keys are optional — the server works with free/no-key providers.
 */
export function loadConfig(env: ProviderEnv): ProviderConfig {
  return {
    pexelsApiKey: env.PEXELS_API_KEY,
    unsplashApiKey: env.UNSPLASH_ACCESS_KEY,
    pixabayApiKey: env.PIXABAY_API_KEY,
    logoDevToken: env.LOGO_DEV_TOKEN,
    logoDevSecretKey: env.LOGO_DEV_SECRET_KEY,
    flaticonApiKey: env.FLATICON_API_KEY,
    experimentalProviders: (env.EXPERIMENTAL_PROVIDERS ?? "")
      .split(",")
      .map((name) => name.trim().toLowerCase())
      .filter(Boolean),
  };
}
