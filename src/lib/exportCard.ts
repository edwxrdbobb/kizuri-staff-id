// Draws the ID card on a canvas for PNG download. Every number is in card
// units (1 unit = 1% of the card's width), the same as the cqw sizes in
// styles.css, so the PNG matches what is on screen.
import type { Staff } from "../backend/types";
import { fmtDate } from "./dates";
import { qrMatrix, verifyLink } from "./qr";
import { initials } from "./text";

const W = 1012; // ≈ CR80 (54 × 85.6 mm) at 475 dpi
const H = Math.round((W * 85.6) / 54);
const U = W / 100;
const PURPLE = "#622870", DEEP = "#3B1647", ORANGE = "#F39522", GOLD = "#B8863B", INK = "#2A1233";

const MARK_ORANGE = new Path2D("M8 0H92Q100 0 100 8V12L12 100H8Q0 100 0 92V8Q0 0 8 0Z");
const MARK_PURPLE = new Path2D("M27 30L27 97L97 97Z");

function mark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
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

/** Logo: mark + KIZURI / INTERNATIONAL, centred, top at `top`. */
function logo(ctx: CanvasRenderingContext2D, top: number, markSize: number, w1: number, w2: number) {
  ctx.font = `400 ${w1 * U}px "Josefin Sans", sans-serif`;
  const w1w = spacedWidth(ctx, "KIZURI", 0.3 * U);
  ctx.font = `600 ${w2 * U}px "Josefin Sans", sans-serif`;
  const w2w = spacedWidth(ctx, "INTERNATIONAL", w2 * 0.33 * U);
  const gap = 3;
  const total = markSize + gap + Math.max(w1w, w2w) / U;
  const x0 = (100 - total) / 2;
  mark(ctx, x0, top, markSize);
  const tx = (x0 + markSize + gap) * U;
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

/** Centred wrapped text; returns the y (units) below it. */
function centred(ctx: CanvasRenderingContext2D, text: string, top: number, size: number, lh: number, font: string, color: string, width = 88) {
  ctx.font = font.replace("%", `${size * U}px`);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = wrap(ctx, text, width * U);
  lines.forEach((l, i) => ctx.fillText(l, 50 * U, (top + size * lh * (i + 0.5)) * U));
  ctx.textAlign = "left";
  return top + size * lh * lines.length;
}

function footer(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = DEEP;
  ctx.fillRect(0, H - 9 * U, W, 9 * U);
  ctx.font = `500 ${3.4 * U}px Outfit, sans-serif`;
  const label = "Staff identity card";
  const tw = ctx.measureText(label).width / U;
  const y = H / U - 4.5;
  ctx.fillStyle = ORANGE;
  const left = 50 - tw / 2 - 2 - 6;
  ctx.fillRect(left * U, (y - 0.45) * U, 6 * U, 0.9 * U);
  ctx.fillRect((50 + tw / 2 + 2) * U, (y - 0.45) * U, 6 * U, 0.9 * U);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 50 * U, y * U);
  ctx.textAlign = "left";
}

function infoPair(ctx: CanvasRenderingContext2D, top: number, a: [string, string], b: [string, string], align: "left" | "center") {
  const cols = align === "left" ? [8, 54.5] : [29, 71];
  [a, b].forEach(([label, value], i) => {
    ctx.textAlign = align;
    ctx.textBaseline = "top";
    ctx.fillStyle = "#6E6074";
    ctx.font = `400 ${3.1 * U}px Outfit, sans-serif`;
    ctx.fillText(label, cols[i] * U, top * U);
    ctx.fillStyle = INK;
    ctx.font = `700 ${4.4 * U}px Outfit, sans-serif`;
    ctx.fillText(value, cols[i] * U, (top + 4.6) * U);
  });
  ctx.textAlign = "left";
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });
}

