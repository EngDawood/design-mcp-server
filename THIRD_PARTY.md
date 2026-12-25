# Third-party attributions

This codebase was built based on / derived from the upstream repositories
below. Their licenses are reproduced or summarized here as required.

## asset-finder-mcp — architectural base (MIT)

- Repo: https://github.com/Erfangit23/asset-finder-mcp
- License: MIT (full text below)
- What came from it: the unified `Asset` / `SearchParams` / `Provider`
  seam (`src/types.ts`), the LRU cache, license/format/color filters and
  AI-formatting utilities (`src/utils/`), the cross-provider tool model
  (`src/tools/`: search_*, get_asset, list_providers, suggest_asset), and
  the Iconify, SVG Repo, OpenMoji, Logo.dev, Pexels, Unsplash and Pixabay
  providers (`src/providers/`).

```
MIT License

Copyright (c) 2026

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## better-icons — original Iconify Worker code (MIT)

- Repo: https://github.com/better-auth/better-icons
- License: MIT
- What came from it: the previous root of this project was seeded from
  better-icons' Cloudflare Worker MCP server (Streamable HTTP transport,
  Iconify search/get tooling, SVG building). The Worker transport pattern
  in `src/worker.ts` descends from that codebase.

## MCP-STORYSET — Storyset logic (owner's own project)

- Repo: https://github.com/EngDawood/MCP-STORYSET
- What came from it: the Storyset core (`src/providers/storyset-core.ts`)
  — storyset.com search-page parsing, illustration asset resolution,
  palette extraction and SVG recoloring — ported from that server's
  worker/lib.ts, plus its native tool set, now registered through the
  Provider seam's `registerTools` escape hatch in
  `src/providers/storyset.ts`.

## OpenMoji — bundled emoji index (CC BY-SA 4.0)

- Source: https://openmoji.org/ — npm package `openmoji` 17.0.0
- License: CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)
- What came from it: `src/providers/openmoji-index.json` is derived from
  the package's `data/openmoji.json` — code, name, tags and group of each
  emoji, without skin-tone variants — and stays under CC BY-SA 4.0. The
  SVG files are not bundled; results link to them on a CDN.

## The previous design-mcp-server root (owner's own code)

The Wikimedia Commons provider core (`src/providers/wikimedia-core.ts`)
and the Flaticon provider core (`src/providers/flaticon-core.ts` — API v3
auth, token cache, download resolution) were written for this project's
previous root and ported onto the unified seam during the migration.

## Sample icons on the landing page

`src/app/pages/landing-icons.ts` holds twelve icons, copied unchanged through
[Iconify](https://iconify.design). Each stays under the license of its set:

| Icon | Set | Author | License |
|---|---|---|---|
| `lucide:camera` | Lucide | Lucide Contributors | [ISC](https://github.com/lucide-icons/lucide/blob/main/LICENSE) |
| `material-symbols:camera-outline` | Material Symbols | Google | [Apache-2.0](https://github.com/google/material-design-icons/blob/master/LICENSE) |
| `pixelarticons:camera` | Pixelarticons | Gerrit Halfmann | [MIT](https://github.com/halfmage/pixelarticons/blob/master/LICENSE) |
| `withicons:camera-blueprint` | with icons | Evergrow | [MIT](https://github.com/withevergrow/withicons/blob/main/LICENSE) |
| `tabler:camera-filled` | Tabler Icons | Paweł Kuna | [MIT](https://github.com/tabler/tabler-icons/blob/master/LICENSE) |
| `doodle-icons:camera` | Oreo Doodle Icons | Nicole Tang | [MIT](https://github.com/oreo-design/doodle-icons/blob/main/LICENSE) |
| `duo-icons:camera` | Duoicons | fernandcf | [MIT](https://github.com/fazdiu/duo-icons/blob/master/LICENSE) |
| `akar-icons:camera` | Akar Icons | Arturo Wibawa | [MIT](https://github.com/artcoholic/akar-icons/blob/master/LICENSE) |
| `biskit:camera` | Biskit | Nikita Alekseiev | [MIT](https://github.com/alekseevnn/biskit-icons/blob/main/LICENSE) |
| `andrsrxn:camera` | andrsrxn/icons | Andrés Raxón | [MIT](https://github.com/andrsrxn/icons/blob/main/LICENSE) |
| `gg:camera` | css.gg | Astrit | [MIT](https://github.com/astrit/css.gg/blob/master/LICENSE) |
| `mynaui:camera-solid` | Myna UI Icons | Praveen Juge | [MIT](https://github.com/praveenjuge/mynaui-icons/blob/main/LICENSE) |

## Logos on the landing page

`src/app/pages/landing-libraries.ts` holds the logos of libraries this server
searches, copied unchanged through [Iconify](https://iconify.design). The
logos are trademarks of their owners and only name the library.

- From [Simple Icons](https://github.com/simple-icons/simple-icons)
  (CC0-1.0): all but the ones below.
- From the library's own set: Tabler Icons (MIT), Phosphor (MIT), Remix Icon
  (Apache-2.0), MingCute (Apache-2.0), Iconoir (MIT).
