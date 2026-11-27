// THE WORLD IN ONE DAY — Friday 27 November 2026.
// A 1024x1024 broadsheet front page summing up 44 verified world stories,
// drawn entirely in code. Node 22, standard library only: no network access,
// no clock, no randomness, so every run produces the exact same PNG.
// The program writes entry.png into MAKEFUN_OUTPUT_DIR (default /output).
// Run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// How it works: a tiny RGB pixel sheet with a handful of shape helpers,
// a hand-made 5x7 bitmap letter set (all poster text is set in capitals),
// a small deterministic PNG writer (filter 0, zlib level 9, CRC32), and
// the day's news as plain data tables below. Thirteen panels carry the big
// stories with flat-design illustrations; a dot-grid map shows where each
// one happened; a two-column list covers the other 31 stories; a footer
// names the stories deliberately left out because they belong to other
// dates.

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

// ---------------------------------------------------------------------------
// Colours. Paper is warm newsprint; ink is near-black; red is the accent.
// ---------------------------------------------------------------------------
type Colour = [number, number, number];
const PAPER: Colour = [246, 241, 227];
const INK: Colour = [26, 26, 26];
const RED: Colour = [179, 32, 44];
const CARD: Colour = [255, 253, 247];
const GREY: Colour = [64, 64, 64];
const SEA: Colour = [208, 224, 238];
const LAND: Colour = [52, 84, 122];
const NAVY: Colour = [23, 42, 74];
const WHITE: Colour = [255, 255, 255];

const SIZE = 1024;

// ---------------------------------------------------------------------------
// The pixel sheet: a flat RGB buffer plus the drawing helpers everything
// else is built from. Coordinates outside the sheet are ignored.
// ---------------------------------------------------------------------------
class Sheet {
  readonly buf = new Uint8Array(SIZE * SIZE * 3);

  wash(c: Colour): void {
    for (let i = 0; i < SIZE * SIZE; i++) {
      this.buf[i * 3] = c[0];
      this.buf[i * 3 + 1] = c[1];
      this.buf[i * 3 + 2] = c[2];
    }
  }

  dot(x: number, y: number, c: Colour): void {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
    const i = (y * SIZE + x) * 3;
    this.buf[i] = c[0];
    this.buf[i + 1] = c[1];
    this.buf[i + 2] = c[2];
  }

  box(x: number, y: number, w: number, h: number, c: Colour): void {
    const x0 = Math.max(0, x);
    const y0 = Math.max(0, y);
    const x1 = Math.min(SIZE, x + w);
    const y1 = Math.min(SIZE, y + h);
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        const i = (yy * SIZE + xx) * 3;
        this.buf[i] = c[0];
        this.buf[i + 1] = c[1];
        this.buf[i + 2] = c[2];
      }
    }
  }

  outline(x: number, y: number, w: number, h: number, c: Colour, t = 1): void {
    this.box(x, y, w, t, c);
    this.box(x, y + h - t, w, t, c);
    this.box(x, y, t, h, c);
    this.box(x + w - t, y, t, h, c);
  }

  disc(cx: number, cy: number, r: number, c: Colour): void {
    for (let yy = cy - r; yy <= cy + r; yy++) {
      for (let xx = cx - r; xx <= cx + r; xx++) {
        const dx = xx - cx;
        const dy = yy - cy;
        if (dx * dx + dy * dy <= r * r) this.dot(xx, yy, c);
      }
    }
  }

  circ(cx: number, cy: number, r: number, c: Colour, t = 2): void {
    for (let yy = cy - r - t; yy <= cy + r + t; yy++) {
      for (let xx = cx - r - t; xx <= cx + r + t; xx++) {
        const d = Math.sqrt((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy));
        if (d >= r - t / 2 && d <= r + t / 2) this.dot(xx, yy, c);
      }
    }
  }

  // Bresenham segment with a square nib of the given width.
  seg(x0: number, y0: number, x1: number, y1: number, c: Colour, w = 1): void {
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let x = x0;
    let y = y0;
    const half = Math.floor(w / 2);
    for (let guard = 0; guard < 4000; guard++) {
      for (let a = -half; a <= half; a++) {
        for (let b = -half; b <= half; b++) this.dot(x + a, y + b, c);
      }
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
    }
  }

  // Filled polygon, scanline even-odd rule.
  fillPoly(pts: [number, number][], c: Colour): void {
    let top = SIZE;
    let bottom = 0;
    for (const [, y] of pts) {
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
    for (let y = Math.max(0, top); y <= Math.min(SIZE - 1, bottom); y++) {
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= y && by > y) || (by <= y && ay > y)) {
          xs.push(Math.round(ax + ((y - ay) * (bx - ax)) / (by - ay)));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.max(0, xs[k]); x <= Math.min(SIZE - 1, xs[k + 1]); x++) {
          this.dot(x, y, c);
        }
      }
    }
  }
}

