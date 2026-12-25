/** The dashboard (/dashboard): empty until public/js/main.js draws the login or a page of it. */
import type { Page } from "../shell.js";

export const dashboardPage = (): Page => ({
  path: "/dashboard",
  title: "Dashboard",
  script: "main.js",
  body: `<p class="boot">Loading…</p>
<noscript><p>The dashboard needs JavaScript. The <a href="/docs">docs</a> do not.</p></noscript>`,
});
