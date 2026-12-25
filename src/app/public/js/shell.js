// The frame that every page shares: the menu on small screens and the theme.
const sidebar = document.getElementById("sidebar");
const menu = document.getElementById("menu");

const open = (on) => { sidebar.classList.toggle("open", on); menu.setAttribute("aria-expanded", String(on)); };
menu.addEventListener("click", () => open(!sidebar.classList.contains("open")));
// Whatever was chosen shows behind the menu; only the theme is worth watching from here.
sidebar.addEventListener("click", (ev) => { if (ev.target.closest("a, #logout")) open(false); });

document.getElementById("theme").addEventListener("click", () => {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  localStorage.setItem("theme", (root.dataset.theme = dark ? "light" : "dark"));
});
