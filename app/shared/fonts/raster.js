// Fonts that programs draw with. A worker cannot see the page's fonts, so the
// files are fetched here and handed over to it.
//
// To use our own: add a stylesheet of @font-face rules to this folder and list
// it below. Each rule needs a font-family and a url().

const STYLESHEETS = [
  'https://fonts.googleapis.com/css2?family=Press+Start+2P&display=block',
];

export async function loadRasterFonts() {
  const sheets = await Promise.allSettled(STYLESHEETS.map(loadSheet));
  return sheets.flatMap((sheet) => sheet.value ?? []);
}

async function loadSheet(href) {
  const base = new URL(href, import.meta.url);
  const css = await (await fetch(base)).text();
  const faces = await Promise.allSettled([...css.matchAll(/@font-face\s*{([^}]*)}/g)].map(async ([, rule]) => {
    const url = /url\(["']?([^"')]+)/.exec(rule)[1];
    return {
      family: /font-family:\s*["']?([^"';]+)/.exec(rule)[1],
      unicodeRange: /unicode-range:\s*([^;]+)/.exec(rule)?.[1],
      data: await (await fetch(new URL(url, base))).arrayBuffer(),
    };
  }));
  return faces.flatMap((face) => face.value ?? []);
}
