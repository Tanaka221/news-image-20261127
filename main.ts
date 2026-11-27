// world-news-27-nov-2026: a 1024x1024 newspaper front page summing up
// Friday 27 November 2026, drawn entirely in code (Node 22, standard
// library only, no network, no clock, no randomness). The program writes
// entry.png into MAKEFUN_OUTPUT_DIR (default /output). Run it with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Design (my own): light newsprint front page, black masthead with a red
// rule, 13 illustrated headline panels in three rows, a dot-grid world map
// with the 13 headlines numbered on it, a numbered "also today" list, a
// region/field breakdown, and a DATE CHECK footer naming stories left out
// because they belong to other dates. All lettering is drawn by the 5x7
// bitmap font below, so no text can come out garbled.

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

// ---------------------------------------------------------------------------
// 5x7 bitmap font, drawn by hand. Each glyph is 7 rows of 5 cells, '#' = on.
// Only capitals, digits and common punctuation: all poster text is set in
// capitals, which suits a newspaper front page.
// ---------------------------------------------------------------------------
type Glyph = string[];
const FONT: Record<string, Glyph> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  ';': ['00000', '01100', '01100', '00000', '01100', '00100', '01000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'],
  '-': ['00000', '00000', '00000', '01110', '00000', '00000', '00000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'],
  '"': ['01010', '01010', '00000', '00000', '00000', '00000', '00000'],
  '+': ['00000', '00100', '00100', '01110', '00100', '00100', '00000'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  '*': ['00000', '10101', '01110', '10101', '00000', '00000', '00000'],
  '$': ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  '[': ['01110', '01000', '01000', '01000', '01000', '01000', '01110'],
  ']': ['01110', '00010', '00010', '00010', '00010', '00010', '01110'],
  _: ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '>': ['01000', '00100', '00010', '00001', '00010', '00100', '01000'],
  '<': ['00010', '00100', '01000', '10000', '01000', '00100', '00010'],
  '@': ['01110', '10001', '10111', '10101', '10110', '10000', '01110'],
  '#': ['01010', '01010', '11111', '01010', '11111', '01010', '01010'],
  '•': ['00000', '00000', '01100', '01100', '01100', '00000', '00000'],
};
// Normalise curly quotes/dashes to the ASCII glyphs above.
function norm(s: string): string {
  return s
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/×/g, 'x')
    .toUpperCase();
}

// ---------------------------------------------------------------------------
// Canvas: a plain RGB buffer, 1024x1024, with rect / circle / line / polygon
// helpers and the text renderer. All coordinates are clipped to the canvas.
// ---------------------------------------------------------------------------
const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3);
type RGB = [number, number, number];

function fill(r: number, g: number, b: number): void {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = r; px[i * 3 + 1] = g; px[i * 3 + 2] = b;
  }
}
function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, x), y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w), y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 3;
      px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
    }
  }
}
function frame(x: number, y: number, w: number, h: number, c: RGB, t = 1): void {
  rect(x, y, w, t, c);
  rect(x, y + h - t, w, t, c);
  rect(x, y, t, h, c);
  rect(x + w - t, y, t, h, c);
}
function circle(cx: number, cy: number, r: number, c: RGB): void {
  for (let yy = cy - r; yy <= cy + r; yy++) {
    for (let xx = cx - r; xx <= cx + r; xx++) {
      const dx = xx - cx, dy = yy - cy;
      if (dx * dx + dy * dy <= r * r) setPx(xx, yy, c);
    }
  }
}
function ring(cx: number, cy: number, r: number, c: RGB, t = 2): void {
  for (let yy = cy - r - t; yy <= cy + r + t; yy++) {
    for (let xx = cx - r - t; xx <= cx + r + t; xx++) {
      const d = Math.sqrt((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy));
      if (d >= r - t / 2 && d <= r + t / 2) setPx(xx, yy, c);
    }
  }
}
// Bresenham line with a square brush of width w.
function line(x0: number, y0: number, x1: number, y1: number, c: RGB, w = 1): void {
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy, x = x0, y = y0;
  const half = Math.floor(w / 2);
  for (let guard = 0; guard < 4000; guard++) {
    for (let a = -half; a <= half; a++) {
      for (let b = -half; b <= half; b++) setPx(x + a, y + b, c);
    }
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}
// Filled polygon, scanline even-odd.
function poly(pts: [number, number][], c: RGB): void {
  let minY = H, maxY = 0;
  for (const [, y] of pts) { if (y < minY) minY = y; if (y > maxY) maxY = y; }
  for (let y = Math.max(0, minY); y <= Math.min(H - 1, maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
        xs.push(Math.round(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0)));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.max(0, xs[k]); x <= Math.min(W - 1, xs[k + 1]); x++) setPx(x, y, c);
    }
  }
}
function textWidth(s: string, scale: number): number {
  return norm(s).length * 6 * scale - scale;
}
function drawText(s: string, x: number, y: number, scale: number, c: RGB): void {
  const t = norm(s);
  let cx = x;
  for (const ch of t) {
    const g = FONT[ch] ?? FONT['?'];
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (g[r][col] === '1') rect(cx + col * scale, y + r * scale, scale, scale, c);
      }
    }
    cx += 6 * scale;
  }
}
function drawTextCentered(s: string, cx: number, y: number, scale: number, c: RGB): void {
  drawText(s, cx - Math.floor(textWidth(s, scale) / 2), y, scale, c);
}
// Greedy word wrap: lines that fit maxWidth px at the given scale.
function wrap(s: string, scale: number, maxWidth: number): string[] {
  const words = norm(s).split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const trial = cur ? cur + ' ' + w : w;
    if (textWidth(trial, scale) <= maxWidth || !cur) cur = trial;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------------------
// PNG encoder: filter 0, zlib level 9, CRC32. Deterministic.
// ---------------------------------------------------------------------------
const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcIn = new Uint8Array(4 + data.length);
  crcIn.set(out.subarray(4, 8 + data.length));
  dv.setUint32(8 + data.length, crc32(crcIn));
  return out;
}
function encodePNG(): Uint8Array {
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W);
  dv.setUint32(4, H);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  const idat = deflateSync(raw, { level: 9 });
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', new Uint8Array(0))];
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

