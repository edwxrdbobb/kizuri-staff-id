// Draws the ID card on a canvas. The same drawing is shown on screen and saved
// as the PNG download, so the two always match. Every position is in card
// units: 1 unit = 1% of the card's width.
import type { CardDesign, Staff } from "../backend/types";
import { fmtDate } from "./dates";
import { qrMatrix, verifyLink } from "./qr";
import { initials } from "./text";

const SHORT = 1012; // ≈ CR80 (54 × 85.6 mm) at 475 dpi
const LONG = Math.round((SHORT * 85.6) / 54);
const PURPLE = "#622870", DEEP = "#3B1647", ORANGE = "#F39522", GOLD = "#B8863B", INK = "#2A1233";
const GREY = "#5E4E64", LABEL = "#6E6074", LILAC = "#D9C6E0", LILAC_LABEL = "#C3B3CA";

export const DESIGNS: { id: CardDesign; name: string; about: string }[] = [
  { id: "classic", name: "Classic", about: "Purple band and a round photo. The original design." },
  { id: "bold", name: "Bold", about: "Deep purple card, large photo, orange accents." },
  { id: "clean", name: "Clean", about: "White and minimal, with a side stripe." },
  { id: "landscape", name: "Landscape", about: "Horizontal: photo on the left, details on the right." },
];

/** Card size in pixels: portrait for every design except Landscape. */
export function cardSize(design: CardDesign) {
  return design === "landscape" ? { w: LONG, h: SHORT } : { w: SHORT, h: LONG };
}

/** A canvas being drawn on. `U` is pixels per card unit, `h` the height in units. */
interface C {
  ctx: CanvasRenderingContext2D;
  U: number;
  W: number;
  h: number;
}

const MARK_ORANGE = new Path2D("M8 0H92Q100 0 100 8V12L12 100H8Q0 100 0 92V8Q0 0 8 0Z");
const MARK_PURPLE = new Path2D("M27 30L27 97L97 97Z");

function mark({ ctx, U }: C, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x * U, y * U);
  ctx.scale((size * U) / 100, (size * U) / 100);
  ctx.fillStyle = ORANGE;
  ctx.fill(MARK_ORANGE);
  ctx.fillStyle = PURPLE;
  ctx.strokeStyle = PURPLE;
  ctx.lineWidth = 6;
  ctx.lineJoin = "round";
  ctx.fill(MARK_PURPLE);
  ctx.stroke(MARK_PURPLE);
  ctx.restore();
}

function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  let cx = x;
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
}
function spacedWidth(ctx: CanvasRenderingContext2D, text: string, spacing: number) {
  let w = 0;
  for (const ch of text) w += ctx.measureText(ch).width + spacing;
  return w - spacing;
}

/** Logo: mark + KIZURI / INTERNATIONAL, top at `top`; centred unless `left` is given. */
function logo(c: C, top: number, markSize: number, w1: number, w2: number, left?: number) {
  const { ctx, U } = c;
  ctx.font = `400 ${w1 * U}px "Josefin Sans", sans-serif`;
  const w1w = spacedWidth(ctx, "KIZURI", 0.3 * U);
  ctx.font = `600 ${w2 * U}px "Josefin Sans", sans-serif`;
  const w2w = spacedWidth(ctx, "INTERNATIONAL", w2 * 0.33 * U);
  const gap = markSize / 5;
  const total = markSize + gap + Math.max(w1w, w2w) / U;
  const x0 = left ?? (100 - total) / 2;
  mark(c, x0, top, markSize);
  const tx = (x0 + markSize + gap) * U;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = PURPLE;
  ctx.font = `400 ${w1 * U}px "Josefin Sans", sans-serif`;
  const base1 = top + markSize * 0.5 + w1 * 0.32;
  spaced(ctx, "KIZURI", tx, base1 * U, 0.3 * U);
  ctx.fillStyle = GOLD;
  ctx.font = `600 ${w2 * U}px "Josefin Sans", sans-serif`;
  spaced(ctx, "INTERNATIONAL", tx, (base1 + w2 * 1.45) * U, w2 * 0.33 * U);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

/** Wrapped text, centred on x = 50 unless told otherwise; returns the y (units) below it. */
function para(
  c: C, text: string, top: number, size: number, lh: number, font: string, color: string,
  { x = 50, width = 88, align = "center" }: { x?: number; width?: number; align?: CanvasTextAlign } = {},
) {
  const { ctx, U } = c;
  ctx.font = font.replace("%", `${size * U}px`);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  const lines = wrap(ctx, text, width * U);
  lines.forEach((l, i) => ctx.fillText(l, x * U, (top + size * lh * (i + 0.5)) * U));
  ctx.textAlign = "left";
  return top + size * lh * lines.length;
}

function rect({ ctx, U }: C, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x * U, y * U, w * U, h * U);
}

