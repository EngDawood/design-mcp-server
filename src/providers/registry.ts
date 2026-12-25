/**
 * The provider registry: the single place that assembles every provider.
 * Adding a provider = construct it here (see README "Adding a provider").
 *
 * Providers are constructed per request from the request's config, because
 * on Workers availability depends on that request's env — there is no
 * process-global config like the stdio original had.
 */
import type { Provider, ProviderConfig } from "../types.js";
import { IconifyProvider } from "./iconify.js";
import { SVGRepoProvider } from "./svgrepo.js";
import { OpenMojiProvider } from "./openmoji.js";
import { WikimediaProvider } from "./wikimedia.js";
import { StorysetProvider, serveRecolored } from "./storyset.js";
import { RECOLOR_PATH } from "./storyset-core.js";
import { FlaticonProvider } from "./flaticon.js";
import { FlaticonWebProvider } from "./flaticon-web.js";
import { PexelsProvider } from "./pexels.js";
import { UnsplashProvider } from "./unsplash.js";
import { PixabayProvider } from "./pixabay.js";
import { LogoDevProvider } from "./logo-dev.js";

/**
 * Files a provider serves itself, by exact path. The Worker only routes to
 * these; it knows nothing about what is behind them.
 */
export const PROVIDER_ROUTES: Record<string, (url: URL) => Promise<Response>> = {
  [RECOLOR_PATH]: serveRecolored,
};

export function createProviders(config: ProviderConfig): Provider[] {
  /** Off unless named in the config: these sources refuse most requests. */
  const optIn = (provider: Provider): Provider => {
    provider.available = config.experimentalProviders?.includes(provider.name) ?? false;
    return provider;
  };

  return [
    new IconifyProvider(),
    optIn(new SVGRepoProvider()),
    new OpenMojiProvider(),
    new WikimediaProvider(),
    new StorysetProvider(),
    new FlaticonProvider(config),
    optIn(new FlaticonWebProvider()),
    new PexelsProvider(config),
    new UnsplashProvider(config),
    new PixabayProvider(config),
    new LogoDevProvider(config),
  ];
}
