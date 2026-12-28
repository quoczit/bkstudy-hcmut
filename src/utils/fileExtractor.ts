import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import JSZip from 'jszip';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ExtractedFileResult {
  text: string;
  pageCount: number;
  charCount: number;
  isImage: boolean;
  isScannedPdfLikely: boolean;
  base64Data?: string;
  renderedPageImages?: { mimeType: string; data: string }[];
  mimeType: string;
}

export interface PdfOutlineChapter {
  title: string;
  startPage: number;
  endPage: number;
}

export interface PdfInspectionResult {
  pageCount: number;
  fileSizeBytes: number;
  chapters: PdfOutlineChapter[];
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  height: number;
  width: number;
}

/**
 * Reconstruct clean reading-order lines from a PDF page's positioned text items.
 * Handles superscripts/subscripts in physics/math formulas without splitting lines prematurely.
 */
function reconstructPageLines(items: PositionedTextItem[]): string[] {
  if (items.length === 0) return [];

  // Sort roughly top-to-bottom (higher Y is higher on page in PDF coords), then left-to-right
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 2) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: { anchorY: number; avgHeight: number; items: PositionedTextItem[] }[] = [];

  for (const item of sorted) {
    if (!item.str) continue;
    const h = item.height > 2 ? item.height : 10;

    // Find an existing row whose Y is close enough (accommodates superscripts/subscripts)
    let targetRow = rows.find((r) => Math.abs(r.anchorY - item.y) <= Math.max(4.5, r.avgHeight * 0.48));
    if (!targetRow) {
      targetRow = { anchorY: item.y, avgHeight: h, items: [] };
      rows.push(targetRow);
    }
    targetRow.items.push(item);
  }

  // Sort rows strictly top-to-bottom
  rows.sort((a, b) => b.anchorY - a.anchorY);

  const lines: string[] = [];
  for (const row of rows) {
    // Sort items within the row strictly left-to-right
    row.items.sort((a, b) => a.x - b.x);

    let line = '';
    let prevRight: number | null = null;

    for (const it of row.items) {
      const s = it.str;
      if (prevRight !== null) {
        const gap = it.x - prevRight;
        // Preserve wide horizontal spacing (e.g. "A. 10 m/s    B. 20 m/s")
        if (gap > 16 && !line.endsWith('  ')) {
          line += '   ';
        } else if (gap > 1.8 && !line.endsWith(' ') && !s.startsWith(' ')) {
          line += ' ';
        }
      }
      line += s;
      prevRight = it.x + (it.width || s.length * 4);
    }

    const trimmed = line.replace(/[ \t]{4,}/g, '   ').trim();
    if (trimmed) {
      lines.push(trimmed);
    }
  }

  return lines;
}

/**
 * Extract structured text from a PDF file using pdfjs-dist.
 */
async function extractPdf(file: File): Promise<ExtractedFileResult> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer.slice(0)),
    useSystemFonts: true,
  });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;

  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    const positioned: PositionedTextItem[] = [];
    for (const rawItem of content.items) {
      if (!('str' in rawItem)) continue;
      const ti = rawItem as {
        str: string;
        transform?: number[];
        width?: number;
        height?: number;
      };
      if (!ti.str || !ti.str.trim()) continue;
      const x = ti.transform ? ti.transform[4] : 0;
      const y = ti.transform ? ti.transform[5] : 0;
      const height = ti.height || (ti.transform ? Math.abs(ti.transform[3]) : 10);
      positioned.push({
        str: ti.str,
        x,
        y,
        height,
        width: ti.width || 0,
      });
    }

    const lines = reconstructPageLines(positioned);
    if (lines.length > 0) {
      pageTexts.push(lines.join('\n'));
    }
  }

  const fullText = pageTexts.join('\n\n');
  const charCount = fullText.replace(/\s+/g, '').length;
  const avgCharsPerPage = charCount / Math.max(pageCount, 1);
  const isScannedPdfLikely = charCount < 50 || avgCharsPerPage < 25;

  // Keep base64 for PDFs up to 18MB so Gemini multimodal can read scanned PDFs directly
  const base64Data = buffer.byteLength <= 18 * 1024 * 1024 ? arrayBufferToBase64(buffer) : undefined;

  return {
    text: fullText,
    pageCount,
    charCount,
    isImage: false,
    isScannedPdfLikely,
    base64Data,
    mimeType: 'application/pdf',
  };
}

/**
 * Extract text from DOCX via mammoth.
 */
async function extractDocx(file: File): Promise<ExtractedFileResult> {
  const buffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer: buffer });
  const text = result.value || '';
  const charCount = text.replace(/\s+/g, '').length;
  const estimatedPages = Math.max(1, Math.ceil(text.length / 2200));
  return {
    text,
    pageCount: estimatedPages,
    charCount,
    isImage: false,
    isScannedPdfLikely: charCount < 20,
    mimeType: file.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  };
}

