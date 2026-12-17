import qrcode from "qrcode-generator";

/** The text inside a card's QR code: a link that opens the check page. */
export function verifyLink(token: string, publicUrl: string): string {
  const base = (publicUrl || `${location.origin}${location.pathname}`).replace(/\/+$/, "");
  return `${base}/#/v/${token}`;
}

/** Find a card token in whatever a scanner read (a link or the bare token). */
export function parseToken(text: string): string | null {
  const t = text.trim();
  const m = t.match(/\/v\/([0-9a-fA-F]{32})(?![0-9a-fA-F])/) ?? t.match(/^([0-9a-fA-F]{32})$/);
  return m ? m[1].toLowerCase() : null;
}

export interface QrMatrix {
  size: number;
  dark(row: number, col: number): boolean;
}

/** High error correction leaves room for the logo badge in the middle. */
export function qrMatrix(text: string): QrMatrix {
  const qr = qrcode(0, "H");
  qr.addData(text);
  qr.make();
  return { size: qr.getModuleCount(), dark: (r, c) => qr.isDark(r, c) };
}

/** An SVG path of the dark modules, in module units. */
export function qrPath(m: QrMatrix): string {
  let d = "";
  for (let r = 0; r < m.size; r++) {
    for (let c = 0; c < m.size; c++) if (m.dark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  }
  return d;
}
