// Requests per day, stacked: successful below, failed on top.
import { count, h, svg } from "./ui.js";

const HEIGHT = 200, LEFT = 40, BOTTOM = 22, TOP = 8;

export function usageChart(days) {
  const box = h("div", { className: "chart" });
  let width = 0;
  // Drawn at its real size, so text stays readable on a phone.
  new ResizeObserver(([entry]) => {
    const next = Math.floor(entry.contentRect.width);
    if (next && next !== width) draw(box, days, (width = next));
  }).observe(box);
  return box;
}

function draw(box, days, width) {
  const max = Math.max(...days.map((d) => d.ok + d.errors));
  // Whole-number ticks: requests cannot be fractions.
  const step = [0, 1, 2, 3, 4, 5, 6].flatMap((p) => [1, 2, 5].map((m) => m * 10 ** p)).find((s) => s * 4 >= max) ?? max;
  const ceiling = Math.max(1, Math.ceil(max / step)) * step;
  const y = (n) => TOP + (HEIGHT - TOP - BOTTOM) * (1 - n / ceiling);
  const slot = (width - LEFT) / days.length, bar = Math.min(24, Math.max(1.5, slot * 0.7));
  const root = svg("svg", { width, height: HEIGHT, role: "group", "aria-label": "Requests per day" });
  for (let n = 0; n <= ceiling; n += step) {
    root.append(svg("line", { class: "grid", x1: LEFT, x2: width, y1: y(n), y2: y(n) }),
      svg("text", { x: LEFT - 8, y: y(n) + 4, "text-anchor": "end" }, count(n)));
  }
  const tip = h("div", { className: "tip", hidden: true });
  // Rounded at the top end only, square where it meets the bar below or the axis.
  const block = (cls, x, from, to, round) => {
    const r = round ? Math.max(0, Math.min(4, bar / 2, from - to)) : 0;
    return svg("path", { class: cls, d: `M${x} ${from}V${to + r}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}V${from}z` });
  };
  days.forEach((d, i) => {
    const x0 = LEFT + i * slot, x = x0 + (slot - bar) / 2, total = d.ok + d.errors;
    const g = svg("g", { class: "day" });
    if (d.ok) g.append(block("ok", x, y(0), y(d.ok), !d.errors));
    if (d.errors) {
      const gap = d.ok ? 2 : 0;
      g.append(block("failed", x, y(d.ok) - gap, Math.min(y(total), y(d.ok) - gap - 1), true));
    }
    g.append(svg("rect", { class: "hit", x: x0, y: TOP, width: slot, height: HEIGHT - TOP - BOTTOM, tabindex: total ? 0 : -1,
      role: "img", "aria-label": `${d.day}: ${total} requests, ${d.errors} failed` }));
    const show = () => {
      tip.replaceChildren(h("div", { className: "muted" }, d.day), h("div", {}, h("b", {}, count(d.ok)), " successful"), h("div", {}, h("b", {}, count(d.errors)), " failed"));
      tip.hidden = false;
      // Beside the day, so that it never covers the bar it describes.
      const right = x0 + slot + 4;
      tip.style.left = `${Math.max(0, right + tip.offsetWidth <= width ? right : x0 - tip.offsetWidth - 4)}px`;
    };
    for (const ev of ["pointerenter", "focusin"]) g.addEventListener(ev, show);
    for (const ev of ["pointerleave", "focusout"]) g.addEventListener(ev, () => { tip.hidden = true; });
    root.append(g);
    const all = days.length <= 7;
    if (all || i === 0 || i === days.length - 1) {
      const anchor = all ? "middle" : i ? "end" : "start";
      root.append(svg("text", { x: all ? x0 + slot / 2 : i ? width : LEFT, y: HEIGHT - 4, "text-anchor": anchor }, d.day.slice(5)));
    }
  });
  box.replaceChildren(root, tip);
}