// ---------------------------------------------------------------------------
// The day's news: Friday 27 November 2026. 44 stories, each verified
// from news search on 27 Nov (Reuters, AP, BBC, Kyiv Post, INSEE, USGS,
// ESPNcricinfo, Adobe, ECB, Al Jazeera). Wording is my own; claims are
// marked as claims ("says", "claims", "reported"). Stories first reported
// on 27 Nov about events late on 26 Nov are labelled as reported that day.
// Regions: Americas 11, Europe 11, Asia 9, Middle East 3, Africa 3,
// Oceania 5, Global 2 = 44. Fields: War 5, Politics 5, Economy 9,
// Disasters 8, Diplomacy 3, Tech 5, Sport 6, Science 1, Health 1,
// Culture 1 = 44.
// ---------------------------------------------------------------------------
type Panel = {
  n: number; tag: string; head: string; fact: string;
  lon: number; lat: number; dx: number; dy: number; scene: number;
};
const PANELS: Panel[] = [
  { n: 1, tag: 'LEAD - UKRAINE', head: 'RUSSIA FIRES 155 DRONES', fact: '110 DOWNED; 1 KILLED, 16 HURT IN ZAPORIZHZHIA; POWER OUT IN 6 REGIONS', lon: 35.2, lat: 47.8, dx: 20, dy: 5, scene: 1 },
  { n: 2, tag: 'BALTIC', head: 'NATO JETS UP OVER LATVIA', fact: 'UNKNOWN DRONE ENTERS LATVIA; BALTIC AIR POLICING JETS SCRAMBLED', lon: 24.5, lat: 57, dx: -12, dy: -15, scene: 2 },
  { n: 3, tag: 'EUROPE', head: 'EU SUMMIT FAILS ON BUDGET', fact: '24 STATES BACK 45BN UKRAINE LOAN, BUT 1.582TN BUDGET NOT AGREED', lon: 4.4, lat: 50.8, dx: -8, dy: -17, scene: 3 },
  { n: 4, tag: 'WEATHER', head: 'THANKSGIVING STORM HITS US', fact: '840,000 WITHOUT POWER; MACY PARADE DELAYED FIRST TIME IN 100 YEARS', lon: -74, lat: 40.7, dx: 0, dy: 0, scene: 4 },
  { n: 5, tag: 'MARKETS', head: 'OIL NEARS MONTHLY HIGH', fact: 'BRENT $96-97 A BARREL; FIRST WEEKLY GAIN IN 4 WEEKS', lon: 47, lat: 24, dx: 14, dy: -6, scene: 5 },
  { n: 6, tag: 'MARKETS', head: 'WALL ST REBOUNDS', fact: 'NASDAQ FUTURES +2.23%; NVIDIA +3.6% PREMARKET', lon: -77, lat: 38.9, dx: -18, dy: -10, scene: 6 },
  { n: 7, tag: 'ECONOMY', head: 'FRANCE IN RECESSION', fact: 'Q3 GDP -0.2% AFTER Q2 FALL; DEFICIT WIDENS TO 5.6% OF GDP', lon: 2.3, lat: 48.8, dx: -20, dy: 11, scene: 7 },
  { n: 8, tag: 'ASIA', head: 'TOKYO PRICES SOAR', fact: 'CORE CPI +2.9%; FASTEST SINCE JUL 2025; BOJ HIKE ODDS RISE', lon: 139.7, lat: 35.7, dx: 0, dy: 0, scene: 8 },
  { n: 9, tag: 'DISASTER', head: 'ECUADOR FLOODS KILL 30', fact: '122,790 AFFECTED AS RAINS AND LANDSLIDES SWEEP THE COUNTRY', lon: -78.5, lat: -0.2, dx: 0, dy: 0, scene: 9 },
  { n: 10, tag: 'MIDDLE EAST', head: 'GAZA DEATH TOLL RISES', fact: 'HEALTH MINISTRY REPORTS 19 DEAD, 48 HURT; WAR TOTAL HITS 74,772', lon: 34.5, lat: 31.4, dx: 0, dy: 10, scene: 10 },
  { n: 11, tag: 'POLITICS', head: 'NZ HUNG PARLIAMENT', fact: 'LUXON 65 OF 130 SEATS, ONE SHORT; OPPORTUNITY PARTY IS KINGMAKER', lon: 174.8, lat: -41.3, dx: 0, dy: -8, scene: 11 },
  { n: 12, tag: 'SPACE', head: "MARS 'POTATO CHIP' CRYSTALS", fact: 'CURIOSITY PHOTOGRAPHS CRYSTAL FORMATION AT NAZCA DRILL HOLE', lon: -118.2, lat: 34.2, dx: -14, dy: -10, scene: 12 },
  { n: 13, tag: 'EUROPE', head: 'ESTONIA CLOSES 5 CROSSINGS', fact: 'FIVE ROAD CROSSINGS SHUT FROM 1 DEC FOR 6 MONTHS OVER GRU SABOTAGE', lon: 24.7, lat: 59.4, dx: 18, dy: -17, scene: 13 },
];
const MORE: string[] = [
  'ZELENSKY DEFENDS LIBYA SHIP STRIKES IN BBC TALK',
  'PAKISTAN HOSTS SAUDI-TURKEY-PAKISTAN DEFENCE MEET',
  'IRAN CLAIMS NAVY RETOOK TWO TANKERS SEIZED BY US',
  'PONGKOR MINE: 13 DEAD MINERS IDENTIFIED, 13 MISSING',
  'CARGO SHIP HALIMA SINKS OFF CUBA; 1 DEAD, 3 MISSING',
  'GLOBAL FOREST ATLAS MAPS 3D FORESTS IN 56 COUNTRIES',
  'NZ MEASLES OUTBREAK GROWS TO 17 CONFIRMED CASES',
  'TWO PACIFIC QUAKES: M5.0 VANUATU, M4.6 INDONESIA',
  'CAIRO TANKER-FIRE DRIVER DETAINED; BLAZE KILLED 31',
  'DIESEL TANKER CAPSIZES OFF IBIZA; 1 DEAD, 16 SAVED',
  'DOLLAR HEADS FOR THIRD MONTHLY GAIN AT 103.8',
  'ASIAN SHARES STEADY: NIKKEI +0.7%, MSCI +0.5%',
  'BLACK FRIDAY ONLINE SALES FORECAST AT $12.9BN',
  'CONGRESS AI REGULATION PUSH STALLS, NO CONSENSUS',
  'AI AGENTS COLLAPSE ON IOS TASKS: BEST ONLY 68.5%',
  'WREN HOUSE BUYS 80% OF EQUINIX XSCALE JV STAKE',
  '44% OF EURO WORKERS USE AI WEEKLY, ECB FINDS',
  'KT CLOUD ANCHORS 60MW AI DATA CENTRE IN KOREA',
  'FIRST UK CARDLESS AI-AGENT PAYMENT IN FCA TRIAL',
  'EAGLES STAGE 21-PT COMEBACK, BEAT COWBOYS 39-38',
  'JUVENTUS BEAT OMONIA 4-1 IN EUROPA LEAGUE',
  'CRUZ AZUL THRASH LEON 4-0 IN LIGA MX',
  'PENANG BEAT KL CITY 1-0 AWAY IN MALAYSIA',
  'MACARTHUR BEAT MELBOURNE CITY 2-0 IN A-LEAGUE',
  'NATHAN LYON TO BE DROPPED FROM AUSTRALIA TEST SIDE',
  'AUSTRALIA AND SOLOMON ISLANDS SIGN TREATY',
  'SOUTH AFRICA LOGS 1.02M TOURISTS IN OCTOBER',
  'EX-GOVERNOR OBADO JAILED 25 YEARS OVER MURDER',
  'CHILE CONGRESS APPROVES 2027 BUDGET',
  'CPTPP OPENS TALKS WITH INDONESIA, PHILIPPINES',
  'SAMAY RAINA FIRST TO 1M YOUTUBE CHANNEL MEMBERS',
];
// Region breakdown (sums to 44) and field breakdown (sums to 44).
const REGIONS: { name: string; n: number }[] = [
  { name: 'AMERICAS', n: 11 },
  { name: 'EUROPE', n: 11 },
  { name: 'ASIA', n: 9 },
  { name: 'MIDDLE EAST', n: 3 },
  { name: 'AFRICA', n: 3 },
  { name: 'OCEANIA', n: 5 },
  { name: 'GLOBAL', n: 2 },
];
const FIELDS_LINE = 'WAR 5 - POLITICS 5 - ECONOMY 9 - DISASTERS 8 - DIPLOMACY 3 - TECH 5 - SPORT 6 - SCIENCE 1 - HEALTH 1 - CULTURE 1';
// Dot-grid world map: land as [row, colStart, colEnd] runs on a 60x15 grid
// (10px cells; lon -180..180, lat 75..-55). Roughly traced by hand.
const LAND: [number, number, number][] = [
  [0, 2, 14], [0, 20, 22], [0, 28, 33], [0, 34, 56],
  [1, 1, 15], [1, 20, 22], [1, 28, 32], [1, 33, 57],
  [2, 2, 14], [2, 27, 31], [2, 33, 58],
  [3, 3, 13], [3, 28, 31], [3, 32, 35], [3, 36, 57], [3, 58, 58],
  [4, 3, 12], [4, 32, 34], [4, 38, 41], [4, 44, 50],
  [5, 4, 7], [5, 10, 14], [5, 28, 36], [5, 39, 41], [5, 45, 48],
  [6, 10, 15], [6, 28, 37], [6, 46, 48], [6, 47, 52],
  [7, 10, 15], [7, 29, 36], [7, 48, 53], [7, 52, 57],
  [8, 11, 14], [8, 30, 35], [8, 52, 57],
  [9, 11, 13], [9, 30, 34], [9, 53, 56],
  [10, 11, 13], [10, 31, 33], [10, 58, 59],
  [11, 12, 12], [11, 31, 32],
];

