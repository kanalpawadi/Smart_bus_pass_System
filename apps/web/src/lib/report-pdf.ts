import { PDFDocument, type PDFPage, PDFName, PDFString, rgb } from "pdf-lib";
import { pdfWriter } from "@/lib/pdf-text";
import { monthName, type ReportData } from "@/lib/report-data";

export const reportSections = { summary: "Summary", fees: "Fees per month", routes: "Routes and seats", payments: "Payment list" } as const;
export type ReportSection = keyof typeof reportSections;

const WIDTH = 595, HEIGHT = 842, EDGE = 44, INNER = WIDTH - EDGE * 2, BOTTOM = 60;
const green = rgb(0.064, 0.396, 0.285), gold = rgb(0.965, 0.67, 0.137), ink = rgb(0.08, 0.14, 0.12), soft = rgb(0.35, 0.42, 0.39);
const line = rgb(0.85, 0.86, 0.82), pale = rgb(0.93, 0.96, 0.94), white = rgb(1, 1, 1);

/** The built-in fonts have no rupee sign. */
export const rupees = (paise: number) => `Rs ${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const regular = "regular", bold = "bold";
type Weight = typeof regular | typeof bold;
type Column = { label: string; width: number; right?: boolean };

export async function buildReportPdf(data: ReportData, sections: ReportSection[], madeAt: string): Promise<Uint8Array<ArrayBuffer>> {
  const doc = await PDFDocument.create();
  doc.setTitle("Bus pass report", { showInWindowTitleBar: true });
  const { write, finish, strong } = await pdfWriter(doc);
  let page: PDFPage = doc.addPage([WIDTH, HEIGHT]);
  let y = HEIGHT - 110;

  const text = (value: string, x: number, at: number, size = 9, font: Weight = regular, color = ink, width = INNER, align: "left" | "right" | "center" = "left") =>
    write(page, value, { x, y: at, size, bold: font === bold, color, width, align });
  const newPage = () => { page = doc.addPage([WIDTH, HEIGHT]); y = HEIGHT - 50; };
  const need = (height: number) => { if (y - height < BOTTOM) newPage(); };
  const link = (from: PDFPage, box: [number, number, number, number], to: PDFPage, top: number) => {
    from.node.addAnnot(doc.context.register(doc.context.obj({
      Type: "Annot", Subtype: "Link", Rect: box, Border: [0, 0, 0], Dest: [to.ref, PDFName.of("XYZ"), null, top, null],
    })));
  };
  const table = (columns: Column[], rows: string[][], total?: string[], size = 9) => {
    const row = (cells: string[], font: Weight, color = ink) => {
      let x = EDGE;
      cells.forEach((cell, i) => { text(cell, x + 6, y - 13, size, font, color, columns[i].width - 12, columns[i].right ? "right" : "left"); x += columns[i].width; });
      y -= 20;
    };
    const head = () => {
      page.drawRectangle({ x: EDGE, y: y - 20, width: INNER, height: 20, color: pale });
      row(columns.map((c) => c.label), bold, soft);
    };
    need(60);
    head();
    for (const cells of rows) {
      if (y - 20 < BOTTOM) { newPage(); head(); }
      row(cells, regular);
      page.drawLine({ start: { x: EDGE, y }, end: { x: WIDTH - EDGE, y }, thickness: 0.5, color: line });
    }
    if (total) { if (y - 20 < BOTTOM) { newPage(); head(); } row(total, bold); }
    y -= 26;
  };

  const collected = data.months.reduce((sum, m) => sum + m.amount_paise, 0), count = data.months.reduce((sum, m) => sum + m.payments, 0);
  const first = page, period = data.months.length === 1 ? monthName(data.months[0].month) : `${monthName(data.months[0].month)} to ${monthName(data.months[data.months.length - 1].month)}`;
  page.drawRectangle({ x: 0, y: HEIGHT - 82, width: WIDTH, height: 82, color: green });
  page.drawRectangle({ x: 0, y: HEIGHT - 86, width: WIDTH, height: 4, color: gold });
  text("Bus pass report", EDGE, HEIGHT - 42, 20, bold, white);
  text(period, EDGE, HEIGHT - 62, 11, regular, white);
  text(`Made ${madeAt}`, EDGE, HEIGHT - 62, 9, regular, white, INNER, "right");

  const contentsAt = y;
  if (sections.length > 1) y -= 34;
  const found: { name: string; page: PDFPage; top: number }[] = [];
  const heading = (section: ReportSection, room: number) => {
    need(room);
    found.push({ name: reportSections[section], page, top: Math.min(HEIGHT, y + 24) });
    text(reportSections[section], EDGE, y - 12, 14, bold);
    y -= 28;
  };

  const draw: Record<ReportSection, () => void> = {
    summary() {
      heading("summary", 180);
      const tiles = [["Collected in this period", rupees(collected)], ["Payments in this period", String(count)], ["Active passes now", String(data.stats.active_passes)],
        ["Students", String(data.stats.students)], ["Applications to review", String(data.stats.awaiting_review)], ["Awaiting payment", String(data.stats.awaiting_payment)]];
      const width = (INNER - 20) / 3;
      tiles.forEach(([label, value], i) => {
        const x = EDGE + (i % 3) * (width + 10), top = y - Math.floor(i / 3) * 62;
        page.drawRectangle({ x, y: top - 52, width, height: 52, color: white, borderColor: line, borderWidth: 1 });
        text(label, x + 10, top - 18, 9, regular, soft, width - 20);
        text(value, x + 10, top - 40, 15, bold, ink, width - 20);
      });
      y -= 142;
    },
    fees() {
      heading("fees", 220);
      const height = 96, base = y - 20 - height, step = INNER / data.months.length, most = Math.max(...data.months.map((m) => m.amount_paise), 1);
      const bar = Math.min(28, step * 0.6), every = Math.ceil(data.months.length / 12);
      data.months.forEach((m, i) => {
        const x = EDGE + step * i, tall = (m.amount_paise / most) * height;
        if (tall) page.drawRectangle({ x: x + (step - bar) / 2, y: base, width: bar, height: tall, color: green });
        if (m.amount_paise === most) {
          const half = strong.widthOfTextAtSize(rupees(most), 8) / 2;
          text(rupees(most), Math.min(Math.max(EDGE, x + step / 2 - half), WIDTH - EDGE - half * 2), base + tall + 5, 8, bold);
        }
        if ((data.months.length - 1 - i) % every === 0) text(monthName(m.month), x + step / 2 - 22, base - 13, 8, regular, soft, 44, "center");
      });
      page.drawLine({ start: { x: EDGE, y: base }, end: { x: WIDTH - EDGE, y: base }, thickness: 0.75, color: line });
      y = base - 32;
      table([{ label: "Month", width: 207 }, { label: "Payments", width: 120, right: true }, { label: "Collected", width: 180, right: true }],
        [...data.months].reverse().map((m) => [monthName(m.month), String(m.payments), rupees(m.amount_paise)]), ["Total", String(count), rupees(collected)]);
    },
    routes() {
      heading("routes", 100);
      const paid = new Map<string, number>();
      for (const p of data.payments) if (p.status === "captured") paid.set(p.route, (paid.get(p.route) ?? 0) + p.amount_paise);
      table([{ label: "Route", width: 207 }, { label: "Seats taken now", width: 100, right: true }, { label: "Seats left", width: 70, right: true }, { label: "Collected in period", width: 130, right: true }],
        data.stats.routes.map((r) => [`${r.name} (${r.code})`, `${r.total_seats - r.seats_left} of ${r.total_seats}`, String(r.seats_left), rupees(paid.get(r.name) ?? 0)]));
    },
    payments() {
      heading("payments", 100);
      if (!data.payments.length) { text("No payments in this period.", EDGE, y - 10, 10, regular, soft); y -= 36; return; }
      table([{ label: "Date", width: 100 }, { label: "Student", width: 103 }, { label: "Roll number", width: 74 }, { label: "Route", width: 98 }, { label: "Status", width: 68 }, { label: "Amount", width: 64, right: true }],
        data.payments.map((p) => [p.date, p.student, p.rollNumber, p.route, p.statusLabel, rupees(p.amount_paise)]), undefined, 8);
    },
  };
  for (const key of Object.keys(reportSections) as ReportSection[]) if (sections.includes(key)) draw[key]();

  // The contents line on the first page, now that every section has its place.
  if (found.length > 1) {
    page = first;
    let x = EDGE;
    for (const f of found) {
      const width = strong.widthOfTextAtSize(f.name, 9) + 20;
      page.drawRectangle({ x, y: contentsAt - 18, width, height: 20, color: pale });
      text(f.name, x, contentsAt - 11, 9, bold, green, width, "center");
      link(first, [x, contentsAt - 18, x + width, contentsAt + 2], f.page, f.top);
      x += width + 8;
    }
  }
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    page = p;
    text(`Page ${i + 1} of ${pages.length}`, EDGE, 30, 8, regular, soft, INNER, "right");
    if (i > 0) { text("Back to start", EDGE, 30, 8, bold, green); link(p, [EDGE, 24, EDGE + 60, 42], first, HEIGHT); }
  });
  doc.catalog.set(PDFName.of("Lang"), PDFString.of("en-IN"));
  await finish();
  return new Uint8Array(await doc.save());
}
