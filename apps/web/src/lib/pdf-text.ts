import { type PDFDocument, type PDFFont, type PDFPage, type RGB, StandardFonts } from "pdf-lib";

const tidy = (text: string) => text.normalize("NFC").replace(/[–—]/g, "-").replace(/[\u2000-\u200A\u202F]/g, " ");
/** The built-in PDF fonts cover Latin text only; anything else becomes "?". */
export const latin = (text: string) => tidy(text).replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");

const SHARPNESS = 6; // pixels per point: about 430 dpi
const FONTS = 'Helvetica, Arial, "Noto Sans Devanagari", "Nirmala UI", "Kohinoor Devanagari", sans-serif';

/** What a reader sees as single letters, so a cut never splits क्षि. */
const letters = (text: string) => (Intl.Segmenter ? [...new Intl.Segmenter("hi", { granularity: "grapheme" }).segment(text)].map((s) => s.segment) : [...text]);

export function shorten(text: string, width: number, measure: (text: string) => number): string {
  if (measure(text) <= width) return text;
  const kept = letters(text);
  while (kept.length && measure(`${kept.join("").trimEnd()}...`) > width) kept.pop();
  return `${kept.join("").trimEnd()}...`;
}

export interface TextOptions { x: number; y: number; size: number; width: number; bold?: boolean; color: RGB; align?: "left" | "right" | "center" }

/**
 * Writes text into a PDF. Hindi, Marathi and other scripts need their letters joined, which the PDF
 * library cannot do, so the browser draws those pieces and they go in as sharp pictures.
 * Call finish() before saving.
 */
export async function pdfWriter(doc: PDFDocument) {
  const regular = await doc.embedFont(StandardFonts.Helvetica), strong = await doc.embedFont(StandardFonts.HelveticaBold);
  const pictures = new Map<string, { png: string; width: number; height: number; uses: { page: PDFPage; x: number; y: number }[] }>();
  let context: CanvasRenderingContext2D | null | undefined;

  function write(page: PDFPage, value: string, { x, y, size, width, bold, color, align = "left" }: TextOptions) {
    const start = (used: number) => x + (align === "right" ? width - used : align === "center" ? (width - used) / 2 : 0);
    const text = tidy(value), simple = latin(value);
    if (simple !== text) {
      if (context === undefined) context = document.createElement("canvas").getContext("2d");
      if (context) {
        const pen = context, font = `${bold ? "bold " : ""}${size * SHARPNESS}px ${FONTS}`;
        pen.font = font;
        const measure = (t: string) => pen.measureText(t).width / SHARPNESS;
        const shown = shorten(text, width, measure), used = measure(shown);
        const key = JSON.stringify([shown, size, bold, color.red, color.green, color.blue]);
        const edge = size * 0.3, height = size * 2, below = size * 0.7; // room for marks above, below and beside
        let picture = pictures.get(key);
        if (!picture) {
          pen.canvas.width = Math.ceil((used + edge * 2) * SHARPNESS);
          pen.canvas.height = Math.ceil(height * SHARPNESS);
          pen.font = font; // resizing a canvas resets it
          pen.fillStyle = `rgb(${[color.red, color.green, color.blue].map((c) => Math.round(c * 255)).join(" ")})`;
          pen.fillText(shown, edge * SHARPNESS, (height - below) * SHARPNESS);
          picture = { png: pen.canvas.toDataURL("image/png"), width: pen.canvas.width / SHARPNESS, height: pen.canvas.height / SHARPNESS, uses: [] };
          pictures.set(key, picture);
        }
        picture.uses.push({ page, x: start(used) - edge, y: y - below - (picture.height - height) });
        return;
      }
    }
    const font: PDFFont = bold ? strong : regular;
    const measure = (t: string) => font.widthOfTextAtSize(t, size);
    const shown = shorten(simple, width, measure);
    page.drawText(shown, { x: start(measure(shown)), y, size, font, color });
  }

  async function finish() {
    for (const { png, width, height, uses } of pictures.values()) {
      const image = await doc.embedPng(png);
      for (const { page, x, y } of uses) page.drawImage(image, { x, y, width, height });
    }
  }
  return { write, finish, strong };
}