const sheet = new Sheet();

// ---------------------------------------------------------------------------
// Letters: a 5-wide by 7-tall bitmap set, drawn by hand. '1' marks a filled
// cell. Only capitals, digits and everyday punctuation are needed, because
// the whole poster is set in capitals — which suits a newspaper anyway.
// ---------------------------------------------------------------------------
type GlyphRows = [string, string, string, string, string, string, string];
const GLYPHS: Record<string, GlyphRows> = {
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
  $: ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  '[': ['01110', '01000', '01000', '01000', '01000', '01000', '01110'],
  ']': ['01110', '00010', '00010', '00010', '00010', '00010', '01110'],
  _: ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '>': ['01000', '00100', '00010', '00001', '00010', '00100', '01000'],
  '<': ['00010', '00100', '01000', '10000', '01000', '00100', '00010'],
  '@': ['01110', '10001', '10111', '10101', '10110', '10000', '01110'],
  '#': ['01010', '01010', '11111', '01010', '11111', '01010', '01010'],
  '•': ['00000', '00000', '01100', '01100', '01100', '00000', '00000'],
};

// Straighten curly quotes and dashes into the plain glyphs above.
function plain(s: string): string {
  return s
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/×/g, 'x')
    .toUpperCase();
}

function textW(s: string, scale: number): number {
  return plain(s).length * 6 * scale - scale;
}

function putText(s: string, x: number, y: number, scale: number, c: Colour): void {
  const t = plain(s);
  let cx = x;
  for (const ch of t) {
    const g = GLYPHS[ch] ?? GLYPHS['?'];
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (g[r][col] === '1') {
          sheet.box(cx + col * scale, y + r * scale, scale, scale, c);
        }
      }
    }
    cx += 6 * scale;
  }
}

function putTextMid(s: string, cx: number, y: number, scale: number, c: Colour): void {
  putText(s, cx - Math.floor(textW(s, scale) / 2), y, scale, c);
}