/**
 * Extract slide-by-slide text from PPTX using JSZip XML inspection.
 */
async function extractPptx(file: File): Promise<ExtractedFileResult> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const numA = Number.parseInt(a.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
      const numB = Number.parseInt(b.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
      return numA - numB;
    });

  const parser = new DOMParser();
  const slideTexts: string[] = [];

  for (let i = 0; i < slideFiles.length; i++) {
    const xmlStr = await zip.files[slideFiles[i]].async('string');
    const doc = parser.parseFromString(xmlStr, 'application/xml');
    const paragraphs = Array.from(doc.getElementsByTagName('a:p'));
    const lines: string[] = [];

    for (const p of paragraphs) {
      const texts = Array.from(p.getElementsByTagName('a:t')).map((t) => t.textContent ?? '');
      const line = texts.join('').trim();
      if (line) lines.push(line);
    }

    if (lines.length > 0) {
      slideTexts.push(`Slide ${i + 1}: ${lines[0]}\n${lines.slice(1).join('\n')}`);
    }
  }

  const text = slideTexts.join('\n\n');
  const charCount = text.replace(/\s+/g, '').length;
  return {
    text,
    pageCount: Math.max(1, slideFiles.length),
    charCount,
    isImage: false,
    isScannedPdfLikely: charCount < 20,
    mimeType: file.type || 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  };
}

/**
 * Extract text or multimodal payload from any supported uploaded file.
 */
export async function extractFileContent(file: File): Promise<ExtractedFileResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';

  if (ext === 'pdf' || file.type === 'application/pdf') {
    return extractPdf(file);
  }

  if (ext === 'docx' || file.type.includes('wordprocessingml')) {
    return extractDocx(file);
  }

  if (ext === 'pptx' || file.type.includes('presentationml')) {
    return extractPptx(file);
  }

  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext) || file.type.startsWith('image/')) {
    const buffer = await file.arrayBuffer();
    const mimeType = file.type || `image/${ext === 'jpg' ? 'jpeg' : ext}`;
    return {
      text: '',
      pageCount: 1,
      charCount: 0,
      isImage: true,
      isScannedPdfLikely: true,
      base64Data: arrayBufferToBase64(buffer),
      mimeType,
    };
  }

  const text = await file.text();
  const charCount = text.replace(/\s+/g, '').length;
  return {
    text,
    pageCount: Math.max(1, Math.ceil(text.length / 2200)),
    charCount,
    isImage: false,
    isScannedPdfLikely: false,
    mimeType: file.type || 'text/plain',
  };
}

/**
 * Strip publisher copyright notices, ISBN blocks, and legal boilerplate that can
 * trigger false-positive copyright filters on large academic textbooks.
 */
function cleanTextbookBoilerplate(text: string): string {
  const boilerplateLine =
    /(all rights reserved|no part of this (book|publication|work)|copyright\s*©|©\s*\d{4}|isbn[\s:-]*[\dX-]+|library of congress|printed in the|pearson education|mcgraw[\s-]*hill|cengage learning|john wiley|springer nature|elsevier|cambridge university press|oxford university press)/i;
  return text
    .split('\n')
    .filter((line) => !boilerplateLine.test(line))
    .join('\n');
}

/**
 * Fast inspection of a PDF (works in <300ms even for 1000+ page textbooks):
 * reads total page count and resolves embedded PDF outline/bookmarks into chapter page ranges.
 */
