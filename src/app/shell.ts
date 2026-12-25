/**
 * What every page shares: head, security headers and, except on the landing
 * page, the sidebar. The dashboard fills its <main> in the browser
 * (public/js/main.js); the other pages come with theirs filled in.
 *
 * Every dynamic value put into a page MUST pass through `esc`: provider
 * metadata and the deployment origin are not ours.
 */
import { SERVER_NAME, VERSION } from "../constants.js";

export const REPO_URL = "https://github.com/EngDawood/design-mcp-server";

export function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface MenuItem {
  path: string;
  label: string;
  icon: string;
}

/** The one menu of the app. The dashboard's pages are the ones in main.js, named by the hash. */
const MENU: { title: string; items: MenuItem[] }[] = [
  {
    title: "Dashboard",
    items: [
      { path: "/dashboard#/usage", label: "Usage", icon: "M4 20h16M7 16v-5M12 16V5M17 16V9" },
      { path: "/dashboard#/keys", label: "API keys", icon: "M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8M11 12l9-9M16.500 6.500l3 3" },
      { path: "/dashboard#/sources", label: "Sources", icon: "M12 3l9 5-9 5-9-5zM3 12.500l9 5 9-5M3 17l9 5 9-5" },
      { path: "/dashboard#/connect", label: "Connect", icon: "M9 7V3M15 7V3M6 7h12v4a6 6 0 0 1-12 0zM12 17v4" },
      { path: "/dashboard#/settings", label: "Settings", icon: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4" },
    ],
  },
  {
    title: "Docs",
    items: [
      { path: "/docs", label: "Guide", icon: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6" },
      { path: "/docs/providers", label: "Providers", icon: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" },
      { path: "/docs/tools", label: "Tools", icon: "M4 6l5 6-5 6M12 18h8" },
      { path: "/playground", label: "Playground", icon: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M16 16l5 5" },
    ],
  },
];

const icon = (path: string) => `<svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><path d="${path}"/></svg>`;

function menu(current: string): string {
  return MENU.map(({ title, items }) => {
    const links = items.map(
      (i) => `<a href="${i.path}"${i.path === current ? ' aria-current="page"' : ""}>${icon(i.icon)}${i.label}</a>`,
    );
    return `<h2>${title}</h2>${links.join("")}`;
  }).join("");
}

export interface Page {
  /** Its address, which marks it in the menu. */
  path: string;
  title?: string;
  body: string;
  /** "none": the body is all of the page. Otherwise it goes beside the menu. */
  frame?: "none";
  /** Its own script in public/js/, and its own stylesheet in public/. */
  script?: string;
  styles?: string;
  /** The one other site its script and images may reach. */
  reaches?: string;
}

function besideMenu(path: string, body: string): string {
  const name = esc(SERVER_NAME);
  return `<div class="shell">
<div class="topbar"><button class="icon-btn" id="menu" type="button" aria-label="Menu" aria-expanded="false" aria-controls="sidebar">${icon("M4 6h16M4 12h16M4 18h16")}</button>${name}</div>
<aside class="sidebar" id="sidebar">
<a class="brand" href="/"><img src="/app/icon.svg" alt="" width="24" height="24">${name}</a>
<nav aria-label="Main">${menu(path)}</nav>
<div class="sidebar-foot">
<button id="theme" type="button">${icon("M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18")}Light / dark</button>
<button id="logout" type="button" hidden>${icon("M14 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-2M9 12h12M18 9l3 3-3 3")}Log out</button>
<p class="muted small">Version ${esc(VERSION)}</p>
</div>
</aside>
<main>${body}</main>
</div>`;
}

export function pageResponse({ path, title, body, frame, script, styles, reaches }: Page): Response {
  const other = reaches ? ` ${reaches}` : "";
  const name = esc(SERVER_NAME);
  const content = frame === "none" ? body : besideMenu(path, body);
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${title ? `${esc(title)} · ` : ""}${name}</title>
<link rel="icon" href="/app/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/app/styles.css">
${styles ? `<link rel="stylesheet" href="/app/${styles}">\n` : ""}<script src="/app/js/theme.js"></script>
${frame === "none" ? "" : `<script type="module" src="/app/js/shell.js"></script>\n`}${script ? `<script type="module" src="/app/js/${script}"></script>\n` : ""}</head>
<body>
${content}
<div id="toasts" popover="manual" role="status" aria-live="polite"></div>
</body>
</html>
`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      // The dashboard shows secrets and shares its origin with every page here:
      // only the site's own files run, and no other site can frame it.
      "Content-Security-Policy": `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:${other}; connect-src 'self'${other}; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`,
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache",
      Vary: "Accept",
    },
  });
}

export const pageHead = (title: string, text: string) =>
  `<div class="page-head"><div><h1>${title}</h1><p class="muted">${text}</p></div></div>`;

/** A page that moved for good. */
export const movedTo = (path: string) => new Response(null, { status: 301, headers: { Location: path } });
