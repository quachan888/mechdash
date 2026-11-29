import { getDocumentProxy } from 'unpdf';

/**
 * Pull the text out of a PDF on this server (nothing is sent anywhere), rebuilt as printed rows:
 * text pieces at the same height are joined left to right, one array of rows per page.
 * Scanned PDFs have no text, so every page comes back empty.
 */
export async function pdfPages(data: Uint8Array, maxPages = 60): Promise<{ pages: string[][]; total: number }> {
  const pdf = await getDocumentProxy(data);
  const pages: string[][] = [];
  for (let p = 1; p <= Math.min(pdf.numPages, maxPages); p++) {
    const page = await pdf.getPage(p);
    const lines: string[] = [];
    const content = await page.getTextContent();
    const rows: { y: number; items: { x: number; s: string }[] }[] = [];
    for (const it of content.items as any[]) {
      const s = String(it.str ?? '').trim();
      if (!s) continue;
      const x = it.transform[4] as number, y = it.transform[5] as number;
      let row = rows.find((r) => Math.abs(r.y - y) <= 2);
      if (!row) rows.push((row = { y, items: [] }));
      row.items.push({ x, s });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) lines.push(r.items.sort((a, b) => a.x - b.x).map((i) => i.s).join(' '));
    pages.push(lines);
  }
  return { pages, total: pdf.numPages };
}