// ---------------------------------------------------------------------------
// Illustrated scenes for Friday 27 November 2026, drawn in code (flat
// design). Each scene fills its panel image rect (x, y, w, h). No text
// inside scenes: all lettering is drawn by the layout code.
// ---------------------------------------------------------------------------
const SAND: RGB = [214, 196, 150];
const SKY: RGB = [158, 198, 226];
const NAVY: RGB = [23, 42, 74];
function drawScene(id: number, x: number, y: number, w: number, h: number): void {
  const cx = x + Math.floor(w / 2);
  const by = y + h;
  if (id === 1) {
    // Drone swarm over a city at night.
    rect(x, y, w, h, [16, 20, 38]);
    for (let i = 0; i < 18; i++) {
      const sx = x + ((i * 41) % w), sy = y + ((i * 29) % Math.floor(h * 0.45));
      rect(sx, sy, 2, 2, [230, 230, 210]);
    }
    rect(x, by - 34, w, 34, [34, 38, 54]);
    for (let i = 0; i < 6; i++) {
      const bx = x + 6 + i * Math.floor(w / 6);
      rect(bx, by - 34 - (i % 3) * 10, Math.floor(w / 7), 34 + (i % 3) * 10, [22, 26, 44]);
      rect(bx + 6, by - 26 - (i % 3) * 10, 3, 3, [255, 210, 90]);
    }
    const drones: [number, number][] = [[cx - 52, y + 16], [cx - 6, y + 26], [cx + 38, y + 12]];
    for (const [dx, dy] of drones) {
      rect(dx - 10, dy, 20, 5, [180, 180, 170]);
      line(dx - 14, dy - 3, dx + 14, dy - 3, [180, 180, 170], 2);
      circle(dx, dy + 2, 3, [220, 60, 50]);
    }
    circle(cx + 30, by - 40, 8, [255, 170, 40]);
    circle(cx + 30, by - 40, 13, [255, 200, 90]);
  } else if (id === 2) {
    // Jet fighter chasing a drone over the Baltic sea.
    rect(x, y, w, h, SKY);
    circle(x + w - 24, y + 16, 10, [255, 214, 90]);
    rect(x, by - 22, w, 22, [28, 90, 140]);
    for (let i = 0; i < 4; i++) line(x + 8 + i * 30, by - 8, x + 20 + i * 30, by - 18, [200, 225, 240], 1);
    // Jet: fuselage, wings, tail.
    poly([[cx - 34, y + Math.floor(h * 0.4)], [cx + 30, y + Math.floor(h * 0.4) + 4], [cx + 40, y + Math.floor(h * 0.4) + 8], [cx - 20, y + Math.floor(h * 0.4) + 10]], [90, 100, 116]);
    poly([[cx - 6, y + Math.floor(h * 0.4)], [cx + 6, y + Math.floor(h * 0.4) + 2], [cx + 22, y + Math.floor(h * 0.62)], [cx + 10, y + Math.floor(h * 0.62)]], [70, 80, 96]);
    poly([[cx - 30, y + Math.floor(h * 0.4)], [cx - 22, y + Math.floor(h * 0.4)], [cx - 30, y + Math.floor(h * 0.2)], [cx - 34, y + Math.floor(h * 0.4)]], [70, 80, 96]);
    // Small drone ahead of the jet.
    rect(cx + 52, y + Math.floor(h * 0.3), 18, 5, [40, 40, 40]);
    line(cx + 46, y + Math.floor(h * 0.3) - 2, cx + 76, y + Math.floor(h * 0.3) - 2, [40, 40, 40], 2);
    circle(cx + 61, y + Math.floor(h * 0.3) + 2, 3, [220, 60, 50]);
    ring(cx + 30, y + Math.floor(h * 0.55), 22, [255, 255, 255], 2);
  } else if (id === 3) {
    // EU stars ring over a budget document crossed out in red.
    rect(x, y, w, h, [28, 62, 138]);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const sx = Math.round(cx + Math.cos(a) * Math.floor(w * 0.3));
      const sy = Math.round(y + Math.floor(h * 0.4) + Math.sin(a) * Math.floor(h * 0.28));
      poly([[sx, sy - 5], [sx + 2, sy - 1], [sx + 5, sy], [sx + 2, sy + 2], [sx + 1, sy + 5], [sx - 1, sy + 2], [sx - 4, sy + 2], [sx - 2, sy - 1]], [255, 210, 60]);
    }
    rect(cx - 26, by - 40, 52, 32, [255, 255, 255]);
    frame(cx - 26, by - 40, 52, 32, [40, 40, 40], 1);
    line(cx - 18, by - 32, cx + 18, by - 32, [90, 90, 90], 1);
    line(cx - 18, by - 26, cx + 10, by - 26, [90, 90, 90], 1);
    line(cx - 18, by - 20, cx + 14, by - 20, [90, 90, 90], 1);
    line(cx - 24, by - 44, cx + 24, by - 8, [200, 32, 44], 4);
    line(cx + 24, by - 44, cx - 24, by - 8, [200, 32, 44], 4);
  } else if (id === 4) {
    // Thanksgiving storm: dark clouds, rain, lightning, parade balloon.
    rect(x, y, w, h, [96, 110, 128]);
    for (let i = 0; i < 4; i++) circle(x + 16 + i * 34, y + 16, 14, [70, 80, 94]);
    for (let i = 0; i < 8; i++) line(x + 10 + i * 22, y + 34 + (i % 2) * 6, x + 6 + i * 22, y + 52 + (i % 2) * 6, [190, 205, 220], 2);
    // Lightning bolt.
    poly([[cx + 34, y + 30], [cx + 26, y + 48], [cx + 32, y + 48], [cx + 22, y + 68], [cx + 36, y + 46], [cx + 30, y + 46]], [255, 214, 60]);
    // Round parade balloon, tethered, leaning in the wind.
    circle(cx - 30, y + Math.floor(h * 0.62), 16, [200, 40, 50]);
    circle(cx - 36, y + Math.floor(h * 0.62) - 5, 5, [255, 255, 255]);
    line(cx - 30, y + Math.floor(h * 0.62) + 16, cx - 14, by - 6, [40, 40, 40], 2);
    rect(x, by - 10, w, 10, [60, 66, 76]);
    for (let i = 0; i < 3; i++) line(x + 8, y + 60 + i * 8, x + w - 8, y + 64 + i * 8, [220, 225, 235], 1);
  } else if (id === 5) {
    // Oil derrick with a rising price line.
    rect(x, y, w, h, [232, 214, 170]);
    circle(x + w - 22, y + 14, 9, [255, 214, 90]);
    rect(x, by - 14, w, 14, [190, 172, 130]);
    poly([[cx - 34, by - 14], [cx - 12, y + 10], [cx + 4, y + 10], [cx + 26, by - 14]], [90, 84, 72]);
    line(cx - 8, y + 10, cx - 26, y + 2, [60, 56, 48], 3);
    for (let i = 0; i < 3; i++) line(cx - 28 + i * 16, by - 30 - i * 12, cx + 20 - i * 16, by - 30 - i * 12, [60, 56, 48], 2);
    line(x + 8, y + 58, cx - 6, y + 44, [30, 120, 60], 3);
    line(cx - 6, y + 44, x + w - 12, y + 18, [30, 120, 60], 3);
    poly([[x + w - 20, y + 12], [x + w - 6, y + 20], [x + w - 22, y + 26]], [30, 120, 60]);
    circle(cx + 44, by - 30, 7, [40, 40, 40]);
  } else if (id === 6) {
    // Rising market bars with a green arrow.
    rect(x, y, w, h, [226, 232, 238]);
    const bh = [12, 20, 16, 28, 38];
    for (let i = 0; i < 5; i++) rect(x + 14 + i * 22, by - 14 - bh[i], 14, bh[i], i === 4 ? [30, 120, 60] : [30, 90, 160]);
    line(x + 10, by - 14, x + w - 8, by - 14, [90, 100, 116], 2);
    line(x + 16, by - 56, cx + 4, by - 40, [30, 120, 60], 3);
    line(cx + 4, by - 40, x + w - 14, by - 66, [30, 120, 60], 3);
    poly([[x + w - 22, by - 72], [x + w - 8, by - 62], [x + w - 26, by - 58]], [30, 120, 60]);
    circle(x + w - 20, y + 12, 8, [255, 210, 60]);
    ring(x + w - 20, y + 12, 8, [180, 140, 40], 1);
  } else if (id === 7) {
    // Eiffel Tower with a falling red arrow.
    rect(x, y, w, h, [200, 216, 236]);
    circle(x + 18, y + 12, 8, [255, 214, 90]);
    line(cx - 22, by - 8, cx - 4, y + 12, [90, 70, 60], 3);
    line(cx + 22, by - 8, cx + 4, y + 12, [90, 70, 60], 3);
    line(cx - 16, by - 30, cx + 16, by - 30, [90, 70, 60], 3);
    line(cx - 10, by - 52, cx + 10, by - 52, [90, 70, 60], 2);
    rect(cx - 2, y + 6, 4, 8, [90, 70, 60]);
    rect(x, by - 8, w, 8, [150, 158, 168]);
    line(cx + 34, y + 10, cx + 34, y + 44, [200, 32, 44], 4);
    poly([[cx + 34, y + 54], [cx + 24, y + 38], [cx + 44, y + 38]], [200, 32, 44]);
  } else if (id === 8) {
    // Gold coin with a rising red arrow over Tokyo towers.
    rect(x, y, w, h, [16, 96, 92]);
    for (let i = 0; i < 3; i++) {
      const tx = x + 8 + i * 12;
      rect(tx, by - 30 - (i % 2) * 14, 8, 22 + (i % 2) * 14, [40, 60, 70]);
    }
    line(x + 6, by - 14, x + w - 6, by - 14, [120, 200, 190], 2);
    circle(cx, y + Math.floor(h * 0.42), 22, [232, 192, 90]);
    ring(cx, y + Math.floor(h * 0.42), 22, [180, 140, 40], 2);
    rect(cx - 12, y + Math.floor(h * 0.42) - 2, 24, 4, [180, 140, 40]);
    rect(cx - 12, y + Math.floor(h * 0.42) + 5, 24, 4, [180, 140, 40]);
    line(cx + 30, y + Math.floor(h * 0.66), cx + 30, y + 8, [255, 90, 60], 4);
    poly([[cx + 30, y + 2], [cx + 20, y + 18], [cx + 40, y + 18]], [255, 90, 60]);
  } else if (id === 9) {
    // Flood water over rooftops, rain falling.
    rect(x, y, w, h, [96, 110, 128]);
    for (let i = 0; i < 6; i++) line(x + 8 + i * 24, y + 8, x + 4 + i * 24, y + 24, [190, 205, 220], 2);
    poly([[x + 8, by - 34], [cx - 20, by - 58], [cx + 6, by - 34]], [176, 62, 52]);
    rect(x + 10, by - 34, Math.floor(w * 0.4), 18, [220, 200, 170]);
    poly([[cx + 6, by - 30], [cx + 34, by - 52], [cx + 58, by - 30]], [150, 130, 110]);
    rect(cx + 8, by - 30, Math.floor(w * 0.36), 16, [200, 182, 150]);
    rect(x, by - 18, w, 18, [28, 90, 140]);
    for (let i = 0; i < 3; i++) line(x + 10 + i * 34, by - 12, x + 26 + i * 34, by - 6, [200, 225, 240], 2);
    line(cx - 40, by - 34, cx - 40, by - 52, [60, 60, 60], 2);
    poly([[cx - 40, by - 52], [cx - 22, by - 46], [cx - 40, by - 42]], [200, 40, 50]);
  } else if (id === 10) {
    // Damaged buildings under smoke, rubble below.
    rect(x, y, w, h, SKY);
    for (let i = 0; i < 3; i++) {
      circle(cx - 34 + i * 30, y + 10 + (i % 2) * 8, 12, [120, 120, 118]);
      circle(cx - 26 + i * 30, y + 18 + (i % 2) * 8, 9, [140, 140, 138]);
    }
    rect(x + Math.floor(w * 0.1), y + Math.floor(h * 0.44), Math.floor(w * 0.34), Math.floor(h * 0.56), [200, 186, 158]);
    poly([[x + Math.floor(w * 0.1), y + Math.floor(h * 0.44)], [x + Math.floor(w * 0.27), y + Math.floor(h * 0.28)], [x + Math.floor(w * 0.44), y + Math.floor(h * 0.44)]], [150, 138, 120]);
    rect(x + Math.floor(w * 0.58), y + Math.floor(h * 0.52), Math.floor(w * 0.32), Math.floor(h * 0.48), [168, 156, 134]);
    poly([[x + Math.floor(w * 0.58), y + Math.floor(h * 0.52)], [x + Math.floor(w * 0.74), y + Math.floor(h * 0.38)], [x + Math.floor(w * 0.9), y + Math.floor(h * 0.52)]], [130, 120, 104]);
    for (let i = 0; i < 3; i++) rect(x + Math.floor(w * 0.16) + i * 14, y + Math.floor(h * 0.6), 8, 12, [90, 70, 60]);
    rect(x, by - 10, w, 10, [150, 138, 118]);
    circle(cx + 30, by - 16, 5, [120, 110, 96]);
    circle(cx + 44, by - 14, 4, [120, 110, 96]);
  } else if (id === 11) {
    // Hung parliament: two equal 65-seat bars, debating chamber below.
    rect(x, y, w, h, [238, 232, 214]);
    rect(x + 10, y + 12, Math.floor(w * 0.42), 16, [30, 80, 160]);
    rect(cx + 4, y + 12, Math.floor(w * 0.42), 16, [200, 40, 50]);
    drawText('65', x + 10, y + 14, 1, [255, 255, 255]);
    drawText('65', cx + 4, y + 14, 1, [255, 255, 255]);
    line(cx, y + 12, cx, y + 28, [40, 40, 40], 2);
    rect(cx - 34, by - 34, 68, 26, [250, 250, 246]);
    for (let i = 0; i < 4; i++) rect(cx - 28 + i * 16, by - 48, 6, 14, [200, 202, 196]);
    poly([[cx - 22, by - 48], [cx, by - 66], [cx + 22, by - 48]], [250, 250, 246]);
    circle(cx, by - 64, 3, [200, 170, 60]);
    rect(cx - 44, by - 8, 88, 8, [150, 158, 168]);
  } else if (id === 12) {
    // Mars rover on red ground, crystal chip beside it.
    rect(x, y, w, h, [120, 60, 40]);
    circle(x + w - 20, y + 14, 9, [255, 220, 160]);
    rect(x, by - 26, w, 26, [176, 84, 50]);
    for (let i = 0; i < 5; i++) circle(x + 12 + i * 26, by - 18, 3, [120, 60, 40]);
    // Rover body, mast and wheels.
    rect(cx - 30, by - 52, 44, 16, [200, 200, 190]);
    line(cx - 8, by - 52, cx - 8, by - 66, [180, 180, 170], 2);
    rect(cx - 12, by - 70, 8, 6, [160, 160, 150]);
    circle(cx - 22, by - 32, 6, [60, 60, 60]);
    circle(cx + 6, by - 32, 6, [60, 60, 60]);
    line(cx + 14, by - 44, cx + 30, by - 54, [180, 180, 170], 2);
    // Pale crystal shaped like a potato chip.
    poly([[cx + 34, by - 20], [cx + 46, by - 34], [cx + 62, by - 30], [cx + 68, by - 16], [cx + 56, by - 8], [cx + 40, by - 10]], [232, 214, 170]);
    poly([[cx + 44, by - 26], [cx + 52, by - 24], [cx + 54, by - 16], [cx + 46, by - 14]], [200, 180, 140]);
  } else {
    // Border fence with a red-white barrier, closed to Russia.
    rect(x, y, w, h, [222, 208, 176]);
    poly([[x, y + Math.floor(h * 0.5)], [x + Math.floor(w * 0.3), y + 6], [x + Math.floor(w * 0.55), y + Math.floor(h * 0.5)]], [140, 130, 110]);
    rect(x, y + Math.floor(h * 0.5), w, Math.floor(h * 0.5), [190, 172, 130]);
    for (let i = 0; i < 7; i++) {
      const fx = x + 6 + i * Math.floor((w - 12) / 6);
      line(fx, y + 14, fx, by - 8, [90, 90, 90], 2);
    }
    line(x + 4, y + 20, x + w - 4, y + 16, [90, 90, 90], 2);
    line(x + 4, y + 34, x + w - 4, y + 30, [90, 90, 90], 2);
    // Barrier arm, red and white stripes.
    for (let i = 0; i < 5; i++) rect(x + 10 + i * 22, by - 34, 22, 8, i % 2 ? [255, 255, 255] : [200, 32, 44]);
    rect(x + 10, by - 26, 6, 18, [60, 60, 60]);
    rect(x + w - 16, by - 26, 6, 18, [60, 60, 60]);
    circle(cx, y + Math.floor(h * 0.42), 10, [200, 32, 44]);
    ring(cx, y + Math.floor(h * 0.42), 10, [255, 255, 255], 2);
  }
}

