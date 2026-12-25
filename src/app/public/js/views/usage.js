import { api } from "../api.js";
import { usageChart } from "../chart.js";
import { go } from "../main.js";
import { button, card, cardHead, count, empty, h, link, name, select, table } from "../ui.js";

const RANGES = [["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"]];

export async function usage({ query }) {
  const days = query.days || "30";
  const [{ keys }, u] = await Promise.all([api("/api/keys"), api(`/api/usage?${new URLSearchParams({ days, key: query.key ?? "" })}`)]);
  const names = new Map([["anonymous", "Without a key"], ["admin", "Admin token"], ...keys.map((k) => [k.id, k.name])]);
  const filter = (label, param, options, value) => select(options, value, { "aria-label": label, onchange: (ev) => {
    const next = { ...query, [param]: ev.currentTarget.value };
    go(`#/usage?${new URLSearchParams(Object.entries(next).filter(([, v]) => v))}`);
  } });
  return {
    title: "Usage",
    text: "Tool calls made through this server. Days are in UTC.",
    content: [
      h("div", { className: "filters" },
        filter("Period", "days", RANGES, days),
        filter("API key", "key", [["", "All clients"], ...names], query.key ?? "")),
      ...report(u, query.key ? null : names),
    ],
  };
}

/** Chart and tables; `names` of the keys when the numbers cover more than one. */
function report(u, names) {
  const ok = u.days.reduce((n, d) => n + d.ok, 0), errors = u.days.reduce((n, d) => n + d.errors, 0);
  if (!ok && !errors) return [card(empty("No calls in this period", "They show up here as soon as a client uses a tool.", link("Connect a client", "#/connect", "btn")))];
  const tile = (label, value) => h("div", {}, h("div", { className: "muted" }, label), h("div", { className: "tile-value" }, value));
  const list = u.days.filter((d) => d.ok + d.errors).reverse().map((d) => [d.day, count(d.ok), count(d.errors)]);
  const daily = h("div", { hidden: true }, table(["Day", "#Successful", "#Failed"], list, false));
  const by = (title, head, rows, label) => rows.length > 0 && card(cardHead(title), table([head, "#Successful", "#Failed"], rows.map((r) => [label(r.id), count(r.ok), count(r.errors)]), false));
  return [
    card(cardHead("Requests per day", "", button("Show as table", (b) => {
        daily.hidden = !daily.hidden;
        b.textContent = daily.hidden ? "Show as table" : "Hide table";
      }, "small ghost")),
      h("div", { className: "tiles" }, tile("Requests", count(ok + errors)), tile("Failed", count(errors)), tile("Success rate", `${Math.floor((ok / (ok + errors)) * 100)}%`)),
      h("div", { className: "legend" }, h("span", { className: "ok" }, "Successful"), h("span", { className: "failed" }, "Failed")),
      usageChart(u.days), daily),
    by("By tool", "Tool", u.tools, (id) => h("code", {}, id)),
    names && by("By client", "Client", u.keys, (id) => name(names.get(id) ?? "Deleted key")),
  ];
}
