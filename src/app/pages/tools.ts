/**
 * Tools page (/docs/tools): renders the grounded catalog in ../catalog.ts, the
 * cross-provider tools from src/tools/ plus Storyset's registerTools native
 * tools, each with its real parameters and a short example call.
 */
import { TOOLS, type ToolDoc } from "../catalog.js";
import { esc, type Page, pageHead } from "../shell.js";

function toolSection(tool: ToolDoc): string {
  const rows = tool.params.map(
    (p) =>
      `<tr><td><code class="strong">${esc(p.name)}</code><br><span class="muted small">${esc(p.type)}, ${
        p.required ? "required" : "optional"
      }</span></td><td>${esc(p.description)}</td></tr>`,
  );
  const params = rows.length
    ? `<table class="params"><thead><tr><th scope="col">Parameter</th><th scope="col">Description</th></tr></thead><tbody>${rows.join("")}</tbody></table>`
    : '<p class="muted">No parameters.</p>';
  return `<section class="card"><h3><code>${esc(tool.name)}</code></h3>
<p>${esc(tool.description)}</p>
${params}
<div><p class="muted">Example arguments</p><pre>${esc(tool.example)}</pre></div></section>`;
}

export function toolsPage(): Page {
  const cross = TOOLS.filter((t) => t.group === "cross-provider");
  const storyset = TOOLS.filter((t) => t.group === "storyset-native");
  return {
    path: "/docs/tools",
    title: "Tools",
    body: `
${pageHead("Tools", `${TOOLS.length} tools are registered on the MCP server: ${cross.length} that search across providers, and ${storyset.length} of Storyset's own. Call them over MCP at <code>/mcp</code>, or try an Iconify search in the <a href="/playground">Playground</a>.`)}
<h2>Cross-provider tools</h2>
${cross.map(toolSection).join("\n")}
<h2>Storyset native tools</h2>
${storyset.map(toolSection).join("\n")}`,
  };
}