function stamp(ctx: CanvasRenderingContext2D, text: string) {
  ctx.save();
  ctx.translate(50 * U, 53 * U);
  ctx.rotate((-14 * Math.PI) / 180);
  ctx.fillStyle = "rgba(255,255,255,.9)";
  ctx.strokeStyle = "#B42318";
  ctx.lineWidth = 1.2 * U;
  const w = 84 * U, h = 13 * U;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 3 * U);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#B42318";
  ctx.font = `700 ${8 * U}px Outfit, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 0, 0.3 * U);
  ctx.restore();
}

export const STAMP: Record<string, string> = {
  expired: "EXPIRED",
  suspended: "SUSPENDED",
  revoked: "REVOKED",
};

async function base() {
  await Promise.all([
    document.fonts.load(`400 40px "Josefin Sans"`),
    document.fonts.load(`600 40px "Josefin Sans"`),
    document.fonts.load(`700 40px Outfit`),
    document.fonts.load(`600 40px Outfit`),
    document.fonts.load(`500 40px Outfit`),
    document.fonts.load(`400 40px Outfit`),
  ]).catch(() => undefined);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.beginPath();
  ctx.roundRect(0, 0, W, H, 5 * U);
  ctx.clip();
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  return { canvas, ctx };
}

export async function drawFront(s: Staff): Promise<HTMLCanvasElement> {
  const { canvas, ctx } = await base();
  logo(ctx, 8, 15, 10.4, 2.9);
  ctx.fillStyle = PURPLE;
  ctx.fillRect(0, 31 * U, W, 27 * U);
  ctx.fillStyle = ORANGE;
  ctx.beginPath();
  ctx.moveTo(66 * U, 31 * U);
  ctx.lineTo(W, 31 * U);
  ctx.lineTo(W, 58 * U);
  ctx.closePath();
  ctx.fill();

  // photo with white ring
  ctx.save();
  ctx.shadowColor = "rgba(59,22,71,.25)";
  ctx.shadowBlur = 3 * U;
  ctx.shadowOffsetY = 1 * U;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(50 * U, 58 * U, 20 * U, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(50 * U, 58 * U, 17.8 * U, 0, Math.PI * 2);
  ctx.clip();
  const img = s.photoUrl ? await loadImage(s.photoUrl) : null;
  if (img) {
    const side = Math.min(img.width, img.height);
    ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 32.2 * U, 40.2 * U, 35.6 * U, 35.6 * U);
  } else {
    ctx.fillStyle = PURPLE;
    ctx.fillRect(30 * U, 38 * U, 40 * U, 40 * U);
    ctx.fillStyle = "#fff";
    ctx.font = `600 ${12 * U}px Outfit, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initials(s.name), 50 * U, 58.5 * U);
    ctx.textAlign = "left";
  }
  ctx.restore();

  let y = centred(ctx, s.name, 82, 7.4, 1.12, "700 % Outfit, sans-serif", INK);
  y = centred(ctx, s.title, y + 1.2, 4.6, 1.2, "600 % Outfit, sans-serif", PURPLE);
  centred(ctx, s.dept, y + 1.2, 3.9, 1.4, "400 % Outfit, sans-serif", "#5E4E64");

  ctx.fillStyle = "#EDE3F0";
  ctx.fillRect(8 * U, 124 * U, 84 * U, 0.5 * U);
  infoPair(ctx, 128.5, ["Staff ID", s.staffNo], ["Expires", fmtDate(s.expires)], "left");
  footer(ctx);
  if (STAMP[s.result]) stamp(ctx, STAMP[s.result]);
  return canvas;
}

export async function drawBack(s: Staff, address: string, publicUrl: string): Promise<HTMLCanvasElement> {
  const { canvas, ctx } = await base();
  logo(ctx, 7, 11, 7.6, 2.15);

  const m = qrMatrix(verifyLink(s.token, publicUrl));
  const cell = (64 * U) / m.size;
  ctx.fillStyle = DEEP;
  for (let r = 0; r < m.size; r++)
    for (let c = 0; c < m.size; c++)
      if (m.dark(r, c)) ctx.fillRect(18 * U + c * cell, 25 * U + r * cell, Math.ceil(cell), Math.ceil(cell));
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.roundRect(43 * U, 50 * U, 14 * U, 14 * U, 3 * U);
  ctx.fill();
  mark(ctx, 45, 52, 10);

  centred(ctx, "Scan to verify", 92.5, 4.6, 1.2, "700 % Outfit, sans-serif", INK);
  centred(ctx, `${s.staffNo} · card ${s.version}`, 99, 3.8, 1.3, "400 % Outfit, sans-serif", "#5E4E64");
  infoPair(ctx, 106, ["Issued", fmtDate(s.issued)], ["Expires", fmtDate(s.expires)], "center");
  const text = `This card is the property of Kizuri International. If found, please return it to: ${address}.`;
  centred(ctx, text, 122, 3.15, 1.35, "400 % Outfit, sans-serif", "#4E3F55", 82);
  footer(ctx);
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
