// The dashboard: which page the URL's hash names (#/<page>?<query>), and the login before it.
import { api, onLoggedOut } from "./api.js";
import { h, toast } from "./ui.js";
import { connect } from "./views/connect.js";
import { keys } from "./views/keys.js";
import { login } from "./views/login.js";
import { settings } from "./views/settings.js";
import { sources } from "./views/sources.js";
import { usage } from "./views/usage.js";

const PAGES = { usage, keys, sources, connect, settings };
const main = document.querySelector("main");
const logout = document.getElementById("logout");
let meta, drawing = 0;

export const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };

/** Marks the page in the menu; none while logged out. */
function mark(page) {
  for (const a of document.querySelectorAll("#sidebar nav a")) {
    if (a.getAttribute("href") === `/dashboard#/${page}`) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
}

/** Draws the page named by the URL. Pages call it again after a change. */
export async function render() {
  if (!meta) return;
  const turn = ++drawing;
  const [path, search] = location.hash.slice(2).split("?");
  const page = Object.hasOwn(PAGES, path) ? path : "usage";
  mark(page);
  try {
    const { title, text, actions = [], content } = await PAGES[page]({ meta, query: Object.fromEntries(new URLSearchParams(search)) });
    if (turn !== drawing) return; // a newer page took over
    document.title = `${title} · ${meta.name}`;
    main.replaceChildren(
      h("div", { className: "page-head" },
        h("div", {}, h("h1", {}, h("bdi", {}, title)), text && h("p", { className: "muted" }, text)),
        h("div", { className: "row" }, ...actions.filter(Boolean))),
      ...content.filter(Boolean));
  } catch (e) {
    if (turn === drawing && meta) main.replaceChildren(h("div", { className: "alert" }, h("div", {}, h("strong", {}, "This page could not be loaded"), h("p", {}, e.message)), h("button", { className: "btn", onclick: render }, "Try again")));
  }
}

export async function start() {
  meta = undefined;
  drawing++;
  const session = await api("/auth/session");
  logout.hidden = !session.loggedIn;
  if (!session.loggedIn) {
    mark();
    document.title = session.title;
    return main.replaceChildren(login(session, start));
  }
  meta = await api("/api/meta");
  await render();
}

const boot = () => start().catch((e) => main.replaceChildren(h("p", { className: "boot" }, `Could not reach the server: ${e.message}`)));
onLoggedOut(() => { if (meta) { toast("You were logged out", "err"); boot(); } });
logout.addEventListener("click", async () => { await api("/auth/logout", "POST").catch((e) => toast(e.message, "err")); boot(); });
addEventListener("hashchange", () => { scrollTo(0, 0); render(); });
boot();