// ---------------------------------------------------------------------------
// Layout: light newsprint front page.
// ---------------------------------------------------------------------------
const PAPER: RGB = [246, 241, 227];
const INK: RGB = [26, 26, 26];
const RED: RGB = [179, 32, 44];
const CARD: RGB = [255, 253, 247];
const SEA: RGB = [208, 224, 238];
const LANDC: RGB = [52, 84, 122];

function drawPanel(p: Panel, x: number, y: number, w: number, h: number, big: boolean): void {
  rect(x, y, w, h, CARD);
  frame(x, y, w, h, INK, 1);
  const sceneH = big ? 88 : (h > 150 ? 64 : 58);
  drawScene(p.scene, x + 1, y + 1, w - 2, sceneH);
  // Number badge on the scene's top-left corner.
  const bx = x + 9, by = y + 9;
  circle(bx, by, 9, RED);
  drawTextCentered(String(p.n), bx, by - 3, 1, [255, 255, 255]);
  const tx = x + 8;
  let cy = y + sceneH + 6;
  drawText(p.tag, tx, cy, 1, RED);
  cy += 11;
  const headScale = big ? 3 : 2;
  const headLines = wrap(p.head, headScale, w - 16);
  for (const ln of headLines.slice(0, 2)) {
    drawText(ln, tx, cy, headScale, INK);
    cy += 7 * headScale;
  }
  cy += 4;
  const factScale = big ? 2 : 1;
  const factLines = wrap(p.fact, factScale, w - 16);
  for (const ln of factLines.slice(0, 3)) {
    drawText(ln, tx, cy, factScale, [64, 64, 64]);
    cy += 7 * factScale + (factScale === 2 ? 1 : 0);
  }
}

