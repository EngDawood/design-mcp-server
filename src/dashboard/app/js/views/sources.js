import { api } from "../api.js";
import { badge, button, card, cardHead, codeBlock, count, h, link } from "../ui.js";

export async function sources() {
  const { sources: all } = await api("/api/sources");
  const ready = all.filter((s) => s.available), off = all.filter((s) => !s.available);
  const cards = ready.map((s) => sourceCard(s));
  return {
    title: "Sources",
    text: `${ready.length} of ${all.length} are on.`,
    actions: [button("Test all", () => Promise.all(cards.map((c) => c.test())), "primary")],
    content: [
      card(cardHead("On", "A test searches the source for an everyday word."), h("div", { className: "sources" }, cards.map((c) => c.el))),
      off.length > 0 && card(cardHead("Off", "Each one starts working once its setting is in place."), h("div", { className: "sources" }, off.map(offCard))),
    ],
  };
}

const about = (s, state) => [
  h("div", { className: "row between" }, h("span", { className: "row" }, h("span", { className: "strong mono" }, s.name), s.types.map((t) => badge(t))), state),
  h("p", { className: "muted" }, s.description),
  s.note && h("p", { className: "muted small" }, s.note),
];

function sourceCard(s) {
  const result = h("div", { className: "row", role: "status" });
  const test = async () => {
    result.replaceChildren(h("span", { className: "muted" }, "Testing…"));
    try {
      const r = await api(`/api/sources/${s.name}/test`, "POST");
      result.replaceChildren(...(r.ok
        ? [badge("Working", "good"), h("span", { className: "muted small" }, `${count(r.found)} found for “${r.query}” in ${count(r.ms)} ms`)]
        : [badge("Failed", "bad"), h("span", { className: "muted small" }, r.error)]));
    } catch (e) {
      result.replaceChildren(badge("Not tested"), h("span", { className: "muted small" }, e.message));
    }
  };
  return { test, el: h("div", { className: "source" }, about(s, button("Test", test, "small")), result) };
}

const offCard = (s) => h("div", { className: "source" }, about(s, badge("Off")),
  s.needs === "EXPERIMENTAL_PROVIDERS" // their own note says how to turn them on
    ? !s.note && h("p", { className: "small" }, "Add ", h("code", {}, s.name), " to ", h("code", {}, "EXPERIMENTAL_PROVIDERS"), " in wrangler.jsonc, then deploy.")
    : [s.keyUrl && h("p", { className: "small" }, link("Get a key", s.keyUrl), ", then store it as a secret:"), codeBlock(`npx wrangler secret put ${s.needs}`)]);