function poly({ ctx, U }: C, color: string, ...pts: [number, number][]) {
  ctx.fillStyle = color;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * U, y * U) : ctx.moveTo(x * U, y * U)));
  ctx.closePath();
  ctx.fill();
}

function roundRect({ ctx, U }: C, x: number, y: number, w: number, h: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x * U, y * U, w * U, h * U, r * U);
  ctx.fill();
}

interface FooterStyle { h?: number; size?: number; bg?: string; fg?: string; accent?: string }

function footer(c: C, { h = 9, size = 3.4, bg = DEEP, fg = "#fff", accent = ORANGE }: FooterStyle = {}) {
  const { ctx, U } = c;
  rect(c, 0, c.h - h, 100, h, bg);
  ctx.font = `500 ${size * U}px Outfit, sans-serif`;
  const label = "Staff identity card";
  const tw = ctx.measureText(label).width / U;
  const y = c.h - h / 2;
  const dash = size * 1.75, gap = size * 0.6, thick = size * 0.26;
  rect(c, 50 - tw / 2 - gap - dash, y - thick / 2, dash, thick, accent);
  rect(c, 50 + tw / 2 + gap, y - thick / 2, dash, thick, accent);
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 50 * U, y * U);
  ctx.textAlign = "left";
}

interface PairStyle { align?: "left" | "center"; k?: number; label?: string; value?: string }

/** Two label/value columns at x = cols[0] and cols[1]. `k` scales the text. */
function infoPair(
  c: C, top: number, a: [string, string], b: [string, string], cols: [number, number],
  { align = "left", k = 1, label = LABEL, value = INK }: PairStyle = {},
) {
  const { ctx, U } = c;
  [a, b].forEach(([l, v], i) => {
    ctx.textAlign = align;
    ctx.textBaseline = "top";
    ctx.fillStyle = label;
    ctx.font = `400 ${3.1 * k * U}px Outfit, sans-serif`;
    ctx.fillText(l, cols[i] * U, top * U);
    ctx.fillStyle = value;
    ctx.font = `700 ${4.4 * k * U}px Outfit, sans-serif`;
    ctx.fillText(v, cols[i] * U, (top + 4.6 * k) * U);
  });
  ctx.textAlign = "left";
}

const images = new Map<string, Promise<HTMLImageElement | null>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  let p = images.get(src);
  if (!p) {
    p = new Promise((res) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => res(img);
      img.onerror = () => {
        images.delete(src);
        res(null);
      };
      img.src = src;
    });
    images.set(src, p);
  }
  return p;
}