function render(): void {
  fill(PAPER[0], PAPER[1], PAPER[2]);
  // Masthead.
  drawTextCentered('THE WORLD IN ONE DAY', 512, 14, 5, INK);
  drawTextCentered('FRIDAY 27 NOVEMBER 2026 - 44 VERIFIED STORIES - 7 REGIONS - 10 FIELDS', 512, 58, 2, [64, 64, 64]);
  rect(16, 86, 992, 5, RED);
  rect(16, 94, 992, 2, INK);
  // Row A: lead + 2 panels.
  drawPanel(PANELS[0], 16, 110, 392, 206, true);
  drawPanel(PANELS[1], 416, 110, 292, 206, true);
  drawPanel(PANELS[2], 716, 110, 292, 206, true);
  // Row B: 5 panels.
  for (let i = 0; i < 5; i++) drawPanel(PANELS[3 + i], 16 + i * 200, 324, 192, 150, false);
  // Row C: 5 panels.
  for (let i = 0; i < 5; i++) drawPanel(PANELS[8 + i], 16 + i * 200, 482, 192, 136, false);
  // Map section.
  drawText('WHERE IT HAPPENED - 13 HEADLINES ON THE MAP', 16, 626, 2, INK);
  const mapX = 16, mapY = 644, mapW = 600, mapH = 164;
  rect(mapX, mapY, mapW, mapH, SEA);
  frame(mapX, mapY, mapW, mapH, INK, 1);
  for (const [r, c0, c1] of LAND) {
    for (let c = c0; c <= c1; c++) {
      circle(mapX + c * 10 + 5, mapY + 10 + r * 10 + 5, 3, LANDC);
    }
  }
  for (const p of PANELS) {
    const mx = Math.round(mapX + ((p.lon + 180) / 360) * mapW);
    const my = Math.round(mapY + 10 + ((75 - p.lat) / 130) * 150);
    const nx = mx + p.dx, ny = my + p.dy;
    if (p.dx !== 0 || p.dy !== 0) line(mx, my, nx, ny, RED, 1);
    circle(nx, ny, 8, RED);
    drawTextCentered(String(p.n), nx, ny - 3, 1, [255, 255, 255]);
  }
  // Region breakdown box.
  const bx = 624, by = 644, bw = 384, bh = 164;
  rect(bx, by, bw, bh, CARD);
  frame(bx, by, bw, bh, INK, 1);
  drawText('BY REGION - 44 STORIES', bx + 10, by + 8, 2, INK);
  REGIONS.forEach((r, i) => {
    const ry = by + 28 + i * 15;
    drawText(r.name, bx + 10, ry, 1, INK);
    rect(bx + 86, ry, r.n * 12, 8, NAVY);
    drawText(String(r.n), bx + 86 + r.n * 12 + 6, ry, 1, INK);
  });
  const fieldLines = wrap(FIELDS_LINE, 1, bw - 20);
  fieldLines.slice(0, 2).forEach((ln, i) => drawText(ln, bx + 10, by + 136 + i * 8, 1, [64, 64, 64]));
  // Numbered list, two columns.
  drawText('ALSO ON FRIDAY - 31 MORE STORIES', 16, 816, 2, INK);
  MORE.forEach((item, i) => {
    const col = i < 16 ? 0 : 1;
    const row = i < 16 ? i : i - 16;
    const lx = 16 + col * 504;
    const ly = 836 + row * 8;
    drawText(String(14 + i) + '.', lx, ly, 1, RED);
    drawText(item, lx + 24, ly, 1, INK);
  });
  // Date-check footer.
  frame(16, 970, 992, 42, RED, 2);
  drawText('DATE CHECK - LEFT OUT ON PURPOSE (WRONG DATE): KUWAIT DRONE ATTACK 26 NOV; JAZAN REFINERY STRIKE 26 NOV; SAP JOB CUTS 26 NOV;', 26, 978, 1, RED);
  drawText('FCC STARLINK OK 25 NOV; ECB CHIEF AGREED 26 NOV; VENEZUELA LAW REPEAL 26 NOV; KILAUEA ERUPTION 23 NOV. EVERY STORY ABOVE IS 27 NOV 2026.', 26, 989, 1, INK);
}

function main(): void {
  render();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'entry.png'), encodePNG());
}
main();
