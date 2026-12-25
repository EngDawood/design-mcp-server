// Runs before the page is drawn, so that it never flashes in the wrong theme.
const saved = localStorage.getItem("theme");
if (saved) document.documentElement.dataset.theme = saved;