/** The photo (or initials) cropped to fill x, y, w, h, inside the current clip. */
function photoFill(c: C, img: HTMLImageElement | null, name: string, x: number, y: number, w: number, h: number, bg: string) {
  const { ctx, U } = c;
  if (img) {
    const s = Math.max((w * U) / img.width, (h * U) / img.height);
    const sw = (w * U) / s, sh = (h * U) / s;
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x * U, y * U, w * U, h * U);
    return;
  }
  rect(c, x, y, w, h, bg);
  ctx.fillStyle = "#fff";
  ctx.font = `600 ${Math.min(w, h) * 0.3 * U}px Outfit, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(initials(name), (x + w / 2) * U, (y + h / 2 + Math.min(w, h) * 0.013) * U);
  ctx.textAlign = "left";
}

/** Round photo with a white ring of radius `ring`. */
function photoCircle(c: C, img: HTMLImageElement | null, name: string, cx: number, cy: number, r: number, ring: number) {
  const { ctx, U } = c;
  ctx.save();
  ctx.shadowColor = "rgba(59,22,71,.25)";
  ctx.shadowBlur = ring * 0.15 * U;
  ctx.shadowOffsetY = ring * 0.05 * U;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(cx * U, cy * U, ring * U, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx * U, cy * U, r * U, 0, Math.PI * 2);
  ctx.clip();
  photoFill(c, img, name, cx - r, cy - r, r * 2, r * 2, PURPLE);
  ctx.restore();
}

/** Rounded-square photo. */
function photoRect(c: C, img: HTMLImageElement | null, name: string, x: number, y: number, w: number, h: number, r: number) {
  const { ctx, U } = c;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x * U, y * U, w * U, h * U, r * U);
  ctx.clip();
  photoFill(c, img, name, x, y, w, h, PURPLE);
  ctx.restore();
}

/** QR code of the card's verify link, with the logo badge in the middle. */
function qr(c: C, s: Staff, publicUrl: string, x: number, y: number, size: number, color = DEEP) {
  const { ctx, U } = c;
  const m = qrMatrix(verifyLink(s.token, publicUrl));
  const cell = (size * U) / m.size;
  ctx.fillStyle = color;
  for (let r = 0; r < m.size; r++)
    for (let col = 0; col < m.size; col++)
      if (m.dark(r, col)) ctx.fillRect(x * U + col * cell, y * U + r * cell, Math.ceil(cell), Math.ceil(cell));
  const badge = size * 0.22, inner = size * 0.156;
  roundRect(c, x + (size - badge) / 2, y + (size - badge) / 2, badge, badge, badge * 0.21, "#fff");
  mark(c, x + (size - inner) / 2, y + (size - inner) / 2, inner);
}

const STAMP: Record<string, string> = {
  expired: "EXPIRED",
  suspended: "SUSPENDED",
  revoked: "REVOKED",
};

/** EXPIRED / SUSPENDED / REVOKED across the front, if the card no longer verifies. */
function stamp(c: C, s: Staff, cy: number, w = 84, size = 8) {
  const text = STAMP[s.result];
  if (!text) return;
  const { ctx, U } = c;
  ctx.save();
  ctx.translate(50 * U, cy * U);
  ctx.rotate((-14 * Math.PI) / 180);
  ctx.fillStyle = "rgba(255,255,255,.9)";
  ctx.strokeStyle = "#B42318";
  ctx.lineWidth = size * 0.15 * U;
  ctx.beginPath();
  ctx.roundRect((-w / 2) * U, -size * 0.8 * U, w * U, size * 1.6 * U, size * 0.37 * U);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#B42318";
  ctx.font = `700 ${size * U}px Outfit, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 0, size * 0.04 * U);
  ctx.restore();
}

const returnText = (address: string) =>
  `This card is the property of Kizuri International. If found, please return it to: ${address}.`;

// ---------- the designs ----------
type Img = HTMLImageElement | null;

