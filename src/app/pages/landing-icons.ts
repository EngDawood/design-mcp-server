/**
 * The icons on the landing page: "camera" as twelve open icon sets draw it.
 * Copied from Iconify (sources and licenses: THIRD_PARTY.md), so that the page
 * loads nothing from another site. `license` and `licenseUrl` are what get_svg
 * answers for the id.
 */
export interface SampleIcon {
  id: string;
  set: string;
  license: string;
  licenseUrl: string;
  viewBox: string;
  body: string;
}

export const SAMPLE_ICONS: SampleIcon[] = [
  {
    id: "iconify:lucide:camera",
    set: "Lucide",
    license: "free-for-commercial",
    licenseUrl: "https://github.com/lucide-icons/lucide/blob/main/LICENSE",
    viewBox: "0 0 24 24",
    body: "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z\"/><circle cx=\"12\" cy=\"13\" r=\"3\"/></g>",
  },
  {
    id: "iconify:material-symbols:camera-outline",
    set: "Material Symbols",
    license: "free-for-commercial",
    licenseUrl: "https://github.com/google/material-design-icons/blob/master/LICENSE",
    viewBox: "0 0 24 24",
    body: "<path fill=\"currentColor\" d=\"M11.4 9h8q-.675-1.725-2.062-2.963T14.15 4.3zm-2.3 2l4-6.9q-.275-.05-.55-.075T12 4q-1.65 0-3.075.625T6.4 6.3zm-4.85 3H9.7l-4-6.9q-.8 1.025-1.25 2.263T4 12q0 .525.063 1.013T4.25 14m5.6 5.7l2.7-4.7H4.6q.675 1.725 2.063 2.963T9.85 19.7M12 20q1.65 0 3.075-.625T17.6 17.7L14.9 13l-4 6.9q.275.05.538.075T12 20m6.3-3.1q.8-1.025 1.25-2.262T20 12q0-.525-.062-1.012T19.75 10H14.3zM12 22q-2.05 0-3.875-.788t-3.187-2.15t-2.15-3.187T2 12q0-2.075.788-3.887t2.15-3.175t3.187-2.15T12 2q2.075 0 3.888.788t3.174 2.15t2.15 3.175T22 12q0 2.05-.788 3.875t-2.15 3.188t-3.175 2.15T12 22\"/>",
  },
  {
    id: "iconify:pixelarticons:camera",
    set: "Pixelarticons",
    license: "mit",
    licenseUrl: "https://github.com/halfmage/pixelarticons/blob/master/LICENSE",
    viewBox: "0 0 24 24",
    body: "<path fill=\"currentColor\" d=\"M4 5h4v2H4zm4-2h8v2H8zm8 2h4v2h-4zM2 7h2v12H2zm2 12h16v2H4zM20 7h2v12h-2zM10 8h4v2h-4zm0 6h4v2h-4zm-2-4h2v4H8zm6 0h2v4h-2z\"/>",
  },
  {
    id: "iconify:withicons:camera-blueprint",
    set: "with icons",
    license: "mit",
    licenseUrl: "https://github.com/withevergrow/withicons/blob/main/LICENSE",
    viewBox: "0 0 24 24",
    body: "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"square\" stroke-width=\"1.25\"><path stroke-opacity=\".5\" stroke-width=\".45\" d=\"M22 21.18v1.42m1.23-2.1h-.55m-21.36 0H.77M2 22.6v-1.42M22.68 6.5h.55M22 4.4v1.42m-20 0V4.4M.77 6.5h.55M2 22.9h20M2 21.2v2.1m20-2.1v2.1M12 1.8v.9m0 2.7v2.4m0 .7v.4m0 3v2.4m0 .7v.1m0 2.7v1.4m0 2.6v.9m-1.6-9.2h2.4m.7 0h.1\" class=\"wm-deco\" color=\"currentColor\"/><path stroke-opacity=\".75\" stroke-width=\".5\" d=\"m1.35 23.55l1.3-1.3m18.7 1.3l1.3-1.3\" class=\"wm-deco\" color=\"currentColor\"/><path d=\"M10.58 4h2.85m2.38 1.35l.69 1.15H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2h3.5l.69-1.15\" class=\"wm-k\"/><path d=\"M15 13.5a3 3 0 0 1-6 0a3 3 0 0 1 6 0Z\" class=\"wm-a\"/><path stroke-width=\".5\" d=\"M9.8 4a.8.8 0 1 0-1.6 0a.8.8 0 1 0 1.6 0m6 0a.8.8 0 1 0-1.6 0a.8.8 0 1 0 1.6 0\" class=\"wm-k\" color=\"currentColor\"/></g>",
  },
  {
    id: "iconify:tabler:camera-filled",
    set: "Tabler Icons",
    license: "mit",
    licenseUrl: "https://github.com/tabler/tabler-icons/blob/master/LICENSE",
    viewBox: "0 0 24 24",
    body: "<path fill=\"currentColor\" d=\"M15 3a2 2 0 0 1 1.995 1.85L17 5a1 1 0 0 0 .883.993L18 6h1a3 3 0 0 1 2.995 2.824L22 9v9a3 3 0 0 1-2.824 2.995L19 21H5a3 3 0 0 1-2.995-2.824L2 18V9a3 3 0 0 1 2.824-2.995L5 6h1a1 1 0 0 0 1-1a2 2 0 0 1 1.85-1.995L9 3zm-3 7a3 3 0 0 0-2.985 2.698l-.011.152L9 13l.004.15A3 3 0 1 0 12 10\"/>",
  },
  {
    id: "iconify:doodle-icons:camera",
    set: "Oreo Doodle Icons",
    license: "mit",
    licenseUrl: "https://github.com/oreo-design/doodle-icons/blob/main/LICENSE",
    viewBox: "0 0 48 48",
    body: "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"3.4\"><path d=\"M8.5 18c2.7-.5 5.5-.7 8.3-.7c.8-1.4 1.6-2.7 2.6-3.9c3-.2 6-.2 9 .1c.9 1.2 1.7 2.4 2.4 3.7c3 0 6 .3 8.8.8c.7 6.4.6 12.7-.1 18.8c-10.3 1.1-20.7 1.1-30.9 0c-.7-6.2-.8-12.5-.1-18.8\"/><path d=\"M28 20.8c4-.1 6.5 2.4 6.4 6.3c-.1 3.8-2.7 6.2-6.4 6.1s-6.1-2.5-6.1-6.2s2.5-6.1 6.1-6.2m-14.2 1.7h.01\"/></g>",
  },
  {
    id: "iconify:duo-icons:camera",
    set: "Duoicons",
    license: "mit",
    licenseUrl: "https://github.com/fazdiu/duo-icons/blob/master/LICENSE",
    viewBox: "0 0 24 24",
    body: "<path fill=\"currentColor\" d=\"M14.793 3c.346 0 .682.12.95.34l.11.1L17.415 5H20a2 2 0 0 1 1.995 1.85L22 7v12a2 2 0 0 1-1.85 1.995L20 21H4a2 2 0 0 1-1.995-1.85L2 19V7a2 2 0 0 1 1.85-1.995L4 5h2.586l1.56-1.56c.245-.246.568-.399.913-.433L9.207 3z\" class=\"duoicon-secondary-layer\" opacity=\".3\"/><path fill=\"currentColor\" d=\"M12 7.5c-3.849 0-6.255 4.167-4.33 7.5A5 5 0 0 0 12 17.5c3.849 0 6.255-4.167 4.33-7.5A5 5 0 0 0 12 7.5\" class=\"duoicon-primary-layer\"/>",
  },
  {
    id: "iconify:akar-icons:camera",
    set: "Akar Icons",
    license: "mit",
    licenseUrl: "https://github.com/artcoholic/akar-icons/blob/master/LICENSE",
    viewBox: "0 0 24 24",
    body: "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"m6.233 5.834l.445-2.226A2 2 0 0 1 8.64 2h6.72a2 2 0 0 1 1.962 1.608l.445 2.226a1.88 1.88 0 0 0 1.387 1.454A3.76 3.76 0 0 1 22 10.934V18a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4v-7.066a3.76 3.76 0 0 1 2.846-3.646a1.88 1.88 0 0 0 1.387-1.454\"/><circle cx=\"12\" cy=\"14\" r=\"4\"/><path d=\"M11 6h2\"/></g>",
  },
  {
    id: "iconify:biskit:camera",
    set: "Biskit",
    license: "mit",
    licenseUrl: "https://github.com/alekseevnn/biskit-icons/blob/main/LICENSE",
    viewBox: "0 0 24 24",
    body: "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\"><path d=\"M9 3H15\"/><path d=\"M12 16.5C13.65 16.5 15 15.15 15 13.5C15 11.85 13.65 10.5 12 10.5C10.35 10.5 9 11.85 9 13.5C9 15.15 10.35 16.5 12 16.5Z\"/><path d=\"M18.5 9H18\"/><path d=\"M8 21H16C18.83 21 20.24 21 21.12 20.12C22 19.24 22 17.83 22 15V12C22 9.17 22 7.76 21.12 6.88C20.24 6 18.83 6 16 6H8C5.17 6 3.76 6 2.88 6.88C2 7.76 2 9.17 2 12V15C2 17.83 2 19.24 2.88 20.12C3.76 21 5.17 21 8 21Z\"/></g>",
  },
  {
    id: "iconify:andrsrxn:camera",
    set: "andrsrxn/icons",
    license: "mit",
    licenseUrl: "https://github.com/andrsrxn/icons/blob/main/LICENSE",
    viewBox: "0 0 24 24",
    body: "<g fill=\"none\"><path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M7.66 4.87a2.5 2.5 0 0 1-2.05 1.07h-.44c-.31 0-.47 0-.6.02a3 3 0 0 0-2.73 2.72v5.55c0 2.83 0 4.24.87 5.12c.88.88 2.3.88 5.12.88h8.34c2.83 0 4.24 0 5.12-.88s.88-2.3.88-5.12V9.45c0-.47 0-.7-.03-.9a3 3 0 0 0-2.57-2.58c-.2-.03-.44-.03-.9-.03h-.31A3 3 0 0 1 16.24 5l-.1-.12l-.11-.12a3 3 0 0 0-2.12-.95H9.7c-.8 0-1.57.4-2.04 1.07m4.34 12a3.97 3.97 0 1 1 0-7.93a3.97 3.97 0 0 1 0 7.94\" clip-rule=\"evenodd\" opacity=\".2\"/><path stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\" d=\"M12 3.42h2.15c.98 0 1.9.51 2.4 1.35l.07.13a2.5 2.5 0 0 0 2.17 1.23a3.37 3.37 0 0 1 3.38 3.37v3.68c0 2.85 0 4.28-.7 5.3a4 4 0 0 1-1.05 1.05c-1.02.7-2.44.7-5.3.7H8.88c-2.86 0-4.28 0-5.3-.7a4 4 0 0 1-1.05-1.05c-.7-1.02-.7-2.45-.7-5.3V9.5A3.37 3.37 0 0 1 5.2 6.13c.9 0 1.72-.47 2.17-1.24l.07-.12c.5-.84 1.4-1.35 2.38-1.35z\"/><path fill=\"currentColor\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\" d=\"M19.15 9.53a.44.44 0 1 1-.9 0a.44.44 0 0 1 .9 0\"/><circle cx=\"12\" cy=\"12.91\" r=\"3.97\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\"/></g>",
  },
  {
    id: "iconify:gg:camera",
    set: "css.gg",
    license: "mit",
    licenseUrl: "https://github.com/astrit/css.gg/blob/master/LICENSE",
    viewBox: "0 0 24 24",
    body: "<path fill=\"currentColor\" fill-rule=\"evenodd\" d=\"M4 4.5v2h8v1H3a3 3 0 0 0-3 3v6a3 3 0 0 0 3 3h12a3 3 0 0 0 2.99-2.751L24 17.5v-8l-6.01.751A3 3 0 0 0 15 7.5h-1v-2a1 1 0 0 0-1-1zm14 7.766v2.468l4 .5v-3.468zM16 10.5a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1z\" clip-rule=\"evenodd\"/>",
  },
  {
    id: "iconify:mynaui:camera-solid",
    set: "Myna UI Icons",
    license: "mit",
    licenseUrl: "https://github.com/praveenjuge/mynaui-icons/blob/main/LICENSE",
    viewBox: "0 0 24 24",
    body: "<path fill=\"currentColor\" d=\"M6.153 2.249c.212-.004.515-.009.794.036c.933.152 1.54.743 1.969 1.158l.122.118c.463.441.792.689 1.345.689h8.98c.688 0 1.308.335 1.738.86c.427.523.649 1.204.649 1.89v12c0 .686-.222 1.367-.649 1.89c-.43.525-1.05.86-1.737.86H4.636c-.687 0-1.307-.335-1.737-.86c-.427-.523-.649-1.204-.649-1.89V5.997c0-.455 0-.834.022-1.146c.022-.324.071-.63.197-.926A2.75 2.75 0 0 1 3.925 2.47c.296-.126.602-.175.926-.197c.312-.022.691-.022 1.146-.022h.025zM15.25 3a.75.75 0 0 1 .75-.75h3a.75.75 0 0 1 0 1.5h-3a.75.75 0 0 1-.75-.75M13.5 9.75a3.25 3.25 0 1 0 0 6.5a3.25 3.25 0 0 0 0-6.5\"/>",
  },
];
