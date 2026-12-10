import type { PDFDocumentProxy } from "pdfjs-dist";

export const formatLabels = {
  pdf: "PDF", docx: "Word (DOCX)", xlsx: "Excel (XLSX)", csv: "CSV",
  json: "JSON", txt: "Text (TXT)", md: "Markdown", html: "HTML",
};
export type LocalFormat = keyof typeof formatLabels;
export const localConversions: Record<LocalFormat, LocalFormat[]> = {
  pdf: ["docx", "txt", "html", "json", "md"], docx: ["pdf", "txt", "html", "md"],
  xlsx: ["csv", "txt", "json"], csv: ["json", "xlsx", "html"], json: ["csv", "html"],
  txt: ["md", "txt"], md: ["txt", "html"], html: ["txt", "md"],
};

type Table = { headers: string[]; rows: string[][] };
export type PrivateDetails = { name: string; format: string; convertedAt: string };
const encoder = new TextEncoder();
const maxRows = 20_000;
const maxCells = 500_000;
const maxOutputBytes = 50 * 1024 * 1024;

export function privateSource(name: string): LocalFormat | undefined {
  const raw = /\.([^.]+)$/.exec(name)?.[1].toLowerCase();
  const extension = raw === "markdown" ? "md" : raw === "text" ? "txt" : raw;
  return extension && Object.prototype.hasOwnProperty.call(localConversions, extension) ? extension as LocalFormat : undefined;
}

export function privateDetails(value: unknown): PrivateDetails {
  const item = value as Partial<PrivateDetails> | null;
  if (!item || typeof item.name !== "string" || typeof item.convertedAt !== "string" ||
      !Number.isFinite(Date.parse(item.convertedAt)) || typeof item.format !== "string" || !/^[a-z0-9]{2,8}$/.test(item.format)) {
    throw new Error("This file has unreadable history details.");
  }
  return { name: item.name, format: item.format, convertedAt: item.convertedAt };
}

