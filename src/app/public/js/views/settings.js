import { api } from "../api.js";
import { render } from "../main.js";
import { ago, badge, button, card, cardHead, h, table, toast } from "../ui.js";

export async function settings({ meta }) {
  const { sessions } = await api("/api/sessions");
  return {
    title: "Settings",
    content: [
      card(cardHead("Who can use the server", meta.keyRequired
          ? "Only clients with an API key. REQUIRE_API_KEY in wrangler.jsonc decides this."
          : "Everyone who knows its address. To ask for an API key, set REQUIRE_API_KEY to \"true\" in wrangler.jsonc, then deploy. Clients without a key stop working then.",
        badge(meta.keyRequired ? "API key required" : "Open", meta.keyRequired ? "good" : "warn"))),
      card(cardHead("Who can log in", "Everyone here sees and changes everything. Change the list with ADMIN_EMAILS in wrangler.jsonc, then deploy."),
        meta.emails.length > 0 && h("ul", { className: "plain" }, meta.emails.map((e) => h("li", {}, e))),
        !meta.emailLogin && h("p", { className: "muted" }, "Login by email is off. It needs ADMIN_EMAILS, LOGIN_FROM and the EMAIL binding; until then only the admin token works.")),
      card(cardHead("Logged-in browsers", "A login lasts 7 days.", sessions.length > 1 && button("Log out all others", async () => {
          await api("/api/sessions", "DELETE"); toast("Other browsers are logged out"); render();
        })),
        table(["Who", "Since", ""], sessions.map((s) => [s.subject ?? "Admin token", ago(s.createdAt), s.current ? badge("This browser", "good") : ""]), false)),
    ],
  };
}
