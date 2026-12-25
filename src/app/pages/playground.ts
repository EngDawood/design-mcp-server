/**
 * Playground page (/playground): a working live Iconify search that runs in
 * the browser (public/js/playground.js) against the public Iconify API.
 */
import { type Page, pageHead } from "../shell.js";

export const playgroundPage = (): Page => ({
  path: "/playground",
  title: "Playground",
  script: "playground.js",
  reaches: "https://api.iconify.design",
  body: `
${pageHead("Playground", "Live search of the public Iconify API, running in your browser: the same source the server's <code>iconify</code> provider searches.")}
<section class="card">
<form id="pg-form" class="search">
  <input id="pg-query" type="search" name="query" placeholder="Search icons, e.g. home, rocket, settings" aria-label="Icon search query">
  <button class="btn primary" type="submit">Search</button>
</form>
<p class="muted">Copy the id of a result, such as <code>iconify:mdi:home</code>, and pass it to
the <code>get_asset</code> tool over MCP. Or copy the SVG markup directly.</p>
<p id="pg-status" role="status"></p>
<div id="pg-grid" class="icon-grid"></div>
</section>`,
});