const FRONT: Record<CardDesign, (c: C, s: Staff, img: Img) => void> = {
  classic(c, s, img) {
    logo(c, 8, 15, 10.4, 2.9);
    rect(c, 0, 31, 100, 27, PURPLE);
    poly(c, ORANGE, [66, 31], [100, 31], [100, 58]);
    photoCircle(c, img, s.name, 50, 58, 17.8, 20);
    let y = para(c, s.name, 82, 7.4, 1.12, "700 % Outfit, sans-serif", INK);
    y = para(c, s.title, y + 1.2, 4.6, 1.2, "600 % Outfit, sans-serif", PURPLE);
    para(c, s.dept, y + 1.2, 3.9, 1.4, "400 % Outfit, sans-serif", GREY);
    rect(c, 8, 124, 84, 0.5, "#EDE3F0");
    infoPair(c, 128.5, ["Staff ID", s.staffNo], ["Expires", fmtDate(s.expires)], [8, 54.5]);
    footer(c);
    stamp(c, s, 53);
  },

  bold(c, s, img) {
    rect(c, 0, 0, 100, c.h, DEEP);
    poly(c, PURPLE, [45, 29], [100, 29], [100, 100]);
    rect(c, 0, 0, 100, 29, "#fff");
    rect(c, 0, 29, 100, 1.6, ORANGE);
    logo(c, 7, 14, 9.8, 2.75);
    roundRect(c, 22.6, 35.6, 54.8, 54.8, 5.4, ORANGE);
    photoRect(c, img, s.name, 24, 37, 52, 52, 4.4);
    let y = para(c, s.name, 94, 7.4, 1.12, "700 % Outfit, sans-serif", "#fff");
    y = para(c, s.title, y + 1.2, 4.6, 1.2, "600 % Outfit, sans-serif", ORANGE);
    para(c, s.dept, y + 1.2, 3.9, 1.4, "400 % Outfit, sans-serif", LILAC);
    rect(c, 8, 124, 84, 0.5, "rgba(255,255,255,.18)");
    infoPair(c, 128.5, ["Staff ID", s.staffNo], ["Expires", fmtDate(s.expires)], [8, 54.5], { label: LILAC_LABEL, value: "#fff" });
    footer(c, { bg: ORANGE, fg: DEEP, accent: DEEP });
    stamp(c, s, 63);
  },

  clean(c, s, img) {
    rect(c, 0, 0, 3.5, c.h, PURPLE);
    rect(c, 0, 0, 3.5, 30, ORANGE);
    logo(c, 8, 11, 7.6, 2.15, 10);
    photoRect(c, img, s.name, 10, 28, 50, 64, 3);
    infoPair(c, 31, ["Staff ID", s.staffNo], ["", ""], [64, 64], { k: 0.78 });
    infoPair(c, 52, ["Expires", fmtDate(s.expires)], ["", ""], [64, 64], { k: 0.78 });
    infoPair(c, 73, ["Issued", fmtDate(s.issued)], ["", ""], [64, 64], { k: 0.78 });
    const left = { x: 10, width: 82, align: "left" as const };
    let y = para(c, s.name, 102, 7.4, 1.12, "700 % Outfit, sans-serif", INK, left);
    y = para(c, s.title, y + 1.2, 4.6, 1.2, "600 % Outfit, sans-serif", PURPLE, left);
    para(c, s.dept, y + 1.2, 3.9, 1.4, "400 % Outfit, sans-serif", GREY, left);
    cleanFoot(c);
    stamp(c, s, 51);
  },

  landscape(c, s, img) {
    rect(c, 0, 0, 34, c.h, PURPLE);
    poly(c, ORANGE, [16, c.h], [34, c.h], [34, 38]);
    photoCircle(c, img, s.name, 17, 27, 11.6, 13);
    logo(c, 5, 9, 6.2, 1.75, 40);
    const right = { x: 40, width: 55, align: "left" as const };
    let y = para(c, s.name, 19.5, 5, 1.12, "700 % Outfit, sans-serif", INK, right);
    y = para(c, s.title, y + 0.8, 3.1, 1.2, "600 % Outfit, sans-serif", PURPLE, right);
    para(c, s.dept, y + 0.8, 2.6, 1.4, "400 % Outfit, sans-serif", GREY, right);
    rect(c, 40, 42.5, 55, 0.35, "#EDE3F0");
    infoPair(c, 45, ["Staff ID", s.staffNo], ["Expires", fmtDate(s.expires)], [40, 68], { k: 0.68 });
    footer(c, { h: 5.6, size: 2.2 });
    stamp(c, s, 31, 60, 5.6);
  },
};

