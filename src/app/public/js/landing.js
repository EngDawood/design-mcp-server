// The landing page: the sample follows what is picked, the strip can be paused, and the copy buttons.
import { copy, toast } from "./ui.js";

const form = document.querySelector(".picker");
const stage = document.getElementById("stage");
const call = document.getElementById("call");
const license = document.getElementById("license");

const picked = () => ({ icon: form.querySelector("[name=icon]:checked"), color: form.querySelector("[name=color]:checked").value });

function draw() {
  const { icon, color } = picked();
  stage.replaceChildren(icon.parentElement.querySelector("svg").cloneNode(true));
  document.body.style.setProperty("--pick", color || "var(--text)");
  const tool = document.createElement("b");
  tool.textContent = "get_svg";
  call.replaceChildren(tool, ` ${JSON.stringify(color ? { id: icon.value, color } : { id: icon.value }, null, 2)}`);
  document.getElementById("set").textContent = icon.dataset.set;
  license.textContent = icon.dataset.license;
  license.href = icon.dataset.licenseUrl;
}

/** The markup alone, in the picked color, as get_svg returns it. */
function markup() {
  const { icon, color } = picked();
  const svg = icon.parentElement.querySelector("svg").cloneNode(true);
  svg.removeAttribute("aria-hidden");
  svg.setAttribute("width", "1em");
  svg.setAttribute("height", "1em");
  const text = new XMLSerializer().serializeToString(svg);
  return color ? text.replace(/currentColor/gi, color) : text;
}

const copyFrom = (button, text) => button.addEventListener("click", () => copy(text()).catch((e) => toast(`Could not copy: ${e.message}`, "err")));

const hold = document.getElementById("hold");
hold.addEventListener("click", () => {
  const still = document.getElementById("strip").classList.toggle("still");
  hold.textContent = still ? "Play" : "Pause";
});

form.addEventListener("change", draw);
form.addEventListener("submit", (ev) => ev.preventDefault());
copyFrom(document.getElementById("copy-svg"), markup);
for (const b of document.querySelectorAll("[data-copy]")) copyFrom(b, () => b.dataset.copy);
draw(); // the browser may have kept an earlier pick