// Greedy word wrap: as many words per line as fit inside maxW pixels.
function flowText(s: string, scale: number, maxW: number): string[] {
  const words = plain(s).split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const trial = cur ? cur + ' ' + w : w;
    if (textW(trial, scale) <= maxW || !cur) cur = trial;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------------------
// PNG writer: filter 0, zlib level 9, CRC32. Nothing here varies run to
// run, so the bytes come out identical every time.
// ---------------------------------------------------------------------------
const CRC_TAB: Uint32Array = (() => {
  const tab = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tab[n] = c >>> 0;
  }
  return tab;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TAB[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(kind: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = kind.charCodeAt(i);
  out.set(data, 8);
  const crcIn = new Uint8Array(4 + data.length);
  crcIn.set(out.subarray(4, 8 + data.length));
  dv.setUint32(8 + data.length, crc32(crcIn));
  return out;
}

function pngBytes(): Uint8Array {
  const raw = new Uint8Array(SIZE * (1 + SIZE * 3));
  for (let y = 0; y < SIZE; y++) {
    raw[y * (1 + SIZE * 3)] = 0;
    raw.set(sheet.buf.subarray(y * SIZE * 3, (y + 1) * SIZE * 3), y * (1 + SIZE * 3) + 1);
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, SIZE);
  dv.setUint32(4, SIZE);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  const idat = deflateSync(raw, { level: 9 });
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', new Uint8Array(0)),
  ];
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

// ---------------------------------------------------------------------------
// The day's news: Friday 27 November 2026. 44 stories, each verified from
// news search on the day itself (Reuters, AP, BBC, Kyiv Post, INSEE, USGS,
// ESPNcricinfo, Adobe, ECB, Al Jazeera). Wording is my own; claims are
// marked as claims ("says", "claims", "reported"). A story first reported
// on the 27th about an event late on the 26th is labelled as reported.
// Regions: Americas 11, Europe 11, Asia 9, Middle East 3, Africa 3,
// Oceania 5, Global 2 = 44. Fields: War 5, Politics 5, Economy 9,
// Disasters 8, Diplomacy 3, Tech 5, Sport 6, Science 1, Health 1,
// Culture 1 = 44. lon/lat place each panel on the map; ox/oy nudge a
// crowded dot so the numbers stay readable.
// ---------------------------------------------------------------------------
type Story = {
  n: number;
  tag: string;
  head: string;
  fact: string;
  lon: number;
  lat: number;
  ox: number;
  oy: number;
  art: number;
};
const STORIES: Story[] = [
  { n: 1, tag: 'LEAD - UKRAINE', head: 'RUSSIA FIRES 155 DRONES', fact: '110 DOWNED; 1 KILLED, 16 HURT IN ZAPORIZHZHIA; POWER OUT IN 6 REGIONS', lon: 35.2, lat: 47.8, ox: 18, oy: 4, art: 1 },
  { n: 2, tag: 'BALTIC', head: 'NATO JETS UP OVER LATVIA', fact: 'UNKNOWN DRONE ENTERS LATVIA; BALTIC AIR POLICING JETS SCRAMBLED', lon: 24.5, lat: 57, ox: -14, oy: -14, art: 2 },
  { n: 3, tag: 'EUROPE', head: 'EU SUMMIT FAILS ON BUDGET', fact: '24 STATES BACK 45BN UKRAINE LOAN, BUT 1.582TN BUDGET NOT AGREED', lon: 4.4, lat: 50.8, ox: -10, oy: -16, art: 3 },
  { n: 4, tag: 'WEATHER', head: 'THANKSGIVING STORM HITS US', fact: '840,000 WITHOUT POWER; MACY PARADE DELAYED FIRST TIME IN 100 YEARS', lon: -74, lat: 40.7, ox: 0, oy: 0, art: 4 },
  { n: 5, tag: 'MARKETS', head: 'OIL NEARS MONTHLY HIGH', fact: 'BRENT $96-97 A BARREL; FIRST WEEKLY GAIN IN 4 WEEKS', lon: 47, lat: 24, ox: 12, oy: -8, art: 5 },
  { n: 6, tag: 'MARKETS', head: 'WALL ST REBOUNDS', fact: 'NASDAQ FUTURES +2.23%; NVIDIA +3.6% PREMARKET', lon: -77, lat: 38.9, ox: -18, oy: -10, art: 6 },
  { n: 7, tag: 'ECONOMY', head: 'FRANCE IN RECESSION', fact: 'Q3 GDP -0.2% AFTER Q2 FALL; DEFICIT WIDENS TO 5.6% OF GDP', lon: 2.3, lat: 48.8, ox: -18, oy: 10, art: 7 },
  { n: 8, tag: 'ASIA', head: 'TOKYO PRICES SOAR', fact: 'CORE CPI +2.9%; FASTEST SINCE JUL 2025; BOJ HIKE ODDS RISE', lon: 139.7, lat: 35.7, ox: 0, oy: 0, art: 8 },
  { n: 9, tag: 'DISASTER', head: 'ECUADOR FLOODS KILL 30', fact: '122,790 AFFECTED AS RAINS AND LANDSLIDES SWEEP THE COUNTRY', lon: -78.5, lat: -0.2, ox: 0, oy: 0, art: 9 },
  { n: 10, tag: 'MIDDLE EAST', head: 'GAZA DEATH TOLL RISES', fact: 'HEALTH MINISTRY REPORTS 19 DEAD, 48 HURT; WAR TOTAL HITS 74,772', lon: 34.5, lat: 31.4, ox: 0, oy: 10, art: 10 },
  { n: 11, tag: 'POLITICS', head: 'NZ HUNG PARLIAMENT', fact: 'LUXON 65 OF 130 SEATS, ONE SHORT; OPPORTUNITY PARTY IS KINGMAKER', lon: 174.8, lat: -41.3, ox: 0, oy: -10, art: 11 },
  { n: 12, tag: 'SPACE', head: "MARS 'POTATO CHIP' CRYSTALS", fact: 'CURIOSITY PHOTOGRAPHS CRYSTAL FORMATION AT NAZCA DRILL HOLE', lon: -118.2, lat: 34.2, ox: -14, oy: -10, art: 12 },
  { n: 13, tag: 'EUROPE', head: 'ESTONIA CLOSES 5 CROSSINGS', fact: 'FIVE ROAD CROSSINGS SHUT FROM 1 DEC FOR 6 MONTHS OVER GRU SABOTAGE', lon: 24.7, lat: 59.4, ox: 16, oy: -16, art: 13 },
];
const ALSO: string[] = [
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
// Story counts by region (sums to 44) and the field line below them.
const BY_REGION: { name: string; n: number }[] = [
  { name: 'AMERICAS', n: 11 },
  { name: 'EUROPE', n: 11 },
  { name: 'ASIA', n: 9 },
  { name: 'MIDDLE EAST', n: 3 },
  { name: 'AFRICA', n: 3 },
  { name: 'OCEANIA', n: 5 },
  { name: 'GLOBAL', n: 2 },
];
const FIELDS = 'WAR 5 - POLITICS 5 - ECONOMY 9 - DISASTERS 8 - DIPLOMACY 3 - TECH 5 - SPORT 6 - SCIENCE 1 - HEALTH 1 - CULTURE 1';

// Dot-grid continents: land as [row, colStart, colEnd] runs on a 60 by 15
// grid of 10px cells (lon -180..180, lat 75..-55). Traced by eye from a
// plain world map; approximate on purpose, it only has to read as a map.
const CONTINENTS: [number, number, number][] = [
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
  [13, 58, 59],
];

// ---------------------------------------------------------------------------
// The thirteen illustrations, flat design, no lettering inside them. Each
// one fills its panel's picture rectangle (x, y, w, h). cx is the centre
// across, bot is the bottom edge.
// ---------------------------------------------------------------------------
function paintArt(id: number, x: number, y: number, w: number, h: number): void {
  const cx = x + Math.floor(w / 2);
  const bot = y + h;
  switch (id) {
    case 1: {
      // Drone swarm over a city at night.
      sheet.box(x, y, w, h, [16, 20, 38]);
      for (let i = 0; i < 18; i++) {
        const sx = x + ((i * 41) % w);
        const sy = y + ((i * 29) % Math.floor(h * 0.45));
        sheet.box(sx, sy, 2, 2, [230, 230, 210]);
      }
      sheet.box(x, bot - 34, w, 34, [34, 38, 54]);
      for (let i = 0; i < 6; i++) {
        const bx = x + 6 + i * Math.floor(w / 6);
        sheet.box(bx, bot - 34 - (i % 3) * 10, Math.floor(w / 7), 34 + (i % 3) * 10, [22, 26, 44]);
        sheet.box(bx + 6, bot - 26 - (i % 3) * 10, 3, 3, [255, 210, 90]);
      }
      const swarm: [number, number][] = [[cx - 52, y + 16], [cx - 6, y + 26], [cx + 38, y + 12]];
      for (const [dx, dy] of swarm) {
        sheet.box(dx - 10, dy, 20, 5, [180, 180, 170]);
        sheet.seg(dx - 14, dy - 3, dx + 14, dy - 3, [180, 180, 170], 2);
        sheet.disc(dx, dy + 2, 3, [220, 60, 50]);
      }
      sheet.disc(cx + 30, bot - 40, 8, [255, 170, 40]);
      sheet.disc(cx + 30, bot - 40, 13, [255, 200, 90]);
      break;
    }
    case 2: {
      // A jet closing on a small drone above the Baltic.
      const sky: Colour = [158, 198, 226];
      sheet.box(x, y, w, h, sky);
      sheet.disc(x + w - 24, y + 16, 10, [255, 214, 90]);
      sheet.box(x, bot - 22, w, 22, [28, 90, 140]);
      for (let i = 0; i < 4; i++) {
        sheet.seg(x + 8 + i * 30, bot - 8, x + 20 + i * 30, bot - 18, [200, 225, 240], 1);
      }
      const mid = y + Math.floor(h * 0.4);
      sheet.fillPoly([[cx - 34, mid], [cx + 30, mid + 4], [cx + 40, mid + 8], [cx - 20, mid + 10]], [90, 100, 116]);
      sheet.fillPoly([[cx - 6, mid], [cx + 6, mid + 2], [cx + 22, y + Math.floor(h * 0.62)], [cx + 10, y + Math.floor(h * 0.62)]], [70, 80, 96]);
      sheet.fillPoly([[cx - 30, mid], [cx - 22, mid], [cx - 30, y + Math.floor(h * 0.2)], [cx - 34, mid]], [70, 80, 96]);
      const dy = y + Math.floor(h * 0.3);
      sheet.box(cx + 52, dy, 18, 5, [40, 40, 40]);
      sheet.seg(cx + 46, dy - 2, cx + 76, dy - 2, [40, 40, 40], 2);
      sheet.disc(cx + 61, dy + 2, 3, [220, 60, 50]);
      sheet.circ(cx + 30, y + Math.floor(h * 0.55), 22, WHITE, 2);
      break;
    }
    case 3: {
      // A ring of EU stars over a budget paper crossed out in red.
      sheet.box(x, y, w, h, [28, 62, 138]);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const sx = Math.round(cx + Math.cos(a) * Math.floor(w * 0.3));
        const sy = Math.round(y + Math.floor(h * 0.4) + Math.sin(a) * Math.floor(h * 0.28));
        sheet.fillPoly([[sx, sy - 5], [sx + 2, sy - 1], [sx + 5, sy], [sx + 2, sy + 2], [sx + 1, sy + 5], [sx - 1, sy + 2], [sx - 4, sy + 2], [sx - 2, sy - 1]], [255, 210, 60]);
      }
      sheet.box(cx - 26, bot - 40, 52, 32, WHITE);
      sheet.outline(cx - 26, bot - 40, 52, 32, [40, 40, 40], 1);
      sheet.seg(cx - 18, bot - 32, cx + 18, bot - 32, [90, 90, 90], 1);
      sheet.seg(cx - 18, bot - 26, cx + 10, bot - 26, [90, 90, 90], 1);
      sheet.seg(cx - 18, bot - 20, cx + 14, bot - 20, [90, 90, 90], 1);
      sheet.seg(cx - 24, bot - 44, cx + 24, bot - 8, [200, 32, 44], 4);
      sheet.seg(cx + 24, bot - 44, cx - 24, bot - 8, [200, 32, 44], 4);
      break;
    }
    case 4: {
      // Thanksgiving storm: cloud, rain, lightning, a parade balloon.
      sheet.box(x, y, w, h, [96, 110, 128]);
      for (let i = 0; i < 4; i++) sheet.disc(x + 16 + i * 34, y + 16, 14, [70, 80, 94]);
      for (let i = 0; i < 8; i++) {
        sheet.seg(x + 10 + i * 22, y + 34 + (i % 2) * 6, x + 6 + i * 22, y + 52 + (i % 2) * 6, [190, 205, 220], 2);
      }
      sheet.fillPoly([[cx + 34, y + 30], [cx + 26, y + 48], [cx + 32, y + 48], [cx + 22, y + 68], [cx + 36, y + 46], [cx + 30, y + 46]], [255, 214, 60]);
      sheet.disc(cx - 30, y + Math.floor(h * 0.62), 16, [200, 40, 50]);
      sheet.disc(cx - 36, y + Math.floor(h * 0.62) - 5, 5, WHITE);
      sheet.seg(cx - 30, y + Math.floor(h * 0.62) + 16, cx - 14, bot - 6, [40, 40, 40], 2);
      sheet.box(x, bot - 10, w, 10, [60, 66, 76]);
      for (let i = 0; i < 3; i++) {
        sheet.seg(x + 8, y + 60 + i * 8, x + w - 8, y + 64 + i * 8, [220, 225, 235], 1);
      }
      break;
    }
    case 5: {
      // An oil derrick under a climbing green price line.
      sheet.box(x, y, w, h, [232, 214, 170]);
      sheet.disc(x + w - 22, y + 14, 9, [255, 214, 90]);
      sheet.box(x, bot - 14, w, 14, [190, 172, 130]);
      sheet.fillPoly([[cx - 34, bot - 14], [cx - 12, y + 10], [cx + 4, y + 10], [cx + 26, bot - 14]], [90, 84, 72]);
      sheet.seg(cx - 8, y + 10, cx - 26, y + 2, [60, 56, 48], 3);
      for (let i = 0; i < 3; i++) {
        sheet.seg(cx - 28 + i * 16, bot - 30 - i * 12, cx + 20 - i * 16, bot - 30 - i * 12, [60, 56, 48], 2);
      }
      sheet.seg(x + 8, y + 58, cx - 6, y + 44, [30, 120, 60], 3);
      sheet.seg(cx - 6, y + 44, x + w - 12, y + 18, [30, 120, 60], 3);
      sheet.fillPoly([[x + w - 20, y + 12], [x + w - 6, y + 20], [x + w - 22, y + 26]], [30, 120, 60]);
      sheet.disc(cx + 44, bot - 30, 7, [40, 40, 40]);
      break;
    }
    case 6: {
      // Market bars climbing, with a green arrow over them.
      sheet.box(x, y, w, h, [226, 232, 238]);
      const heights = [12, 20, 16, 28, 38];
      for (let i = 0; i < 5; i++) {
        sheet.box(x + 14 + i * 22, bot - 14 - heights[i], 14, heights[i], i === 4 ? [30, 120, 60] : [30, 90, 160]);
      }
      sheet.seg(x + 10, bot - 14, x + w - 8, bot - 14, [90, 100, 116], 2);
      sheet.seg(x + 16, bot - 56, cx + 4, bot - 40, [30, 120, 60], 3);
      sheet.seg(cx + 4, bot - 40, x + w - 14, bot - 66, [30, 120, 60], 3);
      sheet.fillPoly([[x + w - 22, bot - 72], [x + w - 8, bot - 62], [x + w - 26, bot - 58]], [30, 120, 60]);
      sheet.disc(x + w - 20, y + 12, 8, [255, 210, 60]);
      sheet.circ(x + w - 20, y + 12, 8, [180, 140, 40], 1);
      break;
    }
    case 7: {
      // The Eiffel Tower with a red arrow pointing down.
      sheet.box(x, y, w, h, [200, 216, 236]);
      sheet.disc(x + 18, y + 12, 8, [255, 214, 90]);
      sheet.seg(cx - 22, bot - 8, cx - 4, y + 12, [90, 70, 60], 3);
      sheet.seg(cx + 22, bot - 8, cx + 4, y + 12, [90, 70, 60], 3);
      sheet.seg(cx - 16, bot - 30, cx + 16, bot - 30, [90, 70, 60], 3);
      sheet.seg(cx - 10, bot - 52, cx + 10, bot - 52, [90, 70, 60], 2);
      sheet.box(cx - 2, y + 6, 4, 8, [90, 70, 60]);
      sheet.box(x, bot - 8, w, 8, [150, 158, 168]);
      sheet.seg(cx + 34, y + 10, cx + 34, y + 44, [200, 32, 44], 4);
      sheet.fillPoly([[cx + 34, y + 54], [cx + 24, y + 38], [cx + 44, y + 38]], [200, 32, 44]);
      break;
    }
    default:
      break;
  }
}

// The remaining six illustrations, same shape as the first seven.
function paintArt2(id: number, x: number, y: number, w: number, h: number): void {
  const cx = x + Math.floor(w / 2);
  const bot = y + h;
  switch (id) {
    case 8: {
      // A gold coin and a rising red arrow above Tokyo towers.
      sheet.box(x, y, w, h, [16, 96, 92]);
      for (let i = 0; i < 3; i++) {
        const tx = x + 8 + i * 12;
        sheet.box(tx, bot - 30 - (i % 2) * 14, 8, 22 + (i % 2) * 14, [40, 60, 70]);
      }
      sheet.seg(x + 6, bot - 14, x + w - 6, bot - 14, [120, 200, 190], 2);
      const cy = y + Math.floor(h * 0.42);
      sheet.disc(cx, cy, 22, [232, 192, 90]);
      sheet.circ(cx, cy, 22, [180, 140, 40], 2);
      sheet.box(cx - 12, cy - 2, 24, 4, [180, 140, 40]);
      sheet.box(cx - 12, cy + 5, 24, 4, [180, 140, 40]);
      sheet.seg(cx + 30, y + Math.floor(h * 0.66), cx + 30, y + 8, [255, 90, 60], 4);
      sheet.fillPoly([[cx + 30, y + 2], [cx + 20, y + 18], [cx + 40, y + 18]], [255, 90, 60]);
      break;
    }
    case 9: {
      // Flood water rising over rooftops in the rain.
      sheet.box(x, y, w, h, [96, 110, 128]);
      for (let i = 0; i < 6; i++) {
        sheet.seg(x + 8 + i * 24, y + 8, x + 4 + i * 24, y + 24, [190, 205, 220], 2);
      }
      sheet.fillPoly([[x + 8, bot - 34], [cx - 20, bot - 58], [cx + 6, bot - 34]], [176, 62, 52]);
      sheet.box(x + 10, bot - 34, Math.floor(w * 0.4), 18, [220, 200, 170]);
      sheet.fillPoly([[cx + 6, bot - 30], [cx + 34, bot - 52], [cx + 58, bot - 30]], [150, 130, 110]);
      sheet.box(cx + 8, bot - 30, Math.floor(w * 0.36), 16, [200, 182, 150]);
      sheet.box(x, bot - 18, w, 18, [28, 90, 140]);
      for (let i = 0; i < 3; i++) {
        sheet.seg(x + 10 + i * 34, bot - 12, x + 26 + i * 34, bot - 6, [200, 225, 240], 2);
      }
      sheet.seg(cx - 40, bot - 34, cx - 40, bot - 52, [60, 60, 60], 2);
      sheet.fillPoly([[cx - 40, bot - 52], [cx - 22, bot - 46], [cx - 40, bot - 42]], [200, 40, 50]);
      break;
    }
    case 10: {
      // Damaged buildings under smoke, rubble on the ground.
      const sky: Colour = [158, 198, 226];
      sheet.box(x, y, w, h, sky);
      for (let i = 0; i < 3; i++) {
        sheet.disc(cx - 34 + i * 30, y + 10 + (i % 2) * 8, 12, [120, 120, 118]);
        sheet.disc(cx - 26 + i * 30, y + 18 + (i % 2) * 8, 9, [140, 140, 138]);
      }
      const lx = x + Math.floor(w * 0.1);
      const lw = Math.floor(w * 0.34);
      const ly = y + Math.floor(h * 0.44);
      const lh = Math.floor(h * 0.56);
      sheet.box(lx, ly, lw, lh, [200, 186, 158]);
      sheet.fillPoly([[lx, ly], [x + Math.floor(w * 0.27), y + Math.floor(h * 0.28)], [x + Math.floor(w * 0.44), ly]], [150, 138, 120]);
      const rx = x + Math.floor(w * 0.58);
      const rw = Math.floor(w * 0.32);
      const ry = y + Math.floor(h * 0.52);
      const rh = Math.floor(h * 0.48);
      sheet.box(rx, ry, rw, rh, [168, 156, 134]);
      sheet.fillPoly([[rx, ry], [x + Math.floor(w * 0.74), y + Math.floor(h * 0.38)], [x + Math.floor(w * 0.9), ry]], [130, 120, 104]);
      for (let i = 0; i < 3; i++) {
        sheet.box(x + Math.floor(w * 0.16) + i * 14, y + Math.floor(h * 0.6), 8, 12, [90, 70, 60]);
      }
      sheet.box(x, bot - 10, w, 10, [150, 138, 118]);
      sheet.disc(cx + 30, bot - 16, 5, [120, 110, 96]);
      sheet.disc(cx + 44, bot - 14, 4, [120, 110, 96]);
      break;
    }
    case 11: {
      // A hung parliament: two equal 65-seat bars over the chamber.
      sheet.box(x, y, w, h, [238, 232, 214]);
      sheet.box(x + 10, y + 12, Math.floor(w * 0.42), 16, [30, 80, 160]);
      sheet.box(cx + 4, y + 12, Math.floor(w * 0.42), 16, [200, 40, 50]);
      // Seat counts drawn large enough to read at a glance (the old
      // small labels were hard to make out at preview size).
      putText('65', x + 12, y + 13, 2, WHITE);
      putText('65', cx + 6, y + 13, 2, WHITE);
      sheet.seg(cx, y + 12, cx, y + 28, [40, 40, 40], 2);
      sheet.box(cx - 34, bot - 34, 68, 26, [250, 250, 246]);
      for (let i = 0; i < 4; i++) sheet.box(cx - 28 + i * 16, bot - 48, 6, 14, [200, 202, 196]);
      sheet.fillPoly([[cx - 22, bot - 48], [cx, bot - 66], [cx + 22, bot - 48]], [250, 250, 246]);
      sheet.disc(cx, bot - 64, 3, [200, 170, 60]);
      sheet.box(cx - 44, bot - 8, 88, 8, [150, 158, 168]);
      break;
    }
    case 12: {
      // A Mars rover on red ground beside a pale crystal chip.
      sheet.box(x, y, w, h, [120, 60, 40]);
      sheet.disc(x + w - 20, y + 14, 9, [255, 220, 160]);
      sheet.box(x, bot - 26, w, 26, [176, 84, 50]);
      for (let i = 0; i < 5; i++) sheet.disc(x + 12 + i * 26, bot - 18, 3, [120, 60, 40]);
      sheet.box(cx - 30, bot - 52, 44, 16, [200, 200, 190]);
      sheet.seg(cx - 8, bot - 52, cx - 8, bot - 66, [180, 180, 170], 2);
      sheet.box(cx - 12, bot - 70, 8, 6, [160, 160, 150]);
      sheet.disc(cx - 22, bot - 32, 6, [60, 60, 60]);
      sheet.disc(cx + 6, bot - 32, 6, [60, 60, 60]);
      sheet.seg(cx + 14, bot - 44, cx + 30, bot - 54, [180, 180, 170], 2);
      sheet.fillPoly([[cx + 34, bot - 20], [cx + 46, bot - 34], [cx + 62, bot - 30], [cx + 68, bot - 16], [cx + 56, bot - 8], [cx + 40, bot - 10]], [232, 214, 170]);
      sheet.fillPoly([[cx + 44, bot - 26], [cx + 52, bot - 24], [cx + 54, bot - 16], [cx + 46, bot - 14]], [200, 180, 140]);
      break;
    }
    default: {
      // A closed border: fence posts, rails, a striped barrier arm.
      sheet.box(x, y, w, h, [222, 208, 176]);
      sheet.fillPoly([[x, y + Math.floor(h * 0.5)], [x + Math.floor(w * 0.3), y + 6], [x + Math.floor(w * 0.55), y + Math.floor(h * 0.5)]], [140, 130, 110]);
      sheet.box(x, y + Math.floor(h * 0.5), w, Math.floor(h * 0.5), [190, 172, 130]);
      for (let i = 0; i < 7; i++) {
        const fx = x + 6 + i * Math.floor((w - 12) / 6);
        sheet.seg(fx, y + 14, fx, bot - 8, [90, 90, 90], 2);
      }
      sheet.seg(x + 4, y + 20, x + w - 4, y + 16, [90, 90, 90], 2);
      sheet.seg(x + 4, y + 34, x + w - 4, y + 30, [90, 90, 90], 2);
      for (let i = 0; i < 5; i++) {
        sheet.box(x + 10 + i * 22, bot - 34, 22, 8, i % 2 ? WHITE : [200, 32, 44]);
      }
      sheet.box(x + 10, bot - 26, 6, 18, [60, 60, 60]);
      sheet.box(x + w - 16, bot - 26, 6, 18, [60, 60, 60]);
      sheet.disc(cx, y + Math.floor(h * 0.42), 10, [200, 32, 44]);
      sheet.circ(cx, y + Math.floor(h * 0.42), 10, WHITE, 2);
      break;
    }
  }
}

// ---------------------------------------------------------------------------
// Layout: the light newsprint front page itself.
// ---------------------------------------------------------------------------
function drawCard(s: Story, x: number, y: number, w: number, h: number, big: boolean): void {
  sheet.box(x, y, w, h, CARD);
  sheet.outline(x, y, w, h, INK, 1);
  const artH = big ? 88 : h > 150 ? 64 : 58;
  if (s.art <= 7) paintArt(s.art, x + 1, y + 1, w - 2, artH);
  else paintArt2(s.art, x + 1, y + 1, w - 2, artH);
  // Number badge on the picture's top-left corner.
  const bx = x + 9;
  const by = y + 9;
  sheet.disc(bx, by, 9, RED);
  putTextMid(String(s.n), bx, by - 3, 1, WHITE);
  const tx = x + 8;
  let cy = y + artH + 6;
  putText(s.tag, tx, cy, 1, RED);
  cy += 11;
  const headScale = big ? 3 : 2;
  for (const ln of flowText(s.head, headScale, w - 16).slice(0, 2)) {
    putText(ln, tx, cy, headScale, INK);
    cy += 7 * headScale;
  }
  cy += 4;
  const factScale = big ? 2 : 1;
  for (const ln of flowText(s.fact, factScale, w - 16).slice(0, 3)) {
    putText(ln, tx, cy, factScale, GREY);
    cy += 7 * factScale + (factScale === 2 ? 1 : 0);
  }
}

function compose(): void {
  sheet.wash(PAPER);
  // Masthead.
  putTextMid('THE WORLD IN ONE DAY', 512, 14, 5, INK);
  putTextMid('FRIDAY 27 NOVEMBER 2026 - 44 VERIFIED STORIES - 7 REGIONS - 10 FIELDS', 512, 58, 2, GREY);
  sheet.box(16, 86, 992, 5, RED);
  sheet.box(16, 94, 992, 2, INK);
  // Row A: the lead story wide, then two more big panels.
  drawCard(STORIES[0], 16, 110, 392, 206, true);
  drawCard(STORIES[1], 416, 110, 292, 206, true);
  drawCard(STORIES[2], 716, 110, 292, 206, true);
  // Row B: five panels.
  for (let i = 0; i < 5; i++) drawCard(STORIES[3 + i], 16 + i * 200, 324, 192, 150, false);
  // Row C: five panels.
  for (let i = 0; i < 5; i++) drawCard(STORIES[8 + i], 16 + i * 200, 482, 192, 136, false);
  // The map: where it happened.
  putText('WHERE IT HAPPENED - 13 HEADLINES ON THE MAP', 16, 626, 2, INK);
  const mapX = 16;
  const mapY = 644;
  const mapW = 600;
  const mapH = 164;
  sheet.box(mapX, mapY, mapW, mapH, SEA);
  sheet.outline(mapX, mapY, mapW, mapH, INK, 1);
  for (const [r, c0, c1] of CONTINENTS) {
    for (let c = c0; c <= c1; c++) {
      sheet.disc(mapX + c * 10 + 5, mapY + 10 + r * 10 + 5, 3, LAND);
    }
  }
  for (const s of STORIES) {
    const mx = Math.round(mapX + ((s.lon + 180) / 360) * mapW);
    const my = Math.round(mapY + 10 + ((75 - s.lat) / 130) * 150);
    const nx = mx + s.ox;
    const ny = my + s.oy;
    if (s.ox !== 0 || s.oy !== 0) sheet.seg(mx, my, nx, ny, RED, 1);
    sheet.disc(nx, ny, 8, RED);
    putTextMid(String(s.n), nx, ny - 3, 1, WHITE);
  }
  // The region breakdown box.
  const rx = 624;
  const ry = 644;
  const rw = 384;
  const rh = 164;
  sheet.box(rx, ry, rw, rh, CARD);
  sheet.outline(rx, ry, rw, rh, INK, 1);
  putText('BY REGION - 44 STORIES', rx + 10, ry + 8, 2, INK);
  BY_REGION.forEach((r, i) => {
    const rowY = ry + 28 + i * 15;
    putText(r.name, rx + 10, rowY, 1, INK);
    sheet.box(rx + 86, rowY, r.n * 12, 8, NAVY);
    putText(String(r.n), rx + 86 + r.n * 12 + 6, rowY, 1, INK);
  });
  flowText(FIELDS, 1, rw - 20)
    .slice(0, 2)
    .forEach((ln, i) => putText(ln, rx + 10, ry + 136 + i * 8, 1, GREY));
  // The numbered list, two columns.
  putText('ALSO ON FRIDAY - 31 MORE STORIES', 16, 816, 2, INK);
  ALSO.forEach((item, i) => {
    const col = i < 16 ? 0 : 1;
    const row = i < 16 ? i : i - 16;
    const lx = 16 + col * 504;
    const ly = 836 + row * 8;
    putText(String(14 + i) + '.', lx, ly, 1, RED);
    putText(item, lx + 24, ly, 1, INK);
  });
  // The date-check footer.
  sheet.outline(16, 970, 992, 42, RED, 2);
  putText('DATE CHECK - LEFT OUT ON PURPOSE (WRONG DATE): KUWAIT DRONE ATTACK 26 NOV; JAZAN REFINERY STRIKE 26 NOV; SAP JOB CUTS 26 NOV;', 26, 978, 1, RED);
  putText('FCC STARLINK OK 25 NOV; ECB CHIEF AGREED 26 NOV; VENEZUELA LAW REPEAL 26 NOV; KILAUEA ERUPTION 23 NOV. EVERY STORY ABOVE IS 27 NOV 2026.', 26, 989, 1, INK);
}

function main(): void {
  compose();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'entry.png'), pngBytes());
}
main();
