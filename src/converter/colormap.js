// Default 256-entry WHIP! colour map (port of TSVGFILE.DefaultCMap from USVGFile.pas).
// Each entry is [r, g, b, a].

const DEFAULT_CMAP = new Array(256);

// Entries 0..9 (special)
const SPECIAL_0_9 = [
  [0, 0, 0, 255],
  [128, 0, 0, 255],
  [0, 128, 0, 255],
  [128, 128, 0, 255],
  [0, 0, 128, 255],
  [128, 0, 128, 255],
  [0, 128, 128, 255],
  [192, 192, 192, 255],
  [192, 220, 192, 255],
  [166, 202, 240, 255],
];

// Entries 10..225 : 6x6x6 colour cube
const LEVELS = [0, 51, 102, 153, 204, 255];
{
  let idx = 10;
  for (const r of LEVELS) {
    for (const g of LEVELS) {
      for (const b of LEVELS) {
        DEFAULT_CMAP[idx++] = [r, g, b, 255];
      }
    }
  }
}

// Entries 226..245 : grey ramp
const GREY = [0, 13, 26, 40, 53, 67, 80, 93, 107, 120, 134, 147, 161, 174, 187, 201, 214, 228, 241, 255];
{
  let idx = 226;
  for (const v of GREY) {
    DEFAULT_CMAP[idx++] = [v, v, v, 255];
  }
}

// Entries 246..255 (special)
const SPECIAL_246_255 = [
  [255, 251, 240, 255],
  [160, 160, 164, 255],
  [128, 128, 128, 255],
  [255, 0, 0, 255],
  [0, 255, 0, 255],
  [255, 255, 0, 255],
  [0, 0, 255, 255],
  [255, 0, 255, 255],
  [0, 255, 255, 255],
  [255, 255, 255, 255],
];

for (let i = 0; i < 10; i++) DEFAULT_CMAP[i] = SPECIAL_0_9[i];
for (let i = 0; i < 10; i++) DEFAULT_CMAP[246 + i] = SPECIAL_246_255[i];

export { DEFAULT_CMAP };