/** Clean's bottom line: an orange dash, the label, and the mark. */
function cleanFoot(c: C) {
  const { ctx, U } = c;
  rect(c, 10, c.h - 13, 10, 0.9, ORANGE);
  ctx.fillStyle = LABEL;
  ctx.font = `600 ${2.7 * U}px Outfit, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  spaced(ctx, "STAFF IDENTITY CARD", 10 * U, (c.h - 8) * U, 0.45 * U);
  mark(c, 84, c.h - 12.5, 7);
}

const BACK: Record<CardDesign, (c: C, s: Staff, address: string, publicUrl: string) => void> = {
  classic(c, s, address, publicUrl) {
    logo(c, 7, 11, 7.6, 2.15);
    qr(c, s, publicUrl, 18, 25, 64);
    para(c, "Scan to verify", 92.5, 4.6, 1.2, "700 % Outfit, sans-serif", INK);
    para(c, `${s.staffNo} · card ${s.version}`, 99, 3.8, 1.3, "400 % Outfit, sans-serif", GREY);
    infoPair(c, 106, ["Issued", fmtDate(s.issued)], ["Expires", fmtDate(s.expires)], [29, 71], { align: "center" });
    para(c, returnText(address), 122, 3.15, 1.35, "400 % Outfit, sans-serif", "#4E3F55", { width: 82 });
    footer(c);
  },

  bold(c, s, address, publicUrl) {
    rect(c, 0, 0, 100, c.h, DEEP);
    rect(c, 0, 0, 100, 24, "#fff");
    rect(c, 0, 24, 100, 1.6, ORANGE);
    logo(c, 6, 11, 7.6, 2.15);
    roundRect(c, 17, 32, 66, 66, 4, "#fff");
    qr(c, s, publicUrl, 20, 35, 60);
    para(c, "Scan to verify", 102, 4.6, 1.2, "700 % Outfit, sans-serif", "#fff");
    para(c, `${s.staffNo} · card ${s.version}`, 108, 3.8, 1.3, "400 % Outfit, sans-serif", LILAC);
    infoPair(c, 115, ["Issued", fmtDate(s.issued)], ["Expires", fmtDate(s.expires)], [29, 71], { align: "center", label: LILAC_LABEL, value: "#fff" });
    para(c, returnText(address), 130, 3.15, 1.35, "400 % Outfit, sans-serif", LILAC, { width: 82 });
    footer(c, { bg: ORANGE, fg: DEEP, accent: DEEP });
  },

  clean(c, s, address, publicUrl) {
    rect(c, 0, 0, 3.5, c.h, PURPLE);
    rect(c, 0, 0, 3.5, 30, ORANGE);
    logo(c, 8, 11, 7.6, 2.15, 10);
    qr(c, s, publicUrl, 10, 27, 60);
    const left = { x: 10, width: 82, align: "left" as const };
    para(c, "Scan to verify", 92, 4.6, 1.2, "700 % Outfit, sans-serif", INK, left);
    para(c, `${s.staffNo} · card ${s.version}`, 98.5, 3.8, 1.3, "400 % Outfit, sans-serif", GREY, left);
    infoPair(c, 106, ["Issued", fmtDate(s.issued)], ["Expires", fmtDate(s.expires)], [10, 50]);
    para(c, returnText(address), 121, 3.15, 1.35, "400 % Outfit, sans-serif", "#4E3F55", left);
    cleanFoot(c);
  },

  landscape(c, s, address, publicUrl) {
    rect(c, 0, 0, 34, c.h, PURPLE);
    poly(c, ORANGE, [16, c.h], [34, c.h], [34, 38]);
    roundRect(c, 4, 6, 26, 26, 2, "#fff");
    qr(c, s, publicUrl, 5.5, 7.5, 23);
    para(c, "Scan to verify", 36, 3, 1.2, "700 % Outfit, sans-serif", "#fff", { x: 17, width: 30 });
    logo(c, 5, 9, 6.2, 1.75, 40);
    const right = { x: 40, width: 55, align: "left" as const };
    para(c, `${s.staffNo} · card ${s.version}`, 18, 2.8, 1.3, "400 % Outfit, sans-serif", GREY, right);
    infoPair(c, 23, ["Issued", fmtDate(s.issued)], ["Expires", fmtDate(s.expires)], [40, 68], { k: 0.68 });
    para(c, returnText(address), 34, 2.3, 1.35, "400 % Outfit, sans-serif", "#4E3F55", right);
    footer(c, { h: 5.6, size: 2.2 });
  },
};

// ---------- drawing ----------
let fonts: Promise<unknown> | null = null;

function fontsReady() {
  fonts ??= Promise.all([
    document.fonts.load(`400 40px "Josefin Sans"`),
    document.fonts.load(`600 40px "Josefin Sans"`),
    document.fonts.load(`700 40px Outfit`),
    document.fonts.load(`600 40px Outfit`),
    document.fonts.load(`500 40px Outfit`),
    document.fonts.load(`400 40px Outfit`),
  ]).catch(() => undefined);
  return fonts;
}

function blank(design: CardDesign) {
  const { w, h } = cardSize(design);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 0.03 * Math.min(w, h)); // ≈ 10px at the usual on-screen size
  ctx.clip();
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  const U = w / 100;
  return { canvas, c: { ctx, U, W: w, h: h / U } };
}

export async function drawFront(s: Staff, design: CardDesign): Promise<HTMLCanvasElement> {
  const [img] = await Promise.all([s.photoUrl ? loadImage(s.photoUrl) : null, fontsReady()]);
  const { canvas, c } = blank(design);
  FRONT[design](c, s, img);
  return canvas;
}

export async function drawBack(s: Staff, address: string, publicUrl: string, design: CardDesign): Promise<HTMLCanvasElement> {
  await fontsReady();
  const { canvas, c } = blank(design);
  BACK[design](c, s, address, publicUrl);
  return canvas;
}

/** Hand a file to the viewer: the Claude preview's download bridge, or a normal download. */
export async function saveFile(blob: Blob, filename: string): Promise<"saved" | "declined"> {
  const claude = (window as unknown as { claude?: { use(n: string): Promise<unknown> } }).claude;
  if (claude?.use) {
    const dl = (await claude.use("downloads").catch(() => null)) as
      | { save(r: { filename: string; data: Blob }): Promise<unknown> }
      | null;
    if (dl) {
      try {
        await dl.save({ filename, data: blob });
        return "saved";
      } catch (e) {
        if ((e as { code?: string })?.code === "declined") return "declined";
        throw new Error("Downloads aren't available in this view.");
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "saved";
}

export function canvasToPng(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't make the image."))), "image/png"));
}
