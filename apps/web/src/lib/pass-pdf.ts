import { PDFDocument, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { pdfWriter } from "@/lib/pdf-text";
import { formatDateIN, shortCode } from "@/lib/utils";

export interface PassDetails {
  name: string; studentId: string | null; department: string | null; photo: string | null;
  route: string; stop: string; startDate: string; endDate: string; token: string;
}

export async function buildPassPdf(pass: PassDetails): Promise<Uint8Array<ArrayBuffer>> {
  const doc = await PDFDocument.create();
  doc.setTitle("College bus pass");
  const page = doc.addPage([420, 260]);
  const { write, finish } = await pdfWriter(doc);
  const ink = rgb(0.07, 0.09, 0.15), soft = rgb(0.4, 0.45, 0.53);

  const text = (value: string, x: number, y: number, size: number, bold = false, color = ink, width = 400) => write(page, value, { x, y, size, bold, color, width });
  const field = (label: string, value: string, x: number, y: number, width: number) => {
    text(label, x, y + 14, 8, false, soft);
    text(value, x, y, 11, true, ink, width);
  };

  page.drawRectangle({ x: 0, y: 212, width: 420, height: 48, color: rgb(0.064, 0.396, 0.285) });
  text("COLLEGE BUS PASS", 20, 230, 16, true, rgb(1, 1, 1));
  const left = pass.photo ? 98 : 20;
  if (pass.photo) page.drawImage(await doc.embedJpg(pass.photo), { x: 20, y: 132, width: 66, height: 66 });
  text(pass.name, left, 178, 15, true, ink, 260 - left);
  text(pass.studentId ?? "", left, 162, 10, false, soft, 260 - left);
  text(pass.department ?? "", left, 148, 10, false, soft, 260 - left);
  field("ROUTE", pass.route, 20, 92, 230);
  field("STOP", pass.stop, 20, 56, 230);
  field("VALID FROM", formatDateIN(pass.startDate), 20, 20, 110);
  field("VALID UNTIL", formatDateIN(pass.endDate), 140, 20, 110);
  page.drawImage(await doc.embedPng(await QRCode.toDataURL(pass.token, { margin: 0, width: 512 })), { x: 270, y: 62, width: 130, height: 130 });
  text(shortCode(pass.token), 296, 36, 14, true);
  await finish();
  return new Uint8Array(await doc.save());
}