function escapeHtml(text: string) {
  return text.replace(/[&<>"]/g, (symbol) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[symbol]!);
}

function htmlDocument(body: string) {
  return '<!doctype html><html lang="en"><meta charset="utf-8"><title>Converted document</title><body>' + body + "</body></html>";
}

function extractHtmlText(html: string) {
  const template = document.createElement("template");
  template.innerHTML = html;
  // Template contents are inert and are never inserted into the page.
  template.content.querySelectorAll("style, script, template, iframe").forEach((node) => node.remove());
  template.content.querySelectorAll("br,p,div,li,tr,h1,h2,h3,h4,h5,h6").forEach((node) => node.after("\n"));
  return template.content.textContent?.trim() ?? "";
}

function checkTable(headers: string[], rowCount: number) {
  if (!headers.length || headers.some((field) => !field.trim()) || new Set(headers).size !== headers.length) {
    throw new Error("Use unique column names in the first row.");
  }
  if (rowCount > maxRows || rowCount * headers.length > maxCells) throw new Error("Split this table into smaller files.");
}

async function readCsv(text: string): Promise<Table> {
  const { parse } = await import("csv-parse/browser/esm/sync");
  const [headers = [], ...rows] = parse(text, { skip_empty_lines: true, bom: true, to: maxRows + 2 }) as string[][];
  checkTable(headers, rows.length);
  return { headers, rows };
}

function readJsonTable(value: unknown): Table {
  if (!Array.isArray(value) || !value.length || value.some((row) => !row || typeof row !== "object" || Array.isArray(row) ||
    Object.values(row).some((field) => field !== null && typeof field === "object"))) {
    throw new Error("Use a JSON array of flat objects to create a CSV.");
  }
  if (value.length > maxRows) throw new Error("Split this table into smaller files.");
  const headers = [...new Set<string>(value.flatMap((row) => Object.keys(row)))];
  checkTable(headers, value.length);
  return { headers, rows: value.map((row) => headers.map((field) => Object.prototype.hasOwnProperty.call(row, field) ? String(row[field] ?? "") : "")) };
}

async function checkOfficeArchive(file: File) {
  const { BlobReader, ZipReader } = await import("@zip.js/zip.js");
  const reader = new ZipReader(new BlobReader(file), { useWebWorkers: false });
  try {
    const entries = await reader.getEntries();
    if (entries.length > 3000 || entries.reduce((sum, item) => sum + item.uncompressedSize, 0) > 128 * 1024 * 1024) {
      throw new Error("This Word or Excel file expands beyond the browser’s file limit.");
    }
  } finally {
    await reader.close();
  }
}

async function readExcel(file: File): Promise<Table> {
  await checkOfficeArchive(file);
  const { default: Excel } = await import("exceljs");
  const workbook = new Excel.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const sheet = workbook.worksheets[0];
  if (!sheet || !sheet.columnCount) throw new Error("The workbook has no data in its first sheet.");
  if (sheet.rowCount > maxRows + 1 || sheet.rowCount * sheet.columnCount > maxCells) throw new Error("Split the workbook into smaller sheets.");
  const row = (index: number) => Array.from({ length: sheet.columnCount }, (_, i) => sheet.getRow(index).getCell(i + 1).text);
  const headers = row(1);
  checkTable(headers, sheet.rowCount - 1);
  const rows = Array.from({ length: sheet.rowCount - 1 }, (_, i) => row(i + 2));
  return { headers, rows };
}

async function exportTable(table: Table, target: LocalFormat): Promise<string | Blob> {
  const { headers, rows } = table;
  if (target === "xlsx") {
    const { default: Excel } = await import("exceljs");
    const workbook = new Excel.Workbook();
    workbook.addWorksheet("Sheet1").addRows([headers, ...rows]);
    const output = await workbook.xlsx.writeBuffer();
    return new Blob([new Uint8Array(output as ArrayBuffer)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  if (target === "html") return htmlDocument(
    '<table border="1"><thead><tr>' + headers.map((cell) => "<th>" + escapeHtml(cell) + "</th>").join("") +
    "</tr></thead><tbody>" + rows.map((row) => "<tr>" + row.map((cell) => "<td>" + escapeHtml(cell) + "</td>").join("") + "</tr>").join("") + "</tbody></table>",
  );
  if (target === "json") {
    const lines: string[] = [];
    let total = 4;
    for (const row of rows) {
      const line = JSON.stringify(Object.fromEntries(headers.map((field, i) => [field, row[i]])));
      total += encoder.encode(line).length + 2;
      if (total > maxOutputBytes) throw new Error("Split this table into smaller files.");
      lines.push(line);
    }
    return "[\n" + lines.join(",\n") + "\n]";
  }
  const { stringify } = await import("csv-stringify/browser/esm/sync");
  return stringify([headers, ...rows], { escape_formulas: true });
}

async function pdfPages(pdf: PDFDocumentProxy) {
  const texts: string[] = [];
  let total = 0;
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const { items } = await page.getTextContent();
    const text = items.map((item) => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join("").trim();
    total += encoder.encode(text).length;
    if (total > maxOutputBytes) throw new Error("Split this PDF into smaller files.");
    texts.push(text);
    page.cleanup();
  }
  if (!texts.some(Boolean)) throw new Error("No selectable text found. Choose Word with page images for scanned PDFs.");
  return texts;
}

async function pdfToWord(pdf: PDFDocumentProxy, editable: boolean) {
  const { Document, ImageRun, Packer, PageOrientation, Paragraph, SectionType } = await import("docx");
  const texts = editable ? await pdfPages(pdf) : undefined;
  const sections = [];
  let imageBytes = 0;
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const natural = page.getViewport({ scale: 1 });
    if (!Number.isFinite(natural.width) || !Number.isFinite(natural.height) || Math.min(natural.width, natural.height) < 1) {
      throw new Error("This PDF has an invalid page size.");
    }
    const factor = Math.min(1, 1400 / Math.max(natural.width, natural.height));
    const width = Math.max(48, natural.width * factor);
    const height = Math.max(48, natural.height * factor);
    const landscape = width > height;
    const children: InstanceType<typeof Paragraph>[] = [];
    if (texts) {
      for (const text of texts[i - 1].split(/\r?\n/)) children.push(new Paragraph(text));
    } else {
      const viewport = page.getViewport({ scale: Math.min(1.5, 1400 / Math.max(natural.width, natural.height)) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      const canvasContext = canvas.getContext("2d");
      if (!canvasContext) throw new Error("This browser couldn’t render the PDF pages.");
      try {
        await page.render({ canvas, canvasContext, viewport }).promise;
        const image = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
        if (!image) throw new Error("This PDF page couldn’t be rendered.");
        imageBytes += image.size;
        if (imageBytes > 32 * 1024 * 1024) throw new Error("Split this PDF into smaller files.");
        const fit = Math.min((width - 6) / natural.width, (height - 12) / natural.height) * 4 / 3;
        children.push(new Paragraph({ children: [new ImageRun({ type: "jpg", data: new Uint8Array(await image.arrayBuffer()), transformation: {
          width: Math.max(1, Math.floor(natural.width * fit)), height: Math.max(1, Math.floor(natural.height * fit)),
        } })] }));
      } finally {
        canvas.width = canvas.height = 1;
      }
    }
    const margin = editable ? Math.floor(Math.min(360, width * 2, height * 2)) : 0;
    sections.push({ properties: { type: SectionType.NEXT_PAGE, page: { size: {
      width: Math.round((landscape ? height : width) * 20), height: Math.round((landscape ? width : height) * 20),
      orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
    }, margin: { top: margin, bottom: margin, left: margin, right: margin } } }, children });
    page.cleanup();
  }
  return Packer.toBlob(new Document({ sections }));
}

async function convertPdf(file: File, target: LocalFormat, editable: boolean) {
  const [pdf, { default: workerSrc }] = await Promise.all([
    import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdf.GlobalWorkerOptions.workerSrc = workerSrc;
  const loading = pdf.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, useWasm: false });
  try {
    const document = await loading.promise;
    if (document.numPages > 75) throw new Error("Split this PDF into files of 75 pages or fewer.");
    if (target === "docx") return await pdfToWord(document, editable);
    const pages = await pdfPages(document);
    if (target === "json") return JSON.stringify({ pages }, null, 2);
    if (target === "html") return htmlDocument(pages.map((page, i) => "<section><h2>Page " + (i + 1) + "</h2><pre>" + escapeHtml(page) + "</pre></section>").join(""));
    if (target === "md") return pages.map((page, i) => "## Page " + (i + 1) + "\n\n" + page).join("\n\n");
    return pages.join("\n\n");
  } finally {
    await loading.destroy();
  }
}

async function textToPdf(input: string) {
  const { PDFDocument, StandardFonts } = await import("pdf-lib");
  const text = input.normalize("NFC").replace(/\t/g, "    ");
  if (text.length > 200_000) throw new Error("Split this Word document into smaller files for PDF export.");
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const size = 11;
  const margin = 40;
  const [width, height] = [612, 792];
  const maxWidth = width - margin * 2;
  try { font.encodeText(text.replace(/[\r\n]/g, "")); }
  catch { throw new Error("Some characters can’t be shown by the PDF font. Export as TXT to preserve them."); }
  let page = pdf.addPage([width, height]);
  let y = height - margin;
  const writeLine = (line: string) => {
    if (y < margin) {
      page = pdf.addPage([width, height]);
      y = height - margin;
    }
    page.drawText(line, { x: margin, y, size, font });
    y -= 16;
  };
  for (const paragraph of text.split(/\r\n|\r|\n/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const combined = line ? line + " " + word : word;
      if (font.widthOfTextAtSize(combined, size) <= maxWidth) {
        line = combined;
        continue;
      }
      if (line) writeLine(line);
      line = "";
      for (const character of word) {
        if (font.widthOfTextAtSize(line + character, size) > maxWidth) { writeLine(line); line = ""; }
        line += character;
      }
    }
    writeLine(line);
  }
  return new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" });
}

const textMime: Partial<Record<LocalFormat, string>> = { csv: "text/csv", html: "text/html", json: "application/json", md: "text/markdown", txt: "text/plain" };

export async function privateConvert(file: File, maxBytes: number, target: LocalFormat, editableWord: boolean) {
  const source = privateSource(file.name);
  if (!source || !localConversions[source].includes(target)) throw new Error("Choose one of the available output formats.");
  if (!file.size || file.size > maxBytes) throw new Error("Choose a non-empty file within your plan’s file size limit.");
  let result: string | Blob;
  try {
    if (source === "pdf") {
      result = await convertPdf(file, target, editableWord);
    } else if (source === "docx") {
      await checkOfficeArchive(file);
      const { default: mammoth } = await import("mammoth");
      const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      if (target === "pdf") result = await textToPdf(value);
      else result = target === "html" ? htmlDocument("<pre>" + escapeHtml(value) + "</pre>") : value;
    } else if (source === "xlsx") {
      result = await exportTable(await readExcel(file), target);
    } else {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      if (source === "csv") {
        result = await exportTable(await readCsv(text), target);
      } else if (source === "json") {
        const value: unknown = JSON.parse(text);
        result = target === "html" ? htmlDocument("<pre>" + escapeHtml(JSON.stringify(value, null, 2)) + "</pre>") : await exportTable(readJsonTable(value), target);
      } else if (source === "html") {
        result = extractHtmlText(text);
      } else {
        result = target === "html" ? htmlDocument("<pre>" + escapeHtml(text) + "</pre>") : text;
      }
    }
  } catch (error) {
    if (error instanceof Error && error.name !== "Error") throw new Error("This " + formatLabels[source] + " couldn’t be read. Check that it is valid and unlocked.");
    throw error;
  }
  const output = typeof result === "string" ? new Blob([result], { type: textMime[target] }) : result;
  if (output.size > maxOutputBytes) throw new Error("The result exceeds the browser’s file size limit. Split the source file.");
  const name = file.name.slice(0, file.name.lastIndexOf(".")).replace(/[\\/:\u0000-\u001f\u007f]/g, "_").slice(0, 180) || "document";
  return { file: output, name: name + "_converted." + target, pageImages: source === "pdf" && target === "docx" && !editableWord };
}