export async function inspectPdfDocument(file: File): Promise<PdfInspectionResult> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer.slice(0)),
    useSystemFonts: true,
  });
  const pdf = await loadingTask.promise;

  try {
    const pageCount = pdf.numPages;
    const rawOutline = await pdf.getOutline();

    type RawItem = { title?: string; dest?: unknown; items?: RawItem[] };
    const candidates: RawItem[] = [];

    if (Array.isArray(rawOutline) && rawOutline.length > 0) {
      // If top-level has very few wrapper nodes (e.g., "Part I", "Part II"), expand children
      if (rawOutline.length <= 4) {
        for (const node of rawOutline as RawItem[]) {
          if (node.items && node.items.length > 0) {
            candidates.push(...node.items);
          } else {
            candidates.push(node);
          }
        }
      } else {
        candidates.push(...(rawOutline as RawItem[]));
      }
    }

    const resolved: { title: string; startPage: number }[] = [];
    for (const item of candidates.slice(0, 60)) {
      const title = (item.title || '').replace(/\s+/g, ' ').trim();
      if (!title) continue;
      try {
        let dest = item.dest;
        if (typeof dest === 'string') {
          dest = await pdf.getDestination(dest);
        }
        if (Array.isArray(dest) && dest[0]) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const pageIdx = await pdf.getPageIndex(dest[0] as any);
          const startPage = Math.max(1, Math.min(pageCount, pageIdx + 1));
          resolved.push({ title, startPage });
        }
      } catch {
        // Ignore unresolvable bookmark entries
      }
    }

    // Deduplicate and sort ascending by startPage
    resolved.sort((a, b) => a.startPage - b.startPage);
    const unique: { title: string; startPage: number }[] = [];
    for (const r of resolved) {
      const prev = unique[unique.length - 1];
      if (prev && prev.startPage === r.startPage && prev.title === r.title) continue;
      unique.push(r);
    }

    const chapters: PdfOutlineChapter[] = unique.map((item, idx) => {
      const next = unique[idx + 1];
      const endPage = next
        ? Math.max(item.startPage, next.startPage - 1)
        : pageCount;
      return {
        title: item.title,
        startPage: item.startPage,
        endPage,
      };
    });

    return {
      pageCount,
      fileSizeBytes: file.size,
      chapters,
    };
  } finally {
    await pdf.destroy();
  }
}

/**
 * Extract text (or rendered page images if scanned) for a specific 1-based page range
 * of a PDF document — fast and safe even on 1000+ page textbooks.
 */
export async function extractPdfPageRange(
  file: File,
  startPage: number,
  endPage: number,
  onProgress?: (current: number, total: number) => void
): Promise<ExtractedFileResult> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer.slice(0)),
    useSystemFonts: true,
  });
  const pdf = await loadingTask.promise;

  try {
    const totalPdfPages = pdf.numPages;
    const from = Math.max(1, Math.min(totalPdfPages, Math.floor(startPage)));
    const to = Math.max(from, Math.min(totalPdfPages, Math.floor(endPage)));
    const span = to - from + 1;

    const pageTexts: string[] = [];

    for (let pageNum = from; pageNum <= to; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();

      const positioned: PositionedTextItem[] = [];
      for (const rawItem of content.items) {
        if (!('str' in rawItem)) continue;
        const ti = rawItem as {
          str: string;
          transform?: number[];
          width?: number;
          height?: number;
        };
        if (!ti.str || !ti.str.trim()) continue;
        const x = ti.transform ? ti.transform[4] : 0;
        const y = ti.transform ? ti.transform[5] : 0;
        const height = ti.height || (ti.transform ? Math.abs(ti.transform[3]) : 10);
        positioned.push({
          str: ti.str,
          x,
          y,
          height,
          width: ti.width || 0,
        });
      }

      const lines = reconstructPageLines(positioned);
      if (lines.length > 0) {
        pageTexts.push(`[Trang ${pageNum}]\n${lines.join('\n')}`);
      }

      const done = pageNum - from + 1;
      if (onProgress && (done % 2 === 0 || done === span)) {
        onProgress(done, span);
      }
      if (done % 12 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    const cleanedText = cleanTextbookBoilerplate(pageTexts.join('\n\n'));
    const charCount = cleanedText.replace(/\s+/g, '').length;
    const avgCharsPerPage = charCount / Math.max(span, 1);
    const isScannedPdfLikely = charCount < 120 || avgCharsPerPage < 25;

    // If scanned PDF, render up to 6 representative pages in the selected range as JPEG
    let renderedPageImages: { mimeType: string; data: string }[] | undefined;
    if (isScannedPdfLikely && typeof document !== 'undefined') {
      const maxRender = Math.min(6, span);
      const step = span <= maxRender ? 1 : (span - 1) / (maxRender - 1);
      const chosenPages = Array.from(
        new Set(
          Array.from({ length: maxRender }, (_, idx) =>
            Math.min(to, Math.round(from + idx * step))
          )
        )
      );

      renderedPageImages = [];
      for (const pNum of chosenPages) {
        try {
          const page = await pdf.getPage(pNum);
          const baseViewport = page.getViewport({ scale: 1 });
          const scale = Math.min(1.8, Math.max(1.0, 1100 / Math.max(baseViewport.width, 1)));
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          await page.render({ canvasContext: ctx, viewport }).promise;
          const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          const base64 = dataUrl.split(',')[1];
          if (base64) {
            renderedPageImages.push({ mimeType: 'image/jpeg', data: base64 });
          }
        } catch {
          // Skip page if canvas render fails
        }
      }
    }

    return {
      text: cleanedText,
      pageCount: span,
      charCount,
      isImage: false,
      isScannedPdfLikely,
      renderedPageImages,
      mimeType: 'application/pdf',
    };
  } finally {
    await pdf.destroy();
  }
}
