// The playground: searches the public Iconify API from the browser.
var form = document.getElementById("pg-form");
var input = document.getElementById("pg-query");
var statusEl = document.getElementById("pg-status");
var grid = document.getElementById("pg-grid");

function svgUrl(icon) {
  var parts = icon.split(":");
  return "https://api.iconify.design/" + parts[0] + "/" + parts.slice(1).join(":") + ".svg";
}

function copyText(text, label) {
  if (!navigator.clipboard || !navigator.clipboard.writeText) {
    statusEl.textContent = label + ": " + text;
    return;
  }
  navigator.clipboard.writeText(text).then(function () {
    statusEl.textContent = "Copied " + label + ": " + text;
  }, function () {
    statusEl.textContent = label + ": " + text;
  });
}

function renderCard(icon) {
  var card = document.createElement("div");
  card.className = "icon-card";
  var img = document.createElement("img");
  img.src = svgUrl(icon);
  img.alt = icon;
  img.loading = "lazy";
  var label = document.createElement("span");
  label.textContent = icon;
  var copyId = document.createElement("button");
  copyId.type = "button";
  copyId.className = "btn small";
  copyId.textContent = "Copy id";
  copyId.addEventListener("click", function () {
    copyText("iconify:" + icon, "get_asset id");
  });
  var copySvg = document.createElement("button");
  copySvg.type = "button";
  copySvg.className = "btn small";
  copySvg.textContent = "Copy SVG";
  copySvg.addEventListener("click", function () {
    fetch(svgUrl(icon)).then(function (res) { return res.text(); }).then(function (svg) {
      copyText(svg, "SVG");
    }, function () {
      statusEl.textContent = "Could not fetch the SVG for " + icon + ".";
    });
  });
  card.appendChild(img);
  card.appendChild(label);
  card.appendChild(copyId);
  card.appendChild(copySvg);
  return card;
}

form.addEventListener("submit", function (event) {
  event.preventDefault();
  var query = input.value.trim();
  if (!query) return;
  statusEl.textContent = "Searching Iconify...";
  grid.textContent = "";
  var url = "https://api.iconify.design/search?query=" + encodeURIComponent(query) + "&limit=48";
  fetch(url).then(function (res) {
    if (!res.ok) throw new Error("Iconify API error: " + res.status);
    return res.json();
  }).then(function (data) {
    var icons = data.icons || [];
    if (icons.length === 0) {
      statusEl.textContent = "No icons found for that search.";
      return;
    }
    statusEl.textContent = "Found " + (data.total || icons.length) + " icons. " +
      "Copy a get_asset id, then call the get_asset tool with it over MCP.";
    icons.forEach(function (icon) { grid.appendChild(renderCard(icon)); });
  }).catch(function (err) {
    statusEl.textContent = "Search failed: " + err.message;
  });
});
